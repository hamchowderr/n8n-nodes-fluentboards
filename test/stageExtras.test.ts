import { describe, expect, it } from 'vitest';
import {
	stageMoveAllBody,
	stageMoveBody,
	stageReorderBody,
} from '../nodes/Fluentboards/resources/stage/extras';
import { context } from './support/context';

const rl = (value: string) => ({ __rl: true, mode: 'id', value });

describe('stage extras', () => {
	it('sends the new order as list', async () => {
		const { ctx } = context({ stageIds: '4, 2,3' });
		expect((await stageReorderBody.call(ctx, { url: '/x' })).body).toEqual({ list: [4, 2, 3] });
	});

	it('names a bad stage ID', async () => {
		const { ctx } = context({ stageIds: '4, x' });
		await expect(stageReorderBody.call(ctx, { url: '/x' })).rejects.toThrow(/'x' in 'Stage IDs'/);
	});

	it('moves one stage with stageId and newPosition', async () => {
		const { ctx } = context({ stageId: rl('7'), newPosition: 2 });
		expect((await stageMoveBody.call(ctx, { url: '/x' })).body).toEqual({
			stageId: 7,
			newPosition: 2,
		});
	});

	it('moves all tasks from the stage to the target stage', async () => {
		const { ctx } = context({ stageId: rl('7'), targetStageId: rl('9') });
		expect((await stageMoveAllBody.call(ctx, { url: '/x' })).body).toEqual({
			oldStageId: 7,
			newStageId: 9,
		});
	});
});
