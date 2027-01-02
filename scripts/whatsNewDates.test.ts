// @vitest-environment jsdom
import type { WhatsNewCatalog } from "@medrunner/portal-shared-components/whats-new";
import WhatsNew from "@medrunner/portal-shared-components/whats-new";
import { expect, it, onTestFinished } from "vitest";
import { createApp, nextTick } from "vue";
import catalog from "@/content/whats-new.json";

it("uses build metadata in the active header and retains archived dates and evidence", async () => {
    const source = JSON.stringify(catalog);
    const root = document.createElement("div");
    document.body.append(root);
    const labels = {
        title: "What's new",
        readMore: "Read more",
        close: "Close",
        dismiss: "Dismiss",
        back: "Back",
        previous: "Older",
        next: "Newer",
        categories: {},
    };
    const app = createApp(WhatsNew, {
        catalog: catalog as WhatsNewCatalog,
        storageKey: "test:release-dates",
        labels,
        locale: "en-US",
        buildVersion: "2.14.0-dev.1",
        buildDate: "2027-01-03",
        assetUrl: path => path,
    });
    app.mount(root);
    onTestFinished(() => {
        app.unmount();
        root.remove();
    });
    const versions = () => [...root.querySelectorAll(".mr-wn-release-version")].map(element => ({
        version: element.querySelector(".mr-wn-version")?.textContent,
        date: element.querySelector("time")?.getAttribute("datetime"),
    }));
    expect(versions()).toEqual([
        { version: "v2.13.0", date: "2026-12-27" },
        { version: "v2.14.0-dev.1", date: "2027-01-03" },
    ]);
    root.querySelector<HTMLButtonElement>(".mr-wn-older")!.click();
    await nextTick();
    expect(versions()).toEqual([
        { version: "v2.12.0", date: "2026-12-17" },
        { version: "v2.13.0", date: "2026-12-27" },
    ]);
    const dialog = root.querySelector<HTMLDialogElement>("dialog")!;
    dialog.showModal = () => {
        dialog.open = true;
    };
    root.querySelector<HTMLButtonElement>(".mr-wn-section-header button")!.click();
    await nextTick();
    expect(dialog.querySelector(".mr-wn-release-version:last-child time")?.getAttribute("datetime")).toBe("2027-01-03");
    dialog.querySelector<HTMLButtonElement>("[data-change=\"chat-paragraph-spacing\"]")!.click();
    await nextTick();
    expect([...dialog.querySelectorAll(".mr-wn-evidence-label .mr-wn-version")].map(element => element.textContent))
        .toEqual(["v2.13.0-dev.21", "v2.13.0"]);
    expect(JSON.stringify(catalog)).toBe(source);
});
