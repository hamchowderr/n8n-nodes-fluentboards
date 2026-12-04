import { describe, expect, it } from 'vitest';
import { boardType } from '../nodes/Fluentboards/resources/board';
import { context } from './support/context';

describe('board', () => {
	it('creates task boards unless told otherwise', async () => {
		const { ctx } = context({});
		const out = await boardType.call(ctx, {
			url: '/projects',
			body: { board: { title: 'Launch' } },
		});
		expect(out.body).toEqual({ board: { type: 'to-do', title: 'Launch' } });
	});
});

describe('board update', () => {
	it('takes a required Title, as the API requires, and reads nothing first', async () => {
		const { boardFields, boardOperations } = await import('../nodes/Fluentboards/resources/board');
		const title = boardFields.find(
			(field) => field.name === 'title' && field.displayOptions?.show?.operation?.includes('update'),
		);
		expect(title?.required).toBe(true);
		const update = (boardOperations.options ?? []).find(
			(option) => (option as { value: string }).value === 'update',
		) as { routing?: { send?: { preSend?: unknown[] } } };
		expect(update.routing?.send?.preSend).toHaveLength(1);
	});
});
