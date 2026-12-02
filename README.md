# n8n-nodes-fluentboards

This is an n8n community node. It lets you use [FluentBoards](https://fluentboards.com/) in your n8n workflows.

FluentBoards is a self-hosted project management plugin for WordPress, with boards, stages (columns) and tasks. This node talks to its REST API on your own WordPress site. It is a community node, not made by WPManageNinja.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation)
[Operations](#operations)
[Credentials](#credentials)
[Compatibility](#compatibility)
[Usage](#usage)
[Resources](#resources)
[Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `n8n-nodes-fluentboards`.

## Operations

**FluentBoards node**

| Resource | Operations |
|---|---|
| Board | Archive, Create, Delete, Get, Get Many, Restore, Update |
| Stage | Archive, Create, Get Many, Restore, Update |
| Task | Create, Delete, Get, Get Many, Move, Update |
| Label | Add to Task, Create, Delete, Get Many, Remove From Task, Update |
| Comment | Create, Delete, Get Many, Update |

Boards, stages, tasks and labels can be picked from a searchable list or entered by ID. Stage, task and label lists show the board chosen in **Board**. Board, task and comment results are simplified by default; turn off **Simplify** for the full record.

All of these work on the free FluentBoards plugin. The node can be used as a tool by n8n AI agents.

**FluentBoards Trigger** (webhook)

Starts the workflow when, on the boards you choose:

- a task is created, completed, archived or moved to another stage
- a task's dates or priority change, or a label is added or removed
- a member is assigned to a task
- a comment is added
- a stage is added

When you activate the workflow, the trigger registers an outgoing webhook on your site through the FluentBoards API, and removes it when you deactivate the workflow. **FluentBoards only sends webhooks when FluentBoards Pro is active.** Each registration gets its own secret, which FluentBoards sends as a header; the trigger ignores requests without it.

Each run receives FluentBoards' payload: `event` (for example `task_created`), a `message` and `data` (the task or stage).

## Credentials

You need a WordPress user and an application password for that user. The node can reach only the boards that user belongs to, unless the user is a WordPress or FluentBoards admin. Board viewers can only read. The trigger needs a WordPress or FluentBoards admin, because webhooks are a site setting.

1. In WordPress, go to **Users > Profile > Application Passwords**, enter a name such as `n8n` and click **Add New Application Password**. Copy the password. The site must use HTTPS.
2. In n8n, create a **FluentBoards API** credential:
   - **WordPress URL**: your site address, such as `https://example.com`. A pasted `/wp-json/...` or `/wp-admin/...` address is fine; it's trimmed.
   - **Username**: the WordPress login name (not the email).
   - **Application Password**: the password from step 1.
3. Click **Test**. n8n lists one board to check the login.

Advanced settings, for sites that need them:

- **URL Style**: choose **Plain Permalinks** if the site uses plain permalinks (`?p=123`). Requests then go to `/?rest_route=/fluent-boards/v2/...`.
- **Send PUT, PATCH and DELETE as POST**: turn on if the host or a firewall blocks those methods. Requests are sent as POST with an `X-HTTP-Method-Override` header.

If the test fails with a 401 on Apache although the password is right, the server may be dropping the `Authorization` header. Add this line to the site's `.htaccess`:

```
SetEnvIf Authorization "(.*)" HTTP_AUTHORIZATION=$1
```

## Compatibility

- n8n 2.46.1 or later.
- Built against the FluentBoards v2 REST API as documented on developers.fluentboards.com (December 2026). The trigger's deliveries need FluentBoards Pro.
- Tested with n8n-workflow 3.4.1.

## Usage

- **Task > Update** changes only the fields you set. FluentBoards takes one change per request, so the node sends one request per field and returns the task after the last one. Changing the due date reopens a completed task (FluentBoards' rule).
- **Task > Move** moves a task to another stage, and optionally to another board (enter that board's stage by ID).
- Dates accept any ISO 8601 value, such as `2026-12-31` or `2026-12-31T17:00`. FluentBoards stores them in the site's time zone, so the time is sent as written.
- **Board > Update** reads the current title first when you don't set one, because FluentBoards requires a title on every update.
- **Label > Remove From Task** takes the label off the task; the label stays on the board. **Label > Delete** removes it from the board and every task.

Example: create a task when a form is submitted, then post a comment on it.

1. Your form trigger.
2. **FluentBoards** > Task > Create: pick the board and stage, map the title and description from the form.
3. **FluentBoards** > Comment > Create: Board as in step 2, Task by ID `{{ $json.id }}`, your comment text.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [FluentBoards REST API](https://developers.fluentboards.com/rest-api/)
- [WordPress application passwords](https://make.wordpress.org/core/2020/11/05/application-passwords-integration-guide/)

## Version history

See [CHANGELOG.md](CHANGELOG.md).
