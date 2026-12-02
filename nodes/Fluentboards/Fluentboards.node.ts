import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch, loadOptions } from './listSearch';
import { boardFields, boardOperations } from './resources/board';

export class Fluentboards implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBoards',
		name: 'fluentboards',
		icon: {
			light: 'file:../../icons/fluentboards.svg',
			dark: 'file:../../icons/fluentboards.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Manage boards in FluentBoards',
		defaults: {
			name: 'FluentBoards',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentboardsApi', required: true }],
		requestDefaults: {
			// The credential turns these relative paths into the site's REST URL.
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Board', value: 'board' },
				],
				default: 'board',
			},
			boardOperations,
			...boardFields,
		],
	};

	methods = { listSearch, loadOptions };
}
