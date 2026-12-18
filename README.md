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
