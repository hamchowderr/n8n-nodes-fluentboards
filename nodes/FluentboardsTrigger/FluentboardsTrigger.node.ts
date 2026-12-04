import { randomBytes, timingSafeEqual } from 'crypto';
import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { loadOptions } from '../Fluentboards/listSearch';
import { pathSegment } from '../Fluentboards/shared/connection';
import { fluentApiRequest, getPath } from '../Fluentboards/shared/transport';

/** Header FluentBoards sends with every delivery; its value is the secret made at registration. */
export const DELIVERY_HEADER = 'X-N8n-Webhook-Secret';

interface StoredWebhook {
	webhookId?: number | string;
	secret?: string;
}

function sameSecret(received: unknown, expected: string | undefined): boolean {
	if (!expected || typeof received !== 'string') return false;
	const a = Buffer.from(received);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

export class FluentboardsTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBoards Trigger',
		name: 'fluentboardsTrigger',
		icon: {
			light: 'file:../../icons/fluentboards.svg',
			dark: 'file:../../icons/fluentboards.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when tasks, stages or comments change in FluentBoards',
		defaults: {
			name: 'FluentBoards Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentboardsApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'FluentBoards sends webhooks only when FluentBoards Pro is active. The node registers the webhook on the site when the workflow is activated and removes it when the workflow is deactivated.',
				name: 'proNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Trigger On',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{
						name: 'Assignee Added',
						value: 'assignee_added',
						description: 'A member is assigned to a task',
					},
					{
						name: 'Comment Created',
						value: 'comment_created',
						description: 'A comment is added to a task',
					},
					{ name: 'Stage Added', value: 'stage_added', description: 'A stage is added to a board' },
					{ name: 'Task Archived', value: 'task_archived', description: 'A task is archived' },
					{
						name: 'Task Completed',
						value: 'task_closed',
						description: 'A task is marked complete',
					},
					{ name: 'Task Created', value: 'task_created', description: 'A task is created' },
					{
						name: 'Task Dates Changed',
						value: 'task_date_changed',
						description: "A task's start or due date changes",
					},
					{
						name: 'Task Label Added',
						value: 'task_label_added',
						description: 'A label is added to a task',
					},
					{
						name: 'Task Label Removed',
						value: 'task_label_removed',
						description: 'A label is removed from a task',
					},
					{
						name: 'Task Moved to Stage',
						value: 'task_stage_changed',
						description: 'A task moves to another stage',
					},
					{
						name: 'Task Priority Changed',
						value: 'task_priority_changed',
						description: "A task's priority changes",
					},
				],
				default: ['task_created'],
			},
			{
				displayName: 'Board Names or IDs',
				name: 'boards',
				type: 'multiOptions',
				required: true,
				typeOptions: { loadOptionsMethod: 'getBoards' },
				default: [],
				description:
					'Boards to listen to. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	};

	methods = { loadOptions: { getBoards: loadOptions.getBoards } };

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredWebhook;
				const webhookUrl = this.getNodeWebhookUrl('default');
				const response = await fluentApiRequest.call(
					this,
					'GET',
					'/outgoing-webhooks',
					{},
					undefined,
					{
						expectKey: 'webhooks',
					},
				);
				const existing = ((getPath(response, 'webhooks') as IDataObject[] | undefined) ?? []).find(
					(webhook) => getPath(webhook, 'value.url') === webhookUrl,
				);
				if (!existing) return false;
				if (stored.secret && String(stored.webhookId) === String(existing.id)) return true;
				// Registered by an earlier activation whose secret is gone: replace it.
				await fluentApiRequest.call(
					this,
					'DELETE',
					`/outgoing-webhooks/${pathSegment(existing.id)}`,
				);
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const events = this.getNodeParameter('events') as string[];
				const boards = this.getNodeParameter('boards') as Array<number | string>;
				if (!events.length || !boards.length) {
					throw new NodeOperationError(
						this.getNode(),
						"Choose at least one event in 'Trigger On' and one board in 'Board Names or IDs'",
						{ description: 'FluentBoards only sends webhooks for the boards it lists.' },
					);
				}
				const secret = randomBytes(24).toString('hex');
				const response = await fluentApiRequest.call(
					this,
					'POST',
					'/outgoing-webhooks',
					{},
					{
						name: `n8n workflow ${this.getWorkflow().id ?? ''}`.trim(),
						url: this.getNodeWebhookUrl('default'),
						board_id: boards.map(Number),
						triggered_events: events,
						header_type: 'with_headers',
						headers: [{ name: DELIVERY_HEADER, value: secret }],
					},
					{ expectKey: 'id' },
				);
				const stored = this.getWorkflowStaticData('node') as StoredWebhook;
				stored.webhookId = getPath(response, 'id') as number;
				stored.secret = secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredWebhook;
				if (stored.webhookId !== undefined) {
					await fluentApiRequest.call(
						this,
						'DELETE',
						`/outgoing-webhooks/${pathSegment(stored.webhookId)}`,
					);
				}
				delete stored.webhookId;
				delete stored.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const stored = this.getWorkflowStaticData('node') as StoredWebhook;
		const received = this.getHeaderData()[DELIVERY_HEADER.toLowerCase()];
		if (!sameSecret(received, stored.secret)) {
			const response = this.getResponseObject();
			response.status(401).json({ message: 'Missing or wrong webhook secret' });
			return { noWebhookResponse: true };
		}
		const body = this.getBodyData();
		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
