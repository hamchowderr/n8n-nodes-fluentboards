import type { INodeProperties } from 'n8n-workflow';
import { getManyFields, operationRouting, outputFields } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['admin'], operation });

const OUTPUT_OPERATIONS = [
	'getGeneralSettings',
	'getMcpStatus',
	'getModules',
	'getPages',
	'installMcpAdapter',
	'installPlugin',
	'toggleMcp',
];

export const adminOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['admin'] } },
	options: [
		{
			name: 'Get General Settings',
			value: 'getGeneralSettings',
			action: 'Get general settings',
			description: 'Get the daily reminder, business details and board creation settings, with the server time zone',
			routing: operationRouting({
				method: 'GET',
				path: '/admin/general-settings',
				simplifyFields: ['settings', 'server_timezone'],
			}),
		},
		{
			name: 'Get MCP Status',
			value: 'getMcpStatus',
			action: 'Get MCP status',
			description: 'Check whether the MCP adapter is installed and the FluentBoards MCP tools are on',
			routing: operationRouting({
				method: 'GET',
				path: '/admin/mcp/status',
				simplifyFields: [
					'mcp_enabled',
					'adapter_installed',
					'adapter_active',
					'adapter_provider',
					'abilities_api_loaded',
					'endpoint_url',
					'tools_count',
					'can_auto_install_adapter',
				],
			}),
		},
		{
			name: 'Get Modules',
			value: 'getModules',
			action: 'Get feature modules',
			description: 'Get the feature module settings and which companion plugins are installed',
			routing: operationRouting({
				method: 'GET',
				path: '/admin/feature-modules',
				simplifyFields: ['featureModules', 'addons'],
			}),
		},
		{
			name: 'Get Pages',
			value: 'getPages',
			action: 'Get word press pages',
			description: 'List the published WordPress pages, sorted by title',
			routing: operationRouting({
				method: 'GET',
				path: '/admin/pages',
				rootProperty: 'pages',
				simplifyFields: ['id', 'title', 'url'],
			}),
		},
		{
			name: 'Install MCP Adapter',
			value: 'installMcpAdapter',
			action: 'Install MCP adapter',
			description:
				'Install and activate FluentHub, which brings the MCP adapter. Only works where the site allows automatic installs.',
			routing: operationRouting({
				method: 'POST',
				path: '/admin/mcp/install-adapter',
				simplifyFields: ['is_installed', 'adapter_active', 'toolkit_active', 'message'],
			}),
		},
		{
			name: 'Install Plugin',
			value: 'installPlugin',
			action: 'Install companion plugin',
			description: 'Install and activate a companion plugin from WordPress.org',
			routing: operationRouting({
				method: 'POST',
				path: '/admin/feature-modules/install-plugin',
				simplifyFields: ['message'],
			}),
		},
		{
			name: 'Toggle MCP',
			value: 'toggleMcp',
			action: 'Turn MCP tools on or off',
			description: 'Turn the FluentBoards MCP tools for AI agents on or off',
			routing: operationRouting({
				method: 'POST',
				path: '/admin/mcp/toggle',
				simplifyFields: ['ok', 'mcp_enabled', 'message'],
			}),
		},
	],
	default: 'getMcpStatus',
};

export const adminFields: INodeProperties[] = [
	{
		displayName: 'Plugin',
		name: 'plugin',
		type: 'options',
		required: true,
		options: [
			{ name: 'Fluent Forms', value: 'fluentform' },
			{ name: 'Fluent Support', value: 'fluent-support' },
			{ name: 'FluentCRM', value: 'fluent-crm' },
			{ name: 'FluentSMTP', value: 'fluent-smtp' },
		],
		default: 'fluent-crm',
		description: 'Companion plugin to install',
		displayOptions: { show: show(['installPlugin']) },
		routing: { send: { type: 'body', property: 'plugin' } },
	},
	{
		displayName: 'Enabled',
		name: 'mcpEnabled',
		type: 'boolean',
		required: true,
		default: true,
		description: 'Whether the FluentBoards MCP tools are on',
		displayOptions: { show: show(['toggleMcp']) },
		routing: { send: { type: 'body', property: 'mcp_enabled' } },
	},
	...getManyFields(show(['getPages']), { paginated: false }),
	...outputFields(show(OUTPUT_OPERATIONS)),
];
