import { describe, expect, it } from 'vitest';
import { markReadBody, preferencesBody } from '../nodes/Fluentboards/resources/notification';
import { context } from './support/context';

describe('notification', () => {
	it('sends the chosen preferences as updatedSettings and drops unknown keys', async () => {
		const { ctx } = context({
			preferences: { email_after_comment: false, watch_on_assigning: true, other: true },
		});
		expect((await preferencesBody.call(ctx, { url: '/x' })).body).toEqual({
			updatedSettings: { email_after_comment: false, watch_on_assigning: true },
		});
	});

	it('marks one notification, or all with an empty body', async () => {
		const one = context({ markAll: false, notificationId: 812 });
		expect((await markReadBody.call(one.ctx, { url: '/x' })).body).toEqual({ notification_id: 812 });
		const all = context({ markAll: true });
		expect((await markReadBody.call(all.ctx, { url: '/x' })).body).toEqual({});
	});
});
