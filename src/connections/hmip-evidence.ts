import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { StateValue } from '../integrations/registry';
import type { passiveReceiptBatchSchema } from './passive-receipt';
import { passiveReceiptSchema } from './passive-receipt';

const fieldSchema = z.strictObject({
	stateId: z.string().min(3).max(512),
	path: z
		.array(z.union([z.string().min(1).max(128), z.number().int().nonnegative()]))
		.min(3)
		.max(16),
});
export interface HmipEvidencePort {
	readState(id: string): Promise<StateValue | null>;
	writeReceipt(id: string, json: string): Promise<void>;
	error?(code?: HmipEvidenceError): void;
}
export type HmipEvidenceError =
	| 'clock'
	| 'receipt_write'
	| 'ticket_limit'
	| 'request_limit'
	| 'application_late'
	| 'state_read_timeout'
	| 'state_read_failed';
export function hmipReceiptId(backend: string, stateId: string): string {
	if (!/^hmip\.\d+$/.test(backend) || !stateId.startsWith(`${backend}.`)) {
		throw Error('hmip_evidence_scope');
	}
	return `${backend}.adaptivehomeEvidence.${createHash('sha256').update(stateId).digest('hex')}`;
}
export function hmipBatchReceiptId(backend: string): string {
	return hmipReceiptId(backend, `${backend}.groups.completeSnapshot`);
}
type Api = { callRestApi(endpoint: string, ...args: unknown[]): Promise<unknown> };
const registered = new WeakSet<object>();

export function hmipEvidencePath(backend: string, stateId: string): (string | number)[] {
	hmipReceiptId(backend, stateId);
	const parts = stateId.slice(backend.length + 1).split('.');
	if (parts[0] === 'devices' && parts[2] === 'channels' && /^\d+$/.test(parts[3] ?? '')) {
		return ['devices', parts[1], 'functionalChannels', parts[3], ...parts.slice(4)];
	}
	if (parts[0] === 'groups' && parts.length >= 3) {
		return ['groups', parts[1], ...(parts[2] === 'info' ? parts.slice(3) : parts.slice(2))];
	}
	throw Error('hmip_evidence_measurement_required');
}

/** Observes existing calls only. Construction, cache reads and draining never call the API. */
export function attachHmipEvidence(
	api: Api,
	backend: string,
	fields: z.input<typeof fieldSchema>[],
	port: HmipEvidencePort,
	now: () => number = Date.now,
): { drain(): Promise<void>; close(): void } {
	if (registered.has(api) || !/^hmip\.\d+$/.test(backend) || !fields.length || fields.length > 512) {
		throw Error('hmip_evidence_registration');
	}
	const selected = fields.map(f => fieldSchema.parse(f));
	for (const f of selected) {
		hmipReceiptId(backend, f.stateId);
		if (
			!['groups', 'devices'].includes(String(f.path[0])) ||
			!f.stateId.startsWith(`${backend}.${f.path[0]}.${f.path[1]}.`) ||
			f.path.some(k => ['__proto__', 'prototype', 'constructor'].includes(String(k))) ||
			JSON.stringify(f.path) !== JSON.stringify(hmipEvidencePath(backend, f.stateId))
		) {
			throw Error('hmip_evidence_field_scope');
		}
	}
	if (new Set(selected.map(f => f.stateId)).size !== selected.length) {
		throw Error('hmip_evidence_duplicate');
	}
	registered.add(api);
	const original = api.callRestApi,
		session = randomUUID();
	type Pending = { token: number; document: unknown; startedAt: number; receivedAt: number };
	let closed = false,
		sequence = 0,
		tail = Promise.resolve(),
		working = false,
		pending: Pending | undefined;
	const error = (): void => {
		try {
			port.error?.();
		} catch {
			/* Optional diagnostics cannot affect the owner. */
		}
	};
	const publish = async (job: Pending): Promise<void> => {
		if (
			closed ||
			job.token !== sequence ||
			!Number.isFinite(job.receivedAt) ||
			job.receivedAt < job.startedAt ||
			job.receivedAt > now()
		) {
			return;
		}
		const states: z.infer<typeof passiveReceiptBatchSchema>['states'] = [];
		for (const f of selected) {
			if (closed || job.token !== sequence) {
				return;
			}
			let value: unknown = job.document;
			for (const part of f.path) {
				value =
					value && typeof value === 'object' && Object.hasOwn(value, part)
						? (value as Record<string | number, unknown>)[part]
						: undefined;
			}
			try {
				const state = await port.readState(f.stateId);
				if (
					!state?.ack ||
					state.q ||
					state.val !== value ||
					!Number.isFinite(state.ts) ||
					state.ts < 0 ||
					state.ts > job.startedAt
				) {
					continue;
				}
				const parsed = passiveReceiptSchema.safeParse({
					protocol: 'adaptivehome.passive-receipt.v1',
					stateId: f.stateId,
					stateTs: state.ts,
					value,
					receivedAt: job.receivedAt,
					session,
				});
				if (parsed.success) {
					states.push({ stateId: f.stateId, stateTs: state.ts, value: parsed.data.value });
				}
			} catch {
				error();
			}
		}
		if (closed || job.token !== sequence) {
			return;
		}
		await port.writeReceipt(
			hmipBatchReceiptId(backend),
			JSON.stringify({
				protocol: 'adaptivehome.passive-receipt-batch.v1',
				receivedAt: job.receivedAt,
				session,
				states,
			}),
		);
	};
	const drainPending = async (): Promise<void> => {
		working = true;
		try {
			while (pending && !closed) {
				const job = pending;
				pending = undefined;
				try {
					await publish(job);
				} catch {
					error();
				}
			}
		} finally {
			working = false;
		}
	};
	const wrapped: Api['callRestApi'] = async function (this: Api, endpoint, ...args) {
		const token = endpoint === 'home/getCurrentState' ? ++sequence : sequence;
		const startedAt = now();
		const reply = await original.call(this, endpoint, ...args);
		if (closed || endpoint !== 'home/getCurrentState' || token !== sequence) {
			return reply;
		}
		const receivedAt = now();
		// Snapshot before callers can mutate their reply. Optional evidence must not break the owner.
		try {
			const document = structuredClone(reply);
			pending = { document, token, startedAt, receivedAt };
			if (!working) {
				tail = drainPending();
			}
		} catch {
			error();
		}
		return reply;
	};
	api.callRestApi = wrapped;
	return {
		drain: () => tail,
		close: () => {
			closed = true;
			pending = undefined;
			if (api.callRestApi === wrapped) {
				api.callRestApi = original;
			}
			registered.delete(api);
		},
	};
}
