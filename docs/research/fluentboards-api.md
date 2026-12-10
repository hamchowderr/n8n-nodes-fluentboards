# FluentBoards REST API: research for `n8n-nodes-fluentboards`

Written 2026-12-02. The build contract for this package: what the API offers, how the node maps onto it, and what is still unverified.

## 0. Sources and how they were used

- **FluentBoards developer docs**: https://developers.fluentboards.com/rest-api/, source repo `WPManageNinja/fluent-boards-dev-doc` (read at commit HEAD on 2026-12-02). Hand-written per resource, with parameters, example requests and responses, and Pro badges. This is the primary source for every operation.
- **WPManageNinja API pack** (Chowderr's `WPManageNinja n8n Nodes Pack`, 2026-11-30): `endpoints/fluentboards.tsv` (267 routes) and the shared notes on auth, pagination, errors and Pro detection. `fluentboards-operations.json` is built from that list, with the Pro flag taken from the docs (whole resources marked Pro on the docs index count as Pro).
- **FluentCRM node** (`otaku-solutions/n8n-nodes-fluentcrm`): the template for credential, request helper, error mapper and routing helpers. Shared behaviour is documented there.
- Not used yet: the plugin source and a live site. Everything below is from the docs until §8 is worked through.

## 1. Authentication and connection

- Base URL: `{site}/wp-json/fluent-boards/v2`, or `{site}/?rest_route=/fluent-boards/v2/...` on plain-permalink sites.
- WordPress application password over HTTP Basic. The username is the WordPress login, not the email. HTTPS is required (WordPress hides application passwords on plain HTTP). Cookie + `X-WP-Nonce` only works inside wp-admin.
- Apache can drop the `Authorization` header: `SetEnvIf Authorization "(.*)" HTTP_AUTHORIZATION=$1` in `.htaccess`.
- Hosts that block PUT/DELETE: send POST with `X-HTTP-Method-Override` (WordPress core supports it).
- Credential test: `GET /projects?per_page=1`. Any logged-in user may call it; a user on no boards gets an empty list, which still proves the login.

### 1.1 Permissions

- WordPress administrators (`manage_options`) and FluentBoards admins: every endpoint, including webhooks, imports and settings.
- Board managers, members and viewers: only the boards they belong to. Viewers are read-only. Deleting tasks, managing members and board settings need the manager role.
- Outgoing webhooks (the trigger): WordPress administrator or FluentBoards admin only.

## 2. API shape

### 2.1 Size

267 documented routes in 24 groups, 88 of them Pro:

| Group | Routes | Pro |
|---|---|---|
| activities | 4 | 0 |
| admin | 13 | 5 |
| ai | 7 | 0 |
| attachments | 6 | 6 |
| boards | 29 | 0 |
| cloud-storage | 2 | 2 |
| comments | 8 | 0 |
| custom-fields | 7 | 7 |
| dashboard | 13 | 0 |
| folders | 7 | 0 |
| import-export | 14 | 11 |
| labels | 8 | 0 |
| notifications | 8 | 0 |
| permissions | 7 | 7 |
| public-boards | 4 | 0 |
| reports | 5 | 2 |
| roadmaps | 14 | 0 (needs the Fluent Roadmap add-on) |
| stages | 15 | 2 |
| subtasks | 12 | 12 |
| tasks | 35 | 6 |
| templates | 14 | 14 |
| time-tracking | 7 | 7 |
| users | 20 | 7 |
| webhooks | 8 | 0 (delivery of outgoing webhooks needs Pro) |

The full list, with method, path and Pro flag, is `fluentboards-operations.json`. `test/operations.test.ts` checks every node operation against it.

### 2.2 Responses and pagination

- No shared envelope. Each route returns its own keys (`{board}`, `{task, message, updatedTasks}`, `{labels: [...]}`).
- Paginated lists use the WPFluent paginator (`current_page`, `data`, `per_page`, `total`, `last_page`) inside a key: `boards` on `GET /projects`, `comments` on the comment list. `page` + `per_page` in the query string.
- Many lists are not paginated: `GET /projects/{id}/tasks/filtered`, labels, a board's stages (inside `GET /projects/{id}`), `GET /projects/list-of-boards`.
- Comments come ten per page whatever `per_page` says.
- Boards are `/projects` in the API.

### 2.3 Request bodies

- Some routes nest the record under a key (`board[title]`, `task[title]`); others are flat (`title` on `PUT /projects/{id}`).
- Task and stage updates take one `property` + `value` per request.
- Move routes use camelCase keys (`newStageId`, `newIndex`, `newBoardId`); label-to-task uses `taskId` + `labelId`.

### 2.4 Errors

- 401: bad credentials (`incorrect_password`) or not logged in. 403: logged in but not allowed (`rest_forbidden`).
- 422: field → rule → message map (`{"title": {"required": "..."}}`), or `{message}`. A few routes send a bare JSON string (`"Name, board and stage are required"`).
- 404: `rest_no_route` for an unknown route (Pro route on a free site), or `No query results for model [...] 999` for a missing record. 409: conflict (user already a member).
- Pro features: route missing (`rest_no_route`) or a message such as `This is a pro feature`. The error mapper turns both into "This operation needs FluentBoards Pro".

### 2.5 Dates and limits

- Dates are site time, `Y-m-d H:i:s`. The node converts ISO 8601 input by keeping the wall-clock time as written.
- No rate limits of its own. Bulk task actions take at most 150 IDs.

## 3. Trigger

### 3.1 What FluentBoards offers

Outgoing webhooks, managed by API (free plugin), delivered by FluentBoards Pro through Action Scheduler:

- `GET /outgoing-webhooks` (`search`, `board_id`), `POST`, `PUT /{id}`, `DELETE /{id}`.
- Body: `name`, `url`, `board_id` (array; **an empty list stores the webhook but it never fires**), `triggered_events` (at least one), `header_type` (`no_headers` / `with_headers`), `headers` (`[{name, value}]`). `method` and `format` are ignored on create (always `POST` + `JSON`).
- Events: `task_created`, `task_stage_changed`, `task_closed`, `task_archived`, `task_date_changed`, `task_priority_changed`, `task_label_added`, `task_label_removed`, `stage_added`, `comment_created`, `assignee_added`.
- Payload (POST + JSON): `{ "event": "task_created", "message": "...", "data": { "id", "title", "board_id", "stage_id" } }`. The docs show a shortened `data`.
- No signature. Custom headers are sent as stored, so a shared secret works.

### 3.2 Design

One webhook trigger. `checkExists` lists webhooks and matches `value.url`; `create` posts boards, events and a random 48-character secret in the `X-N8n-Webhook-Secret` header; `delete` removes it. The secret lives in the node's static data; `webhook()` answers 401 without it. A webhook found for our URL whose secret is unknown (an earlier activation) is deleted and re-created. No polling mode: every event has a webhook, and polling `has-data-changed` per board would be heavy.

## 4. Gotchas

- `PUT /projects/{id}` requires `title` even when only the description changes (documented): the node's Board > Update has a required Title.
- Task update: `assignees` toggles each ID (adds or removes); `stage_id` is validated but not applied (use move-task); changing `due_at` reopens a closed task; `archived_at` non-empty archives, `null` restores (fails if the stage is archived); `settings` replaces the whole object.
- `GET /projects/{board_id}/tasks/{task_id}` returns the parent when the ID is a subtask.
- Creating a stage returns `updatedStages`: every stage changed in the last minute (the new one plus any whose position shifted), as documented. The node returns that list as-is.
- Task create requires `task[board_id]` equal to the path board and `task[stage_id]` on that board.
- Without the Fluent Roadmap add-on only `to-do` boards are listed. The node always creates `to-do` boards.
- `POST /managers` is documented as broken.
- Pin/unpin a task: omitting `pinned` unpins.

## 5. Resource → operation map

Built (MVP, all free plugin):

| Resource | Operation | Route |
|---|---|---|
| Board | Archive | `PUT /projects/{id}/archive-board` |
| | Create | `POST /projects` |
| | Delete | `DELETE /projects/{id}` |
| | Get | `GET /projects/{id}` |
| | Get Many | `GET /projects` (paginated, `boards.data`) |
| | Restore | `PUT /projects/{id}/restore-board` |
| | Update | `PUT /projects/{id}` |
| Stage | Archive / Restore | `PUT /projects/{b}/archive-stage/{s}`, `restore-stage/{s}` |
| | Create | `POST /projects/{b}/stage-create` |
| | Get Many | `GET /projects/{b}` → `board.stages` |
| | Update | `PUT /projects/{b}/update-stage-property/{s}` (one request per field) |
| Task | Create | `POST /projects/{b}/tasks` |
| | Delete | `DELETE /projects/{b}/tasks/{t}` |
| | Get | `GET /projects/{b}/tasks/{t}` |
| | Get Many | `GET /projects/{b}/tasks/filtered` (not paginated) |
| | Move | `PUT /projects/{b}/tasks/{t}/move-task` |
| | Update | `PUT /projects/{b}/tasks/{t}` (one request per field) |
| Label | Add to Task | `POST /projects/{b}/labels/task` |
| | Create / Update / Delete | `/projects/{b}/labels[/{l}]` |
| | Get Many | `GET /projects/{b}/labels` |
| | Remove From Task | `DELETE /projects/{b}/tasks/{t}/labels/{l}` |
| Comment | Create | `POST /projects/{b}/tasks/{t}/comments` |
| | Delete / Update | `/projects/{b}/tasks/comments/{c}` |
| | Get Many | `GET /projects/{b}/tasks/{t}/comments` (10 per page) |

Built 2026-12-05 (free plugin):

| Resource | Operation | Route |
|---|---|---|
| Task | Add / Remove Assignees | `GET` then `PUT /projects/{b}/tasks/{t}` with `property: assignees` and only the IDs that need to change (the property toggles) |
| | Bulk Action | `POST /projects/{b}/tasks/bulk-actions` |
| | Clone | `POST /projects/{b}/tasks/{t}/clone-task` (every flag sent; subtask and attachment default off) |
| | Get Activities | `GET /projects/{b}/tasks/{t}/activities` (15 per page) |
| | Pin / Unpin | `PUT /projects/{b}/tasks/{t}/pin` with `pinned` true / false |
| Member | Add / Get Many / Remove | `POST /projects/{b}/add-members`, `GET /projects/{b}/users`, `POST /projects/{b}/user/{u}/remove` |
| Folder | Create / Get / Get Many / Update / Delete | `/admin/folders[/{f}]` |
| | Add Boards / Remove Board | `POST /admin/folders/{f}/add-board`, `remove-board`; the folder is read again for the output |
| Report | Get Overview / Tasks / Activity | `GET /reports/overview`, `/reports/tasks`, `/reports/activity` |

Built 2026-12-06 (free plugin, every free route that works on 2.4.0; 156 operations in total, PRs #28 to #37): the rest of Board, Stage, Task, Label, Comment and Member, plus new Dashboard, Notification, Webhook, Admin, AI and Import resources. Each operation's route is in its `routing` in `nodes/Fluentboards/resources/`, and the live check scripts are in the project files (`fluentboards/live-*-checks.js`).

Free routes left out on purpose (2026-12-06):

- Roadmap routes (14): need the Roadmap add-on. Public board routes (4): need a public board token, not an application password.
- Public access settings and toggle: Pro (FluentBoards support, 2026-12-07). `GET /projects/{b}/tasks/archived` is an alias of `archived-tasks`, which Task > Get Archived uses.
- Documented but missing or broken on 2.4.0 (vendor report list): `GET /admin/mcp/config-snippet` (no route), `GET /projects/user-admin-in-boards` (500, queries a `board_id` column `wp_fbs_relations` lacks).
- `PUT /projects/{b}/update-stage/{s}`: documented as deprecated; Stage > Update uses `update-stage-property`.

Next, in order (each its own issue): the 55 Pro routes (subtasks, attachments, custom fields, time tracking, templates, permissions, cloud storage), once a Pro licence is available.

## 6. Prior art

No FluentBoards node exists in n8n core or on npm (checked 2026-11-30 in the API pack). `n8n-nodes-fluentboards` is unclaimed.

## 7. Differences from the FluentCRM template

- No REST namespace setting (FluentBoards has no namespace constant).
- No contact-by-email lookup.
- Error mapper also treats the message `This is a pro feature` as a Pro signal, and its 403/404 help text speaks of board roles.
- `paginate(pageSize)` and `getManyFields(show, { paginated, pageSize })` cover lists that are not paginated or ignore `per_page`.
- `propertyUpdates()` sends one request per changed field for the property/value routes.
- The trigger is a self-registering webhook instead of polling.

## 8. Open items / UNVERIFIED (settle on a live site)

- Full webhook payload per event (`data` keys), and whether custom headers are really sent on every delivery.
- Whether `GET /outgoing-webhooks` returns `value.url` exactly as posted (the trigger matches on it).
- Array query parameters on `tasks/filtered` (`stage[]=1` vs `stage[0]=1`) as n8n serialises them.
- Board create with no `stages`: does FluentBoards add default stages?
- Whether `task[position]` on create and `newIndex` on move are 1-based as documented.
- Responses of the comment create and label add routes match the docs (`comment`, `label`).
- Which licences are available to test Pro delivery.
