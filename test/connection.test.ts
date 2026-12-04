import { describe, expect, it } from 'vitest';
import {
	normaliseSiteUrl,
	pathSegment,
	resolveRequest,
	restRoute,
} from '../nodes/Fluentboards/shared/connection';

const credentials = {
	url: 'https://example.com',
	username: 'admin',
	password: 'test-key-000',
	urlStyle: 'pretty',
	methodOverride: false,
};

describe('normaliseSiteUrl', () => {
	it.each([
		['example.com', 'https://example.com'],
		['https://example.com/', 'https://example.com'],
		['https://example.com/wp-json/fluent-boards/v2', 'https://example.com'],
		['https://example.com/blog/wp-admin/admin.php?page=fluent-boards', 'https://example.com/blog'],
		['http://example.com/index.php', 'http://example.com'],
		['', ''],
	])('%s → %s', (input, expected) => {
		expect(normaliseSiteUrl(input)).toBe(expected);
	});
});

describe('restRoute', () => {
	it('adds namespace and version', () => {
		expect(restRoute('/projects')).toBe('/fluent-boards/v2/projects');
		expect(restRoute('projects', '/custom-ns/')).toBe('/custom-ns/v2/projects');
	});
});

describe('resolveRequest', () => {
	it('builds the pretty-permalink URL', () => {
		const options = resolveRequest(credentials, { url: '/projects', method: 'GET' });
		expect(options.url).toBe('https://example.com/wp-json/fluent-boards/v2/projects');
		expect(options.baseURL).toBeUndefined();
	});

	it('builds the plain-permalink URL with rest_route', () => {
		const options = resolveRequest(
			{ ...credentials, urlStyle: 'plain' },
			{ url: '/projects', method: 'GET', qs: { page: 2 } },
		);
		expect(options.url).toBe('https://example.com/');
		expect(options.qs).toEqual({ rest_route: '/fluent-boards/v2/projects', page: 2 });
	});

	it('leaves absolute URLs alone', () => {
		const options = resolveRequest(credentials, { url: 'https://other.test/x', method: 'GET' });
		expect(options.url).toBe('https://other.test/x');
	});

	it('sends PUT as POST with the override header when asked', () => {
		const options = resolveRequest(
			{ ...credentials, methodOverride: true },
			{ url: '/projects/1', method: 'PUT' },
		);
		expect(options.method).toBe('POST');
		expect(options.headers).toEqual({ 'X-HTTP-Method-Override': 'PUT' });
	});

	it('keeps GET as GET with the override on', () => {
		const options = resolveRequest(
			{ ...credentials, methodOverride: true },
			{ url: '/projects', method: 'GET' },
		);
		expect(options.method).toBe('GET');
	});
});

describe('pathSegment', () => {
	it('encodes IDs', () => {
		expect(pathSegment(42)).toBe('42');
		expect(pathSegment('a/b')).toBe('a%2Fb');
	});
	it.each([null, undefined, '', ' ', '..', '.', '../x'])('rejects %s', (value) => {
		expect(() => pathSegment(value)).toThrow();
	});
});
