import type { INodeProperties } from 'n8n-workflow';

/**
 * A resource locator with a searchable list mode and an ID mode. The modes are
 * written inline so the linter sees them as locator modes.
 */
function locator(
	displayName: string,
	name: string,
	searchListMethod: string,
	description: string,
): INodeProperties {
	return {
		displayName,
		name,
		description,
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

export const boardLocator = locator(
	'Board',
	'boardId',
	'searchBoards',
	'The board to work in. Pick it from the list or enter its numeric ID.',
);
export const stageLocator = locator(
	'Stage',
	'stageId',
	'searchStages',
	"A stage (column) of the board in 'Board'. Pick it from the list or enter its numeric ID.",
);
export const taskLocator = locator(
	'Task',
	'taskId',
	'searchTasks',
	"A task on the board in 'Board'. Pick it from the list or enter its numeric ID.",
);
export const labelLocator = locator(
	'Label',
	'labelId',
	'searchLabels',
	"A label of the board in 'Board'. Pick it from the list or enter its numeric ID.",
);

export const folderLocator = locator(
	'Folder',
	'folderId',
	'searchFolders',
	'The folder to work with. Pick it from the list or enter its numeric ID.',
);

export const priorityOptions = [
	{ name: 'High', value: 'high' },
	{ name: 'Low', value: 'low' },
	{ name: 'Medium', value: 'medium' },
	{ name: 'None', value: '' },
	{ name: 'Urgent', value: 'urgent' },
];

/** Fields kept by 'Output: Simplified' for boards: the ten most used, most used first. */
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

/** Fields kept by 'Output: Simplified' for tasks. */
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

/** Fields kept by 'Output: Simplified' for comments. */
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

/** Fields kept by 'Output: Simplified' for stages. */
export const STAGE_SIMPLE_FIELDS = [
	'id',
	'board_id',
	'title',
	'position',
	'color',
	'bg_color',
	'settings',
	'archived_at',
	'created_at',
];

/** Fields kept by 'Output: Simplified' for labels. */
export const LABEL_SIMPLE_FIELDS = ['id', 'board_id', 'title', 'color', 'bg_color', 'created_at'];

/** Fields kept by 'Output: Simplified' for board members. */
export const MEMBER_SIMPLE_FIELDS = [
	'ID',
	'display_name',
	'user_login',
	'email',
	'role',
	'is_super',
	'is_wpadmin',
	'photo',
];

/** Fields kept by 'Output: Simplified' for activity log entries. */
export const ACTIVITY_SIMPLE_FIELDS = [
	'id',
	'object_id',
	'action',
	'column',
	'old_value',
	'new_value',
	'description',
	'created_at',
	'user',
];

/** Fields kept by 'Output: Simplified' for folders (the API's whole compact shape). */
export const FOLDER_SIMPLE_FIELDS = ['id', 'title', 'created_by', 'boards_ids'];
