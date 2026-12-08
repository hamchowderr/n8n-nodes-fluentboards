import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import {
	binaryField,
	binaryUpload,
	moveOptional,
	operationRouting,
	optionalParameter,
	outputFields,
} from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['import'], operation });
const BASE = '/fluent-boards-import';

/** preSend: Process Import sends the page and, on page 1 or later, what that page needs. */
export async function processImportBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const page = this.getNodeParameter('importingPage', 1) as number;
	const body: IDataObject = { importing_page: page };
	if (page <= 1) {
		body.filePath = this.getNodeParameter('filePath') as string;
		body.importFrom = 'FluentBoards';
		const folderId = optionalParameter(this, 'folderId', 'options', 0) as number;
		if (folderId) body.folder_id = folderId;
	} else {
		body.board_id = this.getNodeParameter('importBoardId') as number;
	}
	return { ...requestOptions, body };
}

export const importOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['import'] } },
	options: [
		{
			name: 'Import File',
			value: 'importFile',
			action: 'Import board from file',
			description: "Create a board from a FluentBoards JSON export in a binary field. Returns the new 'board_id'.",
			routing: operationRouting({
				method: 'POST',
				path: `${BASE}/import-file`,
				preSend: [binaryUpload('file', { importFrom: 'FluentBoards' })],
				simplifyFields: ['board_id', 'message', 'success'],
			}),
		},
		{
			name: 'Process',
			value: 'processImport',
			action: 'Process chunked import',
			description:
				"Import an uploaded file page by page: page 1 creates the board, then repeat with the next page until 'has_more' is false",
			routing: operationRouting({
				method: 'POST',
				path: `${BASE}/process-json-import`,
				preSend: [processImportBody],
				simplifyFields: ['board_id', 'has_more', 'total', 'completed', 'total_page', 'last_page', 'message'],
			}),
		},
		{
			name: 'Upload Chunk',
			value: 'uploadChunk',
			action: 'Upload import file chunk',
			description:
				"Upload one part of a large FluentBoards JSON export. The last part returns the 'filePath' for 'Process'.",
			routing: operationRouting({
				method: 'POST',
				path: `${BASE}/upload-json-chunk`,
				preSend: [
					binaryUpload('chunk', (context) => ({
						chunkIndex: context.getNodeParameter('chunkIndex') as number,
						totalChunks: context.getNodeParameter('totalChunks') as number,
						uploadId: context.getNodeParameter('uploadId') as string,
					})),
				],
				simplifyFields: ['chunkIndex', 'isComplete', 'filePath'],
			}),
		},
	],
	default: 'importFile',
};

export const importFields: INodeProperties[] = moveOptional([
	binaryField(show(['importFile', 'uploadChunk'])),
	{
		displayName: 'Upload ID',
		name: 'uploadId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. upload_1759400000',
		description: 'Your own ID for this upload, the same for every part',
		displayOptions: { show: show(['uploadChunk']) },
	},
	{
		displayName: 'Part Index',
		name: 'chunkIndex',
		type: 'number',
		typeOptions: { minValue: 0 },
		required: true,
		default: 0,
		description: 'Position of this part, starting at 0. Parts must be sent in order.',
		displayOptions: { show: show(['uploadChunk']) },
	},
	{
		displayName: 'Total Parts',
		name: 'totalChunks',
		type: 'number',
		typeOptions: { minValue: 1 },
		required: true,
		default: 1,
		description: 'How many parts the file has',
		displayOptions: { show: show(['uploadChunk']) },
	},
	{
		displayName: 'Page',
		name: 'importingPage',
		type: 'number',
		required: true,
		typeOptions: { minValue: 1 },
		default: 1,
		description: 'Import page: 1 creates the board, each later page imports 200 more tasks',
		displayOptions: { show: show(['processImport']) },
	},
	{
		displayName: 'File Path',
		name: 'filePath',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. upload_1759400000.json',
		description: "The 'filePath' the last 'Upload Chunk' returned",
		displayOptions: { show: { ...show(['processImport']), importingPage: [1] } },
	},
	{
		displayName: 'Folder ID',
		name: 'folderId',
		type: 'number',
		default: 0,
		description: 'Folder to put the new board in (page 1 only). 0 for none.',
		displayOptions: { show: { ...show(['processImport']), importingPage: [1] } },
	},
	{
		displayName: 'Board ID',
		name: 'importBoardId',
		type: 'number',
		required: true,
		default: 0,
		description: "The 'board_id' page 1 returned",
		displayOptions: { show: show(['processImport']), hide: { importingPage: [1] } },
	},
	...outputFields(show(['importFile', 'processImport', 'uploadChunk'])),
], [
	{ collection: 'options', resource: 'import', operations: ['processImport'], names: ['folderId'] },
]);
