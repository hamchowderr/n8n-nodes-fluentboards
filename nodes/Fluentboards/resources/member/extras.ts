import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import {
	ACTIVITY_SIMPLE_FIELDS,
	BOARD_SIMPLE_FIELDS,
	MEMBER_SIMPLE_FIELDS,
	TASK_SIMPLE_FIELDS,
} from '../../shared/descriptions';
import {
	binaryField,
	binaryUpload,
	getManyFields,
	operationRouting,
	optionalParameter,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['member'], operation });
const MEMBER = '/member/{profileUserId}';

/** preSend: the optional board filter goes out as `boardIds[]`. */
export async function memberBoardFilter(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const raw = String(optionalParameter(this, 'boardIds', 'options', '') ?? '');
	const boardIds = raw
		.split(',')
		.map((id) => id.trim())
		.filter((id) => id !== '')
		.map(Number);
	if (boardIds.length === 0) return requestOptions;
	return {
		...requestOptions,
		qs: { ...((requestOptions.qs as IDataObject) ?? {}), boardIds },
	};
}

const get = (
	value: string,
	name: string,
	action: string,
	description: string,
	path: string,
	rootProperty: string | undefined,
	simplifyFields: string[],
	extra: { qs?: IDataObject; preSend?: Array<typeof memberBoardFilter> } = {},
): INodePropertyOptions => ({
	name,
	value,
	action,
	description,
	routing: operationRouting({ method: 'GET', path, rootProperty, simplifyFields, ...extra }),
});

export const memberExtraOptions: INodePropertyOptions[] = [
	get(
		'get',
		'Get',
		'Get member profile',
		"Get a FluentBoards user's profile and role. You must share a board with them, be them, or be an admin.",
		MEMBER,
		'user',
		MEMBER_SIMPLE_FIELDS.concat('fbs_role', 'is_wp_admin'),
	),
	get(
		'getActivities',
		'Get Activities',
		'Get member activities',
		'List what a user did on boards and tasks you can see, newest first',
		`${MEMBER}/activities`,
		'activities',
		ACTIVITY_SIMPLE_FIELDS.concat('object_type'),
	),
	get(
		'getAssignees',
		'Get Assignees',
		'Get board assignees',
		'List the members of a board who are assigned to at least one task',
		'/projects/{boardId}/assignees',
		'data',
		MEMBER_SIMPLE_FIELDS,
	),
	get(
		'getAssociatedUsers',
		'Get Associated Users',
		'Get users sharing boards with member',
		'List the users who share a board with a user, with the boards they share',
		'/member-associated-users/{profileUserId}',
		'users',
		['ID', 'display_name', 'user_login', 'photo', 'which_boards', 'is_super', 'is_wpadmin'],
	),
	get(
		'getBoards',
		'Get Boards',
		'Get boards of member',
		'List the boards a user belongs to (only shared boards unless it is you or you are an admin)',
		`${MEMBER}/projects`,
		'boards',
		BOARD_SIMPLE_FIELDS,
	),
	get(
		'getStats',
		'Get Stats',
		'Get member stats',
		"Get a user's assigned, completed, board and unread notification counts",
		`${MEMBER}/stats`,
		undefined,
		['assigned_tasks', 'completed_tasks', 'total_boards', 'unread_notifications'],
	),
	get(
		'getTaskCounts',
		'Get Task Counts',
		'Get member task counts',
		"Count a user's tasks per profile tab: assigned, mentioned, upcoming, due today, overdue, completed, others",
		`${MEMBER}/task-counts`,
		'counts',
		['due_today', 'assigned', 'upcoming', 'overdue', 'mentioned', 'completed', 'others'],
		{ preSend: [memberBoardFilter] },
	),
	get(
		'getTasks',
		'Get Tasks',
		'Get tasks of member',
		"List one tab of a user's tasks (assigned, mentioned, due today and so on) on boards you can see",
		`${MEMBER}/tasks`,
		'tasks',
		TASK_SIMPLE_FIELDS,
		{ qs: { per_page: 50 }, preSend: [memberBoardFilter] },
	),
	{
		name: 'Update Display Name',
		value: 'updateDisplayName',
		action: 'Update your display name',
		description: 'Change your own WordPress display name. Only works for the connected user.',
		routing: operationRouting({
			method: 'POST',
			path: `${MEMBER}/display-name`,
			rootProperty: 'user',
			simplifyFields: ['display_name'],
		}),
	},
	{
		name: 'Upload Photo',
		value: 'uploadPhoto',
		action: 'Upload your profile photo',
		description:
			'Upload a JPG, PNG, GIF or WebP (up to 2 MB) from a binary field as your own avatar. Only works for the connected user.',
		routing: operationRouting({
			method: 'POST',
			path: `${MEMBER}/photo`,
			rootProperty: 'user',
			preSend: [binaryUpload('photo')],
			simplifyFields: ['photo'],
		}),
	},
];

export const MEMBER_EXTRA_OPERATIONS = memberExtraOptions.map((option) => String(option.value));
/** Operations of this file that take a user ID instead of a board. */
export const MEMBER_PROFILE_OPERATIONS = MEMBER_EXTRA_OPERATIONS.filter(
	(op) => op !== 'getAssignees',
);

export const memberExtraFields: INodeProperties[] = [
	{
		displayName: 'WordPress User ID',
		name: 'profileUserId',
		type: 'number',
		required: true,
		default: 0,
		placeholder: 'e.g. 5',
		description: "ID of the WordPress user. For 'Update Display Name' and 'Upload Photo' it must be you.",
		displayOptions: { show: show(MEMBER_PROFILE_OPERATIONS) },
	},
	{
		displayName: 'Display Name',
		name: 'displayName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Jane S.',
		description: 'New display name, up to 250 characters',
		displayOptions: { show: show(['updateDisplayName']) },
		routing: { send: { type: 'body', property: 'display_name' } },
	},
	binaryField(show(['uploadPhoto'])),
	{
		displayName: 'Tab',
		name: 'taskType',
		type: 'options',
		required: true,
		options: [
			{ name: 'Assigned', value: 'assigned' },
			{ name: 'Completed', value: 'completed' },
			{ name: 'Due Today', value: 'due_today' },
			{ name: 'Mentioned', value: 'mentioned' },
			{ name: 'Overdue', value: 'overdue' },
			{ name: 'Upcoming', value: 'upcoming' },
			{ name: 'Watched Without Due Date', value: 'others' },
		],
		default: 'assigned',
		description: 'Which of the profile task tabs to list',
		displayOptions: { show: show(['getTasks']) },
		routing: { send: { type: 'query', property: 'taskType' } },
	},
	{
		displayName: 'Sort By',
		name: 'orderBy',
		type: 'options',
		options: [
			{ name: 'Created At', value: 'created_at' },
			{ name: 'Due Date', value: 'due_at' },
			{ name: 'Position', value: 'position' },
			{ name: 'Priority', value: 'priority' },
			{ name: 'Title', value: 'title' },
		],
		default: 'created_at',
		description: 'Field to sort the tasks by',
		displayOptions: { show: show(['getTasks']) },
		routing: { send: { type: 'query', property: 'orderBy' } },
	},
	{
		displayName: 'Sort Direction',
		name: 'order',
		type: 'options',
		options: [
			{ name: 'Ascending', value: 'ASC' },
			{ name: 'Descending', value: 'DESC' },
		],
		default: 'ASC',
		description: 'Order of the sorted tasks',
		displayOptions: { show: show(['getTasks']) },
		routing: { send: { type: 'query', property: 'order' } },
	},
	{
		displayName: 'Board IDs',
		name: 'boardIds',
		type: 'string',
		default: '',
		placeholder: 'e.g. 1,3',
		description: 'Comma-separated board IDs to limit the tasks to. Leave empty for all boards.',
		displayOptions: { show: show(['getTasks', 'getTaskCounts']) },
	},
	...getManyFields(show(['getTasks']), { pageSize: 50 }),
	...getManyFields(show(['getActivities']), { pageSize: 40 }),
	...getManyFields(show(['getAssignees', 'getAssociatedUsers', 'getBoards']), {
		paginated: false,
	}),
];
