import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { deadline } from '../runtime/clock';
import { hmipBatchReceiptId, hmipEvidencePath, type HmipEvidencePort, type HmipEvidenceError } from './hmip-evidence';
import { passivePublicationBatchSchema } from './passive-receipt';

const fieldSchema = z.strictObject({
	stateId: z.string().min(3).max(512),
	path: z
		.array(z.union([z.string().min(1).max(128), z.number().int().nonnegative()]))
		.min(3)
		.max(16),
	// Explicit maintained-publisher contract; never infer units from the cached value.
	publicationValue: z.enum(['identity', 'fractionToPercent']).default('identity'),
});
export type HmipPublicationField = z.input<typeof fieldSchema>;
type Entry = z.infer<typeof passivePublicationBatchSchema>['states'][number];
type Candidate = { stateId: string; token: number; value: unknown };
export interface HmipPublication {
	/** Call only when the existing manufacturer publisher has successfully finished. */
	applied(): Promise<void>;
	cancel(): void;
}
export interface HmipPublicationEvidence {
	readonly session: string;
	/** Mark dispatch of an existing request so a later reply cannot overwrite intervening pushes. */
	beginSnapshot(): { received(document: unknown): HmipPublication; cancel(): void };
	snapshot(document: unknown): HmipPublication;
	event(event: unknown): HmipPublication | null;
	drain(): Promise<void>;
	close(): void;
}
function member(value: unknown, key: string | number): unknown {
	return value && typeof value === 'object' && Object.hasOwn(value, key)
		? (value as Record<string | number, unknown>)[key]
		: undefined;
}

/** No request, socket, subscription or device writer: the maintained host supplies existing publications. */
export function createHmipPublicationEvidence(
	backend: string,
	fields: z.input<typeof fieldSchema>[],
	port: HmipEvidencePort,
	now: () => number = Date.now,
): HmipPublicationEvidence {
	const receiptId = hmipBatchReceiptId(backend),
		selected = fields.map(f => fieldSchema.parse(f));
	if (!selected.length || selected.length > 512 || new Set(selected.map(f => f.stateId)).size !== selected.length) {
		throw Error('hmip_publication_fields');
	}
	for (const f of selected) {
		if (
			f.path.some(k => ['__proto__', 'prototype', 'constructor'].includes(String(k))) ||
			JSON.stringify(f.path) !== JSON.stringify(hmipEvidencePath(backend, f.stateId))
		) {
			throw Error('hmip_publication_scope');
		}
		if (
			f.publicationValue === 'fractionToPercent' &&
			!(
				f.path.length === 5 &&
				f.path[0] === 'devices' &&
				f.path[2] === 'functionalChannels' &&
				f.path[4] === 'valvePosition'
			)
		) {
			throw Error('hmip_publication_value_scope');
		}
	}
	const percentFields = new Set(selected.filter(f => f.publicationValue === 'fractionToPercent').map(f => f.stateId));

	const session = randomUUID(),
		proofs = new Map<string, Entry>(),
		versions = new Map<string, number>();
	const tickets = new Map<number, { receivedAt: number; candidates: Candidate[] }>();
	const requests = new Map<number, number>(),
		eventVersions = new Map<string, number>();
	let requestSequence = 0;
	let sequence = 0,
		closed = false,
		dirty = true,
		writing: Promise<void> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined,
		latestTime = -1;
	const error = (code: HmipEvidenceError): void => {
		try {
			port.error?.(code);
		} catch {
			/* Diagnostics cannot affect the publisher. */
		}
	};
	const time = (): number => {
		const at = now();
		if (!Number.isFinite(at) || at < 0 || at < latestTime) {
			proofs.clear();
			tickets.clear();
			versions.clear();
			requests.clear();
			eventVersions.clear();
			dirty = true;
			throw Error('hmip_publication_clock');
		}
		latestTime = at;
		return at;
	};
	const flush = async (): Promise<void> => {
		if (timer) {
			clearTimeout(timer);
			timer = undefined;
		}
		if (writing) {
			await writing;
			return flush();
		}
		if (closed || !dirty) {
			return;
		}
		dirty = false;
		const json = JSON.stringify({
			protocol: 'adaptivehome.passive-publication-batch.v1',
			session,
			states: [...proofs.values()],
		});
		let failed = false;
		writing = Promise.resolve()
			.then(() => port.writeReceipt(receiptId, json))
			.catch(() => {
				failed = true;
				dirty = true;
				if (!closed) {
					error('receipt_write');
				}
			});
		await writing;
		writing = undefined;
		if (dirty && !failed) {
			await flush();
		}
	};
	const schedule = (): void => {
		dirty = true;
		if (!closed && !timer) {
			timer = setTimeout(() => {
				timer = undefined;
				void flush();
			}, 1000);
			timer.unref();
		}
	};
	const capture = (values: { stateId: string; value: unknown }[], event = false): HmipPublication => {
		if (closed) {
			return { applied: () => Promise.resolve(), cancel: () => undefined };
		}
		const id = ++sequence;
		let receivedAt: number;
		try {
			receivedAt = time();
		} catch {
			error('clock');
			schedule();
			return { applied: flush, cancel: schedule };
		}
		const candidates = values.map(v => {
			versions.set(v.stateId, id);
			if (event) {
				eventVersions.set(v.stateId, id);
			}
			proofs.delete(v.stateId);
			// Only scalar selected fields are retained; never store the complete home/event document.
			const value = percentFields.has(v.stateId)
				? typeof v.value === 'number' && Number.isFinite(v.value) && v.value >= 0 && v.value <= 1
					? v.value * 100
					: undefined
				: v.value;
			const scalar =
				typeof value === 'boolean' ||
				(typeof value === 'string' && value.length <= 512) ||
				(typeof value === 'number' && Number.isFinite(value));
			return { stateId: v.stateId, token: id, value: scalar ? value : undefined };
		});
		if (tickets.size >= 64) {
			tickets.delete(tickets.keys().next().value!);
			error('ticket_limit');
		}
		tickets.set(id, { receivedAt, candidates });
		schedule();
		let done = false;
		return {
			cancel: () => {
				if (!done) {
					done = true;
					tickets.delete(id);
					schedule();
				}
			},
			applied: async () => {
				if (done || closed) {
					return;
				}
				done = true;
				const job = tickets.get(id);
				tickets.delete(id);
				if (!job) {
					schedule();
					return;
				}
				let appliedAt: number;
				try {
					appliedAt = time();
				} catch {
					error('clock');
					schedule();
					return;
				}
				if (appliedAt - job.receivedAt > 30000) {
					error('application_late');
					schedule();
					return;
				}
				await Promise.all(
					job.candidates.map(async f => {
						if (closed || versions.get(f.stateId) !== f.token || f.value === undefined) {
							return;
						}
						try {
							const s = await deadline(port.readState(f.stateId), 2000);
							if (closed || versions.get(f.stateId) !== f.token) {
								return;
							}
							const verifiedAt = time();
							if (verifiedAt - job.receivedAt > 30000) {
								error('application_late');
								return;
							}
							if (closed || versions.get(f.stateId) !== f.token || !s?.ack || s.q || s.val !== f.value) {
								return;
							}
							const entry = {
								stateId: f.stateId,
								stateTs: s.ts,
								value: s.val,
								receivedAt: job.receivedAt,
								appliedAt: verifiedAt,
							};
							const parsed = passivePublicationBatchSchema.safeParse({
								protocol: 'adaptivehome.passive-publication-batch.v1',
								session,
								states: [entry],
							});
							if (parsed.success && s.ts <= verifiedAt && verifiedAt <= now()) {
								proofs.set(f.stateId, parsed.data.states[0]);
							}
						} catch (failure) {
							if (!closed) {
								error(
									failure instanceof Error && failure.message === 'hmip_publication_clock'
										? 'clock'
										: failure instanceof Error && failure.message === 'deadline_exceeded'
											? 'state_read_timeout'
											: 'state_read_failed',
								);
							}
						}
					}),
				);
				schedule();
			},
		};
	};
	// An empty new-session batch retires old receipts without creating a manufacturer request.
	schedule();
	return {
		beginSnapshot: () => {
			const request = ++requestSequence;
			if (requests.size >= 64) {
				requests.delete(requests.keys().next().value!);
				error('request_limit');
			}
			if (!closed) {
				requests.set(request, sequence);
			}
			return {
				cancel: () => {
					requests.delete(request);
				},
				received: document => {
					const cutoff = requests.get(request);
					requests.delete(request);
					if (closed || cutoff === undefined) {
						return { applied: () => Promise.resolve(), cancel: () => undefined };
					}
					return capture(
						selected
							.filter(f => (eventVersions.get(f.stateId) ?? 0) <= cutoff)
							.map(f => ({ stateId: f.stateId, value: f.path.reduce<unknown>(member, document) })),
					);
				},
			};
		},
		session,
		snapshot: document =>
			capture(selected.map(f => ({ stateId: f.stateId, value: f.path.reduce<unknown>(member, document) }))),
		event: raw => {
			const kind = member(raw, 'pushEventType');
			if (typeof kind !== 'string' || !/^(?:DEVICE|GROUP)_(?:ADDED|CHANGED|REMOVED)$/.test(kind)) {
				return null;
			}
			const entity = kind.startsWith('DEVICE') ? 'devices' : 'groups',
				payload = member(raw, entity === 'devices' ? 'device' : 'group');
			const id = member(payload, 'id');
			if (typeof id !== 'string') {
				return null;
			}
			const removal = kind.endsWith('REMOVED');
			const values = selected
				.filter(f => f.path[0] === entity && f.path[1] === id)
				.flatMap(f => {
					const value = f.path.slice(2).reduce<unknown>(member, payload);
					return removal || value !== undefined
						? [{ stateId: f.stateId, value: removal ? undefined : value }]
						: [];
				});
			return values.length ? capture(values, true) : null;
		},
		drain: flush,
		close: () => {
			closed = true;
			if (timer) {
				clearTimeout(timer);
			}
			proofs.clear();
			tickets.clear();
			versions.clear();
			requests.clear();
			eventVersions.clear();
		},
	};
}
