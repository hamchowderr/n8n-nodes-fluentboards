import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { COMMENT_SIMPLE_FIELDS, boardLocator, taskLocator } from '../../shared/descriptions';
import { getManyFields, operationRouting, outputFields } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['comment'], operation });
const COMMENT_PATH = '/projects/{boardId}/tasks/comments/{commentId}';

/** FluentBoards returns comments ten per page and ignores `per_page`. */
const COMMENT_PAGE_SIZE = 10;

/** preSend: a comment with a parent is sent as a reply. */
export async function replyType(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body = { ...((requestOptions.body as IDataObject) ?? {}) };
	if (body.parent_id) body.comment_type = 'reply';
	else delete body.parent_id;
	return { ...requestOptions, body };
}

export const commentOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['comment'] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create comment',
			description: 'Add a comment, or a reply to a comment, on a task',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/tasks/{taskId}/comments',
				rootProperty: 'comment',
				simplifyFields: COMMENT_SIMPLE_FIELDS,
				preSend: [replyType],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete comment',
			description: 'Permanently remove a comment and its replies',
			routing: operationRouting({ method: 'DELETE', path: COMMENT_PATH, deleted: true }),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many comments',
			description: 'List the comments on a task, newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/tasks/{taskId}/comments',
				rootProperty: 'comments.data',
				simplifyFields: COMMENT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update comment',
			description: "Change a comment's text",
			routing: operationRouting({
				method: 'PUT',
				path: COMMENT_PATH,
				rootProperty: 'comment',
				simplifyFields: COMMENT_SIMPLE_FIELDS,
			}),
		},
	],
	default: 'create',
};

const commentIdField: INodeProperties = {
	displayName: 'Comment ID',
	name: 'commentId',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. 42',
	description: 'ID of the comment, from the output of Create or Get Many',
};

export const commentFields: INodeProperties[] = [
	{
		...boardLocator,
		displayOptions: { show: show(['create', 'delete', 'getAll', 'update']) },
	},
	{ ...taskLocator, displayOptions: { show: show(['create', 'getAll']) } },
	{ ...commentIdField, displayOptions: { show: show(['delete', 'update']) } },
	{
		displayName: 'Comment',
		name: 'comment',
		description: 'Text of the comment. Plain text or simple HTML.',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. Ready for review',
		displayOptions: { show: show(['create', 'update']) },
		routing: { send: { type: 'body', property: 'comment' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create']) },
		options: [
			{
				displayName: 'Mention User IDs',
				name: 'mentionData',
				type: 'string',
				default: '',
				placeholder: 'e.g. 2,5',
				description: 'Comma-separated WordPress user IDs to mention. Each must be a board member.',
				routing: {
					send: {
						type: 'body',
						property: 'mentionData',
						value: '={{ $value.split(",").map(id => Number(id.trim())).filter(id => id) }}',
					},
				},
			},
			{
				displayName: 'Reply To Comment ID',
				name: 'parentId',
				type: 'number',
				default: 0,
				description: 'ID of a comment on the same task. Makes this comment a reply.',
				routing: { send: { type: 'body', property: 'parent_id' } },
			},
		],
	},
	...getManyFields(show(['getAll']), { pageSize: COMMENT_PAGE_SIZE }),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				displayName: 'Sort',
				name: 'sort',
				description: 'Order of the comments: newest or oldest first',
				type: 'options',
				options: [
					{ name: 'Newest First', value: 'newest' },
					{ name: 'Oldest First', value: 'oldest' },
				],
				default: 'newest',
				routing: { send: { type: 'query', property: 'filter' } },
			},
		],
	},
	...outputFields(show(['create', 'getAll', 'update'])),
];
