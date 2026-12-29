import { createServer, mergeConfig } from "vite";
import configuration from "../../vite.config.ts";

const server = await createServer(mergeConfig(configuration({ mode: "development", command: "serve" }), {
    root: new URL("../..", import.meta.url).pathname,
    configFile: false,
    envDir: false,
    server: { host: "127.0.0.1", port: 5196, strictPort: true },
}));
await server.listen();
console.log("Client shared review: http://127.0.0.1:5196/scripts/discord-sync-review/");
