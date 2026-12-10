@AGENTS.md

# n8n-nodes-fluentboards — project rules

## What this is

- n8n community node for FluentBoards, the WordPress project management plugin (boards, stages, tasks). Package `n8n-nodes-fluentboards`, repo `otaku-solutions/n8n-nodes-fluentboards`, MIT.
- Target: verified community node, installable on n8n Cloud.
- Shape: one action node (`nodes/Fluentboards`, declarative with programmatic hooks), one trigger node (`nodes/FluentboardsTrigger`, registers a FluentBoards outgoing webhook through the API; delivery needs FluentBoards Pro), one credential (`credentials/FluentboardsApi.credentials.ts`).
- Built from the `otaku-solutions/n8n-nodes-fluentcrm` template: `shared/` (connection, transport, errors, routing) is copied from there, not imported. Keep the two in step when one of them gets a fix.

## Read first

- `AGENTS.md` and `.agents/*.md`: n8n's own guidance on nodes, credentials, properties and versioning. Not repeated here; do not edit them.
- `.claude/rules/*.md`: FluentBoards API facts, vendor docs first, node UX, credentials and secrets, the build/lint/test gate, release and publish, branching.
- `docs/research/fluentboards-api.md`: the build contract (connection, API shape, trigger design, gotchas, resource → operation map, open items). `docs/research/fluentboards-operations.json` lists all 267 documented endpoints with their Pro flag.
- `docs/n8n-node-checklist.md`: every n8n requirement with its status in this repo.

## Commands

`npm run dev` | `build` | `lint` | `lint:fix` | `test` | `release` (rules for each are in `.claude/rules/`).

## Work tracking

Beads (`bd`, prefix `fluentboards`, DoltHub remote `chowderr/fluentboards`). Start with `bd list --status in_progress`, then `bd ready`. Milestones: Foundation → MVP → Pro → Release.
