import { z } from 'zod';
import { hmipReceiptId, type HmipEvidencePort } from './hmip-evidence';
import { passivePublicationBatchSchema, passiveReceiptTime } from './passive-receipt';
import type { StateValue } from '../integrations/registry';

export const hmipDeliverySchema = z.strictObject({
	protocol: z.literal('adaptivehome.passive-delivery.v1'),
	session: z.string().min(1).max(128),
	openedAt: z.number().finite().nonnegative(),
	observedAt: z.number().finite().nonnegative(),
	connected: z.boolean(),
});
export function hmipDeliveryReceiptId(backend: string): string {
	return hmipReceiptId(backend, `${backend}.delivery.continuity`);
}
/** Only explicitly retained event states. Measurements never qualify, regardless of configuration. */
export function hmipRetainableState(id: string): boolean {
	return /^hmip\.\d+\.(?:groups\.[^.]+\.(?:setPointTemperature|activeProfile|windowState|info\.type)|devices\.[^.]+\.channels\.0\.unreach)$/.test(
		id,
	);
}

/** Consumes delivery evidence only; a field must have been reported after observation began. */
export function hmipRetainedTime(
	id: string,
	state: StateValue | null,
	receipt: StateValue | null,
	delivery: StateValue | null,
	now: number,
	maxSilenceMs: number,
	maxHoldMs: number,
): number | null {
	if (
		!hmipRetainableState(id) ||
		maxSilenceMs < 1000 ||
		maxSilenceMs > 25000 ||
		maxHoldMs < 1000 ||
		maxHoldMs > 86400000
	) {
		return null;
	}
	const receivedAt = passiveReceiptTime(id, state, receipt, now);
	if (
		receivedAt === null ||
		!delivery?.ack ||
		delivery.q ||
		typeof delivery.val !== 'string' ||
		delivery.val.length > 4096
	) {
		return null;
	}
	try {
		const batch = passivePublicationBatchSchema.parse(JSON.parse(receipt!.val as string)),
			proof = hmipDeliverySchema.parse(JSON.parse(delivery.val));
		return proof.connected &&
			proof.session === batch.session &&
			proof.openedAt < receivedAt &&
			receivedAt <= proof.observedAt &&
			proof.observedAt <= delivery.ts &&
			delivery.ts <= now &&
			now - proof.observedAt <= maxSilenceMs &&
			now - receivedAt <= maxHoldMs
			? proof.observedAt
			: null;
	} catch {
		return null;
	}
}

/**
 * Host calls these methods only for incoming frames of one exact existing socket.
 * No timer, subscription, request, ping, reconnect or device writer exists here.
 * A fresh instance/session is required after close or a delivery gap.
 */
export function createHmipDeliveryEvidence(
	backend: string,
	session: string,
	port: Pick<HmipEvidencePort, 'writeReceipt' | 'error'>,
	now: () => number = Date.now,
): { opened(): Promise<void>; received(): Promise<void>; close(): Promise<void> } {
	const id = hmipDeliveryReceiptId(backend);
	if (!session || session.length > 128) {
		throw Error('hmip_delivery_session');
	}
	let openedAt: number | undefined,
		observedAt = -1,
		closed = false,
		tail = Promise.resolve();
	let pending: string | undefined,
		writing = false;
	function publish(connected: boolean): Promise<void> {
		pending = JSON.stringify({
			protocol: 'adaptivehome.passive-delivery.v1',
			session,
			openedAt: openedAt ?? 0,
			observedAt: Math.max(0, observedAt),
			connected,
		});
		if (writing) {
			return tail;
		}
		writing = true;
		tail = (async () => {
			while (pending !== undefined) {
				const json = pending;
				pending = undefined;
				try {
					await port.writeReceipt(id, json);
				} catch {
					try {
						port.error?.('receipt_write');
					} catch {
						/* diagnostic only */
					}
				}
			}
			writing = false;
		})();
		return tail;
	}
	return {
		opened: () => {
			if (closed || openedAt !== undefined) {
				return Promise.resolve();
			}
			const at = now();
			if (!Number.isFinite(at) || at < 0) {
				closed = true;
				return publish(false);
			}
			openedAt = observedAt = at;
			return publish(true);
		},
		received: () => {
			if (closed || openedAt === undefined) {
				return Promise.resolve();
			}
			const at = now();
			if (!Number.isFinite(at) || at < observedAt || at - observedAt > 25000) {
				closed = true;
				return publish(false);
			}
			observedAt = at;
			return publish(true);
		},
		close: () => {
			if (closed) {
				return tail;
			}
			closed = true;
			return publish(false);
		},
	};
}
