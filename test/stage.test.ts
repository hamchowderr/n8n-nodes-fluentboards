import type { INodeExecutionData, IN8nHttpFullResponse } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { pickNewStage } from '../nodes/Fluentboards/resources/stage';
import { context } from './support/context';

const ok: IN8nHttpFullResponse = { statusCode: 200, headers: {}, body: {} };

describe('stage', () => {
	it('returns the new stage from the full stage list', async () => {
		const { ctx } = context({});
		const items: INodeExecutionData[] = [
			{
				json: {
					updatedStages: [
						{ id: 4, title: 'Open' },
						{ id: 9, title: 'Review' },
						{ id: 5, title: 'Done' },
					],
				},
			},
		];
		const out = await pickNewStage.call(ctx, items, ok);
		expect(out).toEqual([{ json: { id: 9, title: 'Review' } }]);
	});
});
