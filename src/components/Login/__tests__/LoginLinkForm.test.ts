import { ApiFailure } from "@medrunner/api-sdk";
import { beforeEach, expect, it, vi } from "vitest";
import { createSSRApp, defineComponent } from "vue";
import { renderToString } from "vue/server-renderer";
import LoginLinkForm from "../LoginLinkForm.vue";

const mocks = vi.hoisted(() => ({
    present: vi.fn((_error: unknown, text = "error") => text),
    link: vi.fn(),
    renew: vi.fn(),
    push: vi.fn(),
    store: { user: { id: "client", rsiHandle: null } as Record<string, unknown> },
}));
vi.mock("@/stores/userStore", () => ({ useUserStore: () => ({ ...mocks.store, linkUser: mocks.link }) }));
vi.mock("@/utils/functions/handleWebsocket.ts", () => ({ restartWebsocket: mocks.renew }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/utils/functions/stringFunctions.ts", () => ({ errorPresentation: mocks.present }));

async function mountForm() {
    let submit!: () => Promise<void>;
    const wrapper = defineComponent({
        setup() {
            const component = LoginLinkForm as unknown as {
                setup: (props: object, context: object) => { submittingLinkForm: () => Promise<void> };
            };
            submit = component.setup({}, { expose() {} }).submittingLinkForm;
            return () => null;
        },
    });
    await renderToString(createSSRApp(wrapper));
    return submit;
}

beforeEach(() => {
    vi.resetAllMocks();
});

it("links then renews before navigation", async () => {
    const order: string[] = [];
    mocks.link.mockImplementation(async () => {
        order.push("link");
        return { id: "client", rsiHandle: "Linked" };
    });
    mocks.renew.mockImplementation(async () => {
        order.push("renew");
    });
    mocks.push.mockImplementation(async () => {
        order.push("navigate");
    });
    await (await mountForm())();
    expect(order).toEqual(["link", "renew", "navigate"]);
});

it("retries session renewal without repeating a successful link", async () => {
    mocks.link.mockResolvedValue({ id: "client", rsiHandle: "Linked" });
    mocks.renew.mockRejectedValueOnce(new ApiFailure("http", "Auth_Link", { status: 403 }));
    const submit = await mountForm();
    await submit();
    expect(mocks.push).not.toHaveBeenCalled();
    await submit();
    expect(mocks.link).toHaveBeenCalledOnce();
    expect(mocks.renew).toHaveBeenCalledTimes(2);
    expect(mocks.push).toHaveBeenCalledOnce();
});

it("does not renew or navigate after a linking rejection", async () => {
    mocks.link.mockRejectedValue(new ApiFailure("http", "Auth_Link", { status: 403 }));
    await (await mountForm())();
    expect(mocks.renew).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
});

it.each([
    [403, "error_noIdRsiBio"],
    [404, "error_unknownRsiAccount"],
    [409, "error_rsiNewAccountLinked"],
    [503, "error_externalAuthServiceDown"],
])("preserves SDK failure identity and linking guidance for %s", async (status, message) => {
    const failure = new ApiFailure("http", "Auth_Link", { status, headers: new Headers({ "X-Request-ID": "link-attempt" }) });
    mocks.link.mockRejectedValue(failure);
    await (await mountForm())();
    expect(mocks.present).toHaveBeenCalledWith(failure, message);
});
