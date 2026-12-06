import { describe, expect, it } from 'vitest';
import { outgoingBody, pickWebhook } from '../nodes/Fluentboards/resources/webhook';
import { context } from './support/context';

const outgoing = {
	name: 'Zap',
	url: 'https://example.com/hook',
	webhookBoardIds: [1, 2],
	events: ['task_created'],
};

describe('webhook', () => {
	it('builds the outgoing body without headers on create', async () => {
		const { ctx } = context({ ...outgoing, operation: 'createOutgoing', headers: {} });
		expect((await outgoingBody.call(ctx, { url: '/x' })).body).toEqual({
			name: 'Zap',
			url: 'https://example.com/hook',
			board_id: [1, 2],
			triggered_events: ['task_created'],
			header_type: 'no_headers',
			headers: [],
		});
	});

	it('adds headers, method and format on update', async () => {
		const { ctx } = context({
			...outgoing,
			operation: 'updateOutgoing',
			headers: { header: [{ name: 'X-Token', value: 'test-key-000' }] },
			deliveryOptions: { format: 'FORM' },
		});
		expect((await outgoingBody.call(ctx, { url: '/x' })).body).toMatchObject({
			header_type: 'with_headers',
			headers: [{ name: 'X-Token', value: 'test-key-000' }],
			method: 'POST',
			format: 'FORM',
		});
	});

	it('picks the changed webhook from the returned list', async () => {
		const body = { id: 13, webhooks: [{ id: 12 }, { id: 13, key: 'k' }] };
		const created = context({});
		expect(await pickWebhook(false).call(created.ctx, [{ json: body }], { body, headers: {}, statusCode: 200 })).toEqual([
			{ json: { id: 13, key: 'k' } },
		]);
		const renamed = context({ webhookId: 12 });
		expect(
			(await pickWebhook(true).call(renamed.ctx, [{ json: body }], { body, headers: {}, statusCode: 200 }))[0]
				.json,
		).toEqual({ id: 12 });
	});
});
