import type { IDataObject, ILoadOptionsFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { listSearch, loadOptions } from '../nodes/Fluentboards/listSearch';
import { node } from './support/context';

function loader(bodies: unknown[], boardId?: string) {
	const request = vi.fn();
	for (const body of bodies) request.mockResolvedValueOnce({ statusCode: 200, body });
	const partial: Partial<ILoadOptionsFunctions> = {
		getNode: () => node,
		getCurrentNodeParameter: (() =>
			boardId) as unknown as ILoadOptionsFunctions['getCurrentNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as ILoadOptionsFunctions['helpers'],
	};
	return { ctx: partial as ILoadOptionsFunctions, request };
}

const callOf = (call: unknown[]) => call[1] as IDataObject;

describe('listSearch', () => {
	it('searches boards by title and pages on', async () => {
		const { ctx, request } = loader([
			{ boards: { data: [{ id: 3, title: 'Launch' }], last_page: 2 } },
		]);
		const out = await listSearch.searchBoards.call(ctx, 'lau');
		expect(out.results).toEqual([{ name: 'Launch', value: '3' }]);
		expect(out.paginationToken).toBe('2');
		expect(callOf(request.mock.calls[0]).url).toBe('/projects');
		expect(callOf(request.mock.calls[0]).qs).toMatchObject({ searchInput: 'lau', page: 1 });
	});

	it('stops on the last board page', async () => {
		const { ctx } = loader([{ boards: { data: [], last_page: 2 } }]);
		const out = await listSearch.searchBoards.call(ctx, undefined, '2');
		expect(out.paginationToken).toBeUndefined();
	});

	it('lists the stages of the chosen board, filtered', async () => {
		const { ctx, request } = loader(
			[
				{
					board: {
						stages: [
							{ id: 1, title: 'Open' },
							{ id: 2, title: 'Done' },
						],
					},
				},
			],
			'7',
		);
		const out = await listSearch.searchStages.call(ctx, 'do');
		expect(out.results).toEqual([{ name: 'Done', value: '2' }]);
		expect(callOf(request.mock.calls[0]).url).toBe('/projects/7');
	});

	it('searches tasks on the chosen board', async () => {
		const { ctx, request } = loader([{ tasks: [{ id: 5, title: 'Write notes' }] }], '7');
		const out = await listSearch.searchTasks.call(ctx, 'notes');
		expect(out.results).toEqual([{ name: 'Write notes', value: '5' }]);
		expect(callOf(request.mock.calls[0])).toMatchObject({
			url: '/projects/7/tasks/filtered',
			qs: { search: 'notes' },
		});
	});

	it('names color-only labels by their color', async () => {
		const { ctx } = loader([{ labels: [{ id: 4, title: '', bg_color: '#4BCE97' }] }], '7');
		const out = await listSearch.searchLabels.call(ctx);
		expect(out.results).toEqual([{ name: '#4BCE97', value: '4' }]);
	});

	it('asks for a board first', async () => {
		const { ctx } = loader([]);
		await expect(listSearch.searchStages.call(ctx)).rejects.toThrow(/Choose a board/);
	});
});

describe('loadOptions', () => {
	it('sorts boards by name', async () => {
		const { ctx } = loader([
			{
				boards: [
					{ id: 2, title: 'b' },
					{ id: 1, title: 'a' },
				],
			},
		]);
		const out = await loadOptions.getBoards.call(ctx);
		expect(out).toEqual([
			{ name: 'a', value: 1 },
			{ name: 'b', value: 2 },
		]);
	});

	it('lists board members with their WordPress IDs', async () => {
		const { ctx } = loader(
			[{ users: [{ ID: 2, display_name: 'Jane Smith', email: 'jane@example.com' }] }],
			'1',
		);
		const out = await loadOptions.getMembers.call(ctx);
		expect(out).toEqual([{ name: 'Jane Smith', value: 2, description: 'jane@example.com' }]);
	});
});
