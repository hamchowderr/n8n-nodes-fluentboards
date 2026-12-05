---
paths: ["nodes/**", "credentials/**", "test/**", "docs/research/**"]
---
# FluentBoards API facts

The facts every request has to respect. Full detail and sources: `docs/research/fluentboards-api.md`. Add each newly verified quirk to the list below, with the date and how it was verified.

- Docs: https://developers.fluentboards.com/rest-api (source repo `WPManageNinja/fluent-boards-dev-doc`). Checked live on 2026-12-03 (see the verified quirks below).
- Auth: WordPress application password over HTTP Basic, against `{site}/wp-json/fluent-boards/v2`. The username is the WP login, not the email. Plain-permalink sites need `?rest_route=`. Credential test: `GET /projects?per_page=1` (any logged-in user can call it; a user on no boards gets an empty list).
- Permissions follow FluentBoards roles: WordPress admins and FluentBoards admins reach everything; board managers, members and viewers only their boards. Viewers are read-only.
- Boards are `/projects` in the API. Use "Board" in the UI.
- Pagination: `page` + `per_page` in the query string, paginator inside a per-endpoint key (`boards` on `GET /projects`). Many lists are not paginated at all (`GET /projects/{id}/tasks/filtered`, labels).
- Bodies nest under a key on some routes (`board[title]`, `task[title]`) and are flat on others (`title` on board update). Check each route.
- Task updates take one `property` + `value` per request. `assignees` toggles each ID; `stage_id` is validated but not applied (use move-task); changing `due_at` reopens a closed task.
- Errors: 422 is a field → rule → message map or `{message}`; some routes send a bare JSON string; missing record is 404 `No query results for model ...`. Pro features off: `rest_no_route` or the message `This is a pro feature`.
- Dates are site time, `Y-m-d H:i:s`.
- Pro operations: every operation that needs FluentBoards Pro says so at the start of its description ("Requires FluentBoards Pro."), and a missing Pro route becomes "This operation needs FluentBoards Pro".
- Verified quirks (add each one as it is found, with the date and how it was verified):
  - 2026-12-03, live run of the built node through n8n-core's RoutingNode against FluentBoards 2.4.0 (free) on the test site, 36/36 checks: every board, stage, task, label and comment operation, nested bodies, one-PUT-per-property updates, plain permalinks, method override and the 401/404 messages behave as documented.
  - 2026-12-03, same run: a new board comes with 5 default labels. Moving a task into a stage whose default status is closed (for example "Done") closes the task. Deleting a task answers later reads with "Task not found", not the model 404.
  - 2026-12-04, read-only run against the lab's fixed data (32/32): board filters (active, archived, search), every task filter (stage, priority, label, assignee, search, status, overdue, archived), comment paging at 10 per page with sort, and every list picker and dropdown return the expected records. The credential test request works. Replies are not counted as separate items in the comment list.
  - 2026-12-05, live run of the new operations through n8n-core's RoutingNode on the lab site (21/21): member add (viewer), add again gives 409 `User already a member`, remove; task clone, pin/unpin (`is_pinned` comes back as 1/0), add/remove assignees twice without toggling back, bulk change_priority and add_labels, activities at 15 per page; overview/tasks/activity reports; folder create, rename, add/remove board, get, list, delete. A deleted folder's GET answers 200 with `folder: null`.
