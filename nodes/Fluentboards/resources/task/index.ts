import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	PreSendAction,
} from 'n8n-workflow';
import {
	ACTIVITY_SIMPLE_FIELDS,
	TASK_SIMPLE_FIELDS,
	boardLocator,
	priorityOptions,
	stageLocator,
	taskLocator,
} from '../../shared/descriptions';
import {
	addToBody,
	dateParameter,
	byName,
	getManyFields,
	idList,
	idValue,
	moveOptional,
	operationRouting,
	optionalParameter,
	propertyUpdates,
	outputFields,
} from '../../shared/routing';
import { fluentApiRequest, getPath } from '../../shared/transport';
import {
	TASK_EXTRA_OPERATIONS,
	TASK_EXTRA_WITH_OUTPUT,
	TASK_EXTRA_WITH_STAGE,
	TASK_EXTRA_WITH_TASK,
	taskExtraFields,
	taskExtraOptions,
} from './extras';

const show = (operation: string[]) => ({ resource: ['task'], operation });
const TASK_PATH = '/projects/{boardId}/tasks/{taskId}';

const DATE_LABELS: Record<string, string> = {
	due_at: 'Due Date',
	started_at: 'Start Date',
	remind_at: 'Reminder Date',
};

/**
 * preSend: builds the `task` object FluentBoards expects on create. The board
 * and stage come from the resource locators; dates are converted to site time.
 */
export async function taskCreateBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const additional = (this.getNodeParameter('additionalFields', {}) as IDataObject) ?? {};
	const task: IDataObject = {
		title: this.getNodeParameter('title') as string,
		board_id: idValue(this, 'boardId'),
		stage_id: idValue(this, 'stageId'),
	};
	if (additional.description) task.description = additional.description;
	if (additional.priority !== undefined) task.priority = additional.priority;
	if (additional.crmContactId) task.crm_contact_id = additional.crmContactId;
	if (additional.position) task.position = additional.position;
	if (Array.isArray(additional.assignees) && additional.assignees.length) {
		task.assignees = additional.assignees;
	}
	if (Array.isArray(additional.labels) && additional.labels.length) {
		task.labels = additional.labels;
	}
	if (additional.dueDate) task.due_at = dateParameter(this, 'Due Date', additional.dueDate);
	if (additional.startDate) {
		task.started_at = dateParameter(this, 'Start Date', additional.startDate);
	}
	return { ...requestOptions, body: { task } };
}

/** preSend: the move route takes the target stage and position as camelCase body keys. */
export async function taskMoveBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = (this.getNodeParameter('moveOptions', {}) as IDataObject) ?? {};
	const body: IDataObject = {
		newStageId: idValue(this, 'stageId'),
		newIndex: (options.position as number | undefined) ?? 1,
	};
	if (options.targetBoardId) body.newBoardId = options.targetBoardId;
	return { ...requestOptions, body };
}

/** preSend: the clone route needs every copy flag; Pro-only parts default to off. */
export async function taskCloneBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = (this.getNodeParameter('cloneOptions', {}) as IDataObject) ?? {};
	const flag = (name: string, fallback: boolean) =>
		options[name] === undefined ? fallback : options[name] === true;
	return {
		...requestOptions,
		body: {
			title: this.getNodeParameter('title') as string,
			stage_id: idValue(this, 'stageId'),
			assignee: flag('copyAssignees', true),
			label: flag('copyLabels', true),
			comment: flag('copyComments', false),
			subtask: flag('copySubtasks', false),
			attachment: flag('copyAttachments', false),
		},
	};
}

/** Parses a comma-separated or array ID parameter into numbers. */

/**
 * preSend factory for Add Assignees / Remove Assignees. FluentBoards' task
 * update toggles each ID in `assignees`, so the task is read first (documented
 * GET) and only the IDs that need to change are sent. When nothing needs to
 * change, the request becomes that same GET, so the task is still returned.
 */
export function assigneeChange(add: boolean): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const wanted = idList(this, 'memberIds', 'Assignee Names or IDs');
		const url = String(requestOptions.url);
		const response = await fluentApiRequest.call(this, 'GET', url, {}, undefined, {
			itemIndex: this.getItemIndex(),
		});
		const assignees = getPath(response, 'task.assignees');
		const current = (Array.isArray(assignees) ? (assignees as IDataObject[]) : []).map((user) =>
			Number(user.ID),
		);
		const toggle = wanted.filter((id) => (add ? !current.includes(id) : current.includes(id)));
		if (toggle.length === 0) return { ...requestOptions, method: 'GET', body: undefined };
		return { ...requestOptions, body: { property: 'assignees', value: toggle } };
	};
}

/** preSend: builds the bulk action body from the chosen action's parameters. */
export async function taskBulkBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const action = this.getNodeParameter('bulkAction') as string;
	const body: IDataObject = { task_ids: idList(this, 'taskIds', 'Task IDs'), action };
	if (action === 'move_tasks') {
		body.target_stage_id = this.getNodeParameter('targetStageId') as number;
		const targetBoard = optionalParameter(this, 'targetBoardId', 'options', 0) as number;
		if (targetBoard) body.target_board_id = targetBoard;
	} else if (action === 'change_priority') {
		body.priority = this.getNodeParameter('bulkPriority', '') as string;
	} else if (action === 'assign_members') {
		body.user_ids = idList(this, 'memberIds', 'Member Names or IDs');
	} else if (action === 'add_labels') {
		body.label_ids = idList(this, 'labelIds', 'Label Names or IDs');
	}
	return { ...requestOptions, body };
}

/** Converts an Update Fields value to what the task's `property` expects. */
function taskValue(context: IExecuteSingleFunctions, property: string, value: unknown): unknown {
	if (property in DATE_LABELS) return dateParameter(context, DATE_LABELS[property], value);
	if (property === 'archived_at') return value === true ? 'archive' : null;
	return value;
}

export const taskOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['task'] } },
	options: [
		...taskExtraOptions,
		{
			name: 'Add Assignees',
			value: 'addAssignees',
			action: 'Add assignees to task',
			description: 'Assign board members to a task; members already assigned stay assigned',
			routing: operationRouting({
				method: 'PUT',
				path: TASK_PATH,
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
				preSend: [assigneeChange(true)],
			}),
		},
		{
			name: 'Bulk Action',
			value: 'bulkAction',
			action: 'Run bulk action on tasks',
			description: 'Move, archive, prioritise, assign or label up to 150 tasks of a board at once',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/tasks/bulk-actions',
				preSend: [taskBulkBody],
				simplifyFields: ['message', 'successful_tasks', 'failed_tasks', 'moved_to_another_board'],
			}),
		},
		{
			name: 'Clone',
			value: 'clone',
			action: 'Clone task',
			description: 'Copy a task into a stage, with or without its assignees, labels and comments',
			routing: operationRouting({
				method: 'POST',
				path: `${TASK_PATH}/clone-task`,
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
				preSend: [taskCloneBody],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create task',
			description: 'Add a new task to a stage of a board',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/tasks',
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
				preSend: [taskCreateBody],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete task',
			description: 'Permanently remove a task',
			routing: operationRouting({ method: 'DELETE', path: TASK_PATH, deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get task',
			description: 'Retrieve a task with its labels, assignees and stage',
			routing: operationRouting({
				method: 'GET',
				path: TASK_PATH,
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Activities',
			value: 'getActivities',
			action: 'Get task activities',
			description: 'List the activity log of a task, newest first by default',
			routing: operationRouting({
				method: 'GET',
				path: `${TASK_PATH}/activities`,
				rootProperty: 'activities.data',
				simplifyFields: ACTIVITY_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many tasks',
			description: 'List the tasks of a board, with optional filters',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/tasks/filtered',
				rootProperty: 'tasks',
				simplifyFields: TASK_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Move',
			value: 'move',
			action: 'Move task',
			description: 'Move a task to another stage, position or board',
			routing: operationRouting({
				method: 'PUT',
				path: `${TASK_PATH}/move-task`,
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
				preSend: [taskMoveBody],
			}),
		},
		{
			name: 'Pin',
			value: 'pin',
			action: 'Pin task',
			description: 'Pin a task to the top of its stage',
			routing: operationRouting({
				method: 'PUT',
				path: `${TASK_PATH}/pin`,
				rootProperty: 'task',
				simplifyFields: ['id', 'is_pinned'],
				preSend: [addToBody({ pinned: true })],
			}),
		},
		{
			name: 'Remove Assignees',
			value: 'removeAssignees',
			action: 'Remove assignees from task',
			description: 'Unassign board members from a task; members not assigned are ignored',
			routing: operationRouting({
				method: 'PUT',
				path: TASK_PATH,
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
				preSend: [assigneeChange(false)],
			}),
		},
		{
			name: 'Unpin',
			value: 'unpin',
			action: 'Unpin task',
			description: 'Take the pin off a task',
			routing: operationRouting({
				method: 'PUT',
				path: `${TASK_PATH}/pin`,
				rootProperty: 'task',
				simplifyFields: ['id', 'is_pinned'],
				preSend: [addToBody({ pinned: false })],
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update task',
			description: "Change a task's title, status, priority, dates or other details",
			routing: operationRouting({
				method: 'PUT',
				path: TASK_PATH,
				rootProperty: 'task',
				simplifyFields: TASK_SIMPLE_FIELDS,
				preSend: [
					propertyUpdates(
						'updateFields',
						TASK_PATH,
						{
							archived: 'archived_at',
							crmContactId: 'crm_contact_id',
							description: 'description',
							dueDate: 'due_at',
							priority: 'priority',
							reminderDate: 'remind_at',
							startDate: 'started_at',
							status: 'status',
							title: 'title',
						},
						taskValue,
					),
				],
			}),
		},
	].sort(byName),
	default: 'create',
};

/** Task activities come 15 per page whatever `per_page` says. */
const ACTIVITY_PAGE_SIZE = 15;

const TASK_OPERATIONS = [
	'addAssignees',
	'clone',
	'delete',
	'get',
	'getActivities',
	'move',
	'pin',
	'removeAssignees',
	'unpin',
	'update',
];
const ALL_OPERATIONS = [
	...TASK_OPERATIONS,
	'bulkAction',
	'create',
	'getAll',
	...TASK_EXTRA_OPERATIONS,
];

/** Parameters of Clone, Add/Remove Assignees, Bulk Action and Get Activities. */
const extraFields: INodeProperties[] = [
	{
		displayName: 'Clone Options',
		name: 'cloneOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['clone']) },
		options: [
			{
				displayName: 'Copy Assignees',
				name: 'copyAssignees',
				type: 'boolean',
				default: true,
				description: 'Whether the copy gets the same assignees',
			},
			{
				displayName: 'Copy Attachments',
				name: 'copyAttachments',
				type: 'boolean',
				default: false,
				description: 'Whether to copy attachments. Needs FluentBoards Pro.',
			},
			{
				displayName: 'Copy Comments',
				name: 'copyComments',
				type: 'boolean',
				default: false,
				description: 'Whether to copy the comments',
			},
			{
				displayName: 'Copy Labels',
				name: 'copyLabels',
				type: 'boolean',
				default: true,
				description: 'Whether the copy gets the same labels',
			},
			{
				displayName: 'Copy Subtasks',
				name: 'copySubtasks',
				type: 'boolean',
				default: false,
				description: 'Whether to copy subtasks. Needs FluentBoards Pro.',
			},
		],
	},
	{
		displayName: 'Assignee Names or IDs',
		name: 'memberIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getMembers', loadOptionsDependsOn: ['boardId.value'] },
		required: true,
		default: [],
		description:
			'Board members to assign to the task. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['addAssignees']) },
	},
	{
		displayName: 'Assignee Names or IDs',
		name: 'memberIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getMembers', loadOptionsDependsOn: ['boardId.value'] },
		required: true,
		default: [],
		description:
			'Board members to unassign from the task. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['removeAssignees']) },
	},
	{
		displayName: 'Task IDs',
		name: 'taskIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 85,86,87',
		description: "Comma-separated IDs of tasks on the board in 'Board', at most 150",
		displayOptions: { show: show(['bulkAction']) },
	},
	{
		displayName: 'Action',
		name: 'bulkAction',
		type: 'options',
		required: true,
		options: [
			{ name: 'Add Labels', value: 'add_labels', description: 'Put labels on every task' },
			{ name: 'Archive', value: 'archive_tasks', description: 'Archive every task' },
			{
				name: 'Assign Members',
				value: 'assign_members',
				description: 'Assign board members to every task',
			},
			{
				name: 'Change Priority',
				value: 'change_priority',
				description: 'Give every task the same priority',
			},
			{ name: 'Move to Stage', value: 'move_tasks', description: 'Move every task to one stage' },
		],
		default: 'move_tasks',
		description: 'What to do with the tasks',
		displayOptions: { show: show(['bulkAction']) },
	},
	{
		displayName: 'Target Stage ID',
		name: 'targetStageId',
		type: 'number',
		required: true,
		default: 0,
		description: "ID of the stage to move the tasks to (a stage of 'Target Board ID' if set)",
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['move_tasks'] } },
	},
	{
		displayName: 'Target Board ID',
		name: 'targetBoardId',
		type: 'number',
		default: 0,
		description:
			"ID of another board to move the tasks to (Move to Stage only). Leave 0 to stay on this board.",
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['move_tasks'] } },
	},
	{
		displayName: 'Priority',
		name: 'bulkPriority',
		type: 'options',
		required: true,
		options: priorityOptions,
		default: 'high',
		description: 'Priority to give every task',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['change_priority'] } },
	},
	{
		displayName: 'Member Names or IDs',
		name: 'memberIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getMembers', loadOptionsDependsOn: ['boardId.value'] },
		required: true,
		default: [],
		description:
			'Board members to assign to every task. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['assign_members'] } },
	},
	{
		displayName: 'Label Names or IDs',
		name: 'labelIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getLabels', loadOptionsDependsOn: ['boardId.value'] },
		required: true,
		default: [],
		description:
			'Labels to put on every task. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: { ...show(['bulkAction']), bulkAction: ['add_labels'] } },
	},
	{
		displayName: 'Sort',
		name: 'activitySort',
		type: 'options',
		options: [
			{ name: 'Newest First', value: 'newest' },
			{ name: 'Oldest First', value: 'oldest' },
		],
		default: 'newest',
		description: 'Order of the activities',
		displayOptions: { show: show(['getActivities']) },
		routing: { send: { type: 'query', property: 'filter' } },
	},
];

const dateField = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName,
	name,
	type: 'dateTime',
	default: '',
	description: `${description}, in the site's time zone`,
});

export const taskFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: { show: show(ALL_OPERATIONS) },
	},
	{
		...stageLocator,
		displayName: 'Stage',
		displayOptions: { show: show(['clone', 'create', 'move', ...TASK_EXTRA_WITH_STAGE]) },
	},
	{
		...taskLocator,
		displayOptions: { show: show([...TASK_OPERATIONS, ...TASK_EXTRA_WITH_TASK]) },
	},
	...taskExtraFields,
	{
		displayName: 'Title',
		name: 'title',
		description: 'Short name of the task',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Write release notes',
		displayOptions: { show: show(['clone', 'create']) },
	},
	...extraFields,
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create']) },
		options: [
			{
				displayName: 'Assignee Names or IDs',
				name: 'assignees',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getMembers', loadOptionsDependsOn: ['boardId.value'] },
				default: [],
				description:
					'Board members to assign. They also become watchers. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Description',
				name: 'description',
				description: 'Longer details of the task. Plain text or simple HTML.',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				placeholder: 'e.g. Cover the new export options',
			},
			dateField('Due Date', 'dueDate', 'When the task is due'),
			{
				displayName: 'FluentCRM Contact ID',
				name: 'crmContactId',
				type: 'number',
				default: 0,
				description: 'ID of a FluentCRM contact to link to the task (needs FluentCRM on the site)',
			},
			{
				displayName: 'Label Names or IDs',
				name: 'labels',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getLabels', loadOptionsDependsOn: ['boardId.value'] },
				default: [],
				description:
					'Labels to add. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Position',
				name: 'position',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
				description: 'Place in the stage, starting at 1',
			},
			{
				displayName: 'Priority',
				name: 'priority',
				description: 'How urgent the task is',
				type: 'options',
				options: priorityOptions,
				default: '',
			},
			dateField('Start Date', 'startDate', 'When work on the task starts'),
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
				displayName: 'Archived',
				name: 'archived',
				type: 'boolean',
				default: true,
				description: 'Whether the task is archived. Turn off to restore an archived task.',
			},
			{
				displayName: 'Description',
				name: 'description',
				description: 'New details of the task. Plain text or simple HTML.',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				placeholder: 'e.g. Cover the new export options',
			},
			{
				...dateField('Due Date', 'dueDate', 'When the task is due'),
				hint: 'Changing the due date reopens a completed task',
			},
			{
				displayName: 'FluentCRM Contact ID',
				name: 'crmContactId',
				type: 'number',
				default: 0,
				description: 'ID of a FluentCRM contact to link to the task (needs FluentCRM on the site)',
			},
			{
				displayName: 'Priority',
				name: 'priority',
				description: 'New priority of the task',
				type: 'options',
				options: priorityOptions,
				default: '',
			},
			dateField('Reminder Date', 'reminderDate', 'When to send a reminder'),
			dateField('Start Date', 'startDate', 'When work on the task starts'),
			{
				displayName: 'Status',
				name: 'status',
				description: 'Open or Closed (completed)',
				type: 'options',
				options: [
					{ name: 'Completed', value: 'closed' },
					{ name: 'Open', value: 'open' },
				],
				default: 'closed',
			},
			{
				displayName: 'Title',
				name: 'title',
				description: 'New title for the task',
				type: 'string',
				default: '',
				placeholder: 'e.g. Write release notes',
			},
		],
	},
	{
		displayName: 'Move Options',
		name: 'moveOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['move']) },
		options: [
			{
				displayName: 'Position',
				name: 'position',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
				description: 'Place in the target stage, starting at 1. Defaults to the top.',
			},
			{
				displayName: 'Target Board ID',
				name: 'targetBoardId',
				type: 'number',
				default: 0,
				description:
					"ID of another board to move the task to. 'Stage' must then be a stage of that board, entered by ID.",
			},
		],
	},
	...getManyFields(show(['getAll']), { paginated: false }),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll', 'getTable']) },
		options: [
			{
				displayName: 'Assignee Names or IDs',
				name: 'assignee',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getMembers', loadOptionsDependsOn: ['boardId.value'] },
				default: [],
				description:
					'Only tasks assigned to these members. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'query', property: 'assignee' } },
			},
			{
				displayName: 'Due',
				name: 'dueDate',
				description: 'Only tasks due in this period',
				type: 'multiOptions',
				options: [
					{ name: 'Next Week', value: 'next-week' },
					{ name: 'No Dates', value: 'no-dates' },
					{ name: 'Overdue', value: 'overdue' },
					{ name: 'This Month', value: 'this-month' },
					{ name: 'This Week', value: 'this-week' },
					{ name: 'Today', value: 'today' },
					{ name: 'Upcoming', value: 'upcoming' },
				],
				default: [],
				routing: { send: { type: 'query', property: 'due_date' } },
			},
			{
				displayName: 'Include Archived',
				name: 'includeArchived',
				type: 'boolean',
				default: false,
				description: 'Whether to include archived tasks',
				routing: { send: { type: 'query', property: 'include_archived' } },
			},
			{
				displayName: 'Label Names or IDs',
				name: 'labels',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getLabels', loadOptionsDependsOn: ['boardId.value'] },
				default: [],
				description:
					'Only tasks with these labels. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'query', property: 'labels' } },
			},
			{
				displayName: 'Priority',
				name: 'priority',
				description: 'Only tasks with these priorities',
				type: 'multiOptions',
				options: priorityOptions.filter((option) => option.value !== ''),
				default: [],
				routing: { send: { type: 'query', property: 'priority' } },
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				placeholder: 'e.g. release',
				description: 'Only tasks whose title contains this text',
				routing: { send: { type: 'query', property: 'search' } },
			},
			{
				displayName: 'Stage IDs',
				name: 'stage',
				type: 'string',
				default: '',
				placeholder: 'e.g. 3,4',
				description: 'Comma-separated IDs of the stages to include',
				routing: {
					send: {
						type: 'query',
						property: 'stage',
						value: '={{ $value.split(",").map(id => id.trim()).filter(id => id) }}',
					},
				},
			},
			{
				displayName: 'Status',
				name: 'taskStatus',
				description: 'Only open or only closed tasks',
				type: 'multiOptions',
				options: [
					{ name: 'Archived', value: 'archived' },
					{ name: 'Completed', value: 'closed' },
					{ name: 'Open', value: 'open' },
				],
				default: [],
				routing: { send: { type: 'query', property: 'task_status' } },
			},
		],
	},
	...getManyFields(show(['getActivities']), { pageSize: ACTIVITY_PAGE_SIZE }),
	...outputFields(
		show([
			'addAssignees',
			'bulkAction',
			'clone',
			'create',
			'get',
			'getActivities',
			'getAll',
			'move',
			'pin',
			'removeAssignees',
			'unpin',
			'update',
			...TASK_EXTRA_WITH_OUTPUT,
		]),
	),
], [
	{ collection: 'options', resource: 'task', operations: ['getBoardTasks', 'getByStage', 'getStagePage'], names: ['includeArchived'] },
	{ collection: null, resource: 'task', operations: ['getStagePage'], names: ['pageSize', 'direction', 'cursor'] },
	{ collection: 'options', resource: 'task', operations: ['getTable'], names: ['sortBy', 'sortDirection'] },
	{ collection: 'filters', resource: 'task', operations: ['getArchived'], names: ['searchInput'] },
	{ collection: 'options', resource: 'task', operations: ['getFeed'], names: ['feedType', 'feedSort'] },
	{ collection: 'options', resource: 'task', operations: ['getActivities'], names: ['activitySort'] },
	{ collection: 'options', resource: 'task', operations: ['bulkAction'], names: ['targetBoardId'] },
]);
