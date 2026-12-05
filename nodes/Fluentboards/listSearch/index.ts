import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { pathSegment } from '../shared/connection';
import { fluentApiRequest, getPath } from '../shared/transport';

const SEARCH_PAGE_SIZE = 50;

function asList(value: unknown): IDataObject[] {
	return Array.isArray(value) ? (value as IDataObject[]) : [];
}

function matches(filter: string | undefined, text: string): boolean {
	return !filter || text.toLowerCase().includes(filter.toLowerCase());
}

/**
 * The board chosen in the 'Board' parameter, as a path segment. Stages, tasks,
 * labels and members only exist inside a board.
 */
function currentBoard(this: ILoadOptionsFunctions): string {
	let value: unknown;
	try {
		value = this.getCurrentNodeParameter('boardId', { extractValue: true });
	} catch {
		value = undefined;
	}
	if (value === undefined || value === null || String(value).trim() === '') {
		throw new NodeOperationError(this.getNode(), "Choose a board in 'Board' first", {
			description: 'The list depends on the board.',
		});
	}
	return pathSegment(value);
}

export const listSearch = {
	async searchBoards(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		const page = paginationToken ? Number(paginationToken) : 1;
		const qs: IDataObject = { page, per_page: SEARCH_PAGE_SIZE };
		if (filter) qs.searchInput = filter;
		const response = await fluentApiRequest.call(this, 'GET', '/projects', qs);
		const results: INodeListSearchItems[] = asList(getPath(response, 'boards.data')).map(
			(board) => ({ name: String(board.title), value: String(board.id) }),
		);
		const lastPage = Number(getPath(response, 'boards.last_page') ?? page);
		return { results, paginationToken: page < lastPage ? String(page + 1) : undefined };
	},

	async searchStages(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
		const board = currentBoard.call(this);
		const response = await fluentApiRequest.call(this, 'GET', `/projects/${board}`);
		const results = asList(getPath(response, 'board.stages'))
			.filter((stage) => matches(filter, String(stage.title)))
			.map((stage) => ({ name: String(stage.title), value: String(stage.id) }));
		return { results };
	},

	async searchTasks(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
		const board = currentBoard.call(this);
		const qs: IDataObject = filter ? { search: filter } : {};
		const response = await fluentApiRequest.call(
			this,
			'GET',
			`/projects/${board}/tasks/filtered`,
			qs,
		);
		const results = asList(getPath(response, 'tasks')).map((task) => ({
			name: String(task.title),
			value: String(task.id),
		}));
		return { results };
	},

	async searchFolders(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const response = await fluentApiRequest.call(this, 'GET', '/admin/folders');
		const results = asList(getPath(response, 'folders'))
			.filter((folder) => matches(filter, String(folder.title)))
			.map((folder) => ({ name: String(folder.title), value: String(folder.id) }));
		return { results };
	},

	async searchLabels(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
		const board = currentBoard.call(this);
		const response = await fluentApiRequest.call(this, 'GET', `/projects/${board}/labels`);
		const results = asList(getPath(response, 'labels'))
			.map((label) => ({
				name: String(label.title || label.bg_color || label.id),
				value: String(label.id),
			}))
			.filter((label) => matches(filter, label.name));
		return { results };
	},
};

const byName = (a: INodePropertyOptions, b: INodePropertyOptions) => a.name.localeCompare(b.name);

export const loadOptions = {
	/** Every active board the user can reach, for multi-select fields. */
	async getBoards(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const response = await fluentApiRequest.call(this, 'GET', '/projects/list-of-boards');
		return asList(getPath(response, 'boards'))
			.map((board) => ({ name: String(board.title), value: Number(board.id) }))
			.sort(byName);
	},

	/** Labels of the board in 'Board'. */
	async getLabels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const board = currentBoard.call(this);
		const response = await fluentApiRequest.call(this, 'GET', `/projects/${board}/labels`);
		return asList(getPath(response, 'labels'))
			.map((label) => ({
				name: String(label.title || label.bg_color || label.id),
				value: Number(label.id),
			}))
			.sort(byName);
	},

	/** Members of the board in 'Board' (WordPress user IDs). */
	async getMembers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const board = currentBoard.call(this);
		const response = await fluentApiRequest.call(this, 'GET', `/projects/${board}/users`);
		return asList(getPath(response, 'users'))
			.map((user) => ({
				name: String(user.display_name ?? user.ID),
				value: Number(user.ID),
				description: user.email ? String(user.email) : undefined,
			}))
			.sort(byName);
	},
};
