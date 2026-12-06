import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { TASK_SIMPLE_FIELDS, boardLocator, priorityOptions, taskLocator } from '../../shared/descriptions';
import { idList, operationRouting, outputFields } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['ai'], operation });
const TASK = '/projects/{boardId}/tasks/{taskId}';

/** preSend: Save Settings sends only the settings that were added. */
export async function aiSettingsBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const fields = (this.getNodeParameter('aiSettings', {}) as IDataObject) ?? {};
	const settings: IDataObject = {};
	if (fields.enabled !== undefined) settings.is_enabled = fields.enabled === true ? 'yes' : 'no';
	for (const key of ['provider', 'model', 'api_key', 'custom_prompt']) {
		const name = key === 'api_key' ? 'apiKey' : key === 'custom_prompt' ? 'customPrompt' : key;
		if (fields[name] !== undefined) settings[key] = fields[name];
	}
	return { ...requestOptions, body: { settings } };
}

/** preSend: List Models and Test Connection send the provider details under `settings`. */
export async function aiProviderBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const settings: IDataObject = { provider: this.getNodeParameter('provider') as string };
	if (this.getNodeParameter('operation') === 'testConnection') {
		settings.model = this.getNodeParameter('model', 'auto') as string;
		const key = this.getNodeParameter('apiKey', '') as string;
		if (key) settings.api_key = key;
	}
	return { ...requestOptions, body: { settings } };
}

/** preSend: Generate sends the action, its text and the optional context. */
export async function aiGenerateBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const options = (this.getNodeParameter('generateOptions', {}) as IDataObject) ?? {};
	const body: IDataObject = { action: this.getNodeParameter('generateAction') as string };
	const content = this.getNodeParameter('content', '') as string;
	const prompt = this.getNodeParameter('prompt', '') as string;
	if (content) body.content = content;
	if (prompt) body.prompt = prompt;
	if (options.tone) body.tone = options.tone;
	if (options.taskTitle || options.boardTitle) {
		body.context = { task_title: options.taskTitle ?? '', board_title: options.boardTitle ?? '' };
	}
	return { ...requestOptions, body };
}

/** preSend: Apply Suggestions needs labels, a priority, or both. */
export async function aiApplyBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const labels = this.getNodeParameter('labelIds', []) as unknown[];
	const priority = this.getNodeParameter('applyPriority', '') as string;
	const body: IDataObject = {};
	if (Array.isArray(labels) && labels.length > 0) {
		body.label_ids = idList(this, 'labelIds', 'Label Names or IDs');
	}
	if (priority) body.priority = priority;
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(this.getNode(), `Nothing to apply [item ${this.getItemIndex()}]`, {
			description: "Choose labels in 'Label Names or IDs', a 'Priority', or both.",
			itemIndex: this.getItemIndex(),
		});
	}
	return { ...requestOptions, body };
}

const providerOptions = [
	{ name: 'Claude', value: 'claude' },
	{ name: 'Gemini', value: 'gemini' },
	{ name: 'OpenAI', value: 'open_ai' },
	{ name: 'WordPress AI (WordPress 7+)', value: 'wordpress' },
];

const OUTPUT_OPERATIONS = [
	'applySuggestions',
	'assist',
	'generate',
	'getModels',
	'getSettings',
	'saveSettings',
	'testConnection',
];

export const aiOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['ai'] } },
	options: [
		{
			name: 'Apply Suggestions',
			value: 'applySuggestions',
			action: 'Apply AI suggestions to task',
			description: "Add labels to a task and set its priority in one step, for example from 'Assist'",
			routing: operationRouting({
				method: 'POST',
				path: `${TASK}/ai-apply-suggestions`,
				rootProperty: 'task',
				preSend: [aiApplyBody],
				simplifyFields: TASK_SIMPLE_FIELDS.concat('labels'),
			}),
		},
		{
			name: 'Assist',
			value: 'assist',
			action: 'Run AI on task',
			description:
				'Have the AI summarize a task, suggest subtasks, or suggest labels and a priority. Nothing is saved.',
			routing: operationRouting({
				method: 'POST',
				path: `${TASK}/ai-assist`,
				simplifyFields: ['type', 'content', 'items', 'labels', 'priority'],
			}),
		},
		{
			name: 'Generate',
			value: 'generate',
			action: 'Generate text with AI',
			description: 'Write or rework text with the AI FluentBoards is set up with. Returns Markdown.',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/generate',
				preSend: [aiGenerateBody],
				simplifyFields: ['content'],
			}),
		},
		{
			name: 'Get Models',
			value: 'getModels',
			action: 'Get AI models',
			description: 'List the models FluentBoards offers for an AI provider',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/models',
				rootProperty: 'models',
				preSend: [aiProviderBody],
				simplifyFields: ['value', 'label'],
			}),
		},
		{
			name: 'Get Settings',
			value: 'getSettings',
			action: 'Get AI settings',
			description: 'Get the AI provider, model and prompt settings (the API key comes back masked)',
			routing: operationRouting({
				method: 'GET',
				path: '/ai/settings',
				rootProperty: 'settings',
				simplifyFields: ['is_enabled', 'provider', 'model', 'api_key', 'custom_prompt', 'created_by'],
			}),
		},
		{
			name: 'Save Settings',
			value: 'saveSettings',
			action: 'Save AI settings',
			description:
				'Turn the AI on or off and set its provider, model, API key and extra instructions. Fields you leave out stay as they are.',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/settings',
				preSend: [aiSettingsBody],
				simplifyFields: ['message'],
			}),
		},
		{
			name: 'Test Connection',
			value: 'testConnection',
			action: 'Test AI connection',
			description: 'Send a short test prompt to an AI provider. Without an API key the saved key is used.',
			routing: operationRouting({
				method: 'POST',
				path: '/ai/test',
				preSend: [aiProviderBody],
				simplifyFields: ['message'],
			}),
		},
	],
	default: 'generate',
};

export const aiFields: INodeProperties[] = [
	{ ...boardLocator, displayOptions: { show: show(['applySuggestions', 'assist']) } },
	{ ...taskLocator, displayOptions: { show: show(['applySuggestions', 'assist']) } },
	{
		displayName: 'Action',
		name: 'assistAction',
		type: 'options',
		options: [
			{ name: 'Suggest Labels and Priority', value: 'suggestions' },
			{ name: 'Suggest Subtasks', value: 'subtasks' },
			{ name: 'Summarize', value: 'summarize' },
		],
		default: 'summarize',
		description: 'What the AI does with the task',
		displayOptions: { show: show(['assist']) },
		routing: { send: { type: 'body', property: 'action' } },
	},
	{
		displayName: 'Label Choices',
		name: 'labelChoices',
		type: 'string',
		default: '',
		placeholder: 'e.g. Bug, Feature, Docs',
		description: 'Comma-separated label titles the AI may pick from',
		displayOptions: { show: { ...show(['assist']), assistAction: ['suggestions'] } },
		routing: {
			send: {
				type: 'body',
				property: 'labels',
				value: '={{ $value ? $value.split(",").map(name => name.trim()).filter(name => name) : undefined }}',
			},
		},
	},
	{
		displayName: 'Label Names or IDs',
		name: 'labelIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getLabels', loadOptionsDependsOn: ['boardId.value'] },
		default: [],
		description:
			'Board labels to add to the task. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: { show: show(['applySuggestions']) },
	},
	{
		displayName: 'Priority',
		name: 'applyPriority',
		type: 'options',
		options: [
			{ name: 'Keep', value: '' },
			...priorityOptions.filter((option) => option.value !== ''),
		].sort((a, b) => a.name.localeCompare(b.name)),
		default: '',
		description: 'Priority to set on the task',
		displayOptions: { show: show(['applySuggestions']) },
	},
	{
		displayName: 'Action',
		name: 'generateAction',
		type: 'options',
		options: [
			{ name: 'Custom', value: 'custom', description: "Follow the instruction in 'Prompt'" },
			{ name: 'Expand', value: 'expand' },
			{ name: 'Fix Grammar', value: 'fix_grammar' },
			{ name: 'Format', value: 'format' },
			{ name: 'Improve', value: 'improve' },
			{ name: 'Shorten', value: 'shorten' },
			{ name: 'Summarize', value: 'summarize' },
			{ name: 'Write', value: 'write', description: "Write new text from 'Prompt'" },
		],
		default: 'improve',
		description: 'What to do',
		displayOptions: { show: show(['generate']) },
	},
	{
		displayName: 'Text',
		name: 'content',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: 'Text to rework (up to 12,000 characters). Needed for every action except Write and Custom.',
		displayOptions: { show: show(['generate']) },
	},
	{
		displayName: 'Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 2 },
		default: '',
		placeholder: 'e.g. Write acceptance criteria for a login page',
		description: 'Instruction for Write and Custom (up to 2,000 characters)',
		displayOptions: { show: show(['generate']) },
	},
	{
		displayName: 'Options',
		name: 'generateOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['generate']) },
		options: [
			{
				displayName: 'Board Title',
				name: 'boardTitle',
				type: 'string',
				default: '',
				description: 'Board name the text is for, as context',
			},
			{
				displayName: 'Task Title',
				name: 'taskTitle',
				type: 'string',
				default: '',
				description: 'Task title the text is for, as context',
			},
			{
				displayName: 'Tone',
				name: 'tone',
				type: 'string',
				default: '',
				placeholder: 'e.g. professional',
				description: 'Tone of the result',
			},
		],
	},
	{
		displayName: 'Provider',
		name: 'provider',
		type: 'options',
		options: providerOptions,
		default: 'claude',
		description: 'AI provider',
		displayOptions: { show: show(['getModels', 'testConnection']) },
	},
	{
		displayName: 'Model',
		name: 'model',
		type: 'string',
		default: 'auto',
		description: "Model name from 'Get Models', or 'auto' for the provider's default",
		displayOptions: { show: show(['testConnection']) },
	},
	{
		displayName: 'API Key',
		name: 'apiKey',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		description: 'Key to test. Leave empty to test the saved key.',
		displayOptions: { show: show(['testConnection']) },
	},
	{
		displayName: 'Settings',
		name: 'aiSettings',
		type: 'collection',
		placeholder: 'Add Setting',
		default: {},
		displayOptions: { show: show(['saveSettings']) },
		options: [
			{
				displayName: 'API Key',
				name: 'apiKey',
				type: 'string',
				typeOptions: { password: true },
				default: '',
				description: 'Provider API key. Shared with FluentCRM and other Fluent plugins on the site.',
			},
			{
				displayName: 'Enabled',
				name: 'enabled',
				type: 'boolean',
				default: true,
				description: 'Whether the AI features are on',
			},
			{
				displayName: 'Extra Instructions',
				name: 'customPrompt',
				type: 'string',
				typeOptions: { rows: 2 },
				default: '',
				placeholder: 'e.g. Write in British English.',
				description: 'Added to every AI request',
			},
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				default: 'auto',
				description: "Model name from 'Get Models', or 'auto'",
			},
			{
				displayName: 'Provider',
				name: 'provider',
				type: 'options',
				options: providerOptions,
				default: 'claude',
				description: 'AI provider',
			},
		],
	},
	...outputFields(show(OUTPUT_OPERATIONS)),
];
