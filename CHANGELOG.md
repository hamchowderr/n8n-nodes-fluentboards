# Changelog

## 0.4.0 (2026-12-08)

Changes asked for in n8n's verification review. They ship as **node version 2**, the default for new nodes. Workflows that use version 1 keep running unchanged.

- **Task > Get Stage Page** has Return All and Limit. The node follows FluentBoards' page cursor for you; Page Size, Direction and Cursor are gone.
- Optional settings moved into **Options** or **Filters**: Board Get Changes, Stage Get Task Positions, Task Get Board Tasks / Get by Stage / Get Stage Page / Get Table / Get Archived / Get Feed / Get Activities / Bulk Action, Comment Update Reply, Member Add / Get Tasks / Get Task Counts, Notification Get Many, Dashboard Get Options / Get Member Options, Webhook Get Many Incoming / Outgoing, Label Create, Import Process, and AI Assist / Apply Suggestions / Test Connection.
- **Dashboard > Get Options** shows **Board ID** only for the selectors that need it. **AI > Generate** shows **Text** for rework actions and **Prompt** for Write and Custom.
- The Folder and Trigger notices are gone. The same notes are in the operation descriptions and the README.

## 0.3.0 (2026-12-06)

Covers every free FluentBoards REST endpoint that works on FluentBoards 2.4.0 (156 operations, up from 48).

- New **Dashboard** resource: Get Tasks, Get/Save Tab Config, Get/Update View Settings, Search (tasks, boards, people), Get Options, Get Member Options, Get Board Options.
- New **Notification** resource: Get Many, Get Unread, Get Unread Count, Mark as Read, Get/Update Settings, Get/Update Board Settings.
- New **Webhook** resource: create, rename or update, list and delete incoming and outgoing webhooks.
- New **Admin** resource: Get Modules, Get General Settings, Get Pages, Get MCP Status, Toggle MCP, Install MCP Adapter, Install Plugin.
- New **AI** resource: Get/Save Settings, Get Models, Test Connection, Generate, Assist, Apply Suggestions.
- New **Import** resource: Import File, Upload Chunk, Process.
- **Board**: Create With First Task, Duplicate, Get Activities, Get Background Colors, Get Changes, Get Contacts, Get Currencies, Get Many by Contact, Get Many by Type, Get Menu Items, Get Pinned, Get Recent, Get Task Contacts, Pin, Unpin, Search, Set Background, Set Contact, Skip Onboarding, Update Properties, Upload Background.
- **Stage**: Archive All Tasks, Get Archived, Get Task Positions, Move, Move All Tasks, Reorder, Sort Tasks, Toggle Public.
- **Task**: Assign Yourself, Detach Yourself, Bulk Delete, Bulk Restore, Create From Image, Get Archived, Get Board Tasks, Get by Stage, Get Feed, Get Many by Contact, Get Stage, Get Stage Page, Get Table, Move to Next Stage, Remove Cover, Set Integration Type, Set Logo, Unlink Support Ticket, Update Dates, Upload Cover, Upload Description File.
- **Label**: Get Many for Task, Get Used. **Comment**: Delete Reply, Toggle Private, Update Reply, Upload Image.
- **Member**: Get, Get Activities, Get Assignees, Get Associated Users, Get Boards, Get Stats, Get Task Counts, Get Tasks, Update Display Name, Upload Photo.

## 0.2.0 (2026-12-05)

- New **Member** resource: Add (as member or viewer), Get Many, Remove.
- New **Folder** resource: Add Boards, Create, Delete, Get, Get Many, Remove Board, Update.
- New **Report** resource: Get Activity, Get Overview, Get Tasks, filtered by board and date range.
- **Task**: Add Assignees, Remove Assignees, Bulk Action, Clone, Get Activities, Pin and Unpin.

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
