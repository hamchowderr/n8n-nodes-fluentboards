import { describe, expect, it } from 'vitest';
import { replyType } from '../nodes/Fluentboards/resources/comment';
import { context } from './support/context';

describe('comment', () => {
	it('sends a comment with a parent as a reply', async () => {
		const { ctx } = context({});
		const out = await replyType.call(ctx, { url: '/x', body: { comment: 'Yes', parent_id: 4 } });
		expect(out.body).toEqual({ comment: 'Yes', parent_id: 4, comment_type: 'reply' });
	});

	it('drops an empty parent', async () => {
		const { ctx } = context({});
		const out = await replyType.call(ctx, { url: '/x', body: { comment: 'Yes', parent_id: 0 } });
		expect(out.body).toEqual({ comment: 'Yes' });
	});
});
