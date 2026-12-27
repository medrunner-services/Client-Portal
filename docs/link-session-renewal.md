# Session renewal after RSI linking

Successful linking preserves the returned profile, then calls the existing
restartWebsocket lifecycle before navigating. That lifecycle invalidates and
awaits the active token provider before starting the connection; it does not
write token-expiry storage or exchange tokens itself. Concurrent reconnects share
one promise. Cookie and externally supplied provider modes keep their own renewal
behavior through the shared SDK cookieSession provider. HTTP, the typed emergency
session and browser presence use the same provider.

If renewal fails, the link form retains its successful-link state, explains the
failure and retries only renewal. Sign-out remains available for reauthentication.
Link rejection still uses the original linking errors.

Deploy the API owner-access correction first, then this Portal. No migration or
claims-authority cutover is required. Roll back the Portal independently; rolling
back the API restores the original owner-access failure for stale sessions.
