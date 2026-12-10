---
paths: ["package.json", "CHANGELOG.md", ".github/workflows/**", "README.md"]
---
# Release and publish

npm provenance through GitHub Actions is required for n8n verification (since 2026-05-01).

- Never run `npm publish`, `npm version` or `n8n-node release --publish` locally. A local publish has no provenance, and `prepublishOnly` blocks it anyway.
- Flow (2026-12-05, Chowderr runs no commands): a release is a PR that sets the new `version` in package.json and moves the CHANGELOG.md "Unreleased" heading to that version. When Chowderr approves and it merges, `.github/workflows/publish.yml` sees the version is not on npm, builds, lints, tests and publishes with provenance, then pushes the git tag. Pushes to main that keep a published version do nothing. Nobody pushes to main directly.
- npm auth is Trusted Publishing (stage-only, Chowderr's choice 2026-12-05): `publish.yml` runs `npm stage publish`, and each version goes live when Chowderr approves it with 2FA on npmjs.com (account settings, Staged Packages); Claude can open that page for him in Chrome. 0.1.0 was the one token publish.
- `publish.yml` keeps `permissions: { id-token: write, contents: read }` and runs `npm test` before publishing. `ci.yml` runs lint, build and test.
- Package: `n8n-nodes-fluentboards` on npm in the `otaku-solutions` org (maintainer account `chowderr`). npm auth uses Trusted Publishing for GitHub repo `otaku-solutions/n8n-nodes-fluentboards`, workflow `publish.yml`. Confirm how npm authorises the first publish of a new package before the first release.
- Release in batches, not one per fix. CHANGELOG.md is edited in the release PR only.
- Before the n8n Creator Portal submission (https://creators.n8n.io/nodes): the repo is public and its URL matches npm `repository`; npm author matches; MIT; README covers operations, credential setup, minimum n8n version and examples; English only; no runtime dependencies; lint and `scan-community-package` are clean.
