import { describe, expect, it } from 'vitest';
import { taskDatesBody, taskIdsBody } from '../nodes/Fluentboards/resources/task/extras';
import { idToQuery } from '../nodes/Fluentboards/shared/routing';
import { context } from './support/context';

describe('task extras', () => {
	it('sends only the dates that were added, in site time', async () => {
		const { ctx } = context({
			dateFields: { dueDate: '2026-12-20T17:00:00', reminderType: '1_day_before' },
		});
		expect((await taskDatesBody.call(ctx, { url: '/x' })).body).toEqual({
			due_at: '2026-12-20 17:00:00',
			reminder_type: '1_day_before',
		});
	});

	it('clears a date left empty', async () => {
		const { ctx } = context({ dateFields: { startDate: '' } });
		expect((await taskDatesBody.call(ctx, { url: '/x' })).body).toEqual({ started_at: null });
	});

	it('asks for at least one date', async () => {
		const { ctx } = context({ dateFields: {} });
		await expect(taskDatesBody.call(ctx, { url: '/x' })).rejects.toThrow(/No dates to update/);
	});

	it('names a bad date', async () => {
		const { ctx } = context({ dateFields: { dueDate: 'soon' } });
		await expect(taskDatesBody.call(ctx, { url: '/x' })).rejects.toThrow(/'Due Date'/);
	});

	it('sends bulk task IDs as task_ids', async () => {
		const { ctx } = context({ taskIds: '77, 78' });
		expect((await taskIdsBody.call(ctx, { url: '/x' })).body).toEqual({ task_ids: [77, 78] });
	});

	it('puts a picked stage into the query', async () => {
		const { ctx } = context({ stageId: { __rl: true, mode: 'list', value: '25' } });
		const options = await idToQuery('stageId', 'stage_id').call(ctx, { url: '/x', qs: { limit: 2 } });
		expect(options.qs).toEqual({ limit: 2, stage_id: 25 });
	});
});
