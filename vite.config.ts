import { fileURLToPath, URL } from "node:url";
import VueI18nPlugin from "@intlify/unplugin-vue-i18n/vite";

import { portalSourcemaps } from "@medrunner/portal-shared-components/sourcemaps";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { configDefaults, defineConfig } from "vitest/config";

import { resolveBuildVersion } from "./build/version.ts";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
    const version = resolveBuildVersion({
        cwd: fileURLToPath(new URL(".", import.meta.url)),
        production: mode === "production",
    });
    return {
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
            ...portalSourcemaps("client-portal", version),
        ],
        define: {
            __APP_VERSION__: JSON.stringify(version),
            __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
        },
        resolve: {
            alias: {
                "@": fileURLToPath(new URL("./src", import.meta.url)),
            },
        },
    };
});
