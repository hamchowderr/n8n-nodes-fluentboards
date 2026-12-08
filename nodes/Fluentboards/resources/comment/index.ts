import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { COMMENT_SIMPLE_FIELDS, boardLocator, taskLocator } from '../../shared/descriptions';
import {
	binaryField,
	binaryUpload,
	getManyFields,
	operationRouting,
	outputFields,
	moveOptional,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['comment'], operation });
const COMMENT_PATH = '/projects/{boardId}/tasks/comments/{commentId}';
const REPLY_PATH = '/projects/{boardId}/tasks/reply/{replyId}';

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
			name: 'Delete Reply',
			value: 'deleteReply',
			action: 'Delete comment reply',
			description: 'Permanently remove one of your replies and its images',
			routing: operationRouting({ method: 'DELETE', path: REPLY_PATH, deleted: true }),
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
			name: 'Toggle Private',
			value: 'togglePrivacy',
			action: 'Toggle comment private',
			description:
				"Make one of your public comments private, or a private one public. The result's 'privacy' shows the new state.",
			routing: operationRouting({
				method: 'PUT',
				path: `${COMMENT_PATH}/privacy`,
				rootProperty: 'comment',
				simplifyFields: ['id', 'privacy'],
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
		{
			name: 'Update Reply',
			value: 'updateReply',
			action: 'Update comment reply',
			description: 'Change the text of one of your replies. Returns the new text.',
			routing: operationRouting({
				method: 'PUT',
				path: REPLY_PATH,
				simplifyFields: ['description', 'message'],
			}),
		},
		{
			name: 'Upload Image',
			value: 'uploadImage',
			action: 'Upload comment image',
			description:
				"Upload an image from a binary field for use in a comment. Returns the file with its 'public_url'.",
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/tasks/{taskId}/comment-image-upload',
				rootProperty: 'imageAttachment',
				preSend: [binaryUpload('file')],
				simplifyFields: ['id', 'object_type', 'title', 'attachment_type', 'file_size', 'public_url'],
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

export const commentFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: {
			show: show([
				'create',
				'delete',
				'deleteReply',
				'getAll',
				'togglePrivacy',
				'update',
				'updateReply',
				'uploadImage',
			]),
		},
	},
	{ ...taskLocator, displayOptions: { show: show(['create', 'getAll', 'uploadImage']) } },
	{ ...commentIdField, displayOptions: { show: show(['delete', 'togglePrivacy', 'update']) } },
	{
		displayName: 'Reply ID',
		name: 'replyId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 8',
		description: "ID of the reply, from the 'replies' of Get Many or the output of Create",
		displayOptions: { show: show(['deleteReply', 'updateReply']) },
	},
	binaryField(show(['uploadImage'])),
	{
		displayName: 'Comment',
		name: 'comment',
		description: 'Text of the comment. Plain text or simple HTML.',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. Ready for review',
		displayOptions: { show: show(['create', 'update', 'updateReply']) },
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
	{
		displayName: 'Mention User IDs',
		name: 'mentionData',
		type: 'string',
		default: '',
		placeholder: 'e.g. 2,5',
		description: 'Comma-separated WordPress user IDs to mention. Each must be a board member.',
		displayOptions: { show: show(['updateReply']) },
		routing: {
			send: {
				type: 'body',
				property: 'mentionData',
				value: '={{ $value ? $value.split(",").map(id => Number(id.trim())).filter(id => id) : undefined }}',
			},
		},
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
	...outputFields(
		show(['create', 'getAll', 'togglePrivacy', 'update', 'updateReply', 'uploadImage']),
	),
], [
	{ collection: 'options', resource: 'comment', operations: ['updateReply'], names: ['mentionData'] },
]);
