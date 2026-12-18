# API SDK integration

The portal pins the immutable `@medrunner/api-sdk@3.0.0-dev.4` release from
Medrunner-API commit `dc679e9318e46c470ce1b1fbc6c7f0a9fd6bfb20`.
Install with `pnpm install --frozen-lockfile`; the lockfile contains no legacy API client.

`src/utils/medrunnerClient.ts` composes one cookie session for generated HTTP
navigation, the typed emergency hub session and browser presence. OAuth responses
received before initialization go through `decodeTokenResponse`. Expiration instants
are converted to ISO strings only when writing the browser expiration store.

Use generated operations directly, such as `api.emergency.byEmergencyId(id).get()`.
Operations return decoded models and throw `ApiFailure`; there is no success/data
transport wrapper. `normalizePage` projects pagination into UI state while retaining
the decoded model instances. Error presentation retains the original failure and its
terminal request identity.

Cookie sign-out has an optional body, but Kiota's generated method requires a model
argument. The store builds the generated request, clears its content, and sends it
through the SDK adapter. This retains the backend's cookie protocol without a custom
URL or a copied endpoint contract. Local session cleanup also runs if sign-out fails.

`subscribeEmergency` supplies unhandled receiver methods as no-ops, registers the
decoded receiver with the SDK session, and returns its disposal operation. Components
dispose their own notification/state subscriptions. Reinitialization and sign-out
dispose the owned session; presence owns a dedicated SDK browser lifecycle.

HTTP models come from `HttpModels`; notifications use `DecodedHubContracts` and
`DecodedHubModels`. Timestamp fields are native `Date`, nullable values render empty,
and sorting uses epoch milliseconds. Timeline dates remain `DateOnly`; convert their
calendar text to local chart dates without interpreting it as a UTC instant. Optimistic
chat entries also use native dates. Never JSON-clone decoded models or enumerate a
backing-store model to discover counters; the user store projects known mission counts.

Run `pnpm run type-check`, `pnpm run test`, `pnpm run lint`, and `pnpm run build`.
SDK integration regressions cover concurrent cookie renewal, decoded notification
cleanup, pre-initialization auth decoding, Vue state/native dates, and rejected sign-out.
The timeline suite uses real `DateOnly` values and can be run with different `TZ` values.

Discord references use the generated `api.discord.entities.resolve.post({ references })` operation. The API owns metadata caching and record-agnostic lookup; the shared renderer receives results through the portal adapter. Deploy the RabbitMQ query responder and additive API before upgrading portal consumers. Rollback restores the prior portal revision and its lockfile; existing API operations remain compatible.
