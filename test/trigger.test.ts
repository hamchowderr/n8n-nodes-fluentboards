import type { IDataObject, IHookFunctions, IWebhookFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	DELIVERY_HEADER,
	FluentboardsTrigger,
} from '../nodes/FluentboardsTrigger/FluentboardsTrigger.node';
import { node } from './support/context';

const URL = 'https://n8n.example.com/webhook/abc/webhook';
const hooks = new FluentboardsTrigger().webhookMethods.default;

function hookContext(
	staticData: IDataObject,
	responses: Array<{ statusCode: number; body: unknown }>,
	parameters: IDataObject = { events: ['task_created'], boards: [1, 2] },
) {
	const request = vi.fn();
	for (const response of responses) request.mockResolvedValueOnce(response);
	const partial: Partial<IHookFunctions> = {
		getNode: () => node,
		getNodeWebhookUrl: () => URL,
		getWorkflowStaticData: () => staticData,
		getWorkflow: (() => ({ id: 'wf1' })) as unknown as IHookFunctions['getWorkflow'],
		getNodeParameter: ((name: string) => parameters[name]) as IHookFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as IHookFunctions['helpers'],
	};
	return { ctx: partial as IHookFunctions, request };
}

const listed = (id: number, url = URL) => ({
	statusCode: 200,
	body: { webhooks: [{ id, value: { url } }] },
});

describe('webhook lifecycle', () => {
	it('checkExists is false when no webhook has our URL', async () => {
		const { ctx } = hookContext({}, [listed(3, 'https://elsewhere.test')]);
		expect(await hooks.checkExists.call(ctx)).toBe(false);
	});

	it('checkExists is true for our own registration', async () => {
		const { ctx } = hookContext({ webhookId: 3, secret: 's' }, [listed(3)]);
		expect(await hooks.checkExists.call(ctx)).toBe(true);
	});

	it('replaces a registration whose secret is unknown', async () => {
		const { ctx, request } = hookContext({}, [
			listed(3),
			{ statusCode: 200, body: { webhooks: [] } },
		]);
		expect(await hooks.checkExists.call(ctx)).toBe(false);
		expect(request.mock.calls[1][1]).toMatchObject({
			method: 'DELETE',
			url: '/outgoing-webhooks/3',
		});
	});

	it('create registers boards, events and a secret header', async () => {
		const state: IDataObject = {};
		const { ctx, request } = hookContext(state, [
			{ statusCode: 200, body: { id: 21, webhook: {} } },
		]);
		expect(await hooks.create.call(ctx)).toBe(true);
		const body = request.mock.calls[0][1].body as IDataObject;
		expect(body).toMatchObject({
			url: URL,
			board_id: [1, 2],
			triggered_events: ['task_created'],
			header_type: 'with_headers',
		});
		const headers = body.headers as IDataObject[];
		expect(headers[0].name).toBe(DELIVERY_HEADER);
		expect(String(headers[0].value)).toHaveLength(48);
		expect(state).toEqual({ webhookId: 21, secret: headers[0].value });
	});

	it('create refuses an empty board list', async () => {
		const { ctx } = hookContext({}, [], { events: ['task_created'], boards: [] });
		await expect(hooks.create.call(ctx)).rejects.toThrow(/one board/);
	});

	it('create passes on what FluentBoards refuses', async () => {
		const { ctx } = hookContext({}, [
			{
				statusCode: 422,
				body: { message: 'At least one event must be selected for the webhook to be triggered.' },
			},
		]);
		await expect(hooks.create.call(ctx)).rejects.toThrow(/At least one event/);
	});

	it('delete removes the webhook and forgets the secret', async () => {
		const state: IDataObject = { webhookId: 21, secret: 's' };
		const { ctx, request } = hookContext(state, [{ statusCode: 200, body: { webhooks: [] } }]);
		expect(await hooks.delete.call(ctx)).toBe(true);
		expect(request.mock.calls[0][1]).toMatchObject({
			method: 'DELETE',
			url: '/outgoing-webhooks/21',
		});
		expect(state).toEqual({});
	});

	it('delete does not swallow a failed request', async () => {
		const { ctx } = hookContext({ webhookId: 21, secret: 's' }, [{ statusCode: 500, body: {} }]);
		await expect(hooks.delete.call(ctx)).rejects.toThrow();
	});
});

function webhookContext(secret: string | undefined, header: string | undefined) {
	const status = vi.fn();
	const json = vi.fn();
	status.mockReturnValue({ json });
	const body = { event: 'task_created', message: 'created', data: { id: 42 } };
	const partial: Partial<IWebhookFunctions> = {
		getWorkflowStaticData: () => ({ secret }),
		getHeaderData: () => (header === undefined ? {} : { [DELIVERY_HEADER.toLowerCase()]: header }),
		getBodyData: () => body,
		getResponseObject: (() => ({ status })) as unknown as IWebhookFunctions['getResponseObject'],
		helpers: {
			returnJsonArray: (data: IDataObject) => [{ json: data }],
		} as unknown as IWebhookFunctions['helpers'],
	};
	return { ctx: partial as IWebhookFunctions, status };
}

describe('webhook delivery', () => {
	const trigger = new FluentboardsTrigger();

	it('emits the payload when the secret matches', async () => {
		const { ctx } = webhookContext('abc', 'abc');
		const out = await trigger.webhook.call(ctx);
		expect(out.workflowData?.[0][0].json).toMatchObject({ event: 'task_created' });
	});

	it.each([
		['wrong', 'abc', 'abd'],
		['missing', 'abc', undefined],
		['unregistered', undefined, 'abc'],
	])('answers 401 when the secret is %s', async (_case, secret, header) => {
		const { ctx, status } = webhookContext(secret, header);
		const out = await trigger.webhook.call(ctx);
		expect(out.noWebhookResponse).toBe(true);
		expect(out.workflowData).toBeUndefined();
		expect(status).toHaveBeenCalledWith(401);
	});
});
