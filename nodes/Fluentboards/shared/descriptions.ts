import type { INodeProperties } from 'n8n-workflow';

/**
 * A resource locator with a searchable list mode and an ID mode. The modes are
 * written inline so the linter sees them as locator modes.
 */
function locator(displayName: string, name: string, searchListMethod: string): INodeProperties {
	return {
		displayName,
		name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: `Select a ${displayName.toLowerCase()}...`,
				typeOptions: { searchListMethod, searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 42',
				validation: [
					{
						type: 'regex',
						properties: { regex: '^[0-9]+$', errorMessage: 'Enter a number, e.g. 42' },
					},
				],
			},
		],
	};
}

export const boardLocator = locator('Board', 'boardId', 'searchBoards');
export const stageLocator = locator('Stage', 'stageId', 'searchStages');
export const taskLocator = locator('Task', 'taskId', 'searchTasks');
export const labelLocator = locator('Label', 'labelId', 'searchLabels');

export const priorityOptions = [
	{ name: 'High', value: 'high' },
	{ name: 'Low', value: 'low' },
	{ name: 'Medium', value: 'medium' },
	{ name: 'None', value: '' },
	{ name: 'Urgent', value: 'urgent' },
];

/** Fields kept by 'Simplify' for boards: the ten most used, most used first. */
export const BOARD_SIMPLE_FIELDS = [
	'id',
	'title',
	'description',
	'type',
	'currency',
	'archived_at',
	'is_pinned',
	'completed_tasks_count',
	'created_at',
	'updated_at',
];

/** Fields kept by 'Simplify' for tasks. */
export const TASK_SIMPLE_FIELDS = [
	'id',
	'title',
	'board_id',
	'stage_id',
	'status',
	'priority',
	'due_at',
	'started_at',
	'crm_contact_id',
	'created_at',
];

/** Fields kept by 'Simplify' for comments. */
export const COMMENT_SIMPLE_FIELDS = [
	'id',
	'task_id',
	'board_id',
	'parent_id',
	'type',
	'description',
	'author_name',
	'author_email',
	'created_by',
	'created_at',
];
