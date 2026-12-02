---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# Vendor docs are the source of truth

- Before adding or changing an operation, look up that exact endpoint in `docs/research/fluentboards-api.md` and the FluentBoards API reference (https://developers.fluentboards.com/rest-api). Method, path, required and optional fields, enum values, pagination and documented errors come from there, not from memory.
- n8n parameter `name`s are camelCase, but request body and query keys use FluentBoards' exact field names. Enum option values are FluentBoards' exact strings. Defaults match FluentBoards' defaults.
- Never infer an endpoint or field from another product, an SDK's naming, or another community node. If the docs are ambiguous, check the live API on the test account, then write the verified behaviour into `docs/research/` and the "Verified quirks" list in `.claude/rules/fluentboards-api.md`, with the date.
- No vendor SDK and no runtime `dependencies`. Use declarative routing or `this.helpers.httpRequestWithAuthentication`.
- UI copy uses FluentBoards' UI terms, not its API terms.
