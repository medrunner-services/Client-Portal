import type { App } from "vue";
import { createMetadataClient, DiscordReferences, plainText } from "@medrunner/portal-shared-components";
import { i18n } from "@/i18n";
import { useLogicStore } from "@/stores/logicStore";
import { parseMarkdown } from "@/utils/functions/stringFunctions";
import { api } from "@/utils/medrunnerClient";

export const discordMetadata = createMetadataClient(async (references) => {
    const response = await api.discord.entities.resolve.post({ references: references.map(reference => ({ ...reference, guildId: reference.guildId ?? null })) });
    return (response?.results ?? []).filter((item): item is typeof item & { reference: NonNullable<typeof item.reference> & { kind: string; id: string }; status: string } => Boolean(item.reference?.kind && item.reference.id && item.status));
}, import.meta.env.VITE_DISCORD_SERVER_ID);

export function discordNotification(text: string | null | undefined, substitutions: Record<string, string>): string {
    return plainText(text, discordMetadata.peek, substitutions);
}

export function installDiscordReferences(app: App): void {
    app.use(DiscordReferences, {
        client: discordMetadata,
        locale: () => i18n.global.locale.value,
        guildId: import.meta.env.VITE_DISCORD_SERVER_ID,
        link: url => useLogicStore().isDiscordOpenWeb ? url : url.replace(/^https?:\/\/(?=discord\.com\/)/, "discord://"),
        light: () => !useLogicStore().darkMode,
        labels: { loading: () => i18n.global.t("discord_loading"), unavailable: () => i18n.global.t("discord_unavailable") },
        timestamp: (seconds, format) => {
            const parsed = new DOMParser().parseFromString(parseMarkdown(`<t:${seconds}:${format}>`), "text/html");
            return { label: parsed.body.textContent ?? "", title: parsed.querySelector("[title]")?.getAttribute("title") ?? "" };
        },
    });
}
