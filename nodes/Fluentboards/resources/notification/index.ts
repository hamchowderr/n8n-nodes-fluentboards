import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { boardLocator } from '../../shared/descriptions';
import { getManyFields, operationRouting, outputFields, moveOptional } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['notification'], operation });

const NOTIFICATION_SIMPLE_FIELDS = [
	'id',
	'object_id',
	'task_id',
	'action',
	'description',
	'activity_by',
	'read',
	'created_at',
	'activitist',
	'task',
];

/**
 * Preference keys and their labels, from the FluentBoards docs plus three keys
 * the docs leave out (mention, priority, description), verified live on 2.4.0.
 */
const PREFERENCES: Array<[string, string, string]> = [
	['dashboard_notification', 'Show In-App Notifications', 'Whether to show in-app notifications for this board'],
	['email_after_comment', 'Email on Comment', 'Whether to email you when someone comments on your tasks'],
	['email_after_mention', 'Email on Mention', 'Whether to email you when someone mentions you in a comment'],
	['email_after_remove_from_task', 'Email on Removal', 'Whether to email you when you are removed from a task'],
	['email_after_task_archive', 'Email on Archive', 'Whether to email you when your task is archived'],
	['email_after_task_assign', 'Email on Assignment', 'Whether to email you when you are assigned to a task'],
	['email_after_task_description_update', 'Email on Description Change', "Whether to email you when your task's description changes"],
	['email_after_task_due_date_change', 'Email on Due Date Change', "Whether to email you when your task's due date changes"],
	['email_after_task_priority_change', 'Email on Priority Change', "Whether to email you when your task's priority changes"],
	['email_after_task_stage_change', 'Email on Stage Change', 'Whether to email you when your task moves to another stage'],
	['watch_on_assigning', 'Watch When Assigned', 'Whether to watch tasks you are assigned to'],
	['watch_on_commenting', 'Watch When Commenting', 'Whether to watch tasks you comment on'],
	['watch_on_creating_task', 'Watch When Creating', 'Whether to watch tasks you create'],
];

/** preSend: the chosen preferences go out as the `updatedSettings` map. */
export async function preferencesBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const chosen = (this.getNodeParameter('preferences', {}) as IDataObject) ?? {};
	const updatedSettings: IDataObject = {};
	for (const [key] of PREFERENCES) {
		if (key in chosen) updatedSettings[key] = chosen[key] === true;
	}
	return { ...requestOptions, body: { updatedSettings } };
}

/** preSend: Mark as Read sends one `notification_id`, or nothing to mark all. */
export async function markReadBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	if (this.getNodeParameter('markAll', false) === true) return { ...requestOptions, body: {} };
	return {
		...requestOptions,
		body: { notification_id: this.getNodeParameter('notificationId') as number },
	};
}

const OUTPUT_OPERATIONS = [
	'getAll',
	'getBoardSettings',
	'getSettings',
	'getUnread',
	'getUnreadCount',
	'markRead',
	'updateBoardSettings',
	'updateSettings',
];

export const notificationOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['notification'] } },
	options: [
		{
			name: 'Get Board Settings',
			value: 'getBoardSettings',
			action: 'Get board notification settings',
			description: 'Get your notification preferences for one board',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/notification-settings',
				rootProperty: 'currentSettings',
				simplifyFields: PREFERENCES.map(([key]) => key),
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many notifications',
			description: 'List your notifications, newest first, each with a read flag',
			routing: operationRouting({
				method: 'GET',
				path: '/notifications',
				rootProperty: 'data',
				simplifyFields: NOTIFICATION_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Settings',
			value: 'getSettings',
			action: 'Get notification settings',
			description: 'Get your default notification preferences for all boards',
			routing: operationRouting({
				method: 'GET',
				path: '/get-global-notification-settings',
				rootProperty: 'currentSettings',
				simplifyFields: PREFERENCES.map(([key]) => key),
			}),
		},
		{
			name: 'Get Unread',
			value: 'getUnread',
			action: 'Get unread notifications',
			description: 'List your unread notifications, newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/notifications/unread',
				rootProperty: 'data',
				simplifyFields: NOTIFICATION_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Unread Count',
			value: 'getUnreadCount',
			action: 'Get unread notification count',
			description: 'Count your unread notifications',
			routing: operationRouting({
				method: 'GET',
				path: '/notifications/unread-count',
				simplifyFields: ['total_unread'],
			}),
		},
		{
			name: 'Mark as Read',
			value: 'markRead',
			action: 'Mark notification as read',
			description: 'Mark one of your notifications, or all of them, as read',
			routing: operationRouting({
				method: 'PUT',
				path: '/notifications/read',
				preSend: [markReadBody],
				simplifyFields: ['message', 'notification'],
			}),
		},
		{
			name: 'Update Board Settings',
			value: 'updateBoardSettings',
			action: 'Update board notification settings',
			description:
				'Save your notification preferences for one board. Preferences you leave out go back to their defaults.',
			routing: operationRouting({
				method: 'PUT',
				path: '/projects/{boardId}/update-notification-settings',
				preSend: [preferencesBody],
				simplifyFields: ['message'],
			}),
		},
		{
			name: 'Update Settings',
			value: 'updateSettings',
			action: 'Update notification settings',
			description:
				"Save your default notification preferences and copy them to every board you can access. Preferences you leave out are turned on. Run 'Get Settings' once first.",
			routing: operationRouting({
				method: 'POST',
				path: '/update-global-notification-settings',
				preSend: [preferencesBody],
				simplifyFields: ['message'],
			}),
		},
	],
	default: 'getAll',
};

const preferenceField = (operations: string[], withBoardOnly: boolean): INodeProperties => ({
	displayName: 'Preferences',
	name: 'preferences',
	type: 'collection',
	placeholder: 'Add Preference',
	default: {},
	description: 'The preferences to save. FluentBoards replaces the whole set.',
	displayOptions: { show: show(operations) },
	options: PREFERENCES.filter(([key]) => withBoardOnly || key !== 'dashboard_notification').map(
		([name, displayName, description]) => ({
			displayName,
			name,
			type: 'boolean' as const,
			default: true,
			description,
		}),
	),
});

export const notificationFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: { show: show(['getBoardSettings', 'updateBoardSettings']) },
	},
	{
		displayName: 'Mark All',
		name: 'markAll',
		type: 'boolean',
		required: true,
		default: false,
		description: 'Whether to mark all your notifications as read instead of one',
		displayOptions: { show: show(['markRead']) },
	},
	{
		displayName: 'Notification ID',
		name: 'notificationId',
		type: 'number',
		required: true,
		default: 0,
		description: "ID of the notification, from 'Get Many' or 'Get Unread'",
		displayOptions: { show: { ...show(['markRead']), markAll: [false] } },
	},
	{
		displayName: 'Type',
		name: 'notificationAction',
		type: 'options',
		options: [
			{ name: 'All', value: 'all' },
			{ name: 'Assignee Changed', value: 'task_assignee_changed' },
			{ name: 'Comment Added', value: 'comment_created' },
			{ name: 'Due Date Changed', value: 'task_due_date_changed' },
			{ name: 'Mentioned', value: 'task_comment_mentioned' },
			{ name: 'Moved to Stage', value: 'task_moved_to_new_stage' },
			{ name: 'Priority Changed', value: 'task_priority_changed' },
			{ name: 'Reply Added', value: 'task_reply_added' },
			{ name: 'Start Date Changed', value: 'task_start_date_changed' },
			{ name: 'Subtask Added', value: 'subtask_added' },
			{ name: 'Task Archived', value: 'board_task_archived' },
			{ name: 'Task Restored', value: 'board_task_restored' },
			{ name: 'Title Changed', value: 'task_title_updated' },
		],
		default: 'all',
		description: 'Only notifications of this type',
		displayOptions: { show: show(['getAll']) },
		routing: { send: { type: 'query', property: 'action' } },
	},
	preferenceField(['updateSettings'], false),
	preferenceField(['updateBoardSettings'], true),
	...getManyFields(show(['getAll', 'getUnread'])),
	...outputFields(show(OUTPUT_OPERATIONS)),
], [
	{ collection: 'filters', resource: 'notification', operations: ['getAll'], names: ['notificationAction'] },
]);
