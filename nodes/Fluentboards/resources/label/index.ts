import type { IExecuteSingleFunctions, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
import { LABEL_SIMPLE_FIELDS, boardLocator, labelLocator, taskLocator } from '../../shared/descriptions';
import { getManyFields, idValue, operationRouting, outputFields, moveOptional } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['label'], operation });
const LABEL_PATH = '/projects/{boardId}/labels/{labelId}';

/** preSend: adding a label to a task takes both IDs in the body. */
export async function labelTaskBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		body: { taskId: idValue(this, 'taskId'), labelId: idValue(this, 'labelId') },
	};
}

export const labelOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['label'] } },
	options: [
		{
			name: 'Add to Task',
			value: 'addToTask',
			action: 'Add label to task',
			description: 'Put a board label on a task',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/labels/task',
				rootProperty: 'label',
				preSend: [labelTaskBody],
				simplifyFields: LABEL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create label',
			description: 'Add a new label to a board',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/labels',
				rootProperty: 'label',
				simplifyFields: LABEL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete label',
			description: 'Permanently remove a label from a board and its tasks',
			routing: operationRouting({ method: 'DELETE', path: LABEL_PATH, deleted: true }),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many labels',
			description: 'List the labels of a board',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/labels',
				rootProperty: 'labels',
				simplifyFields: LABEL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many for Task',
			value: 'getManyForTask',
			action: 'Get labels of task',
			description: 'List the labels on a task',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/tasks/{taskId}/labels',
				rootProperty: 'labels',
				simplifyFields: LABEL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Used',
			value: 'getUsed',
			action: 'Get labels used on tasks',
			description: 'List the labels of a board that are on at least one task',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/labels/used-in-tasks',
				rootProperty: 'labels',
				simplifyFields: LABEL_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Remove From Task',
			value: 'removeFromTask',
			action: 'Remove label from task',
			description: 'Take a label off a task; the label stays on the board',
			routing: operationRouting({
				method: 'DELETE',
				path: '/projects/{boardId}/tasks/{taskId}/labels/{labelId}',
				deleted: true,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update label',
			description: "Change a label's title or colors",
			routing: operationRouting({
				method: 'PUT',
				path: LABEL_PATH,
				rootProperty: 'label',
				simplifyFields: LABEL_SIMPLE_FIELDS,
			}),
		},
	],
	default: 'create',
};

const createColorFields: INodeProperties[] = [
	{
		displayName: 'Background Color',
		name: 'backgroundColor',
		description: 'Background color of the label',
		type: 'color',
		required: true,
		default: '#4BCE97',
		routing: { send: { type: 'body', property: 'bg_color' } },
	},
	{
		displayName: 'Text Color',
		name: 'textColor',
		description: 'Text color of the label',
		type: 'color',
		required: true,
		default: '#1D2125',
		routing: { send: { type: 'body', property: 'color' } },
	},
];

const updateColorFields: INodeProperties[] = [
	{
		displayName: 'Background Color',
		name: 'backgroundColor',
		description: 'New background color of the label',
		type: 'color',
		default: '',
		routing: { send: { type: 'body', property: 'bg_color' } },
	},
	{
		displayName: 'Text Color',
		name: 'textColor',
		description: 'New text color of the label',
		type: 'color',
		default: '',
		routing: { send: { type: 'body', property: 'color' } },
	},
];

export const labelFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: {
			show: show([
				'addToTask',
				'create',
				'delete',
				'getAll',
				'getManyForTask',
				'getUsed',
				'removeFromTask',
				'update',
			]),
		},
	},
	{
		...taskLocator,
		displayOptions: { show: show(['addToTask', 'getManyForTask', 'removeFromTask']) },
	},
	{
		...labelLocator,
		displayOptions: { show: show(['addToTask', 'delete', 'removeFromTask', 'update']) },
	},
	...createColorFields.map((field) => ({ ...field, displayOptions: { show: show(['create']) } })),
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		default: '',
		placeholder: 'e.g. Bug',
		description: 'Label text. Leave out for a color-only label.',
		displayOptions: { show: show(['create']) },
		routing: { send: { type: 'body', property: 'label' } },
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['update']) },
		options: [
			...updateColorFields,
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				placeholder: 'e.g. Bug',
				description: 'New text of the label',
				routing: { send: { type: 'body', property: 'label' } },
			},
		],
	},
	...getManyFields(show(['getAll', 'getManyForTask', 'getUsed']), { paginated: false }),
	...outputFields(show(['addToTask', 'create', 'getAll', 'getManyForTask', 'getUsed', 'update'])),
], [
	{ collection: 'options', resource: 'label', operations: ['create'], names: ['title'] },
]);
