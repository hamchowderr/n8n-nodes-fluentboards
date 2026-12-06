import type { IExecuteSingleFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	searchResults,
	tabsBody,
	viewSettingsBody,
} from '../nodes/Fluentboards/resources/dashboard';
import { splitArray } from '../nodes/Fluentboards/shared/routing';
import { context } from './support/context';

describe('dashboard', () => {
	it('sends tabs in the given order with labels and string visibility', async () => {
		const { ctx } = context({
			tabs: { tab: [{ name: 'overdue', visible: true }, { name: 'others', visible: false }] },
		});
		expect((await tabsBody.call(ctx, { url: '/x' })).body).toEqual({
			tabs: [
				{ name: 'overdue', label: 'Overdue', visible: 'true', order: 1 },
				{ name: 'others', label: 'Others', visible: 'false', order: 2 },
			],
		});
	});

	it('needs one visible tab', async () => {
		const { ctx } = context({ tabs: { tab: [{ name: 'others', visible: false }] } });
		await expect(tabsBody.call(ctx, { url: '/x' })).rejects.toThrow(/No visible tab/);
	});

	it('sends the full key set of the chosen view, shown unless switched off', async () => {
		const { ctx } = context({ view: 'tableview', tableColumns: { table_view_status: false } });
		const body = (await viewSettingsBody.call(ctx, { url: '/x' })).body as {
			view: string;
			updatedSettings: Record<string, boolean>;
		};
		expect(body.view).toBe('tableview');
		expect(Object.keys(body.updatedSettings)).toHaveLength(8);
		expect(body.updatedSettings.table_view_status).toBe(false);
		expect(body.updatedSettings.table_view_priority).toBe(true);
	});

	it('returns the searched section as items', async () => {
		const { ctx } = context({ searchType: 'boards' });
		const items = await searchResults.call(ctx, [
			{ json: { tasks: { data: [{ id: 1 }] }, boards: { data: [{ id: 9 }, { id: 10 }] } } },
		]);
		expect(items.map((item) => item.json.id)).toEqual([9, 10]);
	});

	it('splits a bare array response into items', async () => {
		const ctx = {} as IExecuteSingleFunctions;
		const body = [{ id: 1 }, { id: 2 }] as unknown as Record<string, never>;
		const items = await splitArray.call(ctx, [{ json: body }], {
			body,
			headers: {},
			statusCode: 200,
		});
		expect(items).toHaveLength(2);
	});
});
