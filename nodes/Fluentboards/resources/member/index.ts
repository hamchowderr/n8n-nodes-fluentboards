import type { IExecuteSingleFunctions, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
import { MEMBER_SIMPLE_FIELDS, boardLocator } from '../../shared/descriptions';
import { byName, getManyFields, operationRouting, outputFields, moveOptional, optionalParameter } from '../../shared/routing';
import {
	MEMBER_EXTRA_OPERATIONS,
	memberExtraFields,
	memberExtraOptions,
} from './extras';

const show = (operation: string[]) => ({ resource: ['member'], operation });

/** preSend: adding a member takes the user ID and, for viewers, `isViewerOnly: "yes"`. */
export async function memberAddBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body: Record<string, number | string> = {
		memberId: this.getNodeParameter('wpUserId') as number,
	};
	if (optionalParameter(this, 'viewerOnly', 'options', false) === true) body.isViewerOnly = 'yes';
	return { ...requestOptions, body };
}

export const memberOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['member'] } },
	options: [
		...memberExtraOptions,
		{
			name: 'Add',
			value: 'add',
			action: 'Add member to board',
			description: 'Give a WordPress user access to a board as a member or viewer',
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/add-members',
				rootProperty: 'member',
				preSend: [memberAddBody],
				simplifyFields: MEMBER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many members',
			description: 'List the members of a board with their roles',
			routing: operationRouting({
				method: 'GET',
				path: '/projects/{boardId}/users',
				rootProperty: 'users',
				simplifyFields: MEMBER_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Remove',
			value: 'remove',
			action: 'Remove member from board',
			description: "Take a user off a board and off the board's tasks",
			routing: operationRouting({
				method: 'POST',
				path: '/projects/{boardId}/user/{userId}/remove',
				deleted: true,
			}),
		},
	].sort(byName),
	default: 'getAll',
};

export const memberFields: INodeProperties[] = moveOptional([
	{
		...boardLocator,
		displayOptions: { show: show(['add', 'getAll', 'getAssignees', 'remove']) },
	},
	...memberExtraFields,
	{
		displayName: 'WordPress User ID',
		name: 'wpUserId',
		type: 'number',
		required: true,
		default: 0,
		placeholder: 'e.g. 5',
		description: 'ID of the WordPress user to add. Adding someone already on the board fails.',
		displayOptions: { show: show(['add']) },
	},
	{
		displayName: 'Viewer Only',
		name: 'viewerOnly',
		type: 'boolean',
		default: false,
		description: 'Whether the user can only view the board instead of editing tasks',
		displayOptions: { show: show(['add']) },
	},
	{
		displayName: 'Member Name or ID',
		name: 'userId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getMembers', loadOptionsDependsOn: ['boardId.value'] },
		required: true,
		default: '',
		description:
			'Board member to remove. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['remove']) },
	},
	...getManyFields(show(['getAll']), { paginated: false }),
	...outputFields(
		show([
			'add',
			'getAll',
			...MEMBER_EXTRA_OPERATIONS,
		]),
	),
], [
	{ collection: 'options', resource: 'member', operations: ['add'], names: ['viewerOnly'] },
	{ collection: 'options', resource: 'member', operations: ['getTasks'], names: ['orderBy', 'order', 'boardIds'] },
	{ collection: 'options', resource: 'member', operations: ['getTaskCounts'], names: ['boardIds'] },
]);
