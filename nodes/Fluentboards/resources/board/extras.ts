import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { ACTIVITY_SIMPLE_FIELDS, BOARD_SIMPLE_FIELDS } from '../../shared/descriptions';
import {
	binaryField,
	binaryUpload,
	FROM_V2,
	getManyFields,
	mapToItems,
	operationRouting,
	refetch,
	splitArray,
	V1_ONLY,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['board'], operation });
const BOARD = '/projects/{boardId}';
const yesNo = (value: unknown) => (value === true ? 'yes' : 'no');

/** preSend: the duplicate body; stages are always copied, the rest is opt-in. */
export async function boardDuplicateBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = (this.getNodeParameter('duplicateOptions', {}) as IDataObject) ?? {};
	return {
		...requestOptions,
		body: {
			board: { title: this.getNodeParameter('title') as string },
			isWithTasks: yesNo(options.withTasks ?? true),
			isWithLabels: yesNo(options.withLabels ?? true),
			isWithMembers: yesNo(options.withMembers ?? false),
			isWithTemplates: yesNo(options.withTemplates ?? false),
		},
	};
}

/** preSend: Set Background sends exactly one of reset, image_url or color. */
export async function boardBackgroundBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const kind = this.getNodeParameter('backgroundType') as string;
	if (kind === 'reset') return { ...requestOptions, body: { reset: true } };
	if (kind === 'image') {
		return {
			...requestOptions,
			body: {
				id: this.getNodeParameter('backgroundImageId') as number,
				image_url: this.getNodeParameter('backgroundImageUrl') as string,
			},
		};
	}
	const color = this.getNodeParameter('backgroundFill') as string;
	const paletteId = this.getNodeParameter('backgroundPaletteId') as string;
	if (!color || !paletteId) {
		throw new NodeOperationError(
			this.getNode(),
			`No ${color ? "'Palette ID'" : "'Fill'"} set [item ${this.getItemIndex()}]`,
			{
				description: "Set both 'Palette ID' and 'Fill'; 'Get Background Colors' lists them.",
				itemIndex: this.getItemIndex(),
			},
		);
	}
	return { ...requestOptions, body: { id: paletteId, color } };
}

const pinned = (
	value: string,
	name: string,
	action: string,
	description: string,
	path: string,
): INodePropertyOptions => ({
	name,
	value,
	action,
	description,
	routing: operationRouting({
		method: 'PUT',
		path,
		postReceive: [refetch(BOARD, 'board')],
		simplifyFields: BOARD_SIMPLE_FIELDS,
	}),
});

/** preSend: Create With First Task sends the board, its stages and the optional first task. */
export async function boardOnboardBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = (this.getNodeParameter('onboardOptions', {}) as IDataObject) ?? {};
	const board: IDataObject = { title: this.getNodeParameter('title') as string, type: 'to-do' };
	if (options.description) board.description = options.description;
	if (options.currency) board.currency = options.currency;
	const stages = String(this.getNodeParameter('onboardStages', '') ?? '')
		.split(',')
		.map((title) => title.trim())
		.filter((title) => title !== '')
		.map((title) => ({ title }));
	const body: IDataObject = { board, stages, withFluentCRM: yesNo(options.installFluentCrm) };
	const firstTask = String(this.getNodeParameter('firstTaskTitle', '') ?? '').trim();
	if (firstTask) body.task = { title: firstTask };
	return { ...requestOptions, body };
}

export const boardExtraOptions: INodePropertyOptions[] = [
	{
		name: 'Create With First Task',
		value: 'createWithTask',
		action: 'Create board with first task',
		description:
			'Create a board with your own stages and an optional first task in the first stage, as FluentBoards onboarding does',
		routing: operationRouting({
			method: 'POST',
			path: '/projects/onboard',
			rootProperty: 'board',
			preSend: [boardOnboardBody],
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Duplicate',
		value: 'duplicate',
		action: 'Duplicate board',
		description: 'Copy a board with its stages, and optionally its tasks, labels and members',
		routing: operationRouting({
			method: 'POST',
			path: `${BOARD}/duplicate-board`,
			rootProperty: 'board',
			preSend: [boardDuplicateBody],
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Activities',
		value: 'getActivities',
		action: 'Get board activities',
		description: 'List the activity log of a board, newest first',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/activities`,
			rootProperty: 'activities.data',
			simplifyFields: ACTIVITY_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Background Colors',
		value: 'getBackgroundColors',
		action: 'Get board background colors',
		description: 'List the solid colors and gradients FluentBoards offers as board backgrounds',
		routing: operationRouting({
			method: 'GET',
			path: '/projects/get-default-board-colors',
			simplifyFields: ['solidColors', 'gradients'],
		}),
	},
	{
		name: 'Get Changes',
		value: 'getChanges',
		action: 'Get board changes',
		description: 'Get the stages, labels and tasks of a board that changed since a point in time',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/has-data-changed`,
			simplifyFields: [
				'has_changes',
				'synced_at',
				'board',
				'stages',
				'labels',
				'tasks',
				'taskDeleted',
				'stageDeleted',
				'labelDeleted',
			],
		}),
	},
	{
		name: 'Get Contacts',
		value: 'getContacts',
		action: 'Get board FluentCRM contacts',
		description: 'List the FluentCRM contacts linked to a board or its tasks',
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/crm-contacts`,
			rootProperty: 'associatedContacts',
			simplifyFields: [
				'id',
				'email',
				'full_name',
				'status',
				'contact_type',
				'is_board_contact',
				'tasks',
			],
		}),
	},
	{
		name: 'Get Currencies',
		value: 'getCurrencies',
		action: 'Get board currencies',
		description: 'List the currency codes a board can use',
		routing: operationRouting({
			method: 'GET',
			path: '/projects/currencies',
			postReceive: [mapToItems('code', 'name')],
			simplifyFields: ['code', 'name'],
		}),
	},
	{
		name: 'Get Many by Type',
		value: 'getManyByType',
		action: 'Get boards by type',
		description: 'List your active boards of one type, oldest first',
		routing: operationRouting({
			method: 'GET',
			path: '/tasks/boards-by-type/{boardType}',
			rootProperty: 'boards',
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Task Contacts',
		value: 'getTaskContacts',
		action: 'Get board task FluentCRM contacts',
		description: "List the FluentCRM contacts linked to a board's tasks, sorted by name",
		routing: operationRouting({
			method: 'GET',
			path: '/contacts/{boardId}',
			postReceive: [splitArray],
			simplifyFields: ['id', 'display_name', 'email', 'photo'],
		}),
	},
	{
		name: 'Get Many by Contact',
		value: 'getManyByContact',
		action: 'Get boards by FluentCRM contact',
		description: 'List the boards linked to a FluentCRM contact, directly or through a task',
		routing: operationRouting({
			method: 'GET',
			path: '/projects/crm-associated-boards/{contactId}',
			rootProperty: 'boards',
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},
	{
		name: 'Get Menu Items',
		value: 'getMenuItems',
		action: 'Get board menu items',
		description: "List the items of a board's settings menu",
		routing: operationRouting({
			method: 'GET',
			path: `${BOARD}/board-menu-items`,
			rootProperty: 'menu_items',
			simplifyFields: ['key', 'label', 'type', 'position', 'role', 'requires_pro'],
		}),
	},
	{
		name: 'Get Pinned',
		value: 'getPinned',
		action: 'Get pinned boards',
		description: 'List the boards you have pinned',
		routing: operationRouting({
			method: 'GET',
			path: '/projects/pinned-boards',
			rootProperty: 'pinnedBoards',
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},

	{
		name: 'Get Recent',
		value: 'getRecent',
		action: 'Get recent boards',
		description: 'List up to 4 boards you opened most recently',
		routing: operationRouting({
			method: 'GET',
			path: '/projects/recent-boards',
			rootProperty: 'boards',
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},
	pinned('pin', 'Pin', 'Pin board', 'Pin a board to the top of your board list', `${BOARD}/pin-board`),
	{
		name: 'Search',
		value: 'search',
		action: 'Search boards',
		description: 'Find active boards you can access by title, newest first, without their details',
		routing: operationRouting({
			method: 'GET',
			path: '/projects/user-accessible-boards',
			rootProperty: 'boards',
			simplifyFields: ['id', 'title', 'type', 'archived_at', 'isUserOnlyViewer'],
		}),
	},
	{
		name: 'Set Background',
		value: 'setBackground',
		action: 'Set board background',
		description: 'Give a board a color or gradient, switch to an uploaded image, or clear it',
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/upload/background`,
			rootProperty: 'background',
			preSend: [boardBackgroundBody],
			simplifyFields: ['id', 'color', 'image_url', 'is_image'],
		}),
	},
	{
		name: 'Set Contact',
		value: 'setContact',
		action: 'Set board FluentCRM contact',
		description: 'Link a board to a FluentCRM contact, replacing any earlier one',
		routing: operationRouting({
			method: 'POST',
			path: `${BOARD}/crm-contact`,
			postReceive: [refetch(BOARD, 'board')],
			simplifyFields: BOARD_SIMPLE_FIELDS,
		}),
	},

	pinned('unpin', 'Unpin', 'Unpin board', 'Take a board off your pinned boards', `${BOARD}/unpin-board`),
	{
		name: 'Skip Onboarding',
		value: 'skipOnboarding',
		action: 'Skip board onboarding',
		description: 'Mark the FluentBoards first-run onboarding as done so it no longer shows',
		routing: operationRouting({
			method: 'PUT',
			path: '/projects/skip-onboarding',
			simplifyFields: ['message'],
		}),
	},
	{
		name: 'Update Properties',
		value: 'updateProperties',
		action: 'Update board properties',
		description: "Set a board's roadmap page and whether stage changes send emails",
		routing: operationRouting({
			method: 'PUT',
			path: `${BOARD}/update-board-properties`,
			rootProperty: 'board',
			simplifyFields: BOARD_SIMPLE_FIELDS.concat('meta').slice(0, 10),
		}),
	},
	{
		name: 'Upload Background',
		value: 'uploadBackground',
		action: 'Upload board background',
		description: 'Upload an image from a binary field and make it the board background',
		routing: operationRouting({
			method: 'POST',
			path: `${BOARD}/upload/background-image`,
			rootProperty: 'background',
			preSend: [binaryUpload('file')],
			simplifyFields: ['id', 'color', 'image_url', 'is_image'],
		}),
	},
];

/** Operations of this file that need the 'Board' picker. */
export const BOARD_EXTRA_WITH_BOARD = [
	'duplicate',
	'getActivities',
	'getChanges',
	'getContacts',
	'getMenuItems',
	'getTaskContacts',
	'pin',
	'setBackground',
	'setContact',
	'unpin',
	'updateProperties',
	'uploadBackground',
];

/** Every operation of this file (for the Output option). */
export const BOARD_EXTRA_OPERATIONS = boardExtraOptions.map((option) => String(option.value));

export const boardExtraFields: INodeProperties[] = [
	{
		displayName: 'Stage Names',
		name: 'onboardStages',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. To Do, Doing, Done',
		description: 'Comma-separated names of the stages to create, in order',
		displayOptions: { show: show(['createWithTask']) },
	},
	{
		displayName: 'First Task Title',
		name: 'firstTaskTitle',
		type: 'string',
		default: '',
		placeholder: 'e.g. Plan the launch',
		description: 'Title of a task to add to the first stage. Leave empty for none.',
		displayOptions: { show: { ...show(['createWithTask']), '@version': V1_ONLY } },
	},
	{
		displayName: 'First Task Title',
		name: 'firstTaskTitle',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Plan the launch',
		description: 'Title of the task to add to the first stage',
		displayOptions: { show: { ...show(['createWithTask']), '@version': FROM_V2 } },
	},
	{
		displayName: 'Additional Fields',
		name: 'onboardOptions',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['createWithTask']) },
		options: [
			{
				displayName: 'Currency',
				name: 'currency',
				type: 'string',
				default: '',
				placeholder: 'e.g. USD',
				description: 'Three-letter currency code',
			},
			{
				displayName: 'Description',
				name: 'description',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				placeholder: 'e.g. Everything for the spring launch',
				description: 'What the board is for',
			},
			{
				displayName: 'Install FluentCRM',
				name: 'installFluentCrm',
				type: 'boolean',
				default: false,
				description: 'Whether to install FluentCRM on the site if it is missing',
			},
		],
	},
	{
		displayName: 'Title',
		name: 'title',
		description: 'Title of the copy',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Website Launch (copy)',
		displayOptions: { show: show(['duplicate']) },
	},
	{
		displayName: 'Duplicate Options',
		name: 'duplicateOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['duplicate']) },
		options: [
			{
				displayName: 'Copy Labels',
				name: 'withLabels',
				type: 'boolean',
				default: true,
				description: 'Whether to copy the labels',
			},
			{
				displayName: 'Copy Members',
				name: 'withMembers',
				type: 'boolean',
				default: false,
				description: 'Whether to copy the board members',
			},
			{
				displayName: 'Copy Tasks',
				name: 'withTasks',
				type: 'boolean',
				default: true,
				description: 'Whether to copy the tasks',
			},
			{
				displayName: 'Keep Template Flags',
				name: 'withTemplates',
				type: 'boolean',
				default: false,
				description: 'Whether copied template stages and tasks stay templates',
			},
		],
	},
	{
		displayName: 'Type',
		name: 'boardType',
		type: 'options',
		required: true,
		options: [
			{ name: 'Roadmap', value: 'roadmap' },
			{ name: 'To-Do', value: 'to-do' },
		],
		default: 'to-do',
		description: 'Board type to list',
		displayOptions: { show: show(['getManyByType']) },
	},
	{
		displayName: 'FluentCRM Contact ID',
		name: 'contactId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the FluentCRM contact (subscriber)',
		displayOptions: { show: show(['getManyByContact']) },
	},
	{
		displayName: 'FluentCRM Contact ID',
		name: 'crmContactId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the FluentCRM contact (subscriber) to link to the board',
		displayOptions: { show: show(['setContact']) },
		routing: { send: { type: 'body', property: 'value' } },
	},

	{
		displayName: 'Background',
		name: 'backgroundType',
		type: 'options',
		required: true,
		options: [
			{ name: 'Color or Gradient', value: 'color' },
			{ name: 'None', value: 'reset' },
			{ name: 'Uploaded Image', value: 'image' },
		],
		default: 'color',
		description: 'What to show behind the board',
		displayOptions: { show: show(['setBackground']) },
	},
	{
		displayName: 'Fill',
		name: 'backgroundFill',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. #6A88A7',
		description:
			"Hex color or CSS gradient. 'Get Background Colors' lists FluentBoards' own palette.",
		displayOptions: { show: { ...show(['setBackground']), backgroundType: ['color'] } },
	},
	{
		displayName: 'Palette ID',
		name: 'backgroundPaletteId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. solid_3',
		description: "ID of the palette entry from 'Get Background Colors' that 'Fill' comes from",
		displayOptions: { show: { ...show(['setBackground']), backgroundType: ['color'] } },
	},
	{
		displayName: 'Image ID',
		name: 'backgroundImageId',
		type: 'number',
		required: true,
		default: 0,
		description: "Attachment ID of an image uploaded earlier with 'Upload Background'",
		displayOptions: { show: { ...show(['setBackground']), backgroundType: ['image'] } },
	},
	{
		displayName: 'Image URL',
		name: 'backgroundImageUrl',
		type: 'string',
		required: true,
		default: '',
		description: "The 'image_url' that 'Upload Background' returned for that image",
		displayOptions: { show: { ...show(['setBackground']), backgroundType: ['image'] } },
	},
	binaryField(show(['uploadBackground'])),
	{
		displayName: 'Roadmap Page ID',
		name: 'pageId',
		type: 'number',
		required: true,
		default: 0,
		description: 'ID of the WordPress page that shows the roadmap. FluentBoards saves both fields every time.',
		displayOptions: { show: show(['updateProperties']) },
		routing: { send: { type: 'body', property: 'page_id' } },
	},
	{
		displayName: 'Email on Stage Change',
		name: 'stageChangeEmail',
		type: 'boolean',
		required: true,
		default: false,
		description: 'Whether to email users when a task moves to another stage',
		displayOptions: { show: show(['updateProperties']) },
		routing: {
			send: {
				type: 'body',
				property: 'enable_stage_change_email',
				value: '={{ $value ? "yes" : "no" }}',
			},
		},
	},
	{
		displayName: 'Since',
		name: 'since',
		type: 'dateTime',
		default: '',
		description:
			"Return changes after this time, in the site's time zone, at most 24 hours ago. Leave empty for the last 60 seconds. Use 'synced_at' from the previous run.",
		displayOptions: { show: show(['getChanges']) },
		routing: {
			send: {
				type: 'query',
				property: 'since',
				value: '={{ $value ? String($value).replace("T", " ").slice(0, 19) : undefined }}',
			},
		},
	},
	{
		displayName: 'Include Archived',
		name: 'includeArchived',
		type: 'boolean',
		default: false,
		description: 'Whether to include archived stages, labels and tasks',
		displayOptions: { show: show(['getChanges']) },
		routing: { send: { type: 'query', property: 'include_archived' } },
	},
	{
		displayName: 'Search',
		name: 'searchInput',
		type: 'string',
		default: '',
		placeholder: 'e.g. launch',
		description: 'Only boards whose title contains this text',
		displayOptions: { show: show(['search']) },
		routing: { send: { type: 'query', property: 'searchInput' } },
	},
	...getManyFields(show(['getActivities']), { pageSize: 40 }),
];
