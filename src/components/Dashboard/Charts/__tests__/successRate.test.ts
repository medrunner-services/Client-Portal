import { expect, it, vi } from "vitest";
import { createRenderer, createSSRApp, nextTick, reactive, ssrContextKey } from "vue";
import { renderToString } from "vue/server-renderer";

import Chart from "../ChartEmergencySuccessRate.vue";

interface TestNode { text: string; children: TestNode[]; parent?: TestNode }
const node = (text = ""): TestNode => ({ text, children: [] });
const renderer = createRenderer<TestNode, TestNode>({
    createElement: () => node(),
    createText: node,
    createComment: () => node(),
    setText: (target, text) => { target.text = text; },
    setElementText: (target, text) => {
        target.text = text;
        target.children = [];
    },
    insert: (child, parent, anchor) => {
        child.parent = parent;
        const index = anchor ? parent.children.indexOf(anchor) : -1;
        if (index < 0)
            parent.children.push(child);
        else parent.children.splice(index, 0, child);
    },
    remove: (child) => { child.parent?.children.splice(child.parent.children.indexOf(child), 1); },
    parentNode: child => child.parent ?? null,
    nextSibling: () => null,
    patchProp: () => {},
});
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const store = reactive({ user: { clientStats: { missions: { success: 0, failed: 0, aborted: 2, refused: 3, canceled: 4, serverError: 5 } } } });
vi.mock("@/stores/userStore", () => ({ useUserStore: () => ({ get missionCounts() {
    return store.user.clientStats.missions;
} }) }));

it("excludes other outcomes and updates mounted no-data, zero and mixed rates", async () => {
    const root = node();
    // SSR compilation supplies no client render function. Mount the real setup
    // once to inspect its reactive result, and verify template output separately.
    const app = renderer.createApp({ ...Chart, render: () => null });
    app.provide(ssrContextKey, { modules: new Set() });
    const instance = app.mount(root) as unknown as { $: { setupState: { successRate: number | null } } };
    const rate = () => instance.$.setupState.successRate;
    expect(rate()).toBeNull();
    const stats = store.user.clientStats.missions;
    stats.failed = 1;
    await nextTick();
    expect(rate()).toBe(0);
    expect(await renderToString(createSSRApp(Chart))).toContain("0%");
    stats.success = 1;
    await nextTick();
    expect(rate()).toBe(50);
    stats.failed = 0;
    await nextTick();
    expect(rate()).toBe(100);
    stats.success = 0;
    await nextTick();
    expect(rate()).toBeNull();
    expect(await renderToString(createSSRApp(Chart))).toContain("home_noData");
    app.unmount();
});
