import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fluentboards } from '../nodes/Fluentboards/Fluentboards.node';
import researchJson from '../docs/research/fluentboards-operations.json';

interface ResearchOperation {
	m: string;
	p: string;
	pro: boolean;
}

const research = researchJson as ResearchOperation[];

/** `/projects/{boardId}/tasks/{taskId}` → `/projects/{}/tasks/{}` */
const normalise = (path: string) => path.replace(/\{\w+\}/g, '{}');
const key = (method: string, path: string) => `${method.toUpperCase()} ${normalise(path)}`;
const documented = new Map(research.map((op) => [key(op.m, op.p), op]));

const description = new Fluentboards().description;
const operations = description.properties.filter(
	(property): property is INodeProperties => property.name === 'operation',
);

const rows = operations.flatMap((property) =>
	(property.options as INodePropertyOptions[]).map((option) => ({
		resource: String(property.displayOptions?.show?.resource?.[0]),
		operation: String(option.value),
		option,
	})),
);
const cases = rows.map((row) => [`${row.resource}.${row.operation}`, row] as const);

describe('every operation calls a documented FluentBoards endpoint', () => {
	it.each(cases)('%s', (_name, row) => {
		const request = row.option.routing?.request;
		expect(request?.method).toBeTruthy();
		expect(documented.has(key(String(request?.method), String(request?.url)))).toBe(true);
	});
});

describe('operation copy follows the n8n UX guidelines', () => {
	it.each(cases)('%s', (_name, row) => {
		const { option } = row;
		expect(option.action).toMatch(/^[A-Z][a-z]/);
		expect(option.action).not.toMatch(/\b(a|an|the)\b/);
		if (row.operation === 'getAll') expect(option.action).toMatch(/^Get many /);
	});

	it.each(cases)('%s says so when it needs Pro', (_name, row) => {
		const request = row.option.routing?.request;
		const op = documented.get(key(String(request?.method), String(request?.url)));
		if (op?.pro) expect(row.option.description).toMatch(/^Requires FluentBoards Pro\./);
	});

	it('lists resources and operations alphabetically', () => {
		for (const property of [description.properties[0], ...operations]) {
			const names = (property.options as INodePropertyOptions[]).map((option) => option.name);
			expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		}
	});
});

describe('node description', () => {
	it('is usable as a tool and has a subtitle', () => {
		expect(description.usableAsTool).toBe(true);
		expect(description.subtitle).toBeTruthy();
	});

	it('never sends a base URL of its own (the credential builds it)', () => {
		expect(description.requestDefaults?.baseURL).toBeUndefined();
	});

	it('starts with Resource then Operation fields', () => {
		expect(description.properties[0].name).toBe('resource');
		expect(description.properties[1].name).toBe('operation');
	});
});

describe('AI agent readiness', () => {
	const shown = (property: INodeProperties, resource: string, operation: string) =>
		(property.displayOptions?.show?.resource ?? []).includes(resource) &&
		(property.displayOptions?.show?.operation ?? []).includes(operation);

	const recordRows = rows.filter((row) => !/delete|remove/i.test(row.operation));

	it.each(recordRows.map((row) => [`${row.resource}.${row.operation}`, row] as const))(
		'%s offers the Output option',
		(_name, row) => {
			const output = description.properties.find(
				(property) => property.name === 'output' && shown(property, row.resource, row.operation),
			);
			expect(output?.default).toBe('simplified');
		},
	);

	it.each(cases)('%s has an action and a description', (_name, row) => {
		expect(row.option.action).toBeTruthy();
		expect(row.option.description).toBeTruthy();
	});

	it('every parameter a model fills has a description', () => {
		const missing: string[] = [];
		const walk = (properties: INodeProperties[], prefix = '') => {
			for (const property of properties) {
				if (['operation', 'resource'].includes(property.name) || property.type === 'notice') continue;
				const group = (property as { values?: INodeProperties[] }).values;
				if (group) {
					walk(group, `${prefix}${property.name}.`);
					continue;
				}
				const container = ['collection', 'fixedCollection'].includes(property.type);
				if (!container && !property.description) missing.push(prefix + property.name);
				if (container) walk((property.options ?? []) as INodeProperties[], `${prefix}${property.name}.`);
			}
		};
		walk(description.properties);
		expect(missing).toEqual([]);
	});
});
