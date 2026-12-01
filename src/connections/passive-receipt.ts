import { z } from 'zod';
import type { StateValue } from '../integrations/registry';

export const passiveReceiptSchema = z.strictObject({
	protocol: z.literal('adaptivehome.passive-receipt.v1'),
	stateId: z.string().min(3).max(512),
	stateTs: z.number().finite().nonnegative(),
	value: z.union([z.boolean(), z.number().finite(), z.string().max(512)]),
	receivedAt: z.number().finite().nonnegative(),
	session: z.string().min(1).max(128),
});
export const passiveReceiptBatchSchema = z
	.strictObject({
		protocol: z.literal('adaptivehome.passive-receipt-batch.v1'),
		receivedAt: z.number().finite().nonnegative(),
		session: z.string().min(1).max(128),
		states: z.array(passiveReceiptSchema.omit({ protocol: true, receivedAt: true, session: true })).max(512),
	})
	.refine(r => new Set(r.states.map(s => s.stateId)).size === r.states.length);

/** Push fields retain their individual arrival time, separately from cache publication. */
export const passivePublicationBatchSchema = z
	.strictObject({
		protocol: z.literal('adaptivehome.passive-publication-batch.v1'),
		session: z.string().min(1).max(128),
		states: z
			.array(
				passiveReceiptSchema.omit({ protocol: true, session: true }).extend({
					appliedAt: z.number().finite().nonnegative(),
				}),
			)
			.max(512),
	})
	.refine(r => new Set(r.states.map(s => s.stateId)).size === r.states.length);

/** Confirms this exact cached value/version, never a process heartbeat or local read time. */
export function passiveReceiptTime(
	id: string,
	state: StateValue | null,
	receipt: StateValue | null,
	now: number,
): number | null {
	if (
		!state?.ack ||
		state.q ||
		!receipt?.ack ||
		receipt.q ||
		typeof receipt.val !== 'string' ||
		receipt.val.length > 1048576
	) {
		return null;
	}
	try {
		const json = JSON.parse(receipt.val);
		if (json?.protocol === 'adaptivehome.passive-publication-batch.v1') {
			const batch = passivePublicationBatchSchema.parse(json),
				r = batch.states.find(s => s.stateId === id);
			return r &&
				r.stateTs === state.ts &&
				r.value === state.val &&
				r.receivedAt <= r.appliedAt &&
				r.appliedAt - r.receivedAt <= 30000 &&
				r.stateTs <= r.appliedAt &&
				r.appliedAt <= receipt.ts &&
				receipt.ts <= now
				? r.receivedAt
				: null;
		}
		const batch =
			json?.protocol === 'adaptivehome.passive-receipt-batch.v1' ? passiveReceiptBatchSchema.parse(json) : null;
		const entry = batch?.states.find(s => s.stateId === id);
		const r = batch ? entry && { ...entry, receivedAt: batch.receivedAt } : passiveReceiptSchema.parse(json);
		if (!r) {
			return null;
		}
		return r.stateId === id &&
			r.stateTs === state.ts &&
			r.value === state.val &&
			r.receivedAt >= state.ts &&
			r.receivedAt <= receipt.ts &&
			receipt.ts <= now
			? r.receivedAt
			: null;
	} catch {
		return null;
	}
}
