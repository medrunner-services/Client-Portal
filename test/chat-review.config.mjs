import process from "node:process";
import { fileURLToPath } from "node:url";
import portalConfig from "../vite.config.ts";

const config = portalConfig({ mode: "development", command: "serve" });
export default {
    ...config,
    server: { ...config.server, host: "127.0.0.1", port: Number(process.env.CHAT_REVIEW_PORT), strictPort: true },
    resolve: { ...config.resolve, alias: [
        { find: /^@\/utils\/medrunnerClient(?:\.ts)?$/, replacement: fileURLToPath(new URL("./chat-review-client.ts", import.meta.url)) },
        ...Object.entries(config.resolve.alias).map(([find, replacement]) => ({ find, replacement })),
    ] },
};
