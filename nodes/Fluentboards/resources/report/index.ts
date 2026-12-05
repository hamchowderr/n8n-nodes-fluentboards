import type { INodeProperties } from 'n8n-workflow';
import { operationRouting, outputFields } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['report'], operation });

const OPERATIONS = ['getActivity', 'getOverview', 'getTasks'];

/** Sends a date-time parameter as the `YYYY-MM-DD` day the report expects. */
const dayValue = '={{ $value ? String($value).slice(0, 10) : undefined }}';

export const reportOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['report'] } },
	options: [
		{
			name: 'Get Activity',
			value: 'getActivity',
			action: 'Get activity report',
			description: 'Count activities by type and by user, with the most recent ones',
			routing: operationRouting({
				method: 'GET',
				path: '/reports/activity',
				rootProperty: 'report',
				simplifyFields: ['stats', 'byUser', 'byType', 'recent'],
			}),
		},
		{
			name: 'Get Overview',
			value: 'getOverview',
			action: 'Get overview report',
			description:
				'Task totals, completion, priorities, due dates and workload per assignee for a date range',
			routing: operationRouting({
				method: 'GET',
				path: '/reports/overview',
				rootProperty: 'report',
				simplifyFields: [
					'stats',
					'tasksByBoard',
					'priority',
					'completion',
					'dueDate',
					'assigneeWorkload',
				],
			}),
		},
		{
			name: 'Get Tasks',
			value: 'getTasks',
			action: 'Get tasks report',
			description: 'Tasks by stage, assignee and label, and recently completed tasks',
			routing: operationRouting({
				method: 'GET',
				path: '/reports/tasks',
				rootProperty: 'report',
				simplifyFields: ['byStage', 'byAssignee', 'byLabel', 'priority', 'recentlyCompleted'],
			}),
		},
	],
	default: 'getOverview',
};

export const reportFields: INodeProperties[] = [
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(OPERATIONS) },
		options: [
			{
				displayName: 'Board Name or ID',
				name: 'boardId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getBoards' },
				default: '',
				description:
					'Only this board. Leave empty for every board you can access. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'query', property: 'board_id' } },
			},
			{
				displayName: 'End Date',
				name: 'endDate',
				type: 'dateTime',
				default: '',
				description: 'Last day of the period. Defaults to today.',
				routing: { send: { type: 'query', property: 'end_date', value: dayValue } },
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				type: 'dateTime',
				default: '',
				description: 'First day of the period. Defaults to six days before today.',
				routing: { send: { type: 'query', property: 'start_date', value: dayValue } },
			},
		],
	},
	...outputFields(show(OPERATIONS)),
];
