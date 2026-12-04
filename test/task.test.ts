import { NodeOperationError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { taskCreateBody, taskMoveBody } from '../nodes/Fluentboards/resources/task';
import { context, rl } from './support/context';

describe('task', () => {
	it('builds the nested create body with converted dates', async () => {
		const { ctx } = context({
			title: 'Write notes',
			boardId: rl('list', '1'),
			stageId: rl('id', '3'),
			additionalFields: {
				dueDate: '2026-12-31T17:00:00.000Z',
				priority: 'high',
				assignees: [2, 5],
				labels: [],
			},
		});
		const out = await taskCreateBody.call(ctx, { url: '/projects/1/tasks', method: 'POST' });
		expect(out.body).toEqual({
			task: {
				title: 'Write notes',
				board_id: 1,
				stage_id: 3,
				priority: 'high',
				assignees: [2, 5],
				due_at: '2026-12-31 17:00:00',
			},
		});
	});

	it('names the field when a date cannot be read', async () => {
		const { ctx } = context({
			title: 'x',
			boardId: rl('id', '1'),
			stageId: rl('id', '3'),
			additionalFields: { startDate: 'soon' },
		});
		const call = taskCreateBody.call(ctx, { url: '/x', method: 'POST' });
		await expect(call).rejects.toBeInstanceOf(NodeOperationError);
		await expect(call).rejects.toThrow(/'Start Date'/);
	});

	it('moves to the top of the stage by default', async () => {
		const { ctx } = context({ stageId: rl('id', '8'), moveOptions: {} });
		const out = await taskMoveBody.call(ctx, { url: '/x', method: 'PUT' });
		expect(out.body).toEqual({ newStageId: 8, newIndex: 1 });
	});

	it('moves to another board when asked', async () => {
		const { ctx } = context({
			stageId: rl('id', '8'),
			moveOptions: { position: 3, targetBoardId: 2 },
		});
		const out = await taskMoveBody.call(ctx, { url: '/x', method: 'PUT' });
		expect(out.body).toEqual({ newStageId: 8, newIndex: 3, newBoardId: 2 });
	});
});
