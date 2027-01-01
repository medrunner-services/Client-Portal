# Error diagnostics

```mermaid
flowchart TD
    Failure["Operation fails"] --> Validation{"Local form validation?"}
    Validation -->|Yes| Plain["Translated string; no ID"]
    Validation -->|No| Normalize["errorPresentation(originalFailure, optionalTranslation)"]
    Normalize --> Server{"Valid server request ID?"}
    Server -->|Yes| Request["Request ID"]
    Server -->|No| Frontend["Frontend diagnostic ID; bounded local record"]
    Request --> Control["Labelled icon; full ID on hover/focus; click to copy"]
    Frontend --> Control
```

Use `ErrorPresentation` for inline, loading, modal, store, and alert error state.
Keep the original failure when choosing a custom translation; passing only `status`, a message, or a new error discards the request identity.

```ts
const error = ref<ErrorPresentation>("");
try {
    error.value = "";
    await operation();
}
catch (failure) {
    error.value = errorPresentation(failure, t("error_loadingData"));
}
```

Render with `GlobalErrorText` or a structured `GlobalAlert`; `icon=false` suppresses only the decorative error icon.
Keep pre-submission required/length/selection messages as ordinary strings and clear the entire error state on reset, success, or a new attempt.
Expected cancellations produce no diagnostic, and successful authentication recovery exposes no intermediate error.

Use `showRuntimeFailure` for background failures that have no inline surface.
OAuth fetch responses use `authResponseFailure` / `authTokenGrant` before SDK initialization, then carry only a diagnostic reference in route-specific history state to the login view.
Login consumes and removes that state; no global last-request ID or diagnostic query parameter is used.

The local path is installed before async initialization, with a DOM fallback if mounting fails.
Frontend UUIDs remain stable for an object occurrence across Vue proxies and custom-message mapping.
At most 100 sanitized session records contain ID, classification, portal/version, timestamp, error type, throw locations and bounded cause types; `frontendDiagnosticRecords()` and the `Frontend diagnostic` console entry expose them without storing payloads, credentials, or exception text.
Remote PostHog capture uses the same `frontend_diagnostic_id` only with configured ingestion, authentication and analytics consent; offline capture does not remove the local record. Free-form exception messages, response bodies and URL parameters are excluded.

The diagnostic button supports pointer, keyboard, and touch, announces copy success, and provides a selectable full-ID input when clipboard access fails.
Labels and feedback are localized in all supported locales.

## Verification and release

The portal pins `@medrunner/api-sdk@3.0.0-dev.1`. `ApiFailure` supplies `kind`,
`status`, `problemDetails` and request/trace identity. SDK contract errors and
cancellations use the same classification boundary. See [SDK integration](api-sdk.md).

Run the portal's normal test, type-check, and build scripts.
For isolated browser checks, serve `scripts/diagnostics-smoke.html` with Vite on port 5274 and run the infra repository's `scripts/error-diagnostics.e2e.mjs` against its loopback `ErrorDiagnosticsProbe`.
The fixture imports the real SDK, shared presentation, locales, and CSS without using an authenticated session or production backend.
The runner verifies full tooltip/copy equality, final retry identity, matching API log records, frontend record linkage, clipboard denial, bootstrap fallback, legacy compatibility, and ID-free local validation.

The initial coordinated rollout uses the `preview` channel with `-dev.N` versions and staging consumers.
Exact versions are calculated from current tags/commits and confirmed by semantic-release CI before downstream lockfiles are generated.

## Runtime ownership and PostHog

Both portals re-export the same `@medrunner/portal-shared-components/diagnostics`
implementation. Global errors and promise rejections require their first stack
frame to identify a same-origin portal JavaScript asset. A script error without a
stack can use its `filename`. Development also permits portal source modules and
Vite dependency modules. A portal frame farther down an extension's stack does
not make that error ours. Extension URLs, foreign scripts, bare strings and
unknown origins leave the popup unchanged and retain native console reporting.
Vue component errors and explicit portal catch boundaries remain owned by the
portal; a positively identified external top frame is also ignored by the Vue
handler. This is diagnostic attribution, not a security boundary: scripts can
forge stacks, and errors without provenance cannot safely be attributed.

The shared `telemetry` entry initializes PostHog only for an authenticated account
with saved analytics consent. Preferences load before the authenticated flag is
published. Consent changes and logout stop future capture and reset identity;
identity uses the internal account ID. The integration captures explicit
exceptions, with automatic exception capture, click/pageview capture, surveys and
session replay disabled. This keeps the ownership filter and existing consent
boundary authoritative. PostHog is the only browser telemetry integration.

Configure each portal's own public `VITE_POSTHOG_TOKEN` and
`VITE_POSTHOG_HOST=https://eu.i.posthog.com`. Aspire supplies the existing separate
portal tokens and the EU ingestion host. Pages maps `POSTHOG_TOKEN` and
`POSTHOG_INGESTION_HOST` GitHub environment variables to those Vite variables.
An absent setting disables remote reports; development logs a configuration
error without stopping the app. A browser/ad blocker may still block ingestion.
A same-origin ingestion proxy is an optional follow-up if blocked requests are
observed; do not disguise a failed deployment smoke check as successful delivery.

In PostHog Activity, filter `$exception` by `frontend_diagnostic_id` equal to the
copied popup ID. Reports include portal, build version, classification, error type,
original throw locations and a cause chain capped at three levels. A server
**Request ID** still belongs to the API's request logs, rather than a frontend
fallback event. Local records are browser-session memory only, capped at 100;
refreshing discards them. These IDs do not reconstruct older lost exceptions.

## Production source maps

The shared `sourcemaps` build helper configures PostHog's Vite/Rollup plugin when
all build-only settings are supplied: `POSTHOG_API_KEY` (a service account with
error-tracking write access), `POSTHOG_PROJECT_ID` (this portal's project), and
`POSTHOG_HOST=https://eu.posthog.com`. The upload is labelled with the portal and
the exact same build version used at runtime. Successful uploads remove maps from
the public build; upload failures fail the build. With no upload credentials,
the normal build works and produces no public maps. Never put the service-account
key in a `VITE_` variable, public environment map, tracked file or browser bundle.

The Pages caller opts in with `posthog-sourcemaps: true` and inherits the private
`POSTHOG_API_KEY` secret. Its pinned shared workflow exports that secret only in
the Build step, together with the selected environment's `POSTHOG_PROJECT_ID` and
`POSTHOG_HOST`. Missing or invalid upload settings fail before building, and a
failed upload blocks Pages deployment. Dependency installation and Wrangler do
not receive the upload key. Both uploaded maps and Pages output come from one
build invocation, with the same version. Local builds without upload credentials
remain supported. Never put the key in the public variable map.

The configured project ID is `42807` for this portal. Staging and production
use the portal's existing public ingestion token and EU hosts. Verify symbol sets
and a real deployed exception before claiming production symbolication works.
