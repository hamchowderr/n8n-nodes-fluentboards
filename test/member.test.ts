import { describe, expect, it } from 'vitest';
import { memberAddBody } from '../nodes/Fluentboards/resources/member';
import { context } from './support/context';

describe('member', () => {
	it('adds a member with the user ID only', async () => {
		const { ctx } = context({ wpUserId: 5, viewerOnly: false });
		const out = await memberAddBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toEqual({ memberId: 5 });
	});

	it('adds a viewer with isViewerOnly "yes"', async () => {
		const { ctx } = context({ wpUserId: 7, viewerOnly: true });
		const out = await memberAddBody.call(ctx, { url: '/x', method: 'POST' });
		expect(out.body).toEqual({ memberId: 7, isViewerOnly: 'yes' });
	});
});
