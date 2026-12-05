import { describe, expect, it, vi } from 'vitest';
import {
	folderBoardsBody,
	folderCreateBody,
	folderFound,
} from '../nodes/Fluentboards/resources/folder';
import { listSearch } from '../nodes/Fluentboards/listSearch';
import type { ILoadOptionsFunctions } from 'n8n-workflow';
import { context } from './support/context';

describe('folder', () => {
	it('creates with title only, adding color and parent when set', async () => {
		const plain = context({ title: 'Clients', additionalFields: {} });
		expect((await folderCreateBody.call(plain.ctx, { url: '/x' })).body).toEqual({
			title: 'Clients',
		});
		const full = context({ title: 'Dev', additionalFields: { color: '#fff', parentId: 3 } });
		expect((await folderCreateBody.call(full.ctx, { url: '/x' })).body).toEqual({
			title: 'Dev',
			color: '#fff',
			parent_id: 3,
		});
	});

	it('adds boards as board_ids and removes one as board_id', async () => {
		const add = context({ operation: 'addBoards', folderBoardIds: ['2', 7] });
		expect((await folderBoardsBody.call(add.ctx, { url: '/x' })).body).toEqual({
			board_ids: [2, 7],
		});
		const remove = context({ operation: 'removeBoard', folderBoardId: '7' });
		expect((await folderBoardsBody.call(remove.ctx, { url: '/x' })).body).toEqual({
			board_id: 7,
		});
	});

	it('names the folder when FluentBoards returns folder: null', async () => {
		const { ctx } = context({});
		await expect(folderFound.call(ctx, [])).rejects.toThrow(/'Folder' wasn't found/);
		expect(await folderFound.call(ctx, [{ json: { id: 1 } }])).toHaveLength(1);
	});

	it('searches folders by title', async () => {
		const request = vi.fn().mockResolvedValue({
			statusCode: 200,
			body: { folders: [{ id: 1, title: 'Clients' }, { id: 2, title: 'Internal' }] },
		});
		const ctx = {
			getNode: () => ({ name: 'FluentBoards' }),
			helpers: { httpRequestWithAuthentication: request },
		} as unknown as ILoadOptionsFunctions;
		const out = await listSearch.searchFolders.call(ctx, 'cli');
		expect(out.results).toEqual([{ name: 'Clients', value: '1' }]);
	});
});
