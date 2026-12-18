import { fileURLToPath, URL } from "node:url";

import VueI18nPlugin from "@intlify/unplugin-vue-i18n/vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { configDefaults, defineConfig } from "vitest/config";

import { resolveBuildVersion } from "./build/version.ts";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
    test: { exclude: [...configDefaults.exclude, "ref/**"] },
    server: {
        port: 5174,
    },
    plugins: [
        vue({ template: { compilerOptions: { isCustomElement: tag => tag.startsWith("discord-") } } }),
        VueI18nPlugin({
            include: "./src/locales/**",
        }),
        tailwindcss(),
    ],
    define: {
        __APP_VERSION__: JSON.stringify(resolveBuildVersion({
            cwd: fileURLToPath(new URL(".", import.meta.url)),
            production: mode === "production",
        })),
    },
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
}));
