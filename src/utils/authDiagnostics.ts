import { decodeTokenResponse, normalizeFailure } from "@medrunner/api-sdk";
import { presentFailure } from "@/utils/errorDiagnostics";

/** OAuth receives a response before the shared session is initialized. */
export async function authResponseFailure(response: Response) {
    let body: unknown;
    try {
        body = await response.json();
    }
    catch { /* Preserve status and headers for empty or non-JSON failures. */ }
    return normalizeFailure(undefined, { operationId: "Auth_Auth", status: response.status, headers: response.headers, body });
}
export async function authTokenGrant(response: Response, operation: "Auth_Auth" | "Auth_Register" = "Auth_Auth") {
    return decodeTokenResponse(response, operation);
}

/** Route-scoped state avoids a global last-request ID and never puts diagnostics in the OAuth URL. */
export function authDiagnosticState(error: unknown) {
    const presentation = presentFailure(error, "");
    const diagnostic = typeof presentation === "string" ? undefined : presentation.diagnostic;
    return { loginDiagnostic: diagnostic ? { kind: diagnostic.kind, id: diagnostic.id } : null };
}
