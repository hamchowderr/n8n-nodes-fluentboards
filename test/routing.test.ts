import type {
	DeclarativeRestApiSettings,
	IExecutePaginationFunctions,
	IDataObject,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	addToBody,
	checkResponse,
	keepCurrentValue,
	markDeleted,
	paginate,
	paginateAll,
	propertyUpdates,
	resolvePathParameters,
	shapeOutput,
	outputFields,
	toFluentDate,
	unwrap,
} from '../nodes/Fluentboards/shared/routing';
import { context, rl } from './support/context';

const items = (json: IDataObject): INodeExecutionData[] => [{ json }];
const ok = (body: unknown): IN8nHttpFullResponse => ({ statusCode: 200, headers: {}, body });

describe('resolvePathParameters', () => {
	it('fills every token from locators and plain values', async () => {
		const { ctx } = context({ boardId: rl('list', '3'), taskId: rl('id', '17'), commentId: '9' });
		const out = await resolvePathParameters.call(ctx, {
			url: '/projects/{boardId}/tasks/{taskId}/comments/{commentId}',
			method: 'GET',
		});
		expect(out.url).toBe('/projects/3/tasks/17/comments/9');
	});

	it('leaves a URL without tokens alone', async () => {
		const { ctx } = context({});
		const options: IHttpRequestOptions = { url: '/projects', method: 'GET' };
		expect(await resolvePathParameters.call(ctx, options)).toBe(options);
	});

	it('rejects a path-traversal ID', async () => {
		const { ctx } = context({ boardId: rl('id', '../x') });
		await expect(
			resolvePathParameters.call(ctx, { url: '/projects/{boardId}', method: 'GET' }),
		).rejects.toBeInstanceOf(NodeOperationError);
	});
});

describe('propertyUpdates', () => {
	const pre = propertyUpdates(
		'updateFields',
		'/projects/{boardId}/tasks/{taskId}',
		{
			dueDate: 'due_at',
			title: 'title',
		},
		(_ctx, property, value) => (property === 'due_at' ? toFluentDate(value) : value),
	);

	it('sends one change per request and routes the last one', async () => {
		const { ctx, request } = context(
			{
				boardId: rl('id', '1'),
				taskId: rl('id', '2'),
				updateFields: { title: 'New', dueDate: '2026-12-31T17:30:00.000Z' },
			},
			[{ statusCode: 200, body: { task: { id: 2 } } }],
		);
		const out = await pre.call(ctx, { url: '/projects/1/tasks/2', method: 'PUT' });
		expect(request).toHaveBeenCalledOnce();
		expect(request.mock.calls[0][1]).toMatchObject({
			method: 'PUT',
			url: '/projects/1/tasks/2',
			body: { property: 'title', value: 'New' },
		});
		expect(out.body).toEqual({ property: 'due_at', value: '2026-12-31 17:30:00' });
	});

	it('needs at least one field', async () => {
		const { ctx } = context({ boardId: rl('id', '1'), taskId: rl('id', '2'), updateFields: {} });
		await expect(pre.call(ctx, { url: '/x', method: 'PUT' })).rejects.toThrow(
			/No fields to update/,
		);
	});

	it('stops at the first change FluentBoards refuses', async () => {
		const { ctx } = context(
			{
				boardId: rl('id', '1'),
				taskId: rl('id', '2'),
				updateFields: { title: '', dueDate: '2026-01-01' },
			},
			[{ statusCode: 422, body: { title: { required: 'The title field is required.' } } }],
		);
		await expect(pre.call(ctx, { url: '/x', method: 'PUT' })).rejects.toBeInstanceOf(NodeApiError);
	});
});

describe('toFluentDate', () => {
	it.each([
		['2026-12-31', '2026-12-31 00:00:00'],
		['2026-12-31T17:30', '2026-12-31 17:30:00'],
		['2026-12-31T17:30:05.000+02:00', '2026-12-31 17:30:05'],
		['2026-12-31 08:00:00', '2026-12-31 08:00:00'],
	])('%s → %s', (input, expected) => {
		expect(toFluentDate(input)).toBe(expected);
	});

	it('returns null for an empty value', () => {
		expect(toFluentDate('')).toBeNull();
	});

	it('rejects text that is not a date', () => {
		expect(() => toFluentDate('next tuesday')).toThrow();
	});
});

describe('postReceive helpers', () => {
	it('checkResponse maps a Pro 404', async () => {
		const { ctx } = context({});
		const check = checkResponse({ pro: true, rootProperty: 'boards.data' });
		await expect(
			check.call(ctx, [], { statusCode: 404, headers: {}, body: { code: 'rest_no_route' } }),
		).rejects.toThrow(/FluentBoards Pro/);
	});

	it('checkResponse catches a failure inside a 200', async () => {
		const { ctx } = context({});
		const check = checkResponse({ rootProperty: 'task' });
		await expect(check.call(ctx, [], ok({ message: 'Task not found.' }))).rejects.toBeInstanceOf(
			NodeApiError,
		);
	});

	it('unwrap returns one item per record', async () => {
		const { ctx } = context({});
		const out = await unwrap('boards.data').call(
			ctx,
			items({ boards: { data: [{ id: 1 }, { id: 2 }] } }),
			ok({}),
		);
		expect(out).toHaveLength(2);
	});

	it('Output: Simplified keeps the listed fields, and is the default', async () => {
		const input = items({ id: 1, title: 'a', noise: true });
		for (const params of [{ output: 'simplified' }, {}]) {
			const { ctx } = context(params);
			expect((await shapeOutput(['id', 'title']).call(ctx, input, ok({})))[0].json).toEqual({
				id: 1,
				title: 'a',
			});
		}
	});

	it('Output: Raw keeps every field', async () => {
		const { ctx } = context({ output: 'raw' });
		const input = items({ id: 1, noise: true });
		expect((await shapeOutput(['id']).call(ctx, input, ok({})))[0].json).toHaveProperty('noise');
	});

	it('Output: Selected Fields keeps the listed fields plus the ID', async () => {
		const { ctx } = context({ output: 'selected', outputFields: ' status, due_at ,,id' });
		const input = items({ id: 7, title: 'a', status: 'open', due_at: null, noise: true });
		expect((await shapeOutput(['title']).call(ctx, input, ok({})))[0].json).toEqual({
			id: 7,
			status: 'open',
			due_at: null,
		});
	});

	it('outputFields gives an Output option and a Fields list shown for Selected Fields', () => {
		const [output, fields] = outputFields({ resource: ['task'], operation: ['get'] });
		expect(output.name).toBe('output');
		expect(output.default).toBe('simplified');
		expect((output.options ?? []).map((o) => (o as { value: string }).value)).toEqual([
			'simplified',
			'raw',
			'selected',
		]);
		expect(fields.name).toBe('outputFields');
		expect(fields.displayOptions?.show?.output).toEqual(['selected']);
	});

	it('markDeleted returns deleted: true', async () => {
		const { ctx } = context({});
		expect((await markDeleted.call(ctx, [], ok({})))[0].json).toEqual({ deleted: true });
	});
});

describe('preSend helpers', () => {
	it('addToBody merges fixed values', async () => {
		const { ctx } = context({});
		const out = await addToBody({ type: 'to-do' }).call(ctx, { url: '/x', body: { a: 1 } });
		expect(out.body).toEqual({ a: 1, type: 'to-do' });
	});

	it('keepCurrentValue reads the title when it is missing', async () => {
		const { ctx, request } = context({ boardId: rl('id', '4') }, [
			{ statusCode: 200, body: { board: { id: 4, title: 'Launch' } } },
		]);
		const out = await keepCurrentValue('/projects/{boardId}', 'board', '', 'title').call(ctx, {
			url: '/projects/4',
			body: { description: 'x' },
		});
		expect(out.body).toEqual({ description: 'x', title: 'Launch' });
		expect(request).toHaveBeenCalledOnce();
	});

	it('keepCurrentValue does nothing when the title is set', async () => {
		const { ctx, request } = context({ boardId: rl('id', '4') });
		const options: IHttpRequestOptions = { url: '/projects/4', body: { title: 'New' } };
		expect(
			await keepCurrentValue('/projects/{boardId}', 'board', '', 'title').call(ctx, options),
		).toBe(options);
		expect(request).not.toHaveBeenCalled();
	});
});

describe('paginateAll', () => {
	it('reads every page once and stops on a short page', async () => {
		const pageSizes = [100, 100, 7];
		const makeRoutingRequest = vi.fn(async (request: DeclarativeRestApiSettings.ResultOptions) => {
			const page = Number((request.options.qs as IDataObject).page);
			return Array.from({ length: pageSizes[page - 1] ?? 0 }, (_, i) => ({
				json: { id: (page - 1) * 100 + i + 1 },
			}));
		});
		const partial: Partial<IExecutePaginationFunctions> = {
			makeRoutingRequest:
				makeRoutingRequest as unknown as IExecutePaginationFunctions['makeRoutingRequest'],
		};
		const out = await paginateAll.call(
			partial as IExecutePaginationFunctions,
			{
				options: { url: '/projects', qs: { search: 'x' } },
				paginate: true,
				maxResults: '',
			} as unknown as DeclarativeRestApiSettings.ResultOptions,
		);
		expect(out).toHaveLength(207);
		expect(new Set(out.map((item) => item.json.id)).size).toBe(207);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(3);
		expect(makeRoutingRequest.mock.calls[2][0].options.qs).toEqual({
			search: 'x',
			page: 3,
			per_page: 100,
		});
	});
});

describe('paginate with a fixed page size', () => {
	it('pages comments ten at a time', async () => {
		const pageSizes = [10, 10, 3];
		const makeRoutingRequest = vi.fn(async (request: DeclarativeRestApiSettings.ResultOptions) => {
			const page = Number((request.options.qs as IDataObject).page);
			return Array.from({ length: pageSizes[page - 1] ?? 0 }, (_, i) => ({ json: { id: i } }));
		});
		const partial: Partial<IExecutePaginationFunctions> = {
			makeRoutingRequest:
				makeRoutingRequest as unknown as IExecutePaginationFunctions['makeRoutingRequest'],
		};
		const out = await paginate(10).call(
			partial as IExecutePaginationFunctions,
			{
				options: { url: '/projects/1/tasks/2/comments', qs: {} },
				paginate: true,
				maxResults: '',
			} as unknown as DeclarativeRestApiSettings.ResultOptions,
		);
		expect(out).toHaveLength(23);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(3);
	});
});
