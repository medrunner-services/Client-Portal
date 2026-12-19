# Browser session recovery

Local expiration metadata is a startup hint, not proof of an accepted session. Missing/expired metadata starts signed out. A 401 from an authenticated operation, or 400/404 specifically from Auth_ExchangeToken, clears local authenticated state without requiring server sign-out.

| Context | Presentation | Recovery |
| --- | --- | --- |
| Missing session on startup | Quiet sign-in | User signs in |
| Session expires during use | Existing yellow toast | Clear protected state, stop realtime/presence, return to sign-in |
| Explicit Discord/Citizen iD sign-in fails | Existing red login toast, original diagnostic reference | User retries deliberately |
| Temporary required startup dependency fails | Contextual error and Try again button | Retry initialization without deleting session metadata |
| Optional analytics, notification permission, history warning fails | Continue initialization | Background subsystem may recover later |
| Unrecoverable required contract/state fails | Initialization error with diagnostic | Investigate failure |

Unrelated 400/404 and staff access denial keep their original meaning. Session generations discard stale profile/HTTP completions and prevent old rejections from clearing a new session. Concurrent passive rejections coalesce; sign-in callbacks own their errors until establishment finishes. No mutation is automatically retried. All copy is managed through Crowdin.
