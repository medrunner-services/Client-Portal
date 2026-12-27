import { isSessionRejected } from "@/utils/functions/sessionFunctions";

export type InitializationOutcome = { kind: "ready" } | { kind: "signed-out"; error?: unknown }
    | { kind: "retryable-failure" | "fatal-failure"; error: unknown };

export function initializationFailure(error: unknown): InitializationOutcome {
    if (isSessionRejected(error))
        return { kind: "signed-out", error };
    const failure = error as { kind?: string; status?: number } | null;
    const retryable = failure?.kind === "transport" || failure?.status === 429 || (failure?.status !== undefined && failure.status >= 500);
    return { kind: retryable ? "retryable-failure" : "fatal-failure", error };
}

/** Explicit authentication keeps the original failure rather than reading global error state. */
export function requireReadySession(outcome: InitializationOutcome): void {
    if (outcome.kind !== "ready")
        throw outcome.error ?? new Error("Session unavailable");
}
