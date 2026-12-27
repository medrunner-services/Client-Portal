import type { HttpModels } from "@medrunner/api-sdk";
import type { ErrorPresentation } from "@/utils/errorDiagnostics";
import { legacyHtmlMentions } from "@medrunner/portal-shared-components";
import DOMPurify from "dompurify";
import MarkdownIt from "markdown-it";
import { i18n } from "@/i18n.ts";
import { useLogicStore } from "@/stores/logicStore.ts";
import { discordNotification } from "@/utils/discordReferences";

import { presentFailure, runtimeFailure } from "@/utils/errorDiagnostics";
import { timestampToFullDateTimeZone, toUserDateString } from "@/utils/functions/dateTimeFunctions.ts";
import { recoverSessionFailure } from "@/utils/sessionRecovery";

const httpProtocolRegex = /^https?/;
const newLineCharacterRegex = /\\n/g;
const hammerTimeRegex = /<t:(\d+):([A-Za-z])>/g;
export function replaceAtMentions(message: string | null | undefined, senderId: string | null | undefined, html: boolean, members: HttpModels.Responder[] | null | undefined, user: HttpModels.Person): string {
    message ??= "";
    const memberIdToNameMap: Record<string, string> = {};
    members?.forEach((member) => {
        if (member.discordId && member.rsiHandle)
            memberIdToNameMap[member.discordId] = member.rsiHandle;
    });

    if (html) {
        return legacyHtmlMentions(message, senderId, user, memberIdToNameMap);
    }
    else {
        if (user.discordId && user.rsiHandle)
            memberIdToNameMap[user.discordId] = user.rsiHandle;
        return discordNotification(message, memberIdToNameMap);
    }
}

/** Formats an API failure for display while preserving explicit local messages. */
export function errorString(error: unknown, customMessage?: string): string {
    const { t } = i18n.global;
    const response = typeof error === "object" && error !== null ? error as Record<string, unknown> : undefined;
    const errorCode = typeof error === "number" ? error : typeof response?.status === "number" ? response.status : undefined;
    const problem = typeof response?.problemDetails === "object" && response.problemDetails !== null ? response.problemDetails as Record<string, unknown> : undefined;
    const problemTitle = typeof problem?.title === "string" ? problem.title.trim() : undefined;

    if (customMessage) {
        return `${customMessage} (${errorCode ?? "internal"})`;
    }
    else if (problemTitle) {
        return `${problemTitle} (${errorCode ?? "internal"})`;
    }
    else {
        let defaultMessage = t("error_generic");

        switch (errorCode) {
            case 429:
                defaultMessage = t("error_rateLimit");
                break;
            case 403:
                defaultMessage = t("error_blockedUser");
                break;
            case 423:
                defaultMessage = t("error_featureDisabled");
                break;
        }

        return `${defaultMessage} (${errorCode ?? "internal"})`;
    }
}

/** Keeps the diagnostic reference separate from the selected translated message. */
export function errorPresentation(error: unknown, customMessage?: string): ErrorPresentation {
    if (recoverSessionFailure(error))
        return "";
    return presentFailure(error, errorString(error, customMessage));
}

/** Displays failures from background preferences, notifications, and other operations without an inline surface. */
export function showRuntimeFailure(error: unknown, customMessage?: string): void {
    const presentation = errorPresentation(error, customMessage);
    if (presentation && typeof presentation !== "string")
        runtimeFailure.value = presentation;
}

export function parseMarkdown(text: string | null | undefined) {
    text ??= "";
    const logicStore = useLogicStore();

    const mdIt = MarkdownIt({
        html: true,
        linkify: true,
        typographer: true,
        breaks: true,
    });

    mdIt.disable("code");

    const defaultRender
        = mdIt.renderer.rules.link_open
            || mdIt.renderer.rules.em_open
            || mdIt.renderer.rules.em_close
            || function (tokens, idx, options, env, self) {
                return self.renderToken(tokens, idx, options);
            };

    mdIt.renderer.rules.link_open = function (tokens, idx, options, env, self) {
        const hrefIndex = tokens[idx].attrIndex("href");

        if (hrefIndex >= 0) {
            const href = tokens[idx].attrs![hrefIndex][1];

            if (!logicStore.isDiscordOpenWeb && (href.startsWith("https://discord.com") || href.startsWith("http://discord.com"))) {
                tokens[idx].attrs![hrefIndex][1] = href.replace(httpProtocolRegex, "discord");
            }
        }

        tokens[idx].attrSet("target", "_blank");

        return defaultRender(tokens, idx, options, env, self);
    };

    mdIt.renderer.rules.em_open = function (tokens, idx, options, env, self) {
        const token = tokens[idx];
        if (token.markup === "_") {
            token.tag = "u";
        }

        return defaultRender(tokens, idx, options, env, self);
    };

    mdIt.renderer.rules.em_close = function (tokens, idx, options, env, self) {
        const token = tokens[idx];
        if (token.markup === "_") {
            token.tag = "u";
        }

        return defaultRender(tokens, idx, options, env, self);
    };

    const manipulatedText = text.replace(newLineCharacterRegex, "<br>").replace(hammerTimeRegex, (match, timestamp, format) => {
        if (typeof timestamp !== "string" || typeof format !== "string")
            return timestamp;
        const date = new Date(Number.parseInt(timestamp) * 1000);
        let dateString;

        switch (format) {
            case "d":

                dateString = toUserDateString(date, {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                });
                break;
            case "D":
                dateString = toUserDateString(date, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                });
                break;
            case "t":
                dateString = toUserDateString(date, {
                    hour: "numeric",
                    minute: "2-digit",
                }, false, true);
                break;
            case "T":
                dateString = toUserDateString(date, {
                    hour: "numeric",
                    minute: "2-digit",
                    second: "2-digit",
                }, false, true);
                break;
            case "f":
                dateString = toUserDateString(date, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                }, false, true);
                break;
            case "F":
                dateString = toUserDateString(date, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                }, false, true);
                break;
                // This is not the correct format, as it would require reactivity to update the time every second/minute/hour
                // This is so the discord bot shows the reactive time and the portal the static time format we want
            case "R":
                dateString = toUserDateString(date, {
                    hour: "numeric",
                    minute: "2-digit",
                }, false, true);
                break;
            default:
                dateString = toUserDateString(date, {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                });
                break;
        }

        return `<span class="cursor-help underline decoration-dotted" title="${timestampToFullDateTimeZone(Number.parseInt(timestamp) * 1000)}">${dateString}</span>`;
    });

    const sanitizedText = DOMPurify.sanitize(manipulatedText);
    return mdIt.render(sanitizedText);
}
