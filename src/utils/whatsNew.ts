import catalog from "@/content/whats-new.json";

export type ChangeKind = "feature" | "change" | "fix" | "removal";

interface Evidence {
    version: string;
    asset: string;
}

export interface ChangeNote {
    id: string;
    title: string;
    summary: readonly string[];
    images: readonly (Evidence & { alt: string; width: number; height: number })[];
    diagrams: readonly (Evidence & { width: number; height: number })[];
}

export interface ReleaseSet {
    id: string;
    from: string;
    to: string;
    dates: Readonly<Record<string, string | undefined>>;
    introduction: string;
    groups: readonly { kind: ChangeKind; heading: string; changes: readonly ChangeNote[] }[];
}

export const whatsNew = catalog as { current: string; releases: readonly ReleaseSet[] };
export const whatsNewAsset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

const storageKey = "medrunner.client.whatsNew.dismissed";
const dismissedInMemory = new Set<string>();

export function hasDismissedWhatsNew(id: string): boolean {
    if (dismissedInMemory.has(id))
        return true;
    try {
        return window.sessionStorage.getItem(storageKey) === id;
    }
    catch {
        return false;
    }
}

export function dismissWhatsNew(id: string): void {
    dismissedInMemory.add(id);
    try {
        window.sessionStorage.setItem(storageKey, id);
    }
    catch {
        // The current portal instance can still remember the dismissal if storage is blocked.
    }
}
