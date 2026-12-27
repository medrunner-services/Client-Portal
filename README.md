# Medrunner Client Portal

This portal brings the medrunner experience to the web!

## Delivery and versioning

See [deployment setup and migration](docs/deployment.md) for Cloudflare Pages delivery, environment values, and semantic-release versioning. Production `release/stable` keeps npm; staging `main` uses pnpm.

## API integration

See [SDK integration](docs/api-sdk.md) for credentials, typed notifications, native dates and verification.

## Project Setup

```sh
pnpm install
pnpm run dev
```

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) to learn how to contribute to the project and the process for submitting pull requests to us.

## Planning Changes (OpenSpec)

Non-trivial changes are planned with [OpenSpec](https://github.com/Fission-AI/OpenSpec) before
implementation. Each change lives in `openspec/changes/<name>/` (proposal, spec deltas, design,
tasks) and is reviewed before any code is written; once shipped it is archived and its deltas are
merged into `openspec/specs/`.

- Claude Code: `/opsx:explore`, `/opsx:propose`, `/opsx:apply`, `/opsx:archive`
  (commands in `.claude/commands/opsx/`, skills in `.claude/skills/openspec-*`).
- Codex and other `AGENTS.md` tools: the `openspec-*` skills in `.agents/skills/`.
- CLI: `npm install -g @fission-ai/openspec`, then `openspec list` / `openspec validate`.
  Regenerate the agent files after a CLI upgrade with `openspec update`.

Small, obvious changes need no proposal.


## Live presence

The inner right navigation shows a people icon and the number of people in this portal. Hover or focus it for a table whose first column reads “X on this page” and “Y online”, with active users in green, idle in yellow and away in orange. A pulsing green dot means counts are live. Multiple tabs count once per person in a scope.

Profile settings include **Live presence**, enabled by default. Turning it off hides the counter and stops presence sharing. A saved disabled setting makes no presence hub connection on reload. Turning it back on resumes participation; resetting settings restores the enabled default. Presence availability is independent of the emergency websocket.

For local verification only, `presence-review.html` boots the real App/nav/settings with synthetic metadata against the API's `PresenceBrowserProbe` (replicas 5356/5357, Redis 16356). It is not a default production build entry. See the MRS-56 verification record in infra-aspire for the two-browser procedure and evidence.

## Discord reference presentation

Rich Discord references use the shared `@medrunner/portal-shared-components` package and the generated metadata SDK operation. `src/utils/discordReferences.ts` injects API lookup, translated labels, date preferences and the Discord web/app setting. Use the globally registered `DiscordContent` for Markdown and `DiscordReference` for explicit entity displays; do not add local mention parsers. Chat passes legacy bare-ID support and retains platform/RSI author identity. The old HTML `replaceAtMentions` branch remains a compatibility helper for existing internal callers/tests; active chat rendering uses the shared component, and notification text uses the shared plain-text projection without waiting for metadata.

The renderer is source-only: `ref/portal-shared-components` pins the public `medrunner-services/portal-shared-components` Git repository, and pnpm resolves its direct source exports using `workspace:*`. Initialize it with `git submodule update --init --recursive` before `pnpm install --frozen-lockfile`. The prepare checkout initializes nested submodules recursively; `pnpm:devPreinstall` also initializes them before dependency resolution in the reusable Pages build. The API SDK continues to follow its existing release process.

### Conversation controls

Chat uses the shared Discord typography in both themes, fixed account avatars and
RSI handles. Portal composition (including pasted/copypasta text) reports transient
typing independently of Live presence. The indicator sits below the composer and
expires automatically; client payloads contain generic responder activity only.
Immediate-send quick messages do not start a composition lease.

Staff participating as LEAD or joined dispatch can pin instructions; clients and
crew can read them. Sticky previews stay capped at one quarter of the chat area.
Replies refer to the current source text inside the portals only, with deleted
source placeholders. Source jumps open a separate bounded history window; Jump to
latest returns to live chat. Read positions are browser-local, scoped by account
and mission, and never sent as read receipts. Transcripts omit transient notices,
typing and mutation controls, while preserving authorized system events.
