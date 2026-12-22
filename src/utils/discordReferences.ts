import type { App } from "vue";
import { createHttpClient, resolveDiscordGuild } from "@medrunner/api-sdk";
import { createMetadataClient, DiscordReferences, plainText } from "@medrunner/portal-shared-components";
import { i18n } from "@/i18n";
import { useLogicStore } from "@/stores/logicStore";
import { parseMarkdown } from "@/utils/functions/stringFunctions";
import { api } from "@/utils/medrunnerClient";

const resolveMetadata: Parameters<typeof createMetadataClient>[0] = async (references) => {
    const response = await api.discord.entities.resolve.post({ references: references.map(reference => ({ ...reference, guildId: reference.guildId ?? null })) });
    return (response?.results ?? []).filter((item): item is typeof item & { reference: NonNullable<typeof item.reference> & { kind: string; id: string }; status: string } => Boolean(item.reference?.kind && item.reference.id && item.status));
};

export let discordGuildId: string | undefined;
export let discordMetadata = createMetadataClient(resolveMetadata);

export function discordNotification(text: string | null | undefined, substitutions: Record<string, string>): string {
    return plainText(text, discordMetadata.peek, substitutions);
}

export async function installDiscordReferences(app: App): Promise<void> {
    const client = createHttpClient({ baseUrl: import.meta.env.VITE_API_URL }).client;
    discordGuildId = await resolveDiscordGuild(() => client.discord.guildContext.get());
    discordMetadata = createMetadataClient(resolveMetadata, discordGuildId);
    app.use(DiscordReferences, {
        client: discordMetadata,
        locale: () => i18n.global.locale.value,
        guildId: discordGuildId,
        link: url => useLogicStore().isDiscordOpenWeb ? url : url.replace(/^https?:\/\/(?=discord\.com\/)/, "discord://"),
        light: () => !useLogicStore().darkMode,
        labels: { loading: () => i18n.global.t("discord_loading"), unavailable: () => i18n.global.t("discord_unavailable") },
        timestamp: (seconds, format) => {
            const parsed = new DOMParser().parseFromString(parseMarkdown(`<t:${seconds}:${format}>`), "text/html");
            return { label: parsed.body.textContent ?? "", title: parsed.querySelector("[title]")?.getAttribute("title") ?? "" };
        },
    });
}
