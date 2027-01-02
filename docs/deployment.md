# Manual portal deployment

```mermaid
flowchart LR
    Push[Push or PR] --> CI[Validation and semantic releases]
    Dispatch[Manual dispatch or infra coordinator] --> Source[Resolve source commit]
    Source --> Build[Build with selected target configuration]
    Build --> Pages[Existing Pages workflow]
    Pages --> Report[Deployment report and non-blocking API notification]
```

The `deploy-pages.yml` workflow deploys this portal explicitly.
Pushes to `main` or `release/stable` keep their CI and release behavior without publishing the portal automatically.
The infra-aspire coordinator is the normal entry point; direct manual dispatch remains available for recovery.

| Input / target | Behavior |
| --- | --- |
| `environment=staging` | `deploy-cf-staging`, `build:staging`, Pages branch `main` |
| `environment=production` | `deploy-cf-production`, `build`, Pages branch `release/stable` |
| `source_ref` | Branch, tag, or SHA; blank uses the target's default branch shown above |
| `version` | Optional explicit semantic version; a semantic source tag is recognized automatically |
| `requested_ref`, `coordination_id` | Optional metadata supplied by the coordinator alongside its resolved SHA |

Source and target are independent: an RC source can deploy to production, or stable code to staging.
The source is resolved once before the shared Pages workflow builds the exact commit.
Keep existing Pages, notification, and public build settings in this repository's GitHub Environments; the coordinator does not receive their secrets.

The `portal-deployment` artifact records the actual SHA, build version, target, outcome, and available URLs for 14 days.
Deployments serialize by target without cancelling an active upload, and validation cannot cancel them.
Notification failures remain non-blocking after a successful upload.

```powershell
# Live direct recovery example; run only when a deployment is intended.
gh workflow run deploy-pages.yml --repo medrunner-services/Client-Portal --ref main -f environment=staging -f "source_ref=<commit-sha>"
```

During cutover, allow the manual workflow's `main` ref in both existing environments and disable automatic production and staging/preview deployments in the existing Pages project's Git branch controls if enabled.
Wrangler uploads remain enabled.
For local verification, run actionlint; the infra-aspire delivery fixture also executes this workflow's preparation/report scripts without network access or credentials.

The delivery wrapper selects npm or pnpm from the source lockfile, preserving the existing npm production baseline and pnpm development setup.
It validates the existing Pages project name before building; incompatible historical source configuration fails before upload.

## GitHub configuration

Build versions include SemVer metadata identifying the source, such as `2.9.3+2.g28d7e96` or `2.10.0-dev.1+0.ged32d63`. CI exports the final `APP_VERSION` and uses the same value for the UI, PostHog diagnostics, and deployment notification. Local Vite builds resolve the nearest release tag and commit, exclude prereleases in production mode, and append `.dirty` for tracked uncommitted changes. Without Git, local builds fall back to package.json. No manifest or lockfile is changed by local version resolution.

Create `deploy-cf-production`, `deploy-cf-staging`, and `release` in this repository. Use **unsuffixed names**, with differing values stored in the corresponding deployment environment. Identical values may be repository/organization variables. Environments do not inherit from each other.

| Variable | Value |
| --- | --- |
| `API_URL` | Target HTTPS API base URL. |
| `CALLBACK_URL` | Target portal origin without the auth path: `https://portal.medrunner.space` or `https://portal.medrunner.dev`. |
| `DISCORD_CLIENT_ID` | Public Discord OAuth application ID. |
| `DISCORD_SERVER_ID` | Discord server ID. |
| `POSTHOG_TOKEN` | Public browser ingestion key for this portal's existing PostHog project; never an administration token. |
| `POSTHOG_INGESTION_HOST` | `https://eu.i.posthog.com` for the MEDRUNNER EU projects. |
| `POSTHOG_PROJECT_ID` | Numeric PostHog project ID used for this portal's source-map upload. |
| `POSTHOG_HOST` | `https://eu.posthog.com`, the source-map API host. |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID; a shared repository variable is sufficient. |

| Environment secret | Purpose |
| --- | --- |
| `POSTHOG_API_KEY` | Private service-account key with error-tracking write permission; exported only for the source-map build. Never a browser variable. |
| `CLOUDFLARE_API_TOKEN` | Account-scoped Cloudflare Pages Edit token. The existing repository secret can be shared; environment secrets may override it. |
| `AUTOMATION_DEPLOY` | Optional target API notification credential, configured in each deployment environment. During migration, the caller falls back to the matching existing `AUTOMATION_DEPLOY_PROD` or `AUTOMATION_DEPLOY_DEV` repository secret. |

Build variables resolve inside the selected deployment runner. All frontend `VITE_*` values become public; OAuth client secrets and private credentials must never be frontend inputs. The deployment call uses `secrets: inherit` so repository and environment credentials reach the reusable workflow; an environment secret overrides a repository secret with the same name. GitHub requires the caller to pass credentials even when the called workflow selects an environment. The `release` environment needs no manually configured GitHub token. Check available environment features in the repository settings.

Client uses public npm packages and disables private registry authentication.

The API notification runs after a successful upload, using client ID `1` and the actual build version. Missing notification credentials skip it; failures are best-effort. The existing endpoint uses query authentication, so no credential-bearing URL or response body is logged.

## Cloudflare setup

Use one environment-neutral Pages project for this portal: `medrunner-portal-client`. Its production branch is `release/stable`; `main` is the fixed staging deployment alias. Cloudflare calls staging a preview deployment, but this pipeline only uses the two delivery branches. The project name identifies the application; deployment branches identify its environments.

Changing `wrangler.json` does not rename an existing Cloudflare project. Cloudflare does not support changing an existing `pages.dev` hostname in place. When migrating from `client-portal-prod` or `medrunner-client-portal-dev`, create the neutrally named project, verify each environment's deployment, then move its custom domain and DNS. Keep the old projects available until the cutover is complete.

1. **Create or reuse `medrunner-portal-client`.** For a new project, choose Direct Upload rather than Git integration. From an authenticated CLI:
   ```sh
   npx wrangler@4.148.0 pages project create medrunner-portal-client
   ```
   Select `release/stable` as production branch when prompted. The project name must match `wrangler.json`. Confirm the actual `pages.dev` hostname if Cloudflare adds a suffix.
2. **Set the production branch to `release/stable`.** Existing Git-connected projects expose branch controls in the dashboard. For an existing Direct Upload project, Cloudflare requires a one-time API update. With the account ID/token in local environment variables:
   ```powershell
   Invoke-RestMethod -Method Patch `
     -Uri "https://api.cloudflare.com/client/v4/accounts/$env:CLOUDFLARE_ACCOUNT_ID/pages/projects/medrunner-portal-client" `
     -Headers @{ Authorization = "Bearer $env:CLOUDFLARE_API_TOKEN" } `
     -ContentType "application/json" -Body '{"production_branch":"release/stable"}' |
     Select-Object success
   ```
3. **Disable Cloudflare's automatic Git builds** for an existing Git-connected project: in Build / Branch control, turn off automatic production deployments and set automatic preview branches to None. Wrangler uploads continue working. A new Direct Upload project needs no Cloudflare build command, package installation, or build variables.
4. **Create the deployment token:** Account → Cloudflare Pages → Edit, limited to the intended account. Put it in GitHub as `CLOUDFLARE_API_TOKEN`; put the account ID in the `CLOUDFLARE_ACCOUNT_ID` variable.
5. **Preserve production before changing `main`.** Create `release/stable` from the audited previous production `main`, land the npm-compatible deployment backport there, and verify its upload at the Pages hostname before moving the production domain. Then merge the development history into `main` with reviewed conflict resolutions. Keep `main`'s pnpm setup and tests, and remove the superseded production-on-main workflow.
6. **Configure custom domains in the Pages project's Custom domains tab**, then configure proxied DNS:
   | Domain | CNAME target |
   | --- | --- |
   | `portal.medrunner.space` | `medrunner-portal-client.pages.dev` |
   | `portal.medrunner.dev` | `main.medrunner-portal-client.pages.dev` |
   Attach each domain only after verifying its corresponding upload. Add each domain in Pages before changing DNS. For staging, change the created CNAME to the branch alias after domain activation. Branch custom domains require Cloudflare-proxied DNS. If a domain is currently attached to an old project, remove that association when ready for its cutover and add it to the new project.
7. **Configure login for the fixed domains.** Register the `/auth` and `/auth/register` redirect paths under the configured `CALLBACK_URL`, and allow the corresponding origin in the target API's CORS policy. No per-PR registrations are needed.
8. **Verify staging** after manually deploying the selected source, checking its build version and assets at `https://main.medrunner-portal-client.pages.dev`. OAuth returns to the configured `CALLBACK_URL`, so verify login at `https://portal.medrunner.dev` after its domain cutover. Verify production login at `https://portal.medrunner.space` after its cutover. Routine production releases later merge approved changes from `main` into `release/stable`; production hotfixes branch from `release/stable` and are reconciled back into `main`. Verify each custom domain and login before retiring the old projects.

Official instructions: [Direct Upload and production branch setup](https://developers.cloudflare.com/pages/get-started/direct-upload/), [GHA token setup](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/), [disable automatic Git builds](https://developers.cloudflare.com/pages/configuration/git-integration/#disable-automatic-deployments), [branch custom domains](https://developers.cloudflare.com/pages/how-to/custom-branch-aliases/), and [hostname limitations](https://developers.cloudflare.com/pages/platform/known-issues/).

## Rollout and local checks

The shared workflows are available at `medrunner-services/ci@v1`. Establish both delivery branches and required PR checks, configure GitHub values and Cloudflare as above, and land this repository's manual delivery workflow and automatic-deployment removal through PRs.

Audit the release baseline before enabling semantic-release. If previous releases lack tags, tag the last genuine released version at its audited released commit. package.json alone does not establish semantic-release history; without a baseline, semantic-release starts from its initial version. The migration baseline is `v2.9.3` at the audited production commit `39baad7`, verified against the original live Pages deployment. Routine releases are published by the workflow.

Move old `*_PROD`/`*_DEV` public variables to the two deployment environments without suffixes. Move the account ID and browser PostHog key from secrets to variables. Use the credential source or rotate secrets; existing secret values cannot be read back. Remove old configuration only after checking remaining consumers.

Production (`release/stable`):

```sh
npm ci
npm run check
npm run build
npm run build:staging
```

Staging (`main`):

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm build:staging
```

Local checks do not release or deploy. Validate the workflow with actionlint.

The automatic deployment removal must land on both `main` and `release/stable`, because push workflows execute from the pushed branch.
The stable backport removes only delivery jobs and updates this guide; it preserves the npm production application and validation settings.


### What's new build metadata

Vite captures `__APP_BUILD_DATE__` once per build as a UTC `YYYY-MM-DD` value. Profile passes
it with `__APP_VERSION__` to the shared What's new component. An active `to: "current"`
header displays the actual build version/date; its reviewed source is kept separately for
evidence. Archived versions and publication dates, baseline dates, and evidence badges stay
fixed. A rebuild date is not a recorded publication date.
