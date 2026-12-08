import type { INodeProperties } from 'n8n-workflow';
import { STAGE_SIMPLE_FIELDS, boardLocator, stageLocator } from '../../shared/descriptions';
import {
	byName,
	getManyFields,
	operationRouting,
	outputFields,
	propertyUpdates,
	moveOptional,
} from '../../shared/routing';
import {
	STAGE_EXTRA_OPERATIONS,
	STAGE_EXTRA_WITH_STAGE,
	stageExtraFields,
	stageExtraOptions,
} from './extras';

const show = (operation: string[]) => ({ resource: ['stage'], operation });
const STAGE_PATH = '/projects/{boardId}/update-stage-property/{stageId}';

export const stageOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['stage'] } },
	options: [
		...stageExtraOptions,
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
			description:
				'Add a new stage (column) to a board. Returns every stage FluentBoards changed: the new one and any whose position moved.',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/stage-create',
				rootProperty: 'updatedStages',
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
	].sort(byName),
	default: 'create',
};

const statusOptions = [
	{ name: 'Closed', value: 'closed' },
	{ name: 'Open', value: 'open' },
];

export const stageFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: {
			show: show(['archive', 'create', 'getAll', 'restore', 'update', ...STAGE_EXTRA_OPERATIONS]),
		},
	},
	{
		...stageLocator,
		displayOptions: { show: show(['archive', 'restore', 'update', ...STAGE_EXTRA_WITH_STAGE]) },
	},
	...stageExtraFields,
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
	...outputFields(show(['archive', 'create', 'getAll', 'restore', 'update', ...STAGE_EXTRA_OPERATIONS])),
], [
	{ collection: 'options', resource: 'stage', operations: ['getTaskPositions'], names: ['positionTaskId'] },
]);
