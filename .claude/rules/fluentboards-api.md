---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# FluentBoards API facts

The facts every request has to respect. Full detail and sources: `docs/research/fluentboards-api.md`. Add each newly verified quirk to the list below, with the date and how it was verified.

- Docs: https://developers.fluentboards.com/rest-api (source repo `WPManageNinja/fluent-boards-dev-doc`). Not yet checked against the plugin source or a live site.
- Auth: WordPress application password over HTTP Basic, against `{site}/wp-json/fluent-boards/v2`. The username is the WP login, not the email. Plain-permalink sites need `?rest_route=`. Credential test: `GET /projects?per_page=1` (any logged-in user can call it; a user on no boards gets an empty list).
- Permissions follow FluentBoards roles: WordPress admins and FluentBoards admins reach everything; board managers, members and viewers only their boards. Viewers are read-only.
- Boards are `/projects` in the API. Use "Board" in the UI.
- Pagination: `page` + `per_page` in the query string, paginator inside a per-endpoint key (`boards` on `GET /projects`). Many lists are not paginated at all (`GET /projects/{id}/tasks/filtered`, labels).
- Bodies nest under a key on some routes (`board[title]`, `task[title]`) and are flat on others (`title` on board update). Check each route.
- Task updates take one `property` + `value` per request. `assignees` toggles each ID; `stage_id` is validated but not applied (use move-task); changing `due_at` reopens a closed task.
- Errors: 422 is a field → rule → message map or `{message}`; some routes send a bare JSON string; missing record is 404 `No query results for model ...`. Pro features off: `rest_no_route` or the message `This is a pro feature`.
- Dates are site time, `Y-m-d H:i:s`.
- Pro operations: every operation that needs FluentBoards Pro says so at the start of its description ("Requires FluentBoards Pro."), and a missing Pro route becomes "This operation needs FluentBoards Pro".
- Verified quirks (add each one as it is found, with the date and how it was verified): none yet.
