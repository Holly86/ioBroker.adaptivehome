import { strict as assert } from 'node:assert';
import { createHmipPublicationEvidence, type HmipPublicationField } from './hmip-publication';
import { hmipBatchReceiptId, hmipEvidencePath } from './hmip-evidence';
import { passiveReceiptTime } from './passive-receipt';
import { hmipPassiveConnection } from './hmip-passive';
import { SourceConnections } from './sources';
import type { StateValue } from '../integrations/registry';

describe('Explicit HmIP valve publication representation and freshness', () => {
	function fixture(publicationValue?: HmipPublicationField['publicationValue']) {
		let now = 100000;
		const backend = 'hmip.42',
			valve = `${backend}.devices.example.channels.1.valvePosition`,
			temperature = `${backend}.groups.example.actualTemperature`,
			receipt = hmipBatchReceiptId(backend);
		const states: Record<string, StateValue> = {
			[valve]: { val: 72, ts: now, lc: now, ack: true, q: 0 },
			[temperature]: { val: 21, ts: now, lc: now, ack: true, q: 0 },
			[`${backend}.info.connection`]: { val: true, ts: now, ack: true },
		};
		const observer = createHmipPublicationEvidence(
			backend,
			[
				{ stateId: valve, path: hmipEvidencePath(backend, valve), publicationValue },
				{ stateId: temperature, path: hmipEvidencePath(backend, temperature) },
			],
			{
				readState: async id => states[id] ?? null,
				writeReceipt: async (id, json) => {
					assert.equal(id, receipt);
					states[id] = { val: json, ts: now, ack: true };
				},
			},
			() => now,
		);
		const document = (value: unknown) => ({
			devices: { example: { functionalChannels: { 1: { valvePosition: value } } } },
			groups: { example: { actualTemperature: 21 } },
		});
		const event = (value: unknown) =>
			observer.event({
				pushEventType: 'DEVICE_CHANGED',
				device: { id: 'example', functionalChannels: { 1: { valvePosition: value } } },
			})!;
		const proof = () => passiveReceiptTime(valve, states[valve], states[receipt] ?? null, now);
		return {
			backend,
			valve,
			temperature,
			receipt,
			states,
			observer,
			document,
			event,
			proof,
			advance: (ms = 10) => (now += ms),
			get now() {
				return now;
			},
		};
	}
	async function apply(f: ReturnType<typeof fixture>, value: unknown): Promise<void> {
		const ticket = f.observer.snapshot(f.document(value));
		f.advance();
		await ticket.applied();
		await f.observer.drain();
	}

	it('matches the exact maintained percent publication for zero, partial and fully open valves', async () => {
		for (const raw of [0, 0.09, 0.29, 0.72, 1]) {
			const f = fixture('fractionToPercent');
			try {
				f.states[f.valve].val = raw * 100;
				const received = f.now;
				await apply(f, raw);
				assert.equal(f.proof(), received);
				const batch = JSON.parse(f.states[f.receipt].val as string);
				assert.equal(batch.states.find((s: { stateId: string }) => s.stateId === f.valve).value, raw * 100);
				assert.equal(batch.states.length, 2);
			} finally {
				f.observer.close();
			}
		}
	});
	it('requires explicit opt-in and preserves legacy identity publishers', async () => {
		for (const mode of [undefined, 'identity'] as const) {
			const f = fixture(mode);
			try {
				await apply(f, 0.72);
				assert.equal(f.proof(), null);
				f.states[f.valve].val = 0.72;
				await apply(f, 0.72);
				assert.equal(f.proof(), f.now - 10);
			} finally {
				f.observer.close();
			}
		}
	});
	it('rejects invalid raw fractions without falling back to the cache value', async () => {
		for (const value of [-0.01, 1.01, 72, '0.72', false, null, {}, [], NaN, Infinity]) {
			const f = fixture('fractionToPercent');
			try {
				await apply(f, 0.72);
				assert(f.proof() !== null);
				f.advance();
				await f.event(value).applied();
				await f.observer.drain();
				assert.equal(f.proof(), null, JSON.stringify(value));
			} finally {
				f.observer.close();
			}
		}
	});
	it('does not round, double-scale or accept a different cached percent', async () => {
		for (const [raw, cache] of [
			[0.72, 71],
			[0.72, 0.72],
			[1, 10000],
			[0.29, 29],
		]) {
			const f = fixture('fractionToPercent');
			try {
				f.states[f.valve].val = cache;
				await apply(f, raw);
				assert.equal(f.proof(), null);
			} finally {
				f.observer.close();
			}
		}
	});
	it('retains acknowledgement, quality and exact cache-version requirements after conversion', async () => {
		for (const failure of ['ack', 'quality', 'future', 'version']) {
			const f = fixture('fractionToPercent');
			try {
				if (failure === 'ack') {
					f.states[f.valve].ack = false;
				}
				if (failure === 'quality') {
					f.states[f.valve].q = 1;
				}
				if (failure === 'future') {
					f.states[f.valve].ts = f.now + 100;
				}
				await apply(f, 0.72);
				if (failure === 'version') {
					assert(f.proof() !== null);
					f.states[f.valve].ts++;
				}
				assert.equal(f.proof(), null, failure);
			} finally {
				f.observer.close();
			}
		}
	});
	it('keeps normalized push evidence when an older full response completes later', async () => {
		const f = fixture('fractionToPercent');
		try {
			const read = f.observer.beginSnapshot();
			f.advance();
			f.states[f.valve] = { val: 9, ts: f.now, ack: true };
			const received = f.now;
			await f.event(0.09).applied();
			f.advance();
			await read.received(f.document(0.72)).applied();
			await f.observer.drain();
			assert.equal(f.proof(), received);
			assert.equal(
				JSON.parse(f.states[f.receipt].val as string).states.find(
					(s: { stateId: string }) => s.stateId === f.valve,
				).value,
				9,
			);
		} finally {
			f.observer.close();
		}
	});
	it('does not renew an omitted valve field and revokes explicit null or removal', async () => {
		const f = fixture('fractionToPercent');
		try {
			await apply(f, 0.72);
			const received = f.proof();
			f.advance(60000);
			assert.equal(
				f.observer.event({
					pushEventType: 'DEVICE_CHANGED',
					device: { id: 'example', functionalChannels: { 1: { valveState: 'OPEN' } } },
				}),
				null,
			);
			await f.observer.drain();
			assert.equal(f.proof(), received);
			await f.event(null).applied();
			await f.observer.drain();
			assert.equal(f.proof(), null);
			await apply(f, 0.72);
			await f.observer.event({ pushEventType: 'DEVICE_REMOVED', device: { id: 'example' } })!.applied();
			await f.observer.drain();
			assert.equal(f.proof(), null);
		} finally {
			f.observer.close();
		}
	});
	it('limits the conversion to canonical device valve selectors', () => {
		for (const stateId of [
			'hmip.42.groups.example.valvePosition',
			'hmip.42.devices.example.channels.1.valveActualTemperature',
		]) {
			assert.throws(
				() =>
					createHmipPublicationEvidence(
						'hmip.42',
						[
							{
								stateId,
								path: hmipEvidencePath('hmip.42', stateId),
								publicationValue: 'fractionToPercent',
							},
						],
						{ readState: async () => null, writeReceipt: async () => undefined },
					),
				/value_scope/,
			);
		}
	});
	it('preserves receipt expiry through the real source compiler, including later unrelated pushes', async () => {
		const f = fixture('fractionToPercent');
		try {
			const received = f.now;
			await apply(f, 0.72);
			const c = hmipPassiveConnection({
				id: 'passive',
				backend: f.backend,
				enabled: true,
				receipts: { [f.valve]: f.receipt, [f.temperature]: f.receipt },
				fields: [
					{ key: 'valve', stateId: f.valve, type: 'number', scale: 0.01, min: 0, max: 1 },
					{ key: 'temperature', stateId: f.temperature, type: 'number' },
				],
			});
			let forbiddenCalls = 0;
			const forbidden = async (): Promise<never> => {
				forbiddenCalls++;
				throw Error('network_forbidden');
			};
			const read = async () => {
				const source = new SourceConnections(
					'adaptivehome.9',
					{
						readState: async id => f.states[id] ?? null,
						readFile: forbidden,
						getJSON: forbidden,
						readBackend: forbidden,
					},
					() => f.now,
				);
				await source.refresh([c]);
				return source;
			};
			assert.equal((await read()).read('adaptivehome.9.connections.passive.valve')?.val, 0.72);
			f.advance(180000 - (f.now - received));
			assert.equal((await read()).read('adaptivehome.9.connections.passive.valve')?.q, 0);
			f.advance(1);
			f.states[f.temperature].ts = f.now;
			await f.observer
				.event({ pushEventType: 'GROUP_CHANGED', group: { id: 'example', actualTemperature: 21 } })!
				.applied();
			await f.observer.drain();
			const source = await read();
			assert.equal(source.read('adaptivehome.9.connections.passive.valve')?.val, null);
			assert.equal(source.read('adaptivehome.9.connections.passive.temperature')?.val, 21);
			assert.equal(f.proof(), received);
			assert.equal(forbiddenCalls, 0);
		} finally {
			f.observer.close();
		}
	});
});
