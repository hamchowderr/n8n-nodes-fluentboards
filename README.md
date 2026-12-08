<div align="center">

# 📋 n8n-nodes-fluentboards

### Your WordPress project boards, wired into every workflow.

**An [n8n](https://n8n.io/) community node for [FluentBoards](https://fluentboards.com/), the self-hosted project management plugin for WordPress.** Create and move tasks, manage boards, stages, labels and comments, and start workflows when something changes on a board, all through the FluentBoards REST API on your own site. It also works as a tool for n8n AI agents.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](#-license)
[![Status: beta](https://img.shields.io/badge/status-beta-orange)]()
[![n8n: 2.46.1+](https://img.shields.io/badge/n8n-2.46.1%2B-EA4B71?logo=n8n&logoColor=white)](#-compatibility)
[![FluentBoards: v2 API](https://img.shields.io/badge/FluentBoards-v2%20API-6C5CE7)](https://developers.fluentboards.com/rest-api/)
[![Works on free FluentBoards](https://img.shields.io/badge/works%20on-free%20FluentBoards-2ea44f)](#-operations)
[![AI agent tool](https://img.shields.io/badge/AI%20agent-tool%20ready-111)](#-what-it-does)

</div>

---

> **A community node.** It isn't made by WPManageNinja, the makers of FluentBoards. It talks to your own WordPress site; no data goes anywhere else.

## ⚡ What it does

Tell your workflow what should happen on a board:

> _"When a form is submitted, open a task in To Do."_ · _"When a task moves to Done, post in Slack."_ · _"Every Monday, list overdue urgent tasks and email the owners."_

- **Two nodes in one package.** The **FluentBoards** action node covers every free FluentBoards REST endpoint: 156 operations across boards, stages, tasks, labels, comments, members, folders, reports, dashboard, notifications, webhooks, admin settings, AI and board import. The **FluentBoards Trigger** starts a workflow when tasks, comments or stages change.
- **Pick, don't paste.** Boards, stages, tasks and labels come from searchable lists. Stage, task and label lists follow the board you picked. Any of them can also be set by ID or from an expression.
- **Lean output.** Every record comes back trimmed to the 10 or fewer fields you'll actually use. Set **Output** to **Raw** for the full record, or to **Selected Fields** to list your own (the ID always comes along).
- **Every list, all of it.** Get Many follows FluentBoards' pagination, or stops at your **Limit**.
- **Errors that say what to fix.** A wrong password, a missing record, a field FluentBoards rejected, or a Pro-only feature each get a plain message naming the parameter.
- **AI agent ready.** The action node is marked `usableAsTool`, so an n8n AI Agent can call it. Every operation and parameter has a description a model can act on, and the lean default output keeps the agent's context small.

---

## 💬 What a run looks like

<details>
<summary><b>"Create a task from a form, then comment on it"</b>, click to expand</summary>

**Workflow:** Form Trigger → **FluentBoards** (Task > Create) → **FluentBoards** (Comment > Create)

**Task > Create**, with Board `Website Launch`, Stage `To Do`, Title from the form, Priority `high`, Due Date `2026-12-31T17:00`:

```json
{
  "id": 42,
  "title": "Fix the pricing page typo",
  "board_id": 5,
  "stage_id": 14,
  "status": "open",
  "priority": "high",
  "due_at": "2026-12-31 17:00:00",
  "started_at": null,
  "crm_contact_id": null,
  "created_at": "2026-12-04T09:15:02+00:00"
}
```

**Comment > Create**, with Board `Website Launch`, Task by ID `{{ $json.id }}`, Comment `Logged from the contact form.`:

```json
{
  "id": 7,
  "task_id": 42,
  "board_id": 5,
  "parent_id": null,
  "type": "comment",
  "description": "Logged from the contact form.",
  "author_name": "n8n bot",
  "created_at": "2026-12-04T09:15:03+00:00"
}
```

</details>

> Illustrative. The real fields depend on your board and on **Output**.

---

## 🎯 Why this node?

- **🆓 Works on the free plugin.** Every action operation runs on free FluentBoards. Only the trigger's deliveries need FluentBoards Pro.
- **🏠 Your site, your data.** Requests go straight from n8n to your WordPress site with an application password. Nothing sits in between.
- **🧩 Handles the API's quirks for you.** FluentBoards takes one change per update request and nests some bodies and not others. The node follows the API as documented, so **Update** sends exactly the fields you set.
- **🔐 Safe webhooks.** The trigger registers its own webhook with a fresh secret and drops any request that doesn't carry it.
- **🧪 Tested against the real thing.** Unit tests for every operation, plus live runs against a FluentBoards 2.4.0 site through n8n's own request engine.
- **🛠️ Odd hosts covered.** Plain-permalink sites and hosts that block PUT and DELETE both work, with one setting each.

---

## 🧠 How it works

```
            n8n workflow
                 │
                 ▼
   ┌──────────────────────────────┐
   │      FluentBoards node       │   resource + operation,
   │ (declarative routing + hooks)│   pickers, Output
   └──────────────┬───────────────┘
                  │  FluentBoards API credential
                  │  (WordPress user + application password)
                  ▼
   ┌──────────────────────────────┐
   │  {site}/wp-json/             │   or /?rest_route=…
   │      fluent-boards/v2/…      │   on plain permalinks
   └──────────────┬───────────────┘
                  ▼
        FluentBoards on WordPress
                  │
                  │ outgoing webhook + secret header (Pro)
                  ▼
   ┌──────────────────────────────┐
   │   FluentBoards Trigger node  │   checks the secret,
   │                              │   starts the workflow
   └──────────────────────────────┘
```

The action node builds each request from your parameters, sends it with the credential's Basic auth, and turns FluentBoards' answer into one n8n item per record. Updates that touch several fields become one request per field, as FluentBoards requires. On activation the trigger registers an outgoing webhook on your site for the boards and events you chose. On deactivation it removes it.

---

## 📦 Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `n8n-nodes-fluentboards`.

---

## 🔧 Operations

**FluentBoards node**

| Resource | Operations |
|---|---|
| Board | Archive, Create, Create With First Task, Delete, Duplicate, Get, Get Activities, Get Background Colors, Get Changes, Get Contacts, Get Currencies, Get Many, Get Many by Contact, Get Many by Type, Get Menu Items, Get Pinned, Get Recent, Get Task Contacts, Pin, Restore, Search, Set Background, Set Contact, Skip Onboarding, Unpin, Update, Update Properties, Upload Background |
| Stage | Archive, Archive All Tasks, Create, Get Archived, Get Many, Get Task Positions, Move, Move All Tasks, Reorder, Restore, Sort Tasks, Toggle Public, Update |
| Task | Add Assignees, Assign Yourself, Bulk Action, Bulk Delete, Bulk Restore, Clone, Create, Create From Image, Delete, Detach Yourself, Get, Get Activities, Get Archived, Get Board Tasks, Get by Stage, Get Feed, Get Many, Get Many by Contact, Get Stage, Get Stage Page, Get Table, Move, Move to Next Stage, Pin, Remove Assignees, Remove Cover, Set Integration Type, Set Logo, Unlink Support Ticket, Unpin, Update, Update Dates, Upload Cover, Upload Description File |
| Label | Add to Task, Create, Delete, Get Many, Get Many for Task, Get Used, Remove From Task, Update |
| Comment | Create, Delete, Delete Reply, Get Many, Toggle Private, Update, Update Reply, Upload Image |
| Member | Add, Get, Get Activities, Get Assignees, Get Associated Users, Get Boards, Get Many, Get Stats, Get Task Counts, Get Tasks, Remove, Update Display Name, Upload Photo |
| Folder | Add Boards, Create, Delete, Get, Get Many, Remove Board, Update |
| Report | Get Activity, Get Overview, Get Tasks |
| Dashboard | Get Board Options, Get Member Options, Get Options, Get Tab Config, Get Tasks, Get View Settings, Save Tab Config, Search, Update View Settings |
| Notification | Get Board Settings, Get Many, Get Settings, Get Unread, Get Unread Count, Mark as Read, Update Board Settings, Update Settings |
| Webhook | Create Incoming, Create Outgoing, Delete Incoming, Delete Outgoing, Get Many Incoming, Get Many Outgoing, Rename Incoming, Update Outgoing |
| Admin | Get General Settings, Get MCP Status, Get Modules, Get Pages, Install MCP Adapter, Install Plugin, Toggle MCP |
| AI | Apply Suggestions, Assist, Generate, Get Models, Get Settings, Save Settings, Test Connection |
| Import | Import File, Process, Upload Chunk |

Boards, stages, tasks, labels and folders can be picked from a searchable list or entered by ID. Stage, task and label lists show the board chosen in **Board**. Results come back simplified by default. Set **Output** to **Raw** for the full record, or **Selected Fields** for the fields you list.

All of these work on the free FluentBoards plugin. The node can be used as a tool by n8n AI agents.

Optional settings sit in each operation's **Options** or **Filters** list (for example **Include Archived**, sort order or a search term), and list operations page for you with **Return All** and **Limit**. This is node version 2. Workflows built with version 1 keep their version 1 node and keep working unchanged; add the node again to get version 2.

**FluentBoards Trigger** (webhook)

Starts the workflow when, on the boards you choose:

- a task is created, completed, archived or moved to another stage
- a task's dates or priority change, or a label is added or removed
- a member is assigned to a task
- a comment is added
- a stage is added

When you activate the workflow, the trigger registers an outgoing webhook on your site through the FluentBoards API, and removes it when you deactivate the workflow. **FluentBoards only sends webhooks when FluentBoards Pro is active.** Each registration gets its own secret, which FluentBoards sends as a header; the trigger ignores requests without it.

Each run receives FluentBoards' payload: `event` (for example `task_created`), a `message` and `data` (the task or stage).

---

## 🔑 Credentials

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

---

## ✅ Compatibility

- n8n 2.46.1 or later.
- Built against the FluentBoards v2 REST API as documented on developers.fluentboards.com (December 2026), and checked live against FluentBoards 2.4.0 (free).
- The trigger's deliveries need FluentBoards Pro.
- Tested with n8n-workflow 3.4.1.

---

## 🧭 Usage

- **Task > Update** changes only the fields you set. FluentBoards takes one change per request, so the node sends one request per field and returns the task after the last one. Changing the due date reopens a completed task (FluentBoards' rule).
- **Task > Move** moves a task to another stage, and optionally to another board (enter that board's stage by ID).
- Dates accept any ISO 8601 value, such as `2026-12-31` or `2026-12-31T17:00`. FluentBoards stores them in the site's time zone, so the time is sent as written.
- **Board > Update** needs **Title** every time, because FluentBoards requires it on every board update. Send the current title to keep it.
- **Stage > Create** returns what FluentBoards sends back: the new stage plus any stage whose position moved.
- **Label > Remove From Task** takes the label off the task; the label stays on the board. **Label > Delete** removes it from the board and every task.
- **Task > Add Assignees** and **Remove Assignees** only change the members you list. FluentBoards' task update switches each listed member on or off, so the node reads the task first and sends only the members that need to change.
- **Task > Get Stage Page** lists one stage's tasks in board order. FluentBoards pages these by position; the node follows the pages for you, up to **Limit** or every task with **Return All**.
- **Task > Bulk Action** moves, archives, prioritises, assigns or labels up to 150 tasks of one board at once. It returns FluentBoards' summary with the tasks that worked and any that didn't.
- **Task > Clone** copies assignees and labels by default; comments are optional. Copying subtasks and attachments needs FluentBoards Pro.
- **Member > Add** takes a WordPress user ID and adds the user as a member, or as a viewer with **Viewer Only** under **Options**. Changing roles later needs FluentBoards Pro.
- **Folder** operations need a WordPress administrator or a FluentBoards admin. A board is in one folder at a time, so **Add Boards** moves boards out of any other folder.
- **Dashboard > Search** searches tasks, boards or people across every board you can access, 20 results per page, with status, assignee, label and board filters.
- **Webhook** operations manage FluentBoards' incoming webhooks (a URL that creates tasks in a stage) and outgoing webhooks (FluentBoards calls your URL on task events). Outgoing deliveries need FluentBoards Pro.
- **AI > Generate** takes **Text** for Improve, Shorten, Expand, Summarize, Fix Grammar and Format, and **Prompt** for Write and Custom (with optional text under **Options**).
- **AI** operations use the provider and key saved in FluentBoards' AI settings (shared with other Fluent plugins). **Save Settings** can set them; **Test Connection** checks a key without saving it.
- **Import > Import File** imports a FluentBoards board export (.json) in one request. For large files, send it in parts with **Upload Chunk**, then run **Process** with page 1, and with later pages while the result says `has_more`.
- **Admin** operations need a WordPress administrator or FluentBoards admin.
- **Report** operations cover the last 7 days unless you set **Start Date** and **End Date**, and every board you can access unless you pick one.

Example: create a task when a form is submitted, then post a comment on it.

1. Your form trigger.
2. **FluentBoards** > Task > Create: pick the board and stage, map the title and description from the form.
3. **FluentBoards** > Comment > Create: Board as in step 2, Task by ID `{{ $json.id }}`, your comment text.

---

## ❓ FAQ

- **Do I need FluentBoards Pro?** Not for the action node: every operation works on the free plugin. The trigger needs Pro, because FluentBoards only sends webhooks when Pro is active.
- **Which WordPress user should I use?** One that belongs to the boards you want to automate. WordPress and FluentBoards admins reach every board. The trigger needs an admin, because webhooks are a site setting.
- **Why does Update send several requests?** FluentBoards accepts one changed field per task or stage update. The node sends one request per field you set and returns the record after the last one.
- **Can I use it with an AI agent?** Yes. Add the FluentBoards node as a tool on an n8n AI Agent.
- **Does it work on n8n Cloud?** It's built to n8n's verified community node rules, with no runtime dependencies. Verification hasn't been submitted yet.
- **My site uses plain permalinks / blocks DELETE.** Set **URL Style** to **Plain Permalinks**, or turn on **Send PUT, PATCH and DELETE as POST**, in the credential.

---

## 🗺️ Roadmap

- 🧪 **Trigger tested on a Pro site**, then submitted for n8n verification.
- 🧾 **Pro features**: subtasks, attachments, custom fields, time tracking, task dependencies, member roles and the roadmap and timesheet reports, each marked "Requires FluentBoards Pro".

---

## 📚 Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [FluentBoards REST API](https://developers.fluentboards.com/rest-api/)
- [WordPress application passwords](https://make.wordpress.org/core/2020/11/05/application-passwords-integration-guide/)

---

## 🤝 Contributing

Developer notes live in [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) and `.claude/rules/`. The API contract and every documented endpoint are in [`docs/research/`](docs/research/), and the n8n requirement list with its status is in [`docs/n8n-node-checklist.md`](docs/n8n-node-checklist.md). **The README is for using the node; those files are for working on it.**

Run `npm run build`, `npm run lint` and `npm test` before a pull request; CI runs the same, plus a check that every built file loads. Issues are tracked with **bd (beads)**: `bd ready` to find work.

## 🕘 Version history

See [CHANGELOG.md](CHANGELOG.md).

---

## 🙏 Acknowledgments

- **[FluentBoards](https://fluentboards.com/)** by WPManageNinja, for the plugin and its documented REST API.
- **[n8n](https://n8n.io/)**, for the workflow platform and the `@n8n/node-cli` toolkit this package is built with.
- **[WordPress](https://wordpress.org/)**, for application passwords.

---

## 📜 License

**[MIT](LICENSE).** Copyright © 2026 Otaku Solutions.

Questions: **hello@otakusolutions.io**.
