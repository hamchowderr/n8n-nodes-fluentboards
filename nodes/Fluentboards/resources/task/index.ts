import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import {
	TASK_SIMPLE_FIELDS,
	boardLocator,
	priorityOptions,
	stageLocator,
	taskLocator,
} from '../../shared/descriptions';
import {
	dateParameter,
	getManyFields,
	idValue,
	operationRouting,
	propertyUpdates,
	outputFields,
} from '../../shared/routing';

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
	],
	default: 'create',
};

const dateField = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName,
	name,
	type: 'dateTime',
	default: '',
	description: `${description}, in the site's time zone`,
});

export const taskFields: INodeProperties[] = [
	{
		...boardLocator,
		displayOptions: { show: show(['create', 'delete', 'get', 'getAll', 'move', 'update']) },
	},
	{
		...stageLocator,
		displayName: 'Stage',
		displayOptions: { show: show(['create', 'move']) },
	},
	{ ...taskLocator, displayOptions: { show: show(['delete', 'get', 'move', 'update']) } },
	{
		displayName: 'Title',
		name: 'title',
		description: 'Short name of the task',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Write release notes',
		displayOptions: { show: show(['create']) },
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
		displayOptions: { show: show(['getAll']) },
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
	...outputFields(show(['create', 'get', 'getAll', 'move', 'update'])),
];
