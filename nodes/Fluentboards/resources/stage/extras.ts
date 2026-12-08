import type {
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import { STAGE_SIMPLE_FIELDS, TASK_SIMPLE_FIELDS, stageLocator } from '../../shared/descriptions';
import { getManyFields, idList, idValue, operationRouting } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['stage'], operation });
const BOARD = '/projects/{boardId}';
const STAGE_TASKS = `${BOARD}/stage/{stageId}`;

/** preSend: Reorder sends every stage ID in the new order as `list`. */
export async function stageReorderBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return { ...requestOptions, body: { list: idList(this, 'stageIds', 'Stage IDs') } };
}

/** preSend: Move sends the stage as `stageId` with its new 1-based position. */
export async function stageMoveBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		body: {
			stageId: idValue(this, 'stageId'),
			newPosition: this.getNodeParameter('newPosition') as number,
		},
	};
}

/** preSend: Move All Tasks names the source and the target stage. */
export async function stageMoveAllBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return {
		...requestOptions,
		body: { oldStageId: idValue(this, 'stageId'), newStageId: idValue(this, 'targetStageId') },
	};
}

export const stageExtraOptions: INodePropertyOptions[] = [
	{
		name: 'Archive All Tasks',
		value: 'archiveAllTasks',
		action: 'Archive all tasks in stage',
		description: 'Archive every active task in a stage. Returns the archived tasks.',
		routing: operationRouting({
			method: 'PUT',
			path: `${STAGE_TASKS}/archive-all-task`,
			rootProperty: 'updatedTasks',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Archived',
		value: 'getArchived',
		action: 'Get archived stages',
		description: 'List the archived stages of a board, newest first',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/archived-stages`,
			qs: { per_page: 50 },
			rootProperty: 'stages.data',
			simplifyFields: STAGE_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Task Positions',
		value: 'getTaskPositions',
		action: 'Get task positions in stage',
		description:
			'List the slots a task can be dropped into in a stage, each with the IDs of the tasks before and after it',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/stage-task-available-positions/{stageId}`,
			rootProperty: 'moveTargets',
			simplifyFields: ['key', 'label', 'prevTaskId', 'nextTaskId', 'isCurrent'],
		}),
	},
	{
		name: 'Move',
		value: 'move',
		action: 'Move stage',
		description: 'Move one stage to a new position. Returns every stage whose position changed.',
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/drag-stage`,
			rootProperty: 'updatedStages',
			preSend: [stageMoveBody],
			simplifyFields: STAGE_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Move All Tasks',
		value: 'moveAllTasks',
		action: 'Move all tasks to another stage',
		description:
			'Move every active task of a stage to the end of another stage. Returns the moved tasks.',
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/stage-move-all-task`,
			rootProperty: 'updatedTasks',
			preSend: [stageMoveAllBody],
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Reorder',
		value: 'reorder',
		action: 'Reorder stages',
		description: 'Put all stages of a board in a new order. Returns the stages FluentBoards moved.',
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/re-position-stages`,
			rootProperty: 'updatedStages',
			preSend: [stageReorderBody],
			simplifyFields: STAGE_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Sort Tasks',
		value: 'sortTasks',
		action: 'Sort tasks in stage',
		description: 'Reorder the active tasks of a stage by a field. Returns the tasks in their new order.',
		routing: operationRouting({
			method: 'PUT',
			path: `${STAGE_TASKS}/sort-task`,
			rootProperty: 'updatedTasks',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Toggle Public',
		value: 'togglePublic',
		action: 'Toggle stage public',
		description:
			"Make a private stage public, or a public stage private. The result's 'settings.is_public' shows the new state.",
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/stage-view/{stageId}`,
			rootProperty: 'stage',
			simplifyFields: STAGE_SIMPLE_FIELDS,
		}),
	},
];

/** Operations of this file that need the 'Stage' picker. */
export const STAGE_EXTRA_WITH_STAGE = [
	'archiveAllTasks',
	'getTaskPositions',
	'move',
	'moveAllTasks',
	'sortTasks',
	'togglePublic',
];

/** Every operation of this file (for the 'Board' picker and the Output option). */
export const STAGE_EXTRA_OPERATIONS = stageExtraOptions.map((option) => String(option.value));

export const stageExtraFields: INodeProperties[] = [
	{
		...stageLocator,
		displayName: 'Target Stage',
		name: 'targetStageId',
		description: "The stage that receives the tasks, on the board in 'Board'",
		displayOptions: { show: show(['moveAllTasks']) },
	},
	{
		displayName: 'Position',
		name: 'newPosition',
		type: 'number',
		typeOptions: { minValue: 1 },
		required: true,
		default: 1,
		description: 'New place among the active stages, starting at 1',
		displayOptions: { show: show(['move']) },
	},
	{
		displayName: 'Stage IDs',
		name: 'stageIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 4, 2, 3, 1',
		description:
			"Every active stage ID of the board, comma-separated, in the new order. 'Get Many' lists them.",
		displayOptions: { show: show(['reorder']) },
	},
	{
		displayName: 'Sort By',
		name: 'order',
		type: 'options',
		required: true,
		options: [
			{ name: 'Created At', value: 'created_at' },
			{ name: 'Due Date', value: 'due_at' },
			{ name: 'Position', value: 'position' },
			{ name: 'Priority', value: 'priority' },
			{ name: 'Title', value: 'title' },
		],
		default: 'position',
		description: 'Field to sort the tasks by. Sorting by due date ascending puts tasks without one last.',
		displayOptions: { show: show(['sortTasks']) },
		routing: { send: { type: 'body', property: 'order' } },
	},
	{
		displayName: 'Direction',
		name: 'orderBy',
		type: 'options',
		required: true,
		options: [
			{ name: 'Ascending', value: 'ASC' },
			{ name: 'Descending', value: 'DESC' },
		],
		default: 'ASC',
		description: 'Sort direction',
		displayOptions: { show: show(['sortTasks']) },
		routing: { send: { type: 'body', property: 'orderBy' } },
	},
	{
		displayName: 'Task ID',
		name: 'positionTaskId',
		type: 'number',
		default: 0,
		description:
			'The task being moved, if it is already in this stage: it is left out of the slots and its current slot is marked. 0 for none.',
		displayOptions: { show: show(['getTaskPositions']) },
		routing: {
			send: { type: 'query', property: 'task_id', value: '={{ $value || undefined }}' },
		},
	},
	...getManyFields(show(['getArchived']), { pageSize: 50 }),
];
