import { describe, expect, it } from 'vitest';
import { boardType } from '../nodes/Fluentboards/resources/board';
import { context } from './support/context';

describe('board', () => {
	it('creates task boards unless told otherwise', async () => {
		const { ctx } = context({});
		const out = await boardType.call(ctx, {
			url: '/projects',
			body: { board: { title: 'Launch' } },
		});
		expect(out.body).toEqual({ board: { type: 'to-do', title: 'Launch' } });
	});
});
