import type {
	DeclarativeRestApiSettings,
	IDataObject,
	IExecutePaginationFunctions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { Fluentboards } from '../nodes/Fluentboards/Fluentboards.node';
import { aiApplyBody, aiGenerateBody, aiProviderBody } from '../nodes/Fluentboards/resources/ai';
import { processImportBody } from '../nodes/Fluentboards/resources/import';
import { memberFields } from '../nodes/Fluentboards/resources/member';
import { taskBulkBody } from '../nodes/Fluentboards/resources/task';
import {
	cursorPaginate,
	moveOptional,
	optionalParameter,
	shapeOutput,
} from '../nodes/Fluentboards/shared/routing';
import { context } from './support/context';

const properties = new Fluentboards().description.properties;

const inVersion = (property: INodeProperties, version: number) => {
	const versions = property.displayOptions?.show?.['@version'] as unknown[] | undefined;
	if (!versions) return true;
	return versions.some(
		(entry) =>
			entry === version ||
			(typeof entry === 'object' &&
				entry !== null &&
				((entry as IDataObject)._cnd as IDataObject).gte !== undefined &&
				Number(((entry as IDataObject)._cnd as IDataObject).gte) <= version),
	);
};

const shownFor = (version: number, resource: string, operation: string) =>
	properties.filter((property) => {
		if (!inVersion(property, version)) return false;
		const show = property.displayOptions?.show ?? {};
		return (
			((show.resource ?? []) as string[]).includes(resource) &&
			((show.operation ?? []) as string[]).includes(operation)
		);
	});

describe('node version 2 (n8n review)', () => {
	it('is the default version, and version 1 stays available', () => {
		const { version, defaultVersion } = new Fluentboards().description;
		expect(version).toEqual([1, 2]);
		expect(defaultVersion).toBe(2);
	});

	it.each([
		['board', 'getChanges', 'options', ['includeArchived', 'since']],
		['stage', 'getTaskPositions', 'options', ['positionTaskId']],
		['task', 'getBoardTasks', 'options', ['includeArchived']],
		['task', 'getTable', 'options', ['sortBy', 'sortDirection']],
		['task', 'getArchived', 'filters', ['searchInput']],
		['task', 'getFeed', 'options', ['feedSort', 'feedType']],
		['task', 'getActivities', 'options', ['activitySort']],
		['task', 'bulkAction', 'options', ['targetBoardId']],
		['comment', 'updateReply', 'options', ['mentionData']],
		['member', 'getTasks', 'options', ['boardIds', 'order', 'orderBy']],
		['member', 'getTaskCounts', 'options', ['boardIds']],
		['member', 'add', 'options', ['viewerOnly']],
		['notification', 'getAll', 'filters', ['notificationAction']],
		['dashboard', 'getOptions', 'options', ['optionSearch']],
		['dashboard', 'getMemberOptions', 'options', ['memberBoardId']],
		['webhook', 'getManyIncoming', 'filters', ['search']],
		['webhook', 'getManyOutgoing', 'filters', ['filterBoardId', 'search']],
		['ai', 'testConnection', 'options', ['apiKey', 'model']],
		['ai', 'assist', 'options', ['labelChoices']],
		['ai', 'applySuggestions', 'options', ['applyPriority', 'labelIds']],
		['label', 'create', 'options', ['title']],
		['import', 'processImport', 'options', ['folderId']],
	])('%s → %s keeps optional fields in %s', (resource, operation, collection, names) => {
		const v2 = shownFor(2, resource, operation);
		const holder = v2.find((property) => property.name === collection);
		expect(holder?.type).toBe('collection');
		const inside = ((holder?.options ?? []) as INodeProperties[]).map((option) => option.name);
		for (const name of names) {
			expect(inside).toContain(name);
			expect(v2.some((property) => property.name === name)).toBe(false);
			expect(shownFor(1, resource, operation).some((property) => property.name === name)).toBe(true);
		}
	});

	it('has no optional top-level fields in version 2', () => {
		const skip = new Set(['resource', 'operation', 'returnAll', 'limit', 'output']);
		const loose = properties.filter(
			(property) =>
				inVersion(property, 2) &&
				!property.required &&
				!skip.has(property.name) &&
				!['collection', 'fixedCollection'].includes(property.type),
		);
		expect(loose.map((property) => property.name)).toEqual([]);
	});

	it('has no notices', () => {
		expect(properties.filter((property) => property.type === 'notice')).toEqual([]);
	});

	it('replaces the Get Stage Page cursor fields with Return All and Limit', () => {
		const names = shownFor(2, 'task', 'getStagePage').map((property) => property.name);
		expect(names).toEqual(expect.arrayContaining(['returnAll', 'limit']));
		expect(names).not.toEqual(expect.arrayContaining(['pageSize']));
		expect(names).not.toContain('direction');
		expect(names).not.toContain('cursor');
	});

	it('shows Dashboard Board ID, AI Text and AI Prompt only where they are required', () => {
		const boardId = properties.find((property) => property.name === 'optionBoardId');
		expect(boardId?.required).toBe(true);
		expect(boardId?.displayOptions?.hide).toEqual({ optionKey: ['boards', 'board_create_users'] });
		const v2 = properties.filter((property) => inVersion(property, 2) && !inVersion(property, 1));
		const text = v2.find((property) => property.name === 'content');
		const prompt = v2.find((property) => property.name === 'prompt');
		expect(text?.required).toBe(true);
		expect(text?.displayOptions?.hide).toEqual({ generateAction: ['write', 'custom'] });
		expect(prompt?.required).toBe(true);
		expect(prompt?.displayOptions?.show?.generateAction).toEqual(['write', 'custom']);
	});
});

describe('moveOptional', () => {
	it('throws when a group matches nothing', () => {
		expect(() =>
			moveOptional(memberFields, [
				{ collection: 'options', resource: 'member', operations: ['add'], names: ['nope'] },
			]),
		).toThrow('nothing matched');
	});
});

describe('optionalParameter', () => {
	it('reads the top-level field in version 1 and the collection in version 2', () => {
		const v1 = context({ since: 'a', options: { since: 'b' } }, [], 1);
		const v2 = context({ since: 'a', options: { since: 'b' } }, [], 2);
		expect(optionalParameter(v1.ctx, 'since', 'options', '')).toBe('a');
		expect(optionalParameter(v2.ctx, 'since', 'options', '')).toBe('b');
		expect(optionalParameter(context({}, [], 2).ctx, 'since', 'options', 'x')).toBe('x');
	});
});

describe('version-aware bodies', () => {
	it('AI Test Connection reads model and key from Options', async () => {
		const { ctx } = context(
			{ operation: 'testConnection', provider: 'claude', options: { apiKey: 'test-key-000' } },
			[],
			2,
		);
		expect((await aiProviderBody.call(ctx, { url: '/x' })).body).toEqual({
			settings: { provider: 'claude', model: 'auto', api_key: 'test-key-000' },
		});
	});

	it('AI Generate sends Text for rework actions and Prompt plus optional text for Write', async () => {
		const improve = context(
			{ generateAction: 'improve', content: 'hello', prompt: 'ignored', generateOptions: {} },
			[],
			2,
		);
		expect((await aiGenerateBody.call(improve.ctx, { url: '/x' })).body).toEqual({
			action: 'improve',
			content: 'hello',
		});
		const write = context(
			{ generateAction: 'write', content: 'ignored', prompt: 'Draft notes', generateOptions: { text: 'base' } },
			[],
			2,
		);
		expect((await aiGenerateBody.call(write.ctx, { url: '/x' })).body).toEqual({
			action: 'write',
			content: 'base',
			prompt: 'Draft notes',
		});
	});

	it('AI Apply Suggestions reads labels and priority from Options', async () => {
		const { ctx } = context({ options: { labelIds: ['3', '4'], applyPriority: 'high' } }, [], 2);
		expect((await aiApplyBody.call(ctx, { url: '/x' })).body).toEqual({
			label_ids: [3, 4],
			priority: 'high',
		});
		await expect(aiApplyBody.call(context({ options: {} }, [], 2).ctx, { url: '/x' })).rejects.toThrow(
			'Nothing to apply',
		);
	});

	it('Import Process reads Folder ID from Options', async () => {
		const { ctx } = context({ importingPage: 1, filePath: 'f.json', options: { folderId: 5 } }, [], 2);
		expect((await processImportBody.call(ctx, { url: '/x' })).body).toEqual({
			importing_page: 1,
			filePath: 'f.json',
			importFrom: 'FluentBoards',
			folder_id: 5,
		});
	});

	it('Task Bulk Action reads Target Board ID from Options', async () => {
		const { ctx } = context(
			{ bulkAction: 'move_tasks', taskIds: '1,2', targetStageId: 7, options: { targetBoardId: 9 } },
			[],
			2,
		);
		expect((await taskBulkBody.call(ctx, { url: '/x' })).body).toEqual({
			task_ids: [1, 2],
			action: 'move_tasks',
			target_stage_id: 7,
			target_board_id: 9,
		});
	});
});

describe('cursorPaginate', () => {
	const run = async (parameters: IDataObject, total: number) => {
		const rows = Array.from({ length: total }, (_, i) => ({ id: i + 1, position: i + 1, title: `t${i}` }));
		const makeRoutingRequest = vi.fn(async (request: DeclarativeRestApiSettings.ResultOptions) => {
			const qs = request.options.qs as IDataObject;
			const start = qs.cursor === undefined ? 0 : rows.findIndex((row) => row.position === qs.cursor) + 1;
			return rows
				.slice(start, start + Number(qs.limit))
				.map((json) => ({ json })) as INodeExecutionData[];
		});
		const params: IDataObject = { output: 'selected', outputFields: 'title', ...parameters };
		const partial: Partial<IExecutePaginationFunctions> = {
			makeRoutingRequest:
				makeRoutingRequest as unknown as IExecutePaginationFunctions['makeRoutingRequest'],
			getNodeParameter: ((name: string, fallback?: unknown) =>
				name in params ? params[name] : fallback) as IExecutePaginationFunctions['getNodeParameter'],
		};
		const shape = shapeOutput(['title']);
		const postReceive = [{ actions: [shape], data: { parameterValue: undefined } }];
		const requestData = {
			options: { url: '/projects/1/stage/2/tasks', qs: {} },
			paginate: true,
			maxResults: '',
			postReceive,
			requestOperations: {},
		} as unknown as DeclarativeRestApiSettings.ResultOptions;
		const out = await cursorPaginate().call(partial as IExecutePaginationFunctions, requestData);
		expect(requestData.postReceive).toBe(postReceive);
		return { out, makeRoutingRequest };
	};

	it('follows the position cursor for Return All and shapes the output once', async () => {
		const { out, makeRoutingRequest } = await run({ returnAll: true }, 230);
		expect(out).toHaveLength(230);
		expect(out[229].json).toEqual({ id: 230, title: 't229' });
		expect(makeRoutingRequest).toHaveBeenCalledTimes(3);
		expect(makeRoutingRequest.mock.calls[1][0].options.qs).toEqual({
			limit: 100,
			direction: 'next',
			cursor: 100,
			cursor_id: 100,
		});
		expect(makeRoutingRequest.mock.calls[0][0].postReceive[0].actions).toEqual([]);
	});

	it('stops at Limit', async () => {
		const { out, makeRoutingRequest } = await run({ returnAll: false, limit: 30 }, 230);
		expect(out).toHaveLength(30);
		expect(makeRoutingRequest).toHaveBeenCalledTimes(1);
		expect(makeRoutingRequest.mock.calls[0][0].options.qs).toMatchObject({ limit: 30 });
	});
});
