import { describe, expect, it } from 'vitest';
import {
	aiApplyBody,
	aiGenerateBody,
	aiProviderBody,
	aiSettingsBody,
} from '../nodes/Fluentboards/resources/ai';
import { processImportBody } from '../nodes/Fluentboards/resources/import';
import { context } from './support/context';

describe('ai', () => {
	it('sends only the added settings, with is_enabled as yes/no', async () => {
		const { ctx } = context({
			aiSettings: { enabled: false, apiKey: 'test-key-000', customPrompt: 'Be brief.' },
		});
		expect((await aiSettingsBody.call(ctx, { url: '/x' })).body).toEqual({
			settings: { is_enabled: 'no', api_key: 'test-key-000', custom_prompt: 'Be brief.' },
		});
	});

	it('sends the provider for Get Models and model plus key for Test Connection', async () => {
		const models = context({ operation: 'getModels', provider: 'gemini' });
		expect((await aiProviderBody.call(models.ctx, { url: '/x' })).body).toEqual({
			settings: { provider: 'gemini' },
		});
		const test = context({ operation: 'testConnection', provider: 'claude', model: 'auto', apiKey: '' });
		expect((await aiProviderBody.call(test.ctx, { url: '/x' })).body).toEqual({
			settings: { provider: 'claude', model: 'auto' },
		});
	});

	it('builds the generate body with optional context', async () => {
		const { ctx } = context({
			generateAction: 'improve',
			content: 'hello',
			prompt: '',
			generateOptions: { tone: 'formal', taskTitle: 'Launch' },
		});
		expect((await aiGenerateBody.call(ctx, { url: '/x' })).body).toEqual({
			action: 'improve',
			content: 'hello',
			tone: 'formal',
			context: { task_title: 'Launch', board_title: '' },
		});
	});

	it('applies labels and priority, and refuses an empty apply', async () => {
		const both = context({ labelIds: [3, '4'], applyPriority: 'high' });
		expect((await aiApplyBody.call(both.ctx, { url: '/x' })).body).toEqual({
			label_ids: [3, 4],
			priority: 'high',
		});
		const none = context({ labelIds: [], applyPriority: '' });
		await expect(aiApplyBody.call(none.ctx, { url: '/x' })).rejects.toThrow('Nothing to apply');
	});
});

describe('import', () => {
	it('sends the file path and folder on page 1', async () => {
		const { ctx } = context({ importingPage: 1, filePath: 'upload_1.json', folderId: 2 });
		expect((await processImportBody.call(ctx, { url: '/x' })).body).toEqual({
			importing_page: 1,
			filePath: 'upload_1.json',
			importFrom: 'FluentBoards',
			folder_id: 2,
		});
	});

	it('sends the board on later pages', async () => {
		const { ctx } = context({ importingPage: 2, importBoardId: 18 });
		expect((await processImportBody.call(ctx, { url: '/x' })).body).toEqual({
			importing_page: 2,
			board_id: 18,
		});
	});
});
