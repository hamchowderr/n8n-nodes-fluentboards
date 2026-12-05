# Changelog

## 0.1.2 (2026-12-05)

- Node and credential icons now use the official FluentBoards logo.

## 0.1.1 (2026-12-05)

- Releases publish through npm Trusted Publishing and staged publishing: each version waits for maintainer approval on npmjs.com. No code changes.

## 0.1.0 (2026-12-05)

- Releases publish from GitHub Actions on merge to main.
- Publish as a public npm package (`publishConfig.access`), which the first publish with provenance needs.
- Follow the API as documented, with no workarounds: Board > Update now takes a required Title instead of reading the current one, and Stage > Create returns FluentBoards' `updatedStages` list instead of guessing the new stage.
- Output option on every operation that returns records: Simplified (default), Raw, or Selected Fields (always with the ID). Replaces the Simplify toggle and now covers stages and labels too.
- Descriptions on every parameter, so AI agents can choose and fill them.
- FluentBoards node: Board, Stage, Task, Label and Comment resources.
- FluentBoards Trigger: registers a FluentBoards outgoing webhook for the chosen boards and events, with a per-registration secret header. Deliveries need FluentBoards Pro.
- FluentBoards API credential: application password, plain-permalink sites, method override.
