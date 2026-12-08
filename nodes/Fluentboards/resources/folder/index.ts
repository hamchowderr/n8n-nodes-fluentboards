import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { FOLDER_SIMPLE_FIELDS, folderLocator } from '../../shared/descriptions';
import {
	getManyFields,
	idValue,
	operationRouting,
	outputFields,
	refetch,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['folder'], operation });
const FOLDER_PATH = '/admin/folders/{folderId}';

/** postReceive: FluentBoards answers a missing folder with `folder: null`, not a 404. */
export async function folderFound(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	if (items.length > 0) return items;
	const itemIndex = this.getItemIndex();
	throw new NodeOperationError(
		this.getNode(),
		`The folder in 'Folder' wasn't found [item ${itemIndex}]`,
		{ description: 'Pick the folder from the list or check its ID.', itemIndex },
	);
}

/** preSend: the folder create body, with the optional color and parent folder. */
export async function folderCreateBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const additional = (this.getNodeParameter('additionalFields', {}) as IDataObject) ?? {};
	const body: IDataObject = { title: this.getNodeParameter('title') as string };
	if (additional.color) body.color = additional.color;
	if (additional.parentId) body.parent_id = additional.parentId;
	return { ...requestOptions, body };
}

/** preSend: Add Boards sends `board_ids`, Remove Board sends one `board_id`. */
export async function folderBoardsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const operation = this.getNodeParameter('operation') as string;
	if (operation === 'removeBoard') {
		return { ...requestOptions, body: { board_id: idValue(this, 'folderBoardId') } };
	}
	const ids = (this.getNodeParameter('folderBoardIds', []) as Array<string | number>).map(Number);
	return { ...requestOptions, body: { board_ids: ids } };
}

export const folderOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['folder'] } },
	options: [
		{
			name: 'Add Boards',
			value: 'addBoards',
			action: 'Add boards to folder',
			description: 'Move boards into a folder; each board leaves any folder it was in. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({
				method: 'POST',
				path: `${FOLDER_PATH}/add-board`,
				preSend: [folderBoardsBody],
				postReceive: [refetch(FOLDER_PATH, 'folder')],
				simplifyFields: FOLDER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create folder',
			description: 'Add a folder to group boards in the board list. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({
				method: 'POST',
				path: '/admin/folders',
				rootProperty: 'folder',
				preSend: [folderCreateBody],
				simplifyFields: FOLDER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete folder',
			description: 'Permanently remove a folder; its boards are kept. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({ method: 'DELETE', path: FOLDER_PATH, deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get folder',
			description: 'Retrieve a folder with the IDs of its boards. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({
				method: 'GET',
				path: FOLDER_PATH,
				rootProperty: 'folder',
				postReceive: [folderFound],
				simplifyFields: FOLDER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many folders',
			description: 'List the folders you can see, newest first. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({
				method: 'GET',
				path: '/admin/folders',
				rootProperty: 'folders',
				simplifyFields: FOLDER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Remove Board',
			value: 'removeBoard',
			action: 'Remove board from folder',
			description: 'Take a board out of a folder; the board is kept. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({
				method: 'POST',
				path: `${FOLDER_PATH}/remove-board`,
				preSend: [folderBoardsBody],
				postReceive: [refetch(FOLDER_PATH, 'folder')],
				simplifyFields: FOLDER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update folder',
			description: 'Rename a folder. Needs a WordPress or FluentBoards admin.',
			routing: operationRouting({
				method: 'PUT',
				path: FOLDER_PATH,
				rootProperty: 'folder',
				simplifyFields: FOLDER_SIMPLE_FIELDS,
			}),
		},
	],
	default: 'getAll',
};

export const folderFields: INodeProperties[] = [
	{
		...folderLocator,
		displayOptions: { show: show(['addBoards', 'delete', 'get', 'removeBoard', 'update']) },
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Client Projects',
		description: 'Name of the folder, at most 50 characters',
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Client Projects',
		description: 'New name of the folder',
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
				displayName: 'Color',
				name: 'color',
				type: 'color',
				default: '',
				description: 'Background color of the folder',
			},
			{
				displayName: 'Parent Folder ID',
				name: 'parentId',
				type: 'number',
				default: 0,
				description: 'ID of a folder to create this one inside',
			},
		],
	},
	{
		displayName: 'Board Names or IDs',
		name: 'folderBoardIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getBoards' },
		required: true,
		default: [],
		description:
			'Boards to move into the folder. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['addBoards']) },
	},
	{
		displayName: 'Board Name or ID',
		name: 'folderBoardId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getBoards' },
		required: true,
		default: '',
		description:
			'Board to take out of the folder. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['removeBoard']) },
	},
	...getManyFields(show(['getAll']), { paginated: false }),
	...outputFields(show(['addBoards', 'create', 'get', 'getAll', 'removeBoard', 'update'])),
];
