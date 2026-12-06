import { describe, expect, it } from 'vitest';
import {
	boardBackgroundBody,
	boardDuplicateBody,
	boardOnboardBody,
} from '../nodes/Fluentboards/resources/board/extras';
import { context } from './support/context';

describe('board extras', () => {
	it('duplicates with tasks and labels by default', async () => {
		const { ctx } = context({ title: 'Copy', duplicateOptions: {} });
		expect((await boardDuplicateBody.call(ctx, { url: '/x' })).body).toEqual({
			board: { title: 'Copy' },
			isWithTasks: 'yes',
			isWithLabels: 'yes',
			isWithMembers: 'no',
			isWithTemplates: 'no',
		});
	});

	it('honours each duplicate option', async () => {
		const { ctx } = context({
			title: 'Copy',
			duplicateOptions: { withTasks: false, withLabels: false, withMembers: true, withTemplates: true },
		});
		expect((await boardDuplicateBody.call(ctx, { url: '/x' })).body).toMatchObject({
			isWithTasks: 'no',
			isWithLabels: 'no',
			isWithMembers: 'yes',
			isWithTemplates: 'yes',
		});
	});

	it('sends one background shape per type', async () => {
		const reset = context({ backgroundType: 'reset' });
		expect((await boardBackgroundBody.call(reset.ctx, { url: '/x' })).body).toEqual({ reset: true });
		const image = context({
			backgroundType: 'image',
			backgroundImageId: 3,
			backgroundImageUrl: 'https://example.test/a.png',
		});
		expect((await boardBackgroundBody.call(image.ctx, { url: '/x' })).body).toEqual({
			id: 3,
			image_url: 'https://example.test/a.png',
		});
		const color = context({
			backgroundType: 'color',
			backgroundPaletteId: 'solid_2',
			backgroundFill: '#9E7D61',
		});
		expect((await boardBackgroundBody.call(color.ctx, { url: '/x' })).body).toEqual({
			id: 'solid_2',
			color: '#9E7D61',
		});
	});

	it('names the missing colour field', async () => {
		const { ctx } = context({ backgroundType: 'color', backgroundPaletteId: '', backgroundFill: '#fff' });
		await expect(boardBackgroundBody.call(ctx, { url: '/x' })).rejects.toThrow(/'Palette ID'/);
	});
});

describe('board onboarding', () => {
	it('sends the board, stages, first task and FluentCRM choice', async () => {
		const { ctx } = context({
			title: 'Launch',
			onboardStages: 'To Do, , Done',
			firstTaskTitle: ' Plan ',
			onboardOptions: { currency: 'USD', installFluentCrm: false },
		});
		expect((await boardOnboardBody.call(ctx, { url: '/x' })).body).toEqual({
			board: { title: 'Launch', type: 'to-do', currency: 'USD' },
			stages: [{ title: 'To Do' }, { title: 'Done' }],
			withFluentCRM: 'no',
			task: { title: 'Plan' },
		});
	});
});
