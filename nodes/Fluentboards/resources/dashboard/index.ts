import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { getManyFields, operationRouting, outputFields, moveOptional } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['dashboard'], operation });

const TABS: Array<[string, string]> = [
	['assigned', 'Assigned'],
	['completed', 'Completed'],
	['due_today', 'Due Today'],
	['mentioned', 'Mentioned'],
	['others', 'Others'],
	['overdue', 'Overdue'],
	['upcoming', 'Upcoming'],
];

const CARD_KEYS: Array<[string, string]> = [
	['dashboard_view_assignee', 'Assignees'],
	['dashboard_view_attachment', 'Attachments'],
	['dashboard_view_comment', 'Comments'],
	['dashboard_view_due_date', 'Due Date'],
	['dashboard_view_label', 'Labels'],
	['dashboard_view_notification', 'Notifications'],
	['dashboard_view_priority', 'Priority'],
	['dashboard_view_subtask', 'Subtasks'],
];
const TABLE_KEYS: Array<[string, string]> = [
	['table_view_activity', 'Activity'],
	['table_view_assignees', 'Assignees'],
	['table_view_created_at', 'Created At'],
	['table_view_dates', 'Dates'],
	['table_view_labels', 'Labels'],
	['table_view_priority', 'Priority'],
	['table_view_status', 'Status'],
	['table_view_subtasks', 'Subtasks'],
];

/** preSend: Save Tab Config sends the tabs in the order given, with FluentBoards' labels. */
export async function tabsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const rows = ((this.getNodeParameter('tabs', {}) as IDataObject).tab as IDataObject[]) ?? [];
	const labels = Object.fromEntries(TABS);
	const tabs = rows.map((row, index) => ({
		name: String(row.name),
		label: labels[String(row.name)] ?? String(row.name),
		visible: row.visible === false ? 'false' : 'true',
		order: index + 1,
	}));
	if (!tabs.some((tab) => tab.visible === 'true')) {
		throw new NodeOperationError(this.getNode(), `No visible tab [item ${this.getItemIndex()}]`, {
			description: "Add at least one tab under 'Tabs' with 'Visible' on.",
			itemIndex: this.getItemIndex(),
		});
	}
	return { ...requestOptions, body: { tabs } };
}

/** preSend: Update View Settings sends the view and the full set of its keys. */
export async function viewSettingsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const view = this.getNodeParameter('view') as string;
	const keys = view === 'tableview' ? TABLE_KEYS : CARD_KEYS;
	const chosen =
		(this.getNodeParameter(view === 'tableview' ? 'tableColumns' : 'cardParts', {}) as IDataObject) ??
		{};
	const updatedSettings: IDataObject = {};
	for (const [key] of keys) updatedSettings[key] = chosen[key] !== false;
	return { ...requestOptions, body: { view, updatedSettings } };
}

/** postReceive: Search returns the records of the searched section (tasks, boards or people). */
export async function searchResults(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const body = items[0]?.json ?? {};
	const type = this.getNodeParameter('searchType', 'tasks') as string;
	const rows = ((body[type] as IDataObject | undefined)?.data as IDataObject[] | undefined) ?? [];
	return rows.map((json) => ({ json }));
}

const OUTPUT_OPERATIONS = [
	'getBoardOptions',
	'getMemberOptions',
	'getOptions',
	'getTabConfig',
	'getTasks',
	'getViewSettings',
	'saveTabConfig',
	'search',
	'updateViewSettings',
];

export const dashboardOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['dashboard'] } },
	options: [
		{
			name: 'Get Board Options',
			value: 'getBoardOptions',
			action: 'Get boards for pickers',
			description: 'List every board you can access with its ID, title and type, sorted by title',
			routing: operationRouting({
				method: 'GET',
				path: '/options/projects',
				rootProperty: 'boards',
				simplifyFields: ['id', 'title', 'type'],
			}),
		},
		{
			name: 'Get Member Options',
			value: 'getMemberOptions',
			action: 'Get members for pickers',
			description:
				'List the members of one board, or of all your boards, plus every WordPress administrator',
			routing: operationRouting({
				method: 'GET',
				path: '/options/members',
				rootProperty: 'members',
				simplifyFields: ['ID', 'display_name', 'photo'],
			}),
		},
		{
			name: 'Get Options',
			value: 'getOptions',
			action: 'Get selector options',
			description: 'List the choices FluentBoards offers in one of its searchable selectors',
			routing: operationRouting({
				method: 'GET',
				path: '/ajax-options',
				rootProperty: 'options',
				simplifyFields: ['id', 'title', 'name', 'email', 'board_id'],
			}),
		},
		{
			name: 'Get Tab Config',
			value: 'getTabConfig',
			action: 'Get dashboard tab configuration',
			description: 'Get the order and visibility of your dashboard task tabs',
			routing: operationRouting({
				method: 'GET',
				path: '/tasks/task-tabs/config',
				rootProperty: 'data',
				simplifyFields: ['name', 'label', 'visible', 'order'],
			}),
		},
		{
			name: 'Get Tasks',
			value: 'getTasks',
			action: 'Get dashboard tasks',
			description:
				'Get your watched tasks in dashboard groups (assigned, overdue, due today, upcoming, mentioned, completed, others; up to 6 each) with counts',
			routing: operationRouting({
				method: 'GET',
				path: '/tasks/top-in-boards',
				simplifyFields: ['data', 'counts'],
			}),
		},
		{
			name: 'Get View Settings',
			value: 'getViewSettings',
			action: 'Get dashboard view settings',
			description: 'Get which task details you show in the card, list or table view',
			routing: operationRouting({
				method: 'GET',
				path: '/get-dashboard-view-settings',
				rootProperty: 'currentSettings',
				simplifyFields: [...CARD_KEYS, ...TABLE_KEYS].map(([key]) => key),
			}),
		},
		{
			name: 'Save Tab Config',
			value: 'saveTabConfig',
			action: 'Save dashboard tab configuration',
			description: 'Set the order and visibility of your dashboard task tabs',
			routing: operationRouting({
				method: 'POST',
				path: '/tasks/task-tabs/config',
				rootProperty: 'config',
				preSend: [tabsBody],
				simplifyFields: ['name', 'label', 'visible', 'order'],
			}),
		},
		{
			name: 'Search',
			value: 'search',
			action: 'Search boards and tasks',
			description:
				'Find tasks, boards or people by words in their title or description, with optional task filters',
			routing: operationRouting({
				method: 'GET',
				path: '/global-search',
				postReceive: [searchResults],
				simplifyFields: [
					'type',
					'id',
					'title',
					'board_id',
					'board',
					'stage',
					'status',
					'priority',
					'due_at',
					'match',
				],
			}),
		},
		{
			name: 'Update View Settings',
			value: 'updateViewSettings',
			action: 'Update dashboard view settings',
			description:
				"Choose which task details the card, list or table view shows. Run 'Get View Settings' for that view once first.",
			routing: operationRouting({
				method: 'PUT',
				path: '/update-dashboard-view-settings',
				preSend: [viewSettingsBody],
				simplifyFields: ['message'],
			}),
		},
	],
	default: 'getTasks',
};

const viewOptions = [
	{ name: 'Card (Kanban)', value: 'kanbanview' },
	{ name: 'List', value: 'listview' },
	{ name: 'Table', value: 'tableview' },
];

const switches = (keys: Array<[string, string]>) =>
	keys.map(([name, displayName]) => ({
		displayName,
		name,
		type: 'boolean' as const,
		default: true,
		description: `Whether to show ${displayName.toLowerCase()}`,
	}));

export const dashboardFields: INodeProperties[] = moveOptional([
	{
		displayName: 'View',
		name: 'view',
		type: 'options',
		required: true,
		options: viewOptions,
		default: 'kanbanview',
		description: 'Which dashboard view',
		displayOptions: { show: show(['getViewSettings', 'updateViewSettings']) },
		routing: { send: { type: 'query', property: 'view' } },
	},
	{
		displayName: 'Card and List Details',
		name: 'cardParts',
		type: 'collection',
		placeholder: 'Add Detail',
		default: {},
		description: 'Details to show or hide. Details you leave out are shown.',
		displayOptions: { show: { ...show(['updateViewSettings']), view: ['kanbanview', 'listview'] } },
		options: switches(CARD_KEYS),
	},
	{
		displayName: 'Table Columns',
		name: 'tableColumns',
		type: 'collection',
		placeholder: 'Add Column',
		default: {},
		description: 'Columns to show or hide. Columns you leave out are shown.',
		displayOptions: { show: { ...show(['updateViewSettings']), view: ['tableview'] } },
		options: switches(TABLE_KEYS),
	},
	{
		displayName: 'Tabs',
		name: 'tabs',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, sortable: true },
		placeholder: 'Add Tab',
		default: {},
		description: 'Tabs in the order to show them. Tabs left out are added back by FluentBoards.',
		displayOptions: { show: show(['saveTabConfig']) },
		options: [
			{
				displayName: 'Tab',
				name: 'tab',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'options',
						options: TABS.map(([value, name]) => ({ name, value })),
						default: 'assigned',
						description: 'Which tab',
					},
					{
						displayName: 'Visible',
						name: 'visible',
						type: 'boolean',
						default: true,
						description: 'Whether the tab is shown',
					},
				],
			},
		],
	},
	{
		displayName: 'Search For',
		name: 'searchType',
		type: 'options',
		required: true,
		options: [
			{ name: 'Boards', value: 'boards' },
			{ name: 'People', value: 'people' },
			{ name: 'Tasks', value: 'tasks' },
		],
		default: 'tasks',
		description: 'What to search',
		displayOptions: { show: show(['search']) },
		routing: { send: { type: 'query', property: 'type' } },
	},
	{
		displayName: 'Search',
		name: 'q',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. invoice',
		description: 'Words to find (up to 6). \'#85\' or \'ID:85\' finds task 85.',
		displayOptions: { show: show(['search']) },
		routing: { send: { type: 'query', property: 'q' } },
	},
	{
		displayName: 'Filters',
		name: 'searchFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['search']) },
		options: [
			{
				displayName: 'Archived',
				name: 'archived',
				type: 'boolean',
				default: false,
				description: 'Whether to search archived tasks and boards instead of active ones',
				routing: { send: { type: 'query', property: 'archived' } },
			},
			{
				displayName: 'Assignee IDs',
				name: 'assignees',
				type: 'string',
				default: '',
				placeholder: 'e.g. me,5',
				description: "Comma-separated user IDs the tasks are assigned to. 'me' is you.",
				routing: { send: { type: 'query', property: 'assignees' } },
			},
			{
				displayName: 'Board IDs',
				name: 'boardIds',
				type: 'string',
				default: '',
				placeholder: 'e.g. 1,3',
				description: 'Comma-separated IDs of the boards to search in',
				routing: { send: { type: 'query', property: 'board_ids' } },
			},
			{
				displayName: 'Label Names',
				name: 'labels',
				type: 'string',
				default: '',
				placeholder: 'e.g. Bug, Billing',
				description: 'Comma-separated label titles the tasks carry',
				routing: {
					send: {
						type: 'query',
						property: 'labels',
						value: '={{ $value.split(",").map(name => name.trim()).filter(name => name) }}',
					},
				},
			},
			{
				displayName: 'Status',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Done', value: 'done' },
					{ name: 'Open', value: 'open' },
					{ name: 'Overdue', value: 'overdue' },
				],
				default: [],
				description: 'Only tasks with these statuses',
				routing: {
					send: { type: 'query', property: 'statuses', value: '={{ $value.join(",") }}' },
				},
			},
		],
	},
	{
		displayName: 'Selector',
		name: 'optionKey',
		type: 'options',
		required: true,
		options: [
			{
				name: 'Assigned Users',
				value: 'assigned_in_task',
				description: "Users assigned to tasks on the board in 'Board ID'",
			},
			{
				name: 'Board Users',
				value: 'users',
				description: "Users of the board in 'Board ID' (board managers only)",
			},
			{ name: 'Boards', value: 'boards', description: 'Up to 20 of your boards' },
			{
				name: 'Task Assignees',
				value: 'task_assignees',
				description: "Users who can be assigned on the board in 'Board ID' (board managers only)",
			},
			{
				name: 'Tasks',
				value: 'tasks',
				description: "Up to 20 open tasks of the board in 'Board ID'",
			},
			{
				name: 'Users for New Board',
				value: 'board_create_users',
				description: 'Users who can be added to a new board',
			},
		],
		default: 'boards',
		description: 'Which selector to read',
		displayOptions: { show: show(['getOptions']) },
		routing: { send: { type: 'query', property: 'option_key' } },
	},
	{
		displayName: 'Search',
		name: 'optionSearch',
		type: 'string',
		default: '',
		placeholder: 'e.g. jane',
		description: 'Only choices matching this text',
		displayOptions: { show: show(['getOptions']) },
		routing: { send: { type: 'query', property: 'search', value: '={{ $value || undefined }}' } },
	},
	{
		displayName: 'Board ID',
		name: 'optionBoardId',
		type: 'number',
		required: true,
		default: 0,
		description: 'Board the selector is for',
		displayOptions: {
			show: show(['getOptions']),
			hide: { optionKey: ['boards', 'board_create_users'] },
		},
		routing: {
			send: { type: 'query', property: 'board_id', value: '={{ $value || undefined }}' },
		},
	},
	{
		displayName: 'Board ID',
		name: 'memberBoardId',
		type: 'number',
		default: 0,
		description: 'Only members of this board. 0 for the members of all your boards.',
		displayOptions: { show: show(['getMemberOptions']) },
		routing: { send: { type: 'query', property: 'boardId', value: '={{ $value || undefined }}' } },
	},
	...getManyFields(show(['search']), { pageSize: 20 }),
	...getManyFields(show(['getBoardOptions', 'getMemberOptions', 'getOptions']), {
		paginated: false,
	}),
	...outputFields(show(OUTPUT_OPERATIONS)),
], [
	{ collection: 'options', resource: 'dashboard', operations: ['getOptions'], names: ['optionSearch'] },
	{ collection: 'options', resource: 'dashboard', operations: ['getMemberOptions'], names: ['memberBoardId'] },
]);

