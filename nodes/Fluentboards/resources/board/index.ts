import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { BOARD_SIMPLE_FIELDS, boardLocator } from '../../shared/descriptions';
import { byName, getManyFields, moveOptional, operationRouting, outputFields } from '../../shared/routing';
import {
	BOARD_EXTRA_OPERATIONS,
	BOARD_EXTRA_WITH_BOARD,
	boardExtraFields,
	boardExtraOptions,
} from './extras';

const show = (operation: string[]) => ({ resource: ['board'], operation });
const GET_PATH = '/projects/{boardId}';

/** preSend: new boards are task boards (`to-do`); roadmap boards need an add-on. */
export async function boardType(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body = { ...((requestOptions.body as IDataObject) ?? {}) };
	const board = { type: 'to-do', ...((body.board as IDataObject) ?? {}) };
	return { ...requestOptions, body: { ...body, board } };
}

export const boardOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['board'] } },
	options: [
		...boardExtraOptions,
		{
			name: 'Archive',
			value: 'archive',
			action: 'Archive board',
			description: 'Move a board to the archive',
			routing: operationRouting({
				method: 'PUT',
				path: `${GET_PATH}/archive-board`,
				rootProperty: 'board',
				simplifyFields: BOARD_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create board',
			description: 'Add a new board',
			routing: operationRouting({
				method: 'POST',
				path: '/projects',
				rootProperty: 'board',
				simplifyFields: BOARD_SIMPLE_FIELDS,
				preSend: [boardType],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete board',
			description: 'Permanently remove a board with its stages and tasks',
			routing: operationRouting({ method: 'DELETE', path: GET_PATH, deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get board',
			description: 'Retrieve a board by ID, with its stages, labels and members',
			routing: operationRouting({
				method: 'GET',
				path: GET_PATH,
				rootProperty: 'board',
				simplifyFields: BOARD_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many boards',
			description: 'List the boards the user can access',
			routing: operationRouting({
				method: 'GET',
				path: '/projects',
				rootProperty: 'boards.data',
				simplifyFields: BOARD_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Restore',
			value: 'restore',
			action: 'Restore board',
			description: 'Bring an archived board back',
			routing: operationRouting({
				method: 'PUT',
				path: `${GET_PATH}/restore-board`,
				rootProperty: 'board',
				simplifyFields: BOARD_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update board',
			description: "Change a board's title or description",
			routing: operationRouting({
				method: 'PUT',
				path: GET_PATH,
				rootProperty: 'board',
				simplifyFields: BOARD_SIMPLE_FIELDS,
			}),
		},
	].sort(byName),
	default: 'create',
};

export const boardFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: {
			show: show(['archive', 'delete', 'get', 'restore', 'update', ...BOARD_EXTRA_WITH_BOARD]),
		},
	},
	...boardExtraFields,
	{
		displayName: 'Title',
		name: 'title',
		description: 'Name of the new board',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Website Launch',
		displayOptions: { show: show(['create', 'createWithTask']) },
		routing: { send: { type: 'body', property: 'board.title' } },
	},
	{
		displayName: 'Title',
		name: 'title',
		description:
			'Title of the board. FluentBoards requires it on every update, so send the current title to keep it.',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Website Launch',
		displayOptions: { show: show(['update']) },
		routing: { send: { type: 'body', property: 'title' } },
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
				displayName: 'Currency',
				name: 'currency',
				type: 'string',
				default: '',
				placeholder: 'e.g. USD',
				description: 'Three-letter currency code',
				routing: { send: { type: 'body', property: 'board.currency' } },
			},
			{
				displayName: 'Description',
				name: 'description',
				description: 'What the board is for',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				placeholder: 'e.g. Everything for the spring launch',
				routing: { send: { type: 'body', property: 'board.description' } },
			},
			{
				displayName: 'FluentCRM Contact ID',
				name: 'crmContactId',
				type: 'number',
				default: 0,
				description: 'ID of a FluentCRM contact to link to the board (needs FluentCRM on the site)',
				routing: { send: { type: 'body', property: 'board.crm_contact_id' } },
			},
			{
				displayName: 'Folder ID',
				name: 'folderId',
				type: 'number',
				default: 0,
				description: 'ID of the folder to put the board in',
				routing: { send: { type: 'body', property: 'folder_id' } },
			},
			{
				displayName: 'Stage Names',
				name: 'stages',
				type: 'string',
				default: '',
				placeholder: 'e.g. To Do, Doing, Done',
				description: 'Comma-separated names of the stages to create, in order',
				routing: {
					send: {
						type: 'body',
						property: 'stages',
						value:
							'={{ $value.split(",").map(name => name.trim()).filter(name => name).map(title => ({ title })) }}',
					},
				},
			},
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['update']) },
		options: [
			{
				displayName: 'Description',
				name: 'description',
				description: 'New description for the board',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				placeholder: 'e.g. Everything for the spring launch',
				routing: { send: { type: 'body', property: 'description' } },
			},
		],
	},
	...getManyFields(show(['getAll'])),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				displayName: 'Folder ID',
				name: 'folderId',
				type: 'number',
				default: 0,
				description: 'Only boards in this folder',
				routing: { send: { type: 'query', property: 'fid' } },
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. launch',
				description: 'Only boards whose title contains this text',
				routing: { send: { type: 'query', property: 'searchInput' } },
			},
			{
				displayName: 'Show',
				name: 'option',
				description: 'Which boards to list: active (default), archived or pinned',
				type: 'options',
				options: [
					{ name: 'Active Boards', value: 'active' },
					{ name: 'Archived Boards', value: 'archived' },
					{ name: 'Pinned Boards', value: 'pinned' },
				],
				default: 'active',
				routing: { send: { type: 'query', property: 'option' } },
			},
		],
	},
	...outputFields(
		show(['archive', 'create', 'get', 'getAll', 'restore', 'update', ...BOARD_EXTRA_OPERATIONS]),
	),
], [
	{ collection: 'options', resource: 'board', operations: ['getChanges'], names: ['since', 'includeArchived'] },
	{ collection: 'filters', resource: 'board', operations: ['search'], names: ['searchInput'] },
]);
