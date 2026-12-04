import type { INode } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	failureInSuccess,
	fluentApiError,
	validationMessages,
} from '../nodes/Fluentboards/shared/errors';

const node: INode = {
	id: 'node-1',
	name: 'FluentBoards',
	type: 'n8n-nodes-fluentboards.fluentboards',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

describe('fluentApiError', () => {
	it('maps 401 to a credential message', () => {
		const error = fluentApiError(node, 401, { message: 'Sorry' }, { itemIndex: 2 });
		expect(error.message).toContain('[item 2]');
		expect(error.description).toBeTruthy();
	});

	it('maps a missing Pro route to the Pro message', () => {
		const error = fluentApiError(node, 404, { code: 'rest_no_route' }, { pro: true });
		expect(error.message).toContain('FluentBoards Pro');
	});

	it('maps the "This is a pro feature" message to the Pro message', () => {
		const error = fluentApiError(node, 422, { message: 'This is a pro feature' });
		expect(error.message).toContain('FluentBoards Pro');
	});

	it('handles a bare JSON string body', () => {
		const error = fluentApiError(node, 422, 'Name, board and stage are required');
		expect(error.message).toBe('Name, board and stage are required');
	});

	it('maps a missing record to a not-found message', () => {
		const error = fluentApiError(node, 404, {
			message: 'No query results for model [FluentBoards\\App\\Models\\Board] 999',
		});
		expect(error.description).toContain('Check the IDs');
	});

	it('does not blame Pro for a missing free route', () => {
		const error = fluentApiError(node, 404, { code: 'rest_no_route' });
		expect(error.message).not.toContain('Pro');
	});

	it('lists validation messages for 422', () => {
		const error = fluentApiError(node, 422, {
			message: 'Validation failed',
			errors: { email: { required: 'Email is required' } },
		});
		expect(`${error.message} ${error.description}`).toContain('Email is required');
	});

	it('treats 5xx as temporary', () => {
		const error = fluentApiError(node, 503, {});
		expect(error.httpCode).toBe('503');
	});
});

describe('validationMessages', () => {
	it('flattens field → rule → message', () => {
		expect(validationMessages({ errors: { title: { required: 'Title is required' } } })).toEqual([
			'title: Title is required',
		]);
	});
});

describe('failureInSuccess', () => {
	it('catches status false', () => {
		expect(failureInSuccess({ status: false, message: 'Nope' })).toBe('Nope');
	});
	it('catches a missing expected key', () => {
		expect(failureInSuccess({ message: 'Task not found' }, 'task')).toBe('Task not found');
	});
	it('passes a normal body', () => {
		expect(failureInSuccess({ task: { id: 1 } }, 'task')).toBeUndefined();
	});
});
