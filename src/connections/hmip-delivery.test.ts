import { strict as assert } from 'node:assert';
import { createHmipDeliveryEvidence, hmipDeliveryReceiptId, hmipRetainedTime } from './hmip-delivery';
import { createHmipPublicationEvidence } from './hmip-publication';
import { hmipBatchReceiptId, hmipEvidencePath } from './hmip-evidence';
import { hmipPassiveConnection, type HmipPassiveConfig } from './hmip-passive';
import { SourceConnections } from './sources';
import type { StateValue } from '../integrations/registry';

describe('Bounded passive HmIP event-state continuity', () => {
	async function fixture() {
		let now = 100000;
		const backend = 'hmip.42',
			setting = `${backend}.groups.room.setPointTemperature`,
			identity = `${backend}.groups.room.info.type`,
			temperature = `${backend}.groups.room.actualTemperature`,
			batchId = hmipBatchReceiptId(backend),
			deliveryId = hmipDeliveryReceiptId(backend),
			states: Record<string, StateValue> = {
				[setting]: { val: 21, ts: 1000, lc: 1000, ack: true },
				[identity]: { val: 'HEATING', ts: 1000, ack: true },
				[temperature]: { val: 20, ts: 1000, ack: true },
				[`${backend}.info.connection`]: { val: true, ts: 1000, ack: true },
			},
			port = {
				readState: async (id: string) => states[id] ?? null,
				writeReceipt: async (id: string, val: string) => {
					states[id] = { val, ts: now, ack: true };
				},
			};
		const observer = createHmipPublicationEvidence(
			backend,
			[setting, identity, temperature].map(stateId => ({ stateId, path: hmipEvidencePath(backend, stateId) })),
			port,
			() => now,
		);
		const delivery = createHmipDeliveryEvidence(backend, observer.session, port, () => now);
		const document = { groups: { room: { setPointTemperature: 21, type: 'HEATING', actualTemperature: 20 } } };
		const input: HmipPassiveConfig = {
			id: 'passive',
			backend,
			enabled: true,
			intervalMs: 1000,
			maxAgeMs: 30000,
			delivery: { stateId: deliveryId, maxSilenceMs: 25000 },
			retainedStates: { [setting]: { maxHoldMs: 120000 }, [identity]: { maxHoldMs: 120000 } },
			receipts: Object.fromEntries([setting, identity, temperature].map(id => [id, batchId])),
			fields: [
				{
					key: 'setting',
					stateId: setting,
					type: 'number',
					guards: [{ stateId: identity, equals: 'HEATING' }],
				},
				{
					key: 'temperature',
					stateId: temperature,
					type: 'number',
					guards: [{ stateId: identity, equals: 'HEATING' }],
				},
			],
		};
		const source = new SourceConnections(
			'adaptivehome.9',
			{
				readState: port.readState,
				readFile: async () => {
					throw Error('forbidden');
				},
				getJSON: async () => {
					throw Error('forbidden');
				},
				readBackend: async () => {
					throw Error('forbidden');
				},
			},
			() => now,
		);
		const prefix = 'adaptivehome.9.connections.passive.';
		return {
			backend,
			setting,
			identity,
			temperature,
			input,
			states,
			batchId,
			deliveryId,
			observer,
			delivery,
			source,
			prefix,
			advance: (ms: number) => {
				now += ms;
			},
			get now() {
				return now;
			},
			report: async () => {
				await observer.snapshot(document).applied();
				await observer.drain();
			},
			refresh: () => source.refresh([hmipPassiveConnection(input)]),
			time: () =>
				hmipRetainedTime(setting, states[setting], states[batchId], states[deliveryId], now, 25000, 120000),
		};
	}
	it('retains a quiet reported setting and identity with exact stream proof, preserving report and event time; measurements expire', async () => {
		const f = await fixture();
		try {
			await f.delivery.opened();
			f.advance(1);
			await f.report();
			await f.delivery.received();
			await f.refresh();
			const reported = f.now;
			for (let i = 0; i < 4; i++) {
				f.advance(20000);
				await f.delivery.received();
			}
			await f.refresh();
			assert.equal(f.source.read(`${f.prefix}setting`)?.val, 21);
			assert.equal(f.source.read(`${f.prefix}setting`)?.ts, 1000);
			assert.equal(f.source.read(`${f.prefix}setting.verifiedAt`)?.val, f.now);
			assert.equal(f.source.evidence[`${f.prefix}setting`].reportedAt, reported);
			assert.equal(f.source.evidence[`${f.prefix}setting`].evidenceKind, 'retained-state');
			assert.equal(f.source.read(`${f.prefix}temperature`)?.val, null);
			assert.equal(f.source.evidence[`${f.prefix}temperature`].reason, 'report_expired');
		} finally {
			f.observer.close();
			await f.delivery.close();
		}
	});
	it('cannot seed retained state from cache, a pre-open snapshot, or a same-tick snapshot', async () => {
		const f = await fixture();
		try {
			await f.delivery.opened();
			assert.equal(f.time(), null);
			await f.report();
			assert.equal(f.time(), null);
			f.advance(1);
			await f.delivery.received();
			assert.equal(f.time(), null);
		} finally {
			f.observer.close();
			await f.delivery.close();
		}
	});
	for (const fault of [
		'missing',
		'disconnected',
		'future',
		'session',
		'mismatch',
		'quality',
		'old',
		'silence',
		'preopen',
	] as const) {
		it(`rejects ${fault} delivery or field evidence without backend/network fallback`, async () => {
			const f = await fixture();
			try {
				await f.delivery.opened();
				f.advance(1);
				await f.report();
				await f.delivery.received();
				const proof = JSON.parse(f.states[f.deliveryId].val as string);
				if (fault === 'missing') {
					delete f.states[f.deliveryId];
				}
				if (fault === 'disconnected') {
					await f.delivery.close();
				}
				if (fault === 'future') {
					f.states[f.deliveryId].ts = f.now + 1;
				}
				if (fault === 'session') {
					proof.session = 'another';
					f.states[f.deliveryId].val = JSON.stringify(proof);
				}
				if (fault === 'preopen') {
					proof.openedAt = f.now;
					f.states[f.deliveryId].val = JSON.stringify(proof);
				}
				if (fault === 'mismatch') {
					f.states[f.setting].val = 22;
				}
				if (fault === 'quality') {
					f.states[f.setting].q = 32;
				}
				if (fault === 'old') {
					for (let i = 0; i < 7; i++) {
						f.advance(20000);
						await f.delivery.received();
					}
				}
				if (fault === 'silence') {
					f.advance(25001);
				}
				assert.equal(f.time(), null);
				await f.refresh();
				assert.equal(f.source.read(`${f.prefix}setting`)?.val, null);
			} finally {
				f.observer.close();
				await f.delivery.close();
			}
		});
	}
	it('a stream gap or clock reversal cannot be healed by subsequent pongs', async () => {
		for (const elapsed of [25001, -1]) {
			const f = await fixture();
			try {
				await f.delivery.opened();
				f.advance(1);
				await f.report();
				await f.delivery.received();
				f.advance(elapsed);
				await f.delivery.received();
				f.advance(10000);
				await f.delivery.received();
				assert.equal(JSON.parse(f.states[f.deliveryId].val as string).connected, false);
				assert.equal(f.time(), null);
			} finally {
				f.observer.close();
				await f.delivery.close();
			}
		}
	});
	it('expires retained values and their guards between refreshes, even if a refresh is pending', async () => {
		const f = await fixture();
		try {
			await f.delivery.opened();
			f.advance(1);
			await f.report();
			await f.delivery.received();
			await f.refresh();
			assert.equal(f.source.read(`${f.prefix}setting`)?.val, 21);
			f.advance(25001);
			assert.equal(f.source.evidence[`${f.prefix}setting`].reason, 'continuity_expired');
			for (const key of ['setting', 'setting.verifiedAt', 'temperature', 'temperature.eventAt']) {
				assert.equal(f.source.read(f.prefix + key)?.val, null);
			}
		} finally {
			f.observer.close();
			await f.delivery.close();
		}
	});
	it('removal and full-snapshot omissions revoke even a live retained setting', async () => {
		for (const removal of [true, false]) {
			const f = await fixture();
			try {
				await f.delivery.opened();
				f.advance(1);
				await f.report();
				await f.delivery.received();
				if (removal) {
					await f.observer.event({ pushEventType: 'GROUP_REMOVED', group: { id: 'room' } })!.applied();
				} else {
					await f.observer.snapshot({ groups: {} }).applied();
				}
				await f.observer.drain();
				assert.equal(f.time(), null);
			} finally {
				f.observer.close();
				await f.delivery.close();
			}
		}
	});
	it('does not confuse an output named eventAt with a virtual event timestamp', async () => {
		const f = await fixture();
		try {
			f.input.fields[0].key = 'eventAt';
			await f.delivery.opened();
			f.advance(1);
			await f.report();
			await f.delivery.received();
			await f.refresh();
			assert.equal(f.source.read(`${f.prefix}eventAt`)?.val, 21);
			f.advance(25001);
			assert.equal(f.source.read(`${f.prefix}eventAt`)?.val, null);
		} finally {
			f.observer.close();
			await f.delivery.close();
		}
	});
	it('rejects measurement retention, foreign/unused metadata and unbounded silence', async () => {
		const f = await fixture();
		try {
			assert.throws(
				() => hmipPassiveConnection({ ...f.input, retainedStates: { [f.temperature]: { maxHoldMs: 120000 } } }),
				/retained_scope/,
			);
			assert.throws(
				() =>
					hmipPassiveConnection({
						...f.input,
						delivery: { stateId: hmipDeliveryReceiptId('hmip.7'), maxSilenceMs: 25000 },
					}),
				/delivery_scope/,
			);
			assert.throws(() =>
				hmipPassiveConnection({ ...f.input, delivery: { stateId: f.deliveryId, maxSilenceMs: 25001 } }),
			);
			assert.throws(
				() =>
					hmipPassiveConnection({
						...f.input,
						retainedStates: { [`${f.setting}extra`]: { maxHoldMs: 10000 } },
					}),
				/unused_retained/,
			);
		} finally {
			f.observer.close();
			await f.delivery.close();
		}
	});
	it('coalesces slow metadata writes, preserves the final disconnect and reports bounded failures', async () => {
		let now = 1000,
			release: (() => void) | undefined,
			errors = 0;
		const writes: any[] = [];
		const d = createHmipDeliveryEvidence(
			'hmip.8',
			'anonymous',
			{
				writeReceipt: async (_id, json) => {
					writes.push(JSON.parse(json));
					if (writes.length === 1) {
						await new Promise<void>(r => {
							release = r;
						});
					}
				},
				error: () => {
					errors++;
				},
			},
			() => now,
		);
		const opening = d.opened();
		for (let i = 0; i < 100; i++) {
			now++;
			void d.received();
		}
		const closing = d.close();
		release!();
		await opening;
		await closing;
		assert.equal(writes.length, 2);
		assert.equal(writes.at(-1).connected, false);
		assert.equal(errors, 0);
		const failed = createHmipDeliveryEvidence('hmip.8', 'anonymous', {
			writeReceipt: async () => {
				throw Error('private details');
			},
			error: () => {
				errors++;
			},
		});
		await failed.opened();
		assert.equal(errors, 1);
		await failed.close();
		assert.equal(errors, 2);
	});
});
