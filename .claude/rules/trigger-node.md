---
paths: ["nodes/FluentboardsTrigger/**", "test/**/*trigger*"]
---
# Trigger node

- Webhook trigger. FluentBoards has an API for outgoing webhooks (`/outgoing-webhooks`), so the node registers itself: `checkExists` lists webhooks and matches the n8n URL, `create` posts the webhook with the chosen boards and events, `delete` removes it. None of the three may swallow an error.
- Managing webhooks works on the free plugin, but FluentBoards only delivers them with Pro. The node says so in a notice.
- A webhook with an empty board list is stored but never fires, so 'Boards' is required.
- Each registration gets a random secret, stored in `this.getWorkflowStaticData('node')` and sent by FluentBoards as a custom header (`header_type: with_headers`). `webhook()` answers 401 and emits nothing when the header is missing or wrong.
- Only `task_*`, `stage_added`, `comment_created` and `assignee_added` events exist (research §4). Payload is `{ event, message, data }`.
- No `usableAsTool` on the trigger.
