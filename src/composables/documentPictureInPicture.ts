/**
 * Always-on-top window for live page content, built on the Document Picture-in-Picture API.
 *
 * Why: clients alt-tab back into Star Citizen after filing an emergency and miss chat messages.
 * A Document PiP window floats above other windows (including borderless-fullscreen games) and,
 * unlike classic video PiP, holds real interactive DOM, so the client can read *and* reply.
 *
 * How: the composable only opens the window, mirrors the page's styles and theme into it, and
 * exposes a mount element. The caller moves its existing content there with
 * `<Teleport :to="container">`, so the same component instance (state, websocket listeners,
 * input) keeps running in the opener; nothing is duplicated or re-fetched.
 *
 * Support: Chromium 116+ desktop (Chrome, Edge, Opera, Brave). Firefox and Safari lack the API;
 * `isSupported` is false there and callers should hide their entry point.
 *
 * @see https://developer.chrome.com/docs/web-platform/document-picture-in-picture
 */
import { onBeforeUnmount, ref, shallowRef, watch } from "vue";

import { useLogicStore } from "@/stores/logicStore.ts";

/** Minimal typing; TypeScript's lib.dom does not ship the Document PiP API yet. */
interface DocumentPictureInPicture {
    requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
    readonly window: Window | null;
}

declare global {
    interface Window {
        documentPictureInPicture?: DocumentPictureInPicture;
    }
}

export interface PictureInPictureOptions {
    width?: number;
    height?: number;
}

/**
 * Copies every stylesheet of the opener into the PiP document so Tailwind classes render the same.
 * Same-origin sheets are inlined from their rules; cross-origin ones (no `cssRules` access) are
 * re-linked by URL instead.
 */
function copyStyleSheets(target: Document) {
    // The PiP document starts as about:blank, so relative URLs inside copied CSS need a base.
    const base = target.createElement("base");
    base.href = document.baseURI;
    target.head.append(base);

    for (const styleSheet of Array.from(document.styleSheets)) {
        try {
            const style = target.createElement("style");
            style.textContent = Array.from(styleSheet.cssRules).map(rule => rule.cssText).join("\n");
            target.head.append(style);
        }
        catch {
            if (!styleSheet.href)
                continue;
            const link = target.createElement("link");
            link.rel = "stylesheet";
            link.href = styleSheet.href;
            if (styleSheet.media.mediaText)
                link.media = styleSheet.media.mediaText;
            target.head.append(link);
        }
    }
}

export function useDocumentPictureInPicture(options: PictureInPictureOptions = {}) {
    const logicStore = useLogicStore();

    const isSupported = typeof window !== "undefined" && "documentPictureInPicture" in window;
    /** The PiP window while open, otherwise null. */
    const pipWindow = shallowRef<Window | null>(null);
    /** Element inside the PiP window to teleport content into; null while closed. */
    const container = shallowRef<HTMLElement | null>(null);
    const isOpening = ref(false);

    function reset() {
        pipWindow.value = null;
        container.value = null;
    }

    /** Opens the window. Must run from a user gesture (click), or the browser rejects it. */
    async function open() {
        if (!isSupported || pipWindow.value || isOpening.value)
            return;

        isOpening.value = true;
        try {
            const newWindow = await window.documentPictureInPicture!.requestWindow({
                width: options.width ?? 420,
                height: options.height ?? 640,
            });

            copyStyleSheets(newWindow.document);
            newWindow.document.title = document.title;
            newWindow.document.documentElement.classList.toggle("dark", logicStore.darkMode);
            newWindow.document.body.className = "m-0 dark:bg-gray-800 dark:text-white";

            const mount = newWindow.document.createElement("div");
            mount.className = "flex h-screen min-h-0 flex-col pt-2";
            newWindow.document.body.append(mount);

            // Fires both when the user closes the PiP window and when we call close().
            newWindow.addEventListener("pagehide", reset, { once: true });

            pipWindow.value = newWindow;
            container.value = mount;
        }
        finally {
            isOpening.value = false;
        }
    }

    function close() {
        pipWindow.value?.close();
        reset();
    }

    // Keep the PiP window's theme in step when the user switches dark mode in the main page.
    watch(() => logicStore.darkMode, (isDark) => {
        pipWindow.value?.document.documentElement.classList.toggle("dark", isDark);
    });

    // The PiP window's content lives in the calling component; without it the window is empty.
    onBeforeUnmount(close);

    return { isSupported, isOpening, pipWindow, container, open, close };
}
