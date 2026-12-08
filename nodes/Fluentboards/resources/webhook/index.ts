import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import { boardLocator, stageLocator } from '../../shared/descriptions';
import { getManyFields, idList, idValue, operationRouting, outputFields, moveOptional } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['webhook'], operation });

const INCOMING_FIELDS = ['id', 'key', 'value', 'created_at', 'updated_at'];
const OUTGOING_FIELDS = ['id', 'value', 'created_at', 'updated_at'];

/**
 * postReceive factory: create and update answer with the whole webhook list;
 * this returns the one row that was changed (by the response `id`, or by the
 * 'Webhook ID' parameter).
 */
export function pickWebhook(fromParameter: boolean): PostReceiveAction {
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const body = items[0]?.json ?? {};
		const id = fromParameter ? this.getNodeParameter('webhookId') : body.id;
		const rows = (body.webhooks as IDataObject[] | undefined) ?? [];
		const row = rows.find((candidate) => String(candidate.id) === String(id));
		return [{ json: row ?? body }];
	};
}

/** preSend: incoming webhooks take the board and stage as plain IDs. */
export async function incomingBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		body: {
			name: this.getNodeParameter('name') as string,
			board: idValue(this, 'boardId'),
			stage: idValue(this, 'stageId'),
		},
	};
}

/** preSend: the outgoing webhook body, as Create and Update expect it. */
export async function outgoingBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const headerRows =
		((this.getNodeParameter('headers', {}) as IDataObject).header as IDataObject[] | undefined) ??
		[];
	const body: IDataObject = {
		name: this.getNodeParameter('name') as string,
		url: this.getNodeParameter('url') as string,
		board_id: idList(this, 'webhookBoardIds', 'Board Names or IDs'),
		triggered_events: this.getNodeParameter('events') as string[],
		header_type: headerRows.length > 0 ? 'with_headers' : 'no_headers',
		headers: headerRows.map((row) => ({ name: row.name, value: row.value })),
	};
	if (this.getNodeParameter('operation') === 'updateOutgoing') {
		const options = (this.getNodeParameter('deliveryOptions', {}) as IDataObject) ?? {};
		body.method = (options.method as string) ?? 'POST';
		body.format = (options.format as string) ?? 'JSON';
	}
	return { ...requestOptions, body };
}

const INCOMING = '/webhooks';
const OUTGOING = '/outgoing-webhooks';

export const webhookOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['webhook'] } },
	options: [
		{
			name: 'Create Incoming',
			value: 'createIncoming',
			action: 'Create incoming webhook',
			description: 'Create a URL that turns posted data into tasks on a board and stage. The URL is in \'value.URL\'.',
			routing: operationRouting({
				method: 'POST',
				path: INCOMING,
				preSend: [incomingBody],
				postReceive: [pickWebhook(false)],
				simplifyFields: INCOMING_FIELDS,
			}),
		},
		{
			name: 'Create Outgoing',
			value: 'createOutgoing',
			action: 'Create outgoing webhook',
			description:
				'Make FluentBoards call a URL when task events happen on chosen boards. Delivery needs FluentBoards Pro.',
			routing: operationRouting({
				method: 'POST',
				path: OUTGOING,
				preSend: [outgoingBody],
				postReceive: [pickWebhook(false)],
				simplifyFields: OUTGOING_FIELDS,
			}),
		},
		{
			name: 'Delete Incoming',
			value: 'deleteIncoming',
			action: 'Delete incoming webhook',
			description: 'Permanently remove an incoming webhook; its URL stops working',
			routing: operationRouting({ method: 'DELETE', path: `${INCOMING}/{webhookId}`, deleted: true }),
		},
		{
			name: 'Delete Outgoing',
			value: 'deleteOutgoing',
			action: 'Delete outgoing webhook',
			description: 'Permanently remove an outgoing webhook',
			routing: operationRouting({ method: 'DELETE', path: `${OUTGOING}/{webhookId}`, deleted: true }),
		},
		{
			name: 'Get Many Incoming',
			value: 'getManyIncoming',
			action: 'Get many incoming webhooks',
			description: 'List the incoming webhooks, newest first, with their URLs',
			routing: operationRouting({
				method: 'GET',
				path: INCOMING,
				rootProperty: 'webhooks',
				simplifyFields: INCOMING_FIELDS,
			}),
		},
		{
			name: 'Get Many Outgoing',
			value: 'getManyOutgoing',
			action: 'Get many outgoing webhooks',
			description: 'List the outgoing webhooks with their boards and events',
			routing: operationRouting({
				method: 'GET',
				path: OUTGOING,
				rootProperty: 'webhooks',
				simplifyFields: OUTGOING_FIELDS,
			}),
		},
		{
			name: 'Rename Incoming',
			value: 'renameIncoming',
			action: 'Rename incoming webhook',
			description: 'Change the name of an incoming webhook; its board, stage and URL stay',
			routing: operationRouting({
				method: 'PUT',
				path: `${INCOMING}/{webhookId}`,
				postReceive: [pickWebhook(true)],
				simplifyFields: INCOMING_FIELDS,
			}),
		},
		{
			name: 'Update Outgoing',
			value: 'updateOutgoing',
			action: 'Update outgoing webhook',
			description:
				'Replace the settings of an outgoing webhook: name, URL, boards, events, headers, method and format',
			routing: operationRouting({
				method: 'PUT',
				path: `${OUTGOING}/{webhookId}`,
				preSend: [outgoingBody],
				postReceive: [pickWebhook(true)],
				simplifyFields: OUTGOING_FIELDS,
			}),
		},
	],
	default: 'getManyIncoming',
};

const EVENT_OPTIONS = [
	{ name: 'Task Archived', value: 'task_archived' },
	{ name: 'Task Closed', value: 'task_closed' },
	{ name: 'Task Created', value: 'task_created' },
	{ name: 'Task Dates Changed', value: 'task_date_changed' },
	{ name: 'Task Priority Changed', value: 'task_priority_changed' },
	{ name: 'Task Stage Changed', value: 'task_stage_changed' },
];

export const webhookFields: INodeProperties[] = moveOptional([
	{
		displayName: 'Webhook ID',
		name: 'webhookId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the webhook, from Get Many',
		displayOptions: {
			show: show(['deleteIncoming', 'deleteOutgoing', 'renameIncoming', 'updateOutgoing']),
		},
	},
	{ ...boardLocator, displayOptions: { show: show(['createIncoming']) } },
	{
		...stageLocator,
		description: "Stage of the board in 'Board' that new tasks go to",
		displayOptions: { show: show(['createIncoming']) },
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Website leads',
		description: 'Name of the webhook',
		displayOptions: {
			show: show(['createIncoming', 'createOutgoing', 'renameIncoming', 'updateOutgoing']),
		},
		routing: { send: { type: 'body', property: 'name' } },
	},
	{
		displayName: 'URL',
		name: 'url',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/hooks/fluentboards',
		description: 'Endpoint FluentBoards calls',
		displayOptions: { show: show(['createOutgoing', 'updateOutgoing']) },
	},
	{
		displayName: 'Board Names or IDs',
		name: 'webhookBoardIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getBoards' },
		required: true,
		default: [],
		description:
			'Boards whose events call the URL. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['createOutgoing', 'updateOutgoing']) },
	},
	{
		displayName: 'Events',
		name: 'events',
		type: 'multiOptions',
		options: EVENT_OPTIONS,
		required: true,
		default: ['task_created'],
		description: 'Task events that call the URL',
		displayOptions: { show: show(['createOutgoing', 'updateOutgoing']) },
	},
	{
		displayName: 'Headers',
		name: 'headers',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Header',
		default: {},
		description: 'Extra HTTP headers FluentBoards sends with each call',
		displayOptions: { show: show(['createOutgoing', 'updateOutgoing']) },
		options: [
			{
				displayName: 'Header',
				name: 'header',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						placeholder: 'e.g. X-Token',
						description: 'Header name',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'Header value',
					},
				],
			},
		],
	},
	{
		displayName: 'Delivery Options',
		name: 'deliveryOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['updateOutgoing']) },
		options: [
			{
				displayName: 'Format',
				name: 'format',
				type: 'options',
				options: [
					{ name: 'Form', value: 'FORM' },
					{ name: 'JSON', value: 'JSON' },
				],
				default: 'JSON',
				description: 'How the data is encoded',
			},
			{
				displayName: 'Method',
				name: 'method',
				type: 'options',
				options: [
					{ name: 'GET', value: 'GET' },
					{ name: 'POST', value: 'POST' },
				],
				default: 'POST',
				description: 'HTTP method of each call',
			},
		],
	},
	{
		displayName: 'Search',
		name: 'search',
		type: 'string',
		default: '',
		placeholder: 'e.g. leads',
		description: 'Only webhooks whose name contains this text',
		displayOptions: { show: show(['getManyIncoming', 'getManyOutgoing']) },
		routing: { send: { type: 'query', property: 'search', value: '={{ $value || undefined }}' } },
	},
	{
		displayName: 'Board ID',
		name: 'filterBoardId',
		type: 'number',
		default: 0,
		description: 'Only webhooks that include this board. 0 for all.',
		displayOptions: { show: show(['getManyOutgoing']) },
		routing: { send: { type: 'query', property: 'board_id', value: '={{ $value || undefined }}' } },
	},
	...getManyFields(show(['getManyIncoming', 'getManyOutgoing']), { paginated: false }),
	...outputFields(
		show([
			'createIncoming',
			'createOutgoing',
			'getManyIncoming',
			'getManyOutgoing',
			'renameIncoming',
			'updateOutgoing',
		]),
	),
], [
	{ collection: 'filters', resource: 'webhook', operations: ['getManyIncoming'], names: ['search'] },
	{ collection: 'filters', resource: 'webhook', operations: ['getManyOutgoing'], names: ['search', 'filterBoardId'] },
]);
