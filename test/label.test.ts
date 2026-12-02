import { describe, expect, it } from 'vitest';
import { labelTaskBody } from '../nodes/Fluentboards/resources/label';
import { context, rl } from './support/context';

describe('label', () => {
	it('sends task and label IDs in the body', async () => {
		const { ctx } = context({ taskId: rl('id', '5'), labelId: rl('list', '4') });
		const out = await labelTaskBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toEqual({ taskId: 5, labelId: 4 });
	});
});
