import type { IDataObject, IExecuteSingleFunctions, INode } from 'n8n-workflow';
import { vi } from 'vitest';

export const node: INode = {
	id: 'node-1',
	name: 'FluentBoards',
	type: 'n8n-nodes-fluentboards.fluentboards',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

export const rl = (mode: string, value: string) => ({ __rl: true, mode, value });

/**
 * A mocked `this` for preSend/postReceive code. `responses` are what
 * `httpRequestWithAuthentication` returns, in order. `typeVersion` is the
 * node version the code sees.
 */
export function context(
	parameters: IDataObject,
	responses: Array<{ statusCode: number; body: unknown }> = [],
	typeVersion = 1,
): { ctx: IExecuteSingleFunctions; request: ReturnType<typeof vi.fn> } {
	const request = vi.fn();
	for (const response of responses) request.mockResolvedValueOnce(response);
	const getNodeParameter = (name: string, fallback?: unknown, options?: IDataObject) => {
		let value: unknown = name in parameters ? parameters[name] : fallback;
		if (!(name in parameters) && name.includes('.')) {
			// Dot paths read inside a collection, as n8n does.
			let current: unknown = parameters;
			for (const part of name.split('.')) {
				current = (current as IDataObject | undefined)?.[part];
			}
			value = current === undefined ? fallback : current;
		}
		if (
			options?.extractValue &&
			value !== null &&
			typeof value === 'object' &&
			'__rl' in (value as IDataObject)
		) {
			return (value as IDataObject).value;
		}
		return value;
	};
	const partial: Partial<IExecuteSingleFunctions> = {
		getNode: () => ({ ...node, typeVersion }),
		getItemIndex: () => 0,
		getNodeParameter: getNodeParameter as IExecuteSingleFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}
