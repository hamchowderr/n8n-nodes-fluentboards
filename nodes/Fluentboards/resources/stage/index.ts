import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { STAGE_SIMPLE_FIELDS, boardLocator, stageLocator } from '../../shared/descriptions';
import { getManyFields, operationRouting, outputFields, propertyUpdates } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['stage'], operation });
const STAGE_PATH = '/projects/{boardId}/update-stage-property/{stageId}';

/**
 * postReceive: creating a stage returns every stage of the board
 * (`updatedStages`). The new stage is the one with the highest ID.
 */
export async function pickNewStage(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const stages = items[0]?.json?.updatedStages;
	if (!Array.isArray(stages) || stages.length === 0) return items;
	const newest = (stages as IDataObject[]).reduce((a, b) => (Number(b.id) > Number(a.id) ? b : a));
	return [{ json: newest }];
}

export const stageOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['stage'] } },
	options: [
		{
			name: 'Archive',
			value: 'archive',
			action: 'Archive stage',
			description: 'Move a stage and its tasks to the archive',
			routing: operationRouting({
				method: 'PUT',
				path: '/projects/{boardId}/archive-stage/{stageId}',
				rootProperty: 'updatedStage',
				simplifyFields: STAGE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create stage',
			description: 'Add a new stage (column) to a board',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/stage-create',
				postReceive: [pickNewStage],
				simplifyFields: STAGE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many stages',
			description: 'List the active stages of a board',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}',
				rootProperty: 'board.stages',
				simplifyFields: STAGE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Restore',
			value: 'restore',
			action: 'Restore stage',
			description: 'Bring an archived stage back',
			routing: operationRouting({
				method: 'PUT',
				path: '/projects/{boardId}/restore-stage/{stageId}',
				rootProperty: 'updatedStage',
				simplifyFields: STAGE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update stage',
			description: "Change a stage's title, colors or default task status",
			routing: operationRouting({
				method: 'PUT',
				path: STAGE_PATH,
				rootProperty: 'stage',
				simplifyFields: STAGE_SIMPLE_FIELDS,
				preSend: [
					propertyUpdates('updateFields', STAGE_PATH, {
						backgroundColor: 'bg_color',
						color: 'color',
						defaultTaskStatus: 'status',
						title: 'title',
					}),
				],
			}),
		},
	],
	default: 'create',
};

const statusOptions = [
	{ name: 'Closed', value: 'closed' },
	{ name: 'Open', value: 'open' },
];

export const stageFields: INodeProperties[] = [
	{
		...boardLocator,
		displayOptions: { show: show(['archive', 'create', 'getAll', 'restore', 'update']) },
	},
	{ ...stageLocator, displayOptions: { show: show(['archive', 'restore', 'update']) } },
	{
		displayName: 'Title',
		name: 'title',
		description: 'Name of the new stage (column)',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. In Review',
		displayOptions: { show: show(['create']) },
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
				displayName: 'Default Task Status',
				name: 'status',
				type: 'options',
				options: statusOptions,
				default: 'open',
				description: 'Status of tasks created in this stage',
				routing: { send: { type: 'body', property: 'status' } },
			},
			{
				displayName: 'Position',
				name: 'position',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
				description: 'Place among the active stages, starting at 1. Defaults to the end.',
				routing: { send: { type: 'body', property: 'position' } },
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
				displayName: 'Background Color',
				name: 'backgroundColor',
				description: 'Background color of the stage header',
				type: 'color',
				default: '',
			},
			{
				displayName: 'Default Task Status',
				name: 'defaultTaskStatus',
				type: 'options',
				options: statusOptions,
				default: 'open',
				description: 'Status of tasks created in this stage',
			},
			{
				displayName: 'Text Color',
				name: 'color',
				description: 'Text color of the stage header',
				type: 'color',
				default: '',
			},
			{
				displayName: 'Title',
				name: 'title',
				description: 'New name for the stage',
				type: 'string',
				default: '',
				placeholder: 'e.g. In Review',
			},
		],
	},
	...getManyFields(show(['getAll']), { paginated: false }),
	...outputFields(show(['archive', 'create', 'getAll', 'restore', 'update'])),
];
