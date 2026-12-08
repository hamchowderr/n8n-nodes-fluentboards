import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { TASK_SIMPLE_FIELDS } from '../../shared/descriptions';
import {
	binaryField,
	binaryUpload,
	cursorPaginate,
	dateParameter,
	FROM_V2,
	getManyFields,
	idList,
	idToQuery,
	idValue,
	operationRouting,
	refetch,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['task'], operation });
const BOARD = '/projects/{boardId}';
const TASK = `${BOARD}/tasks/{taskId}`;

const BULK_RESULT_FIELDS = [
	'message',
	'restored_count',
	'deleted_count',
	'failed_count',
	'failed_tasks',
	'updatedTasks',
];
const FEED_SIMPLE_FIELDS = [
	'id',
	'object_type',
	'type',
	'action',
	'column',
	'old_value',
	'new_value',
	'description',
	'user',
	'created_at',
];
const FILE_SIMPLE_FIELDS = ['id', 'object_id', 'object_type', 'title', 'public_url'];

const DATE_FIELDS: Record<string, [string, string]> = {
	startDate: ['started_at', 'Start Date'],
	dueDate: ['due_at', 'Due Date'],
	reminderDate: ['remind_at', 'Reminder Date'],
};

/** preSend: Update Dates sends only the date fields that were added. */
export async function taskDatesBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const fields = (this.getNodeParameter('dateFields', {}) as IDataObject) ?? {};
	const body: IDataObject = {};
	for (const [name, value] of Object.entries(fields)) {
		if (name === 'reminderType') body.reminder_type = value as string;
		else if (DATE_FIELDS[name]) {
			const [property, label] = DATE_FIELDS[name];
			body[property] = dateParameter(this, label, value);
		}
	}
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(this.getNode(), `No dates to update [item ${this.getItemIndex()}]`, {
			description: "Add at least one field under 'Dates'.",
			itemIndex: this.getItemIndex(),
		});
	}
	return { ...requestOptions, body };
}

/** preSend: Bulk Restore and Bulk Delete send the task IDs as `task_ids`. */
export async function taskIdsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return { ...requestOptions, body: { task_ids: idList(this, 'taskIds', 'Task IDs') } };
}

const taskRecord = (
	value: string,
	name: string,
	action: string,
	description: string,
	method: 'POST' | 'PUT' | 'DELETE',
	path: string,
): INodePropertyOptions => ({
	name,
	value,
	action,
	description,
	routing: operationRouting({
		method,
		path,
		rootProperty: 'task',
		simplifyFields: TASK_SIMPLE_FIELDS,
	}),
});

export const taskExtraOptions: INodePropertyOptions[] = [
	taskRecord(
		'assignYourself',
		'Assign Yourself',
		'Assign yourself to task',
		'Assign yourself to a task and watch it. FluentBoards toggles this: if you are already assigned, it unassigns you.',
		'POST',
		`${TASK}/assign-yourself`,
	),
	{
		name: 'Bulk Delete',
		value: 'bulkDelete',
		action: 'Delete tasks in bulk',
		description:
			'Permanently delete several tasks with their subtasks and files. Needs a board manager. Returns counts.',
		routing: operationRouting({
			method: 'DELETE',
			path: `${BOARD}/bulk-delete-tasks`,
			preSend: [taskIdsBody],
		}),
	},
	{
		name: 'Bulk Restore',
		value: 'bulkRestore',
		action: 'Restore tasks in bulk',
		description:
			"Bring several archived tasks back. Returns counts and, for each task that wasn't restored, the reason.",
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/bulk-restore-tasks`,
			preSend: [taskIdsBody],
			simplifyFields: BULK_RESULT_FIELDS,
		}),
	},
	{
		name: 'Create From Image',
		value: 'createFromImage',
		action: 'Create task from image',
		description: 'Upload an image from a binary field and create a task named after the file',
		routing: operationRouting({
			method: 'POST',
			path: `${BOARD}/tasks/create-task-from-image`,
			rootProperty: 'task',
			preSend: [binaryUpload('file', (context) => ({ stage_id: idValue(context, 'stageId') }))],
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	taskRecord(
		'detachYourself',
		'Detach Yourself',
		'Detach yourself from task',
		'Unassign yourself from a task. FluentBoards toggles this: if you are not assigned, it assigns you.',
		'POST',
		`${TASK}/detach-yourself`,
	),
	{
		name: 'Get Archived',
		value: 'getArchived',
		action: 'Get archived tasks',
		description: 'List the archived tasks of a board, newest first, with who archived them',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/archived-tasks`,
			qs: { per_page: 50 },
			rootProperty: 'tasks.data',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Board Tasks',
		value: 'getBoardTasks',
		action: 'Get all tasks of board',
		description:
			"List every top-level task in a board's active stages, ordered by due date, without filters",
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/tasks`,
			rootProperty: 'tasks',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get by Stage',
		value: 'getByStage',
		action: 'Get first tasks of each stage',
		description: "List the first 20 tasks of every active stage. Use 'Get Stage Page' for more.",
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/tasks/by-stage`,
			rootProperty: 'tasks',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Feed',
		value: 'getFeed',
		action: 'Get task comments and activities',
		description: "List a task's comments and activity log as one timeline",
		routing: operationRouting({
			method: 'GET',
			path: `${TASK}/comments-and-activities`,
			qs: { per_page: 50 },
			rootProperty: 'comments_and_activities.data',
			simplifyFields: FEED_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Many by Contact',
		value: 'getManyByContact',
		action: 'Get tasks by FluentCRM contact',
		description:
			'List the tasks linked to a FluentCRM contact, with board and stage. Needs FluentCRM and permission to read contacts.',
		routing: operationRouting({
			method: 'GET',
			path: '/tasks/crm-associated-tasks/{contactId}',
			rootProperty: 'tasks',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Stage',
		value: 'getStage',
		action: 'Get stage of task',
		description: 'Get the stage a task is in',
		routing: operationRouting({
			method: 'GET',
			path: '/tasks/stage/{taskId}',
			rootProperty: 'stage',
			simplifyFields: ['id', 'board_id', 'title', 'position', 'settings', 'archived_at'],
		}),
	},
	{
		name: 'Get Stage Page',
		value: 'getStagePage',
		action: 'Get page of tasks in stage',
		description:
			"List one stage's tasks in board order, page by page",
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/tasks/stage-page`,
			rootProperty: 'tasks',
			preSend: [idToQuery('stageId', 'stage_id')],
			simplifyFields: TASK_SIMPLE_FIELDS.concat('position'),
		}),
	},
	{
		name: 'Get Table',
		value: 'getTable',
		action: 'Get sorted tasks',
		description: 'List the tasks of a board sorted by a field, with optional filters, page by page',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/tasks/table`,
			rootProperty: 'items',
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	taskRecord(
		'moveToNextStage',
		'Move to Next Stage',
		'Move task to next stage',
		'Move a task one stage to the right. A stage that closes tasks closes it; in the last stage nothing changes.',
		'PUT',
		`${TASK}/move-to-next-stage`,
	),
	taskRecord(
		'removeCover',
		'Remove Cover',
		'Remove task cover',
		'Remove the cover image of a task and delete the file',
		'POST',
		`${TASK}/remove-task-cover`,
	),
	{
		name: 'Set Integration Type',
		value: 'setIntegrationType',
		action: 'Set task integration type',
		description: "Store a value in the task's 'settings.integration_type' (roadmap ideas use it)",
		routing: operationRouting({
			method: 'POST',
			path: `${BOARD}/tasks/status-update/{taskId}`,
			rootProperty: 'task',
			simplifyFields: TASK_SIMPLE_FIELDS.concat('settings'),
		}),
	},
	{
		name: 'Set Logo',
		value: 'setLogo',
		action: 'Set task logo',
		description: "Store an image URL in the task's 'settings.logo' (roadmap ideas show it)",
		routing: operationRouting({
			method: 'POST',
			path: `${BOARD}/tasks/update-cover-photo/{taskId}`,
			rootProperty: 'task',
			simplifyFields: TASK_SIMPLE_FIELDS.concat('settings'),
		}),
	},
	taskRecord(
		'unlinkTicket',
		'Unlink Support Ticket',
		'Unlink support ticket from task',
		'Remove the Fluent Support ticket link from a task. The ticket itself stays.',
		'DELETE',
		`${TASK}/support-ticket`,
	),
	{
		name: 'Update Dates',
		value: 'updateDates',
		action: 'Update task dates',
		description:
			'Set the start, due and reminder dates of a task in one request. Fields you leave out stay as they are.',
		routing: operationRouting({
			method: 'POST',
			path: `${TASK}/dates`,
			rootProperty: 'task',
			preSend: [taskDatesBody],
			simplifyFields: TASK_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Upload Cover',
		value: 'uploadCover',
		action: 'Upload task cover',
		description: 'Upload an image from a binary field as the cover of a task, replacing any earlier one',
		routing: operationRouting({
			method: 'POST',
			path: `${TASK}/task-cover-image-upload`,
			preSend: [binaryUpload('file')],
			postReceive: [refetch(TASK, 'task')],
			simplifyFields: TASK_SIMPLE_FIELDS.concat('settings'),
		}),
	},
	{
		name: 'Upload Description File',
		value: 'uploadMedia',
		action: 'Upload task description file',
		description:
			"Upload a file from a binary field for use in a task's description. Returns the file with its 'public_url'.",
		routing: operationRouting({
			method: 'POST',
			path: `${TASK}/wp-editor-media-file-upload`,
			rootProperty: 'file',
			preSend: [binaryUpload('file')],
			simplifyFields: FILE_SIMPLE_FIELDS,
		}),
	},
];

/** Operations of this file that work without a board. */
const TASK_EXTRA_NO_BOARD = ['getManyByContact'];
/** Every operation of this file. */
export const TASK_EXTRA_ALL = taskExtraOptions.map((option) => String(option.value));
/** Operations of this file that need the 'Board' picker. */
export const TASK_EXTRA_OPERATIONS = TASK_EXTRA_ALL.filter((op) => !TASK_EXTRA_NO_BOARD.includes(op));
/** Operations of this file that need the 'Task' picker. */
export const TASK_EXTRA_WITH_TASK = [
	'assignYourself',
	'detachYourself',
	'getFeed',
	'getStage',
	'moveToNextStage',
	'removeCover',
	'setIntegrationType',
	'setLogo',
	'unlinkTicket',
	'updateDates',
	'uploadCover',
	'uploadMedia',
];
/** Operations of this file that need the 'Stage' picker. */
export const TASK_EXTRA_WITH_STAGE = ['createFromImage', 'getStagePage'];
/** Operations of this file with the 'Output' option (Bulk Delete returns counts only). */
export const TASK_EXTRA_WITH_OUTPUT = TASK_EXTRA_ALL.filter((op) => op !== 'bulkDelete');

const includeArchived = (operations: string[]): INodeProperties => ({
	displayName: 'Include Archived',
	name: 'includeArchived',
	type: 'boolean',
	default: false,
	description: 'Whether to include archived tasks (and, for whole boards, archived stages)',
	displayOptions: { show: show(operations) },
	routing: { send: { type: 'query', property: 'include_archived' } },
});

export const taskExtraFields: INodeProperties[] = [
	{
		displayName: 'Task IDs',
		name: 'taskIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 85,86,87',
		description: "Comma-separated IDs of tasks on the board in 'Board'",
		displayOptions: { show: show(['bulkDelete', 'bulkRestore']) },
	},
	binaryField(show(['createFromImage', 'uploadCover', 'uploadMedia'])),
	{
		displayName: 'FluentCRM Contact ID',
		name: 'contactId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the FluentCRM contact (subscriber)',
		displayOptions: { show: show(['getManyByContact']) },
	},
	includeArchived(['getBoardTasks', 'getByStage', 'getStagePage']),
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { ...show(['getStagePage']), '@version': FROM_V2 } },
		routing: { send: { paginate: true }, operations: { pagination: cursorPaginate() } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...show(['getStagePage']), returnAll: [false], '@version': FROM_V2 } },
	},
	{
		displayName: 'Page Size',
		name: 'pageSize',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		default: 20,
		description: 'How many tasks to return, 1 to 100',
		displayOptions: { show: show(['getStagePage']) },
		routing: { send: { type: 'query', property: 'limit' } },
	},
	{
		displayName: 'Direction',
		name: 'direction',
		type: 'options',
		options: [
			{ name: 'Next', value: 'next', description: 'Tasks after the cursor' },
			{ name: 'Previous', value: 'prev', description: 'Tasks before the cursor' },
		],
		default: 'next',
		description: 'Which side of the cursor to read',
		displayOptions: { show: show(['getStagePage']) },
		routing: { send: { type: 'query', property: 'direction' } },
	},
	{
		displayName: 'Cursor',
		name: 'cursor',
		type: 'string',
		default: '',
		placeholder: 'e.g. 20.00',
		description: "A task 'position' to page from. Leave empty for the first page.",
		displayOptions: { show: show(['getStagePage']) },
		routing: { send: { type: 'query', property: 'cursor', value: '={{ $value || undefined }}' } },
	},
	{
		displayName: 'Sort By',
		name: 'sortBy',
		type: 'options',
		options: [
			{ name: 'Created At', value: 'created_at' },
			{ name: 'Due Date', value: 'due_at' },
			{ name: 'Position', value: 'position' },
			{ name: 'Priority', value: 'priority' },
			{ name: 'Stage', value: 'stage_id' },
			{ name: 'Status', value: 'status' },
			{ name: 'Title', value: 'title' },
			{ name: 'Updated At', value: 'updated_at' },
		],
		default: 'position',
		description: 'Field to sort the tasks by',
		displayOptions: { show: show(['getTable']) },
		routing: { send: { type: 'query', property: 'sort_by' } },
	},
	{
		displayName: 'Sort Direction',
		name: 'sortDirection',
		type: 'options',
		options: [
			{ name: 'Ascending', value: 'asc' },
			{ name: 'Descending', value: 'desc' },
		],
		default: 'asc',
		description: 'Order of the sorted tasks',
		displayOptions: { show: show(['getTable']) },
		routing: { send: { type: 'query', property: 'sort_direction' } },
	},
	{
		displayName: 'Search',
		name: 'searchInput',
		type: 'string',
		default: '',
		placeholder: 'e.g. campaign',
		description: 'Only tasks whose title contains this text. \'ID:123\' finds one task by ID.',
		displayOptions: { show: show(['getArchived']) },
		routing: { send: { type: 'query', property: 'searchInput' } },
	},
	{
		displayName: 'Show',
		name: 'feedType',
		type: 'options',
		options: [
			{ name: 'Activities Only', value: 'activities' },
			{ name: 'Comments and Activities', value: 'all' },
			{ name: 'Comments Only', value: 'comments' },
		],
		default: 'all',
		description: 'Which entries to include',
		displayOptions: { show: show(['getFeed']) },
		routing: { send: { type: 'query', property: 'feed_type' } },
	},
	{
		displayName: 'Sort',
		name: 'feedSort',
		type: 'options',
		options: [
			{ name: 'Newest First', value: 'newest' },
			{ name: 'Oldest First', value: 'oldest' },
		],
		default: 'newest',
		description: 'Order of the entries',
		displayOptions: { show: show(['getFeed']) },
		routing: { send: { type: 'query', property: 'filter' } },
	},
	{
		displayName: 'Logo URL',
		name: 'thumbnail',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/logo.png',
		description: 'URL or path of the image',
		displayOptions: { show: show(['setLogo']) },
		routing: { send: { type: 'body', property: 'thumbnail' } },
	},
	{
		displayName: 'Integration Type',
		name: 'integrationType',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. feature',
		description: 'Value to store',
		displayOptions: { show: show(['setIntegrationType']) },
		routing: { send: { type: 'body', property: 'integrationType' } },
	},
	{
		displayName: 'Dates',
		name: 'dateFields',
		type: 'collection',
		placeholder: 'Add Date',
		default: {},
		displayOptions: { show: show(['updateDates']) },
		options: [
			{
				displayName: 'Due Date',
				name: 'dueDate',
				type: 'dateTime',
				default: '',
				description: "When the task is due, in the site's time zone. Leave empty to clear it.",
			},
			{
				displayName: 'Reminder Date',
				name: 'reminderDate',
				type: 'dateTime',
				default: '',
				description: "When to send a reminder, in the site's time zone. Leave empty to clear it.",
			},
			{
				displayName: 'Reminder Type',
				name: 'reminderType',
				type: 'options',
				options: [
					{ name: '1 Day Before', value: '1_day_before' },
					{ name: '1 Hour Before', value: '1_hour_before' },
					{ name: '1 Week Before', value: '1_week_before' },
					{ name: '2 Days Before', value: '2_days_before' },
					{ name: '2 Hours Before', value: '2_hours_before' },
					{ name: '30 Minutes Before', value: '30_minutes_before' },
				],
				default: '1_day_before',
				description: 'Reminder relative to the due date. Requires FluentBoards Pro.',
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				type: 'dateTime',
				default: '',
				description:
					"When work starts, in the site's time zone. Leave empty to clear it. A start after the due date moves to the start of the due day.",
			},
		],
	},
	...getManyFields(show(['getArchived', 'getFeed']), { pageSize: 50 }),
	...getManyFields(show(['getTable'])),
	...getManyFields(show(['getBoardTasks', 'getByStage', 'getManyByContact']), { paginated: false }),
];
