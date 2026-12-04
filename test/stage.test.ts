import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { stageOperations } from '../nodes/Fluentboards/resources/stage';

describe('stage', () => {
	it('Create returns the stages FluentBoards sends back (updatedStages), as documented', () => {
		const create = (stageOperations.options as INodePropertyOptions[]).find(
			(option) => option.value === 'create',
		);
		const json = JSON.stringify(create?.routing?.output?.postReceive ?? []);
		expect(create?.routing?.request?.url).toBe('/projects/{boardId}/stage-create');
		expect(json).not.toContain('pickNewStage');
		expect((stageOperations as INodeProperties).name).toBe('operation');
	});
});
