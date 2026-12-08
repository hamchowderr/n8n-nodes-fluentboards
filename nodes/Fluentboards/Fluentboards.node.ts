import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch, loadOptions } from './listSearch';
import { adminFields, adminOperations } from './resources/admin';
import { aiFields, aiOperations } from './resources/ai';
import { boardFields, boardOperations } from './resources/board';
import { commentFields, commentOperations } from './resources/comment';
import { dashboardFields, dashboardOperations } from './resources/dashboard';
import { folderFields, folderOperations } from './resources/folder';
import { importFields, importOperations } from './resources/import';
import { labelFields, labelOperations } from './resources/label';
import { memberFields, memberOperations } from './resources/member';
import { notificationFields, notificationOperations } from './resources/notification';
import { reportFields, reportOperations } from './resources/report';
import { stageFields, stageOperations } from './resources/stage';
import { taskFields, taskOperations } from './resources/task';
import { webhookFields, webhookOperations } from './resources/webhook';

export class Fluentboards implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBoards',
		name: 'fluentboards',
		icon: {
			light: 'file:../../icons/fluentboards.svg',
			dark: 'file:../../icons/fluentboards.dark.svg',
		},
		group: ['transform'],
		version: [1, 2],
		defaultVersion: 2,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Manage boards, stages, tasks, labels, comments, members, folders, reports, notifications, webhooks, AI and imports in FluentBoards',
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
					{ name: 'Admin', value: 'admin' },
					{ name: 'AI', value: 'ai' },
					{ name: 'Board', value: 'board' },
					{ name: 'Comment', value: 'comment' },
					{ name: 'Dashboard', value: 'dashboard' },
					{ name: 'Folder', value: 'folder' },
					{ name: 'Import', value: 'import' },
					{ name: 'Label', value: 'label' },
					{ name: 'Member', value: 'member' },
					{ name: 'Notification', value: 'notification' },
					{ name: 'Report', value: 'report' },
					{ name: 'Stage', value: 'stage' },
					{ name: 'Task', value: 'task' },
					{ name: 'Webhook', value: 'webhook' },
				],
				default: 'task',
			},
			boardOperations,
			...boardFields,
			stageOperations,
			...stageFields,
			taskOperations,
			...taskFields,
			labelOperations,
			...labelFields,
			commentOperations,
			...commentFields,
			memberOperations,
			...memberFields,
			notificationOperations,
			...notificationFields,
			dashboardOperations,
			...dashboardFields,
			reportOperations,
			...reportFields,
			folderOperations,
			...folderFields,
			webhookOperations,
			...webhookFields,
			adminOperations,
			...adminFields,
			aiOperations,
			...aiFields,
			importOperations,
			...importFields,
		],
	};

	methods = { listSearch, loadOptions };
}
