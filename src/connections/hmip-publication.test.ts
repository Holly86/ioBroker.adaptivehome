import { strict as assert } from 'node:assert';
import { createHmipPublicationEvidence } from './hmip-publication';
import { hmipBatchReceiptId, hmipEvidencePath } from './hmip-evidence';
import { passiveReceiptTime } from './passive-receipt';
import { hmipPassiveConnection } from './hmip-passive';
import { SourceConnections } from './sources';
import { normalize } from '../integrations/registry';
import { bindingSchema, mappingSchema } from '../model/contracts';
import type { StateValue } from '../integrations/registry';

describe('Existing HmIP publication evidence', () => {
	function fixture() {
		let now = 100000,
			writes = 0,
			errors = 0;
		const backend = 'hmip.8',
			ids = [
				`${backend}.groups.alpha.actualTemperature`,
				`${backend}.groups.beta.windowOpen`,
				`${backend}.devices.valve.channels.1.valvePosition`,
			],
			receiptId = hmipBatchReceiptId(backend);
		const states: Record<string, StateValue> = {
			[ids[0]]: { val: 20, ts: 1000, lc: 1000, ack: true },
			[ids[1]]: { val: false, ts: 1000, lc: 1000, ack: true },
			[ids[2]]: { val: 0.3, ts: 1000, lc: 1000, ack: true },
			[`${backend}.info.connection`]: { val: true, ts: 1000, ack: true },
		};
		const observer = createHmipPublicationEvidence(
			backend,
			ids.map(stateId => ({ stateId, path: hmipEvidencePath(backend, stateId) })),
			{
				readState: async id => states[id] ?? null,
				writeReceipt: async (id, json) => {
					assert.equal(id, receiptId);
					states[id] = { val: json, ts: now, ack: true };
					writes++;
				},
				error: () => {
					errors++;
				},
			},
			() => now,
		);
		const reply = {
			groups: { alpha: { actualTemperature: 20 }, beta: { windowOpen: false } },
			devices: { valve: { functionalChannels: { 1: { valvePosition: 0.3 } } } },
		};
		return {
			observer,
			ids,
			states,
			receiptId,
			reply,
			backend,
			advance: (ms = 10) => {
				now += ms;
			},
			rewind: () => {
				now -= 10000;
			},
			get now() {
				return now;
			},
			get writes() {
				return writes;
			},
			get errors() {
				return errors;
			},
			proof: (n: number) => passiveReceiptTime(ids[n], states[ids[n]], states[receiptId], now),
			batch: () => JSON.parse(states[receiptId].val as string),
		};
	}
	it('retires old-session metadata without requesting manufacturer data', async () => {
		const f = fixture();
		try {
			await f.observer.drain();
			assert.deepEqual(f.batch().states, []);
			assert.equal(f.writes, 1);
		} finally {
			f.observer.close();
		}
	});
	it('captures the initial reply before home initialization and accepts newly published state versions', async () => {
		const f = fixture();
		try {
			const at = f.now,
				ticket = f.observer.snapshot(f.reply);
			f.advance();
			f.states[f.ids[0]] = { val: 20, ts: f.now, lc: f.now, ack: true };
			await ticket.applied();
			await f.observer.drain();
			assert.equal(f.proof(0), at);
			assert.equal(f.batch().states.length, 3);
			assert.equal(f.batch().states[0].appliedAt, f.now);
			const connection = hmipPassiveConnection({
				id: 'existing',
				backend: f.backend,
				enabled: true,
				receipts: { [f.ids[0]]: f.receiptId },
				fields: [{ key: 'temperature', stateId: f.ids[0], type: 'number', unit: '°C' }],
			});
			const forbidden = async (): Promise<never> => {
				throw Error('network_forbidden');
			};
			const sources = new SourceConnections(
				'adaptivehome.9',
				{
					readState: async id => f.states[id] ?? null,
					readFile: forbidden,
					getJSON: forbidden,
					readBackend: forbidden,
				},
				() => f.now,
			);
			await sources.refresh([connection]);
			const prefix = 'adaptivehome.9.connections.existing.temperature';
			const mapping = mappingSchema.parse({
				capability: 'temperatureSensor',
				readId: prefix,
				valueType: 'number',
				unit: '°C',
				freshness: { verifiedAtId: `${prefix}.verifiedAt`, maxAgeMs: 180000 },
			});
			const binding = bindingSchema.parse({
				id: 'sensor',
				physicalId: 'anonymous-sensor',
				integrationId: 'generic',
				family: 'example',
				backendVersion: '1',
				capabilities: [mapping],
			});
			const result = normalize(binding, mapping, sources.read(prefix), f.now, {
				verifiedAt: sources.read(`${prefix}.verifiedAt`),
			});
			assert.equal(result.quality, 'valid');
			assert.equal(result.verifiedAt, at);
			assert.equal(result.lastChange, f.now);
		} finally {
			f.observer.close();
		}
	});
	it('retains individual arrival times when a partial group push follows a full response', async () => {
		const f = fixture();
		try {
			await f.observer.snapshot(f.reply).applied();
			await f.observer.drain();
			const old = f.proof(1);
			f.advance(5000);
			const at = f.now;
			await f.observer
				.event({ pushEventType: 'GROUP_CHANGED', group: { id: 'alpha', actualTemperature: 20 } })!
				.applied();
			await f.observer.drain();
			assert.equal(f.proof(0), at);
			assert.equal(f.proof(1), old);
			assert.equal(f.batch().states.length, 3);
			f.advance();
			await f.observer
				.event({ pushEventType: 'GROUP_CHANGED', group: { id: 'alpha', unrelated: true } })
				?.applied();
			await f.observer.drain();
			assert.equal(f.proof(0), at);
		} finally {
			f.observer.close();
		}
	});
	it('processes device publications but ignores heartbeats, channel events and foreign entities', async () => {
		const f = fixture();
		try {
			for (const event of [
				'ping',
				'pong',
				{ pushEventType: 'DEVICE_CHANNEL_EVENT', device: { id: 'valve' } },
				{ pushEventType: 'GROUP_CHANGED', group: { id: 'other', actualTemperature: 20 } },
			]) {
				assert.equal(f.observer.event(event), null);
			}
			await f.observer
				.event({
					pushEventType: 'DEVICE_CHANGED',
					device: { id: 'valve', functionalChannels: { 1: { valvePosition: 0.3 } } },
				})!
				.applied();
			await f.observer.drain();
			assert.equal(f.batch().states.length, 1);
			assert.equal(f.proof(2), f.now);
		} finally {
			f.observer.close();
		}
	});
	it('revokes removed entities, missing full-snapshot fields and invalid received values', async () => {
		const f = fixture();
		try {
			await f.observer.snapshot(f.reply).applied();
			await f.observer.drain();
			await f.observer.event({ pushEventType: 'GROUP_REMOVED', group: { id: 'alpha' } })!.applied();
			await f.observer.drain();
			assert.equal(f.proof(0), null);
			assert.notEqual(f.proof(1), null);
			await f.observer
				.event({ pushEventType: 'GROUP_CHANGED', group: { id: 'beta', windowOpen: null } })!
				.applied();
			await f.observer.drain();
			assert.equal(f.proof(1), null);
			await f.observer.snapshot({ groups: {} }).applied();
			await f.observer.drain();
			assert.deepEqual(f.batch().states, []);
		} finally {
			f.observer.close();
		}
	});
	it('does not let a delayed initial publication overwrite a newer push', async () => {
		const f = fixture();
		try {
			const initial = f.observer.snapshot(f.reply);
			f.advance();
			const event = f.observer.event({
				pushEventType: 'GROUP_CHANGED',
				group: { id: 'alpha', actualTemperature: 21 },
			})!;
			f.states[f.ids[0]] = { val: 21, ts: f.now, ack: true };
			await event.applied();
			f.advance();
			await initial.applied();
			await f.observer.drain();
			assert.equal(f.batch().states.find((x: { stateId: string }) => x.stateId === f.ids[0]).value, 21);
		} finally {
			f.observer.close();
		}
	});
	it('does not let a full reply received after an intervening push refresh or revoke that newer field', async () => {
		const f = fixture();
		try {
			const request = f.observer.beginSnapshot();
			f.advance();
			f.states[f.ids[0]] = { val: 21, ts: f.now, ack: true };
			await f.observer
				.event({ pushEventType: 'GROUP_CHANGED', group: { id: 'alpha', actualTemperature: 21 } })!
				.applied();
			f.advance();
			await request.received(f.reply).applied();
			await f.observer.drain();
			assert.equal(f.batch().states.find((x: { stateId: string }) => x.stateId === f.ids[0]).value, 21);
			assert.equal(f.proof(1), f.now);
		} finally {
			f.observer.close();
		}
	});
	it('fails closed on cancellation, publication delay, clock regression and closure', async () => {
		for (const mode of ['cancel', 'delay', 'regress', 'close']) {
			const f = fixture();
			try {
				const ticket = f.observer.snapshot(f.reply);
				if (mode === 'cancel') {
					ticket.cancel();
				}
				if (mode === 'delay') {
					f.advance(30001);
				}
				if (mode === 'regress') {
					f.rewind();
				}
				if (mode === 'close') {
					f.observer.close();
				}
				await ticket.applied();
				await f.observer.drain();
				assert.equal(f.proof(0), null, mode);
			} finally {
				f.observer.close();
			}
		}
	});
	it('rejects mismatched, unacknowledged, poor-quality and future cache versions', async () => {
		for (const mode of ['value', 'ack', 'quality', 'future']) {
			const f = fixture();
			try {
				const ticket = f.observer.snapshot(f.reply),
					state = f.states[f.ids[0]];
				if (mode === 'value') {
					state.val = 22;
				}
				if (mode === 'ack') {
					state.ack = false;
				}
				if (mode === 'quality') {
					state.q = 1;
				}
				if (mode === 'future') {
					state.ts = f.now + 1;
				}
				await ticket.applied();
				await f.observer.drain();
				assert.equal(f.proof(0), null, mode);
			} finally {
				f.observer.close();
			}
		}
	});
	it('expires proof according to arrival, never according to a later metadata write', async () => {
		const f = fixture();
		try {
			const received = f.now,
				ticket = f.observer.snapshot(f.reply);
			f.advance(20000);
			await ticket.applied();
			await f.observer.drain();
			assert.equal(f.proof(0), received);
			f.states[f.ids[0]].ts++;
			assert.equal(f.proof(0), null);
		} finally {
			f.observer.close();
		}
	});
	it('validates canonical selectors and does not retain object values as scalar proof', async () => {
		assert.throws(
			() =>
				createHmipPublicationEvidence(
					'hmip.8',
					[
						{
							stateId: 'hmip.8.groups.alpha.actualTemperature',
							path: ['groups', 'other', 'actualTemperature'],
						},
					],
					{ readState: async () => null, writeReceipt: async () => undefined },
				),
			/scope/,
		);
		const f = fixture();
		try {
			await f.observer
				.event({
					pushEventType: 'GROUP_CHANGED',
					group: { id: 'alpha', actualTemperature: { invalid: true } },
				})!
				.applied();
			await f.observer.drain();
			assert.deepEqual(f.batch().states, []);
		} finally {
			f.observer.close();
		}
	});
	it('bounds abandoned requests and coalesces an event burst without replaying superseded work', async () => {
		const f = fixture();
		try {
			const requests = Array.from({ length: 65 }, () => f.observer.beginSnapshot());
			await requests[0].received(f.reply).applied();
			await requests[64].received(f.reply).applied();
			const events = Array.from({ length: 1000 }, () =>
				f.observer.event({ pushEventType: 'GROUP_CHANGED', group: { id: 'alpha', actualTemperature: 20 } })!,
			);
			for (const event of events.reverse()) {
				await event.applied();
			}
			await f.observer.drain();
			assert.equal(f.writes, 1);
			assert.equal(f.batch().states.length, 3);
			assert(f.errors > 0);
			assert.equal(f.proof(0), f.now);
		} finally {
			f.observer.close();
		}
	});
	it('isolates cache, metadata and diagnostic failures from publication completion', async () => {
		const stateId = 'hmip.8.groups.alpha.actualTemperature';
		const observer = createHmipPublicationEvidence(
			'hmip.8',
			[{ stateId, path: hmipEvidencePath('hmip.8', stateId) }],
			{
				readState: () => Promise.reject(Error('cache_offline')),
				writeReceipt: () => Promise.reject(Error('metadata_offline')),
				error: () => {
					throw Error('diagnostics_offline');
				},
			},
		);
		try {
			await observer.snapshot({ groups: { alpha: { actualTemperature: 20 } } }).applied();
			await observer.drain();
		} finally {
			observer.close();
		}
	});
});
