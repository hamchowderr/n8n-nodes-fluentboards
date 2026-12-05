import { describe, expect, it } from 'vitest';
import {
	assigneeChange,
	taskBulkBody,
	taskCloneBody,
} from '../nodes/Fluentboards/resources/task';
import { context, rl } from './support/context';

const taskResponse = (ids: number[]) => ({
	statusCode: 200,
	body: { task: { id: 9, assignees: ids.map((ID) => ({ ID })) } },
});

describe('task clone', () => {
	it('sends every copy flag, Pro-only parts off by default', async () => {
		const { ctx } = context({ title: 'Copy', stageId: rl('list', '3'), cloneOptions: {} });
		const out = await taskCloneBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toEqual({
			title: 'Copy',
			stage_id: 3,
			assignee: true,
			label: true,
			comment: false,
			subtask: false,
			attachment: false,
		});
	});

	it('uses the chosen options', async () => {
		const { ctx } = context({
			title: 'Copy',
			stageId: rl('id', '4'),
			cloneOptions: { copyAssignees: false, copyComments: true },
		});
		const out = await taskCloneBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toMatchObject({ assignee: false, comment: true, label: true });
	});
});

describe('task assignees', () => {
	it('adds only members not yet assigned', async () => {
		const { ctx, request } = context({ memberIds: [2, 5] }, [taskResponse([2])]);
		const out = await assigneeChange(true).call(ctx, { url: '/projects/1/tasks/9', method: 'PUT' });
		expect(request.mock.calls[0][1]).toMatchObject({ method: 'GET', url: '/projects/1/tasks/9' });
		expect(out.body).toEqual({ property: 'assignees', value: [5] });
		expect(out.method).toBe('PUT');
	});

	it('removes only members that are assigned', async () => {
		const { ctx } = context({ memberIds: [2, 5] }, [taskResponse([2, 3])]);
		const out = await assigneeChange(false).call(ctx, { url: '/projects/1/tasks/9', method: 'PUT' });
		expect(out.body).toEqual({ property: 'assignees', value: [2] });
	});

	it('reads the task instead when nothing needs to change', async () => {
		const { ctx } = context({ memberIds: [2] }, [taskResponse([2])]);
		const out = await assigneeChange(true).call(ctx, { url: '/projects/1/tasks/9', method: 'PUT' });
		expect(out.method).toBe('GET');
		expect(out.body).toBeUndefined();
	});

	it('rejects an empty member list', async () => {
		const { ctx } = context({ memberIds: [] });
		await expect(
			assigneeChange(true).call(ctx, { url: '/projects/1/tasks/9', method: 'PUT' }),
		).rejects.toThrow(/Assignee Names or IDs/);
	});
});

describe('task bulk action', () => {
	it('moves tasks to a stage on another board', async () => {
		const { ctx } = context({
			bulkAction: 'move_tasks',
			taskIds: '85, 86',
			targetStageId: 4,
			targetBoardId: 2,
		});
		const out = await taskBulkBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toEqual({
			task_ids: [85, 86],
			action: 'move_tasks',
			target_stage_id: 4,
			target_board_id: 2,
		});
	});

	it('changes priority', async () => {
		const { ctx } = context({ bulkAction: 'change_priority', taskIds: '1', bulkPriority: 'urgent' });
		const out = await taskBulkBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toEqual({ task_ids: [1], action: 'change_priority', priority: 'urgent' });
	});

	it('assigns members and adds labels', async () => {
		const assign = context({ bulkAction: 'assign_members', taskIds: '1,2', memberIds: [3] });
		expect((await taskBulkBody.call(assign.ctx, { url: '/x' })).body).toMatchObject({
			user_ids: [3],
		});
		const label = context({ bulkAction: 'add_labels', taskIds: '1', labelIds: [7, 8] });
		expect((await taskBulkBody.call(label.ctx, { url: '/x' })).body).toMatchObject({
			label_ids: [7, 8],
		});
	});

	it('names the parameter when a task ID is not a number', async () => {
		const { ctx } = context({ bulkAction: 'archive_tasks', taskIds: '1,abc' });
		await expect(taskBulkBody.call(ctx, { url: '/x' })).rejects.toThrow(/'abc' in 'Task IDs'/);
	});
});
