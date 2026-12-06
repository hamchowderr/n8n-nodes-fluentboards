import { describe, expect, it } from 'vitest';
import { memberBoardFilter } from '../nodes/Fluentboards/resources/member/extras';
import { context } from './support/context';

describe('member extras', () => {
	it('sends the board filter as boardIds', async () => {
		const { ctx } = context({ boardIds: '1, 3' });
		const options = await memberBoardFilter.call(ctx, { url: '/x', qs: { per_page: 50 } });
		expect(options.qs).toEqual({ per_page: 50, boardIds: [1, 3] });
	});

	it('leaves the query alone without a board filter', async () => {
		const { ctx } = context({ boardIds: '' });
		const options = await memberBoardFilter.call(ctx, { url: '/x', qs: { per_page: 50 } });
		expect(options.qs).toEqual({ per_page: 50 });
	});
});
