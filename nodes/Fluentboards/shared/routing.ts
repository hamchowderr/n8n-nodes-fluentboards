import type {
	DeclarativeRestApiSettings,
	IDataObject,
	IExecutePaginationFunctions,
	IExecuteSingleFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	IDisplayOptions,
	INodeProperties,
	JsonObject,
	INodePropertyOptions,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { pathSegment } from './connection';
import { failureInSuccess, fluentApiError } from './errors';
import { fluentApiRequest, getPath } from './transport';

/**
 * Declarative routing helpers. Every operation's routing is built with
 * `operationRouting()`, so every request gets the same path handling,
 * error mapping and response unwrapping. Template: copy as-is to other
 * Fluent plugin packages.
 */

export const PAGE_SIZE = 100;

export interface OperationSpec {
	method: IHttpRequestMethods;
	/** Endpoint path with `{parameterName}` tokens, e.g. `/projects/{boardId}/tasks/{taskId}`. */
	path: string;
	/** The route comes from the Pro add-on. */
	pro?: boolean;
	/** Where the record (or list of records) sits in the response, e.g. `task` or `boards.data`. */
	rootProperty?: string;
	/** Replace the response with `{ deleted: true }`. */
	deleted?: boolean;
	/** Fields kept when 'Output' is 'Simplified' (10 or fewer). Adds the 'Output' handling. */
	simplifyFields?: string[];
	/** Fixed query string values. */
	qs?: IDataObject;
	/** Extra preSend steps, run after path parameters are resolved. */
	preSend?: PreSendAction[];
	/** Extra postReceive steps, run after unwrapping and before the 'Output' shaping. */
	postReceive?: PostReceiveAction[];
}

function itemIndexOf(context: IExecuteSingleFunctions): number {
	try {
		return context.getItemIndex();
	} catch {
		return 0;
	}
}

interface ResourceLocatorValue {
	__rl?: boolean;
	mode?: string;
	value?: unknown;
}

/** Resolves one ID parameter (a resource locator or a plain value) to a path segment. */
export function resolveIdParameter(this: IExecuteSingleFunctions, name: string): string {
	const raw = this.getNodeParameter(name, undefined, { extractValue: false }) as
		| ResourceLocatorValue
		| string
		| number
		| undefined;
	const isLocator = typeof raw === 'object' && raw !== null;
	const value: unknown = isLocator
		? this.getNodeParameter(name, undefined, { extractValue: true })
		: raw;
	return toSegment(this, name, value);
}

function toSegment(context: IExecuteSingleFunctions, name: string, value: unknown): string {
	try {
		return pathSegment(value);
	} catch {
		throw new NodeOperationError(context.getNode(), `'${String(value ?? '')}' isn't a valid ID`, {
			description: `Choose a record from the list or enter its ID in the '${name}' parameter.`,
			itemIndex: itemIndexOf(context),
		});
	}
}

/** Replaces `{parameterName}` tokens in `template` with resolved IDs. */
export async function resolvePath(
	this: IExecuteSingleFunctions,
	template: string,
): Promise<{ url: string; qs: IDataObject }> {
	const tokens = Array.from(template.matchAll(/\{(\w+)\}/g)).map((match) => match[1]);
	let url = template;
	for (const name of tokens) {
		url = url.replace(`{${name}}`, resolveIdParameter.call(this, name));
	}
	return { url, qs: {} };
}

/** preSend: resolves the `{parameterName}` tokens in the request URL. */
export const resolvePathParameters: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const template = String(requestOptions.url ?? '');
	if (!/\{\w+\}/.test(template)) return requestOptions;
	const { url, qs } = await resolvePath.call(this, template);
	return { ...requestOptions, url, qs: { ...((requestOptions.qs as IDataObject) ?? {}), ...qs } };
};

/**
 * postReceive factory: for endpoints whose response doesn't hold the record
 * (stage and label changes), reads the record again and returns it.
 */
export function refetch(getPathTemplate: string, rootProperty = ''): PostReceiveAction {
	return async function (this: IExecuteSingleFunctions): Promise<INodeExecutionData[]> {
		const { url, qs } = await resolvePath.call(this, getPathTemplate);
		const response = await fluentApiRequest.call(this, 'GET', url, qs, undefined, {
			itemIndex: itemIndexOf(this),
		});
		const record = getPath(response, rootProperty);
		return record && typeof record === 'object' ? [{ json: record as IDataObject }] : [];
	};
}

/** postReceive factory: maps any non-2xx response, or a failure inside a 200, to a clear error. */
export function checkResponse(
	spec: Pick<OperationSpec, 'pro' | 'rootProperty'>,
): PostReceiveAction {
	const expectKey = spec.rootProperty ? spec.rootProperty.split('.')[0] : undefined;
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
		response: IN8nHttpFullResponse,
	): Promise<INodeExecutionData[]> {
		const itemIndex = itemIndexOf(this);
		if (response.statusCode >= 300) {
			throw fluentApiError(this.getNode(), response.statusCode, response.body, {
				pro: spec.pro,
				itemIndex,
			});
		}
		const failure = failureInSuccess(response.body, expectKey);
		if (failure) {
			throw new NodeApiError(this.getNode(), (response.body ?? {}) as JsonObject, {
				message: `${failure} [item ${itemIndex}]`,
				description: 'Check the node parameters and run the node again.',
				itemIndex,
			});
		}
		return items;
	};
}

/** postReceive factory: returns the record, or one item per record, found at `path`. */
export function unwrap(path: string): PostReceiveAction {
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const value = getPath(items[0]?.json, path);
		if (Array.isArray(value)) return value.map((json) => ({ json: json as IDataObject }));
		if (value && typeof value === 'object') return [{ json: value as IDataObject }];
		return [];
	};
}

/** Values of the 'Output' parameter. */
export type OutputMode = 'simplified' | 'raw' | 'selected';

/** The postReceive functions made by `shapeOutput`, so a paginator can run them last. */
const shapeActions = new WeakSet<object>();

function pick(json: IDataObject, fields: string[]): IDataObject {
	const out: IDataObject = {};
	for (const field of fields) {
		if (json[field] !== undefined) out[field] = json[field];
	}
	return out;
}

/**
 * postReceive factory for the 'Output' parameter: 'simplified' keeps `fields`,
 * 'selected' keeps the fields listed in 'Fields' plus `id`, 'raw' keeps all.
 */
export function shapeOutput(fields: string[]): PostReceiveAction {
	const shape = async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const mode = this.getNodeParameter('output', 'simplified') as OutputMode;
		if (mode === 'raw') return items;
		let keep = fields;
		if (mode === 'selected') {
			const listed = String(this.getNodeParameter('outputFields', '') ?? '')
				.split(',')
				.map((field) => field.trim())
				.filter((field) => field);
			keep = ['id', ...listed.filter((field) => field !== 'id')];
		}
		return items.map((item) => ({ ...item, json: pick(item.json, keep) }));
	};
	shapeActions.add(shape);
	return shape;
}

/** postReceive: replaces the response with `{ deleted: true }` (n8n UX guidelines). */
export const markDeleted: PostReceiveAction = async function (): Promise<INodeExecutionData[]> {
	return [{ json: { deleted: true } }];
};

/**
 * Pagination factory for 'Return All': requests `page` 1, 2, … with `per_page`
 * in the query string until a page comes back short. `pageSize` is what the
 * endpoint really returns per page (some ignore `per_page`).
 */
export function paginate(pageSize = PAGE_SIZE) {
	return async function (
		this: IExecutePaginationFunctions,
		requestData: DeclarativeRestApiSettings.ResultOptions,
	): Promise<INodeExecutionData[]> {
		const results: INodeExecutionData[] = [];
		for (let page = 1; page <= 10_000; page++) {
			const pageItems = await this.makeRoutingRequest({
				...requestData,
				options: {
					...requestData.options,
					qs: { ...(requestData.options.qs ?? {}), page, per_page: pageSize },
				},
			});
			results.push(...pageItems);
			if (pageItems.length < pageSize) break;
		}
		return results;
	};
}

export const paginateAll = paginate();

/** Builds the `routing` for one operation option. */
export function operationRouting(spec: OperationSpec): INodePropertyOptions['routing'] {
	const postReceive: PostReceiveAction[] = [checkResponse(spec)];
	if (spec.deleted) {
		postReceive.push(markDeleted);
	} else if (spec.rootProperty) {
		postReceive.push(unwrap(spec.rootProperty));
	}
	postReceive.push(...(spec.postReceive ?? []));
	if (spec.simplifyFields) postReceive.push(shapeOutput(spec.simplifyFields));

	return {
		request: { method: spec.method, url: spec.path, ...(spec.qs ? { qs: spec.qs } : {}) },
		send: { preSend: [resolvePathParameters, ...(spec.preSend ?? [])] },
		output: { postReceive },
	};
}

export interface GetManyOptions {
	/** The endpoint pages with `page` + `per_page`. False when it returns every record at once. */
	paginated?: boolean;
	/** Records per page the endpoint really returns. */
	pageSize?: number;
}

/** 'Return All' + 'Limit' for a Get Many operation. */
export function getManyFields(
	show: NonNullable<IDisplayOptions['show']>,
	options: GetManyOptions = {},
): INodeProperties[] {
	const paginated = options.paginated ?? true;
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			displayOptions: { show },
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			...(paginated
				? {
						routing: {
							send: { paginate: '={{ $value }}' },
							operations: { pagination: paginate(options.pageSize) },
						},
					}
				: {}),
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			displayOptions: { show: { ...show, returnAll: [false] } },
			typeOptions: { minValue: 1 },
			default: 50,
			description: 'Max number of results to return',
			routing: {
				...(paginated && !options.pageSize
					? { send: { type: 'query' as const, property: 'per_page' } }
					: {}),
				output: { maxResults: '={{ $value }}' },
			},
		},
	];
}

/**
 * The 'Output' option (n8n UX guidelines for AI tools with large outputs):
 * Simplified, Raw, or Selected Fields (always with the ID).
 */
export function outputFields(show: NonNullable<IDisplayOptions['show']>): INodeProperties[] {
	return [
		{
			displayName: 'Output',
			name: 'output',
			type: 'options',
			displayOptions: { show },
			options: [
				{
					name: 'Simplified',
					value: 'simplified',
					description: 'Return the 10 or fewer most-used fields',
				},
				{
					name: 'Raw',
					value: 'raw',
					description: 'Return every field FluentBoards sends',
				},
				{
					name: 'Selected Fields',
					value: 'selected',
					description: 'Return only the fields you list, plus the ID',
				},
			],
			default: 'simplified',
			description: 'How much of each record to return',
		},
		{
			displayName: 'Fields',
			name: 'outputFields',
			type: 'string',
			required: true,
			displayOptions: { show: { ...show, output: ['selected'] } },
			default: '',
			placeholder: 'e.g. title, status, due_at',
			description:
				"Comma-separated FluentBoards field names to return. The ID is always included. Use 'Raw' once to see every field name.",
		},
	];
}

/** preSend factory: sends an ID parameter (resource locator or plain) as a query value. */
export function idToQuery(name: string, property: string): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		return {
			...requestOptions,
			qs: { ...((requestOptions.qs as IDataObject) ?? {}), [property]: idValue(this, name) },
		};
	};
}

/** preSend factory: merges fixed values into the request body. */
export function addToBody(values: IDataObject): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		return {
			...requestOptions,
			body: { ...((requestOptions.body as IDataObject) ?? {}), ...values },
		};
	};
}

/**
 * Converts what the user typed in a date field (any ISO 8601 string, or a
 * date-time picker value) to FluentBoards' `Y-m-d H:i:s` site time. The time
 * is kept as written: FluentBoards stores site time, not UTC.
 */
export function toFluentDate(value: unknown): string | null {
	if (value === null || value === undefined || String(value).trim() === '') return null;
	const text = String(value).trim();
	const match = text.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
	if (!match) {
		throw new TypeError(`'${text}' isn't a date`);
	}
	const [, day, hours = '00', minutes = '00', seconds = '00'] = match;
	return `${day} ${hours}:${minutes}:${seconds}`;
}

/** Converts a date parameter, or throws a NodeOperationError naming the parameter. */
export function dateParameter(
	context: IExecuteSingleFunctions,
	displayName: string,
	value: unknown,
): string | null {
	try {
		return toFluentDate(value);
	} catch {
		throw new NodeOperationError(
			context.getNode(),
			`'${String(value)}' in '${displayName}' isn't a date [item ${itemIndexOf(context)}]`,
			{
				description: 'Use an ISO 8601 date, e.g. 2026-12-31 or 2026-12-31T17:00:00.',
				itemIndex: itemIndexOf(context),
			},
		);
	}
}

/** Reads a resource locator or plain parameter as its extracted value. */
export function idValue(context: IExecuteSingleFunctions, name: string): number | string {
	const value = context.getNodeParameter(name, undefined, { extractValue: true }) as
		| string
		| number;
	const asNumber = Number(value);
	return Number.isInteger(asNumber) && String(value).trim() !== '' ? asNumber : value;
}

/**
 * preSend factory for routes that change one `property` + `value` per request
 * (task and stage updates). Every change in the collection `fieldsParameter`
 * except the last is sent first with its own request to `pathTemplate`; the
 * last one goes out as the routed request, so its response is the output.
 * `propertyNames` maps each parameter name to FluentBoards' property name;
 * `convert` turns a parameter value into the value FluentBoards expects.
 */
export function propertyUpdates(
	fieldsParameter: string,
	pathTemplate: string,
	propertyNames: Record<string, string>,
	convert: (context: IExecuteSingleFunctions, property: string, value: unknown) => unknown = (
		_context,
		_property,
		value,
	) => value,
): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const itemIndex = itemIndexOf(this);
		const fields = (this.getNodeParameter(fieldsParameter, {}) as IDataObject) ?? {};
		const changes = Object.entries(fields)
			.filter(([, value]) => value !== undefined)
			.map(([name, value]) => {
				const property = propertyNames[name] ?? name;
				return {
					property,
					value: convert(this, property, value) as IDataObject[keyof IDataObject],
				};
			});
		if (changes.length === 0) {
			throw new NodeOperationError(this.getNode(), `No fields to update [item ${itemIndex}]`, {
				description: "Add at least one field under 'Update Fields'.",
				itemIndex,
			});
		}
		const last = changes.pop() as IDataObject;
		if (changes.length > 0) {
			const { url } = await resolvePath.call(this, pathTemplate);
			for (const change of changes) {
				await fluentApiRequest.call(this, 'PUT', url, {}, change, { itemIndex });
			}
		}
		return { ...requestOptions, body: last };
	};
}

/** The 'Input Binary Field' parameter for upload operations. */
export function binaryField(show: NonNullable<IDisplayOptions['show']>): INodeProperties {
	return {
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the input binary field containing the file to upload',
		description: 'Name of the binary field of the input item that holds the file',
		displayOptions: { show },
	};
}

/**
 * preSend factory for upload routes: sends the input item's binary file as a
 * multipart form field, plus any `extra` text fields (fixed, or read from the
 * item's parameters).
 */
export function binaryUpload(
	field = 'file',
	extra: IDataObject | ((context: IExecuteSingleFunctions) => IDataObject) = {},
): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const property = this.getNodeParameter('binaryPropertyName', 'data') as string;
		const binary = this.helpers.assertBinaryData(property);
		const buffer = await this.helpers.getBinaryDataBuffer(property);
		const form = new FormData();
		form.append(
			field,
			new Blob([new Uint8Array(buffer)], { type: binary.mimeType }),
			binary.fileName ?? 'file',
		);
		const fields = typeof extra === 'function' ? extra(this) : extra;
		for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
		const headers = { ...((requestOptions.headers as IDataObject) ?? {}) };
		delete headers['Content-Type'];
		return { ...requestOptions, body: form, headers: headers as IHttpRequestOptions['headers'] };
	};
}

/** postReceive: turns a `{ key: value }` map into one item per entry. */
export function mapToItems(keyName: string, valueName: string): PostReceiveAction {
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const map = items[0]?.json ?? {};
		return Object.entries(map).map(([key, value]) => ({
			json: { [keyName]: key, [valueName]: value as IDataObject[keyof IDataObject] },
		}));
	};
}

/** Sorts operation options by name (the UX tests expect alphabetical order). */
export function byName<T extends { name: string }>(a: T, b: T): number {
	return a.name.localeCompare(b.name);
}

/** Reads a list of numeric IDs (multi-select or comma-separated text), naming the parameter when one is invalid. */
export function idList(context: IExecuteSingleFunctions, name: string, displayName: string): number[] {
	const raw = context.getNodeParameter(name, []) as unknown;
	const parts = Array.isArray(raw) ? raw : String(raw ?? '').split(',');
	const ids = parts.map((part) => String(part).trim()).filter((part) => part !== '');
	const bad = ids.find((id) => !/^[0-9]+$/.test(id));
	if (bad !== undefined || ids.length === 0) {
		throw new NodeOperationError(
			context.getNode(),
			`'${bad ?? ''}' in '${displayName}' isn't a valid ID [item ${context.getItemIndex()}]`,
			{
				description: `Enter one or more numeric IDs in '${displayName}', separated by commas.`,
				itemIndex: context.getItemIndex(),
			},
		);
	}
	return ids.map(Number);
}

/** postReceive: for routes that answer with a bare JSON array, returns one item per element. */
export const splitArray: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const body = items[0]?.json as unknown;
	if (!Array.isArray(body)) return items;
	return body.map((json) => ({ json: json as IDataObject }));
};

/** Shows a parameter in node version 1 only (kept so saved v1 workflows keep working). */
export const V1_ONLY = [1];
/** Shows a parameter from node version 2 on. */
export const FROM_V2 = [{ _cnd: { gte: 2 } }];

/** The version 1 copies of parameters that version 2 moved into a collection. */
export function legacyV1(fields: INodeProperties[]): INodeProperties[] {
	return fields.map((field) => ({
		...field,
		displayOptions: {
			...field.displayOptions,
			show: { ...field.displayOptions?.show, '@version': V1_ONLY },
		},
	}));
}

/** A version 2 'Options' or 'Filters' collection holding optional parameters. */
export function optionalCollection(
	name: 'options' | 'filters',
	show: NonNullable<IDisplayOptions['show']>,
	fields: INodeProperties[],
): INodeProperties {
	return {
		displayName: name === 'filters' ? 'Filters' : 'Options',
		name,
		type: 'collection',
		placeholder: name === 'filters' ? 'Add Filter' : 'Add Option',
		default: {},
		displayOptions: { show: { ...show, '@version': FROM_V2 } },
		options: fields
			.map((source) => {
				const field = { ...source };
				delete field.displayOptions;
				delete field.required;
				return field;
			})
			.sort((a, b) => a.displayName.localeCompare(b.displayName)),
	};
}

/**
 * Reads an optional parameter: from version 2 it sits in the `collection`
 * ('Options' or 'Filters'), in version 1 at the top level under `name`.
 */
export function optionalParameter(
	context: IExecuteSingleFunctions,
	name: string,
	collection: 'options' | 'filters',
	fallback: unknown,
): unknown {
	if (context.getNode().typeVersion >= 2) {
		const values = (context.getNodeParameter(collection, {}) as IDataObject) ?? {};
		return values[name] ?? fallback;
	}
	return context.getNodeParameter(name, fallback);
}

/**
 * Pagination for routes that page by a position cursor (`limit`, `cursor`,
 * `cursor_id`, `direction`): reads pages of up to `maxPage` until 'Limit'
 * records or the last page. 'Output' shaping runs once at the end, because the
 * next cursor comes from each page's last raw record.
 */
export function cursorPaginate(maxPage = 100) {
	return async function (
		this: IExecutePaginationFunctions,
		requestData: DeclarativeRestApiSettings.ResultOptions,
	): Promise<INodeExecutionData[]> {
		const returnAll = this.getNodeParameter('returnAll', false) as boolean;
		const limit = returnAll ? Number.POSITIVE_INFINITY : (this.getNodeParameter('limit', 50) as number);
		const shapes: PostReceiveAction[] = [];
		const postReceive = requestData.postReceive.map((step) => ({
			...step,
			actions: step.actions.filter((action) => {
				if (!shapeActions.has(action as object)) return true;
				shapes.push(action);
				return false;
			}),
		}));
		let results: INodeExecutionData[] = [];
		let cursor: IDataObject = {};
		// n8n post-processes each page with the request data it handed us, not
		// the copy we pass back, so the shaping is switched off on that object.
		const original = requestData.postReceive;
		requestData.postReceive = postReceive;
		try {
			while (results.length < limit) {
				const size = Math.min(maxPage, limit - results.length);
				const page = await this.makeRoutingRequest({
					...requestData,
					options: {
						...requestData.options,
						qs: { ...(requestData.options.qs ?? {}), limit: size, direction: 'next', ...cursor },
					},
				});
				results.push(...page);
				const last = page[page.length - 1]?.json;
				if (page.length < size || last?.position === undefined) break;
				cursor = { cursor: last.position as number, cursor_id: last.id as number };
			}
		} finally {
			requestData.postReceive = original;
		}
		if (Number.isFinite(limit)) results = results.slice(0, limit);
		for (const shape of shapes) {
			if (typeof shape === 'function') {
				results = await shape.call(this, results, {
					body: {},
					headers: {},
					statusCode: 200,
				});
			}
		}
		return results;
	};
}

/** Optional parameters of some operations that version 2 groups in one collection. */
export interface OptionalGroup {
	/** The version 2 collection, or null when version 2 drops the parameters. */
	collection: 'options' | 'filters' | null;
	resource: string;
	operations: string[];
	names: string[];
}

/**
 * Version 2 layout (n8n review): optional parameters move from the top level
 * into an 'Options' or 'Filters' collection. The top-level copies stay for
 * version 1 so saved workflows keep their values.
 */
export function moveOptional(fields: INodeProperties[], groups: OptionalGroup[]): INodeProperties[] {
	const matches = (field: INodeProperties, group: OptionalGroup) => {
		const show = field.displayOptions?.show ?? {};
		const operations = (show.operation ?? []) as string[];
		return (
			group.names.includes(field.name) &&
			((show.resource ?? []) as string[]).includes(group.resource) &&
			operations.some((operation) => group.operations.includes(operation))
		);
	};
	const moved = new Set<INodeProperties>();
	const result: INodeProperties[] = [];
	const added = new Set<OptionalGroup>();
	for (const field of fields) {
		const owning = groups.filter((group) => matches(field, group));
		if (owning.length === 0) {
			result.push(field);
			continue;
		}
		moved.add(field);
		result.push(...legacyV1([field]));
		for (const group of owning) {
			if (added.has(group) || group.collection === null) continue;
			added.add(group);
			const members = fields.filter((candidate) => matches(candidate, group));
			result.push(
				optionalCollection(
					group.collection,
					{ resource: [group.resource], operation: group.operations },
					members,
				),
			);
		}
	}
	for (const group of groups) {
		if (!fields.some((field) => matches(field, group))) {
			throw new Error(`moveOptional: nothing matched ${group.resource} ${group.names.join(',')}`);
		}
	}
	return result;
}
