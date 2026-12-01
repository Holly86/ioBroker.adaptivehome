import { strict as assert } from 'node:assert';
import { createHmipPublicationEvidence } from './hmip-publication';
import { hmipBatchReceiptId, hmipEvidencePath } from './hmip-evidence';
import { hmipPassiveConnection } from './hmip-passive';
import { SourceConnections } from './sources';
import type { StateValue } from '../integrations/registry';

describe('HmIP freshness requirements under ordinary sparse push delivery', () => {
	function fixture() {
		let now = 1000000,
			forbiddenCalls = 0;
		const backend = 'hmip.31',
			id = `${backend}.groups.example.actualTemperature`,
			other = `${backend}.groups.other.actualTemperature`,
			receipt = hmipBatchReceiptId(backend);
		const states: Record<string, StateValue> = {
			[id]: { val: 21, ts: now, lc: now, ack: true },
			[other]: { val: 19, ts: now, lc: now, ack: true },
			[`${backend}.info.connection`]: { val: true, ts: now, ack: true },
		};
		const observer = createHmipPublicationEvidence(
			backend,
			[id, other].map(stateId => ({
				stateId,
				path: hmipEvidencePath(backend, stateId),
			})),
			{
				readState: async key => states[key] ?? null,
				writeReceipt: async (key, json) => {
					states[key] = { val: json, ts: now, ack: true };
				},
			},
			() => now,
		);
		const push = async (second = false) => {
			const key = second ? other : id;
			states[key].ts = now;
			await observer
				.event({
					pushEventType: 'GROUP_CHANGED',
					group: {
						id: second ? 'other' : 'example',
						actualTemperature: states[key].val,
					},
				})!
				.applied();
			await observer.drain();
		};
		const read = async (maxAgeMs = 180000) => {
			const connection = hmipPassiveConnection({
				id: 'existing',
				backend,
				enabled: true,
				maxAgeMs,
				receipts: { [id]: receipt },
				fields: [{ key: 'temperature', stateId: id, type: 'number' }],
			});
			const forbidden = async (): Promise<never> => {
				forbiddenCalls++;
				throw Error('cloud_or_backend_forbidden');
			};
			const source = new SourceConnections(
				'adaptivehome.9',
				{
					readState: async key => states[key] ?? null,
					readFile: forbidden,
					getJSON: forbidden,
					readBackend: forbidden,
				},
				() => now,
			);
			await source.refresh([connection]);
			return {
				value: source.read('adaptivehome.9.connections.existing.temperature'),
				proof: source.read('adaptivehome.9.connections.existing.temperature.verifiedAt'),
			};
		};
		return {
			observer,
			states,
			id,
			backend,
			receipt,
			read,
			push,
			advance: (ms: number) => (now += ms),
			get now() {
				return now;
			},
			get forbiddenCalls() {
				return forbiddenCalls;
			},
		};
	}
	it('exposes genuine availability gaps when ordinary four-, five- or fifteen-minute publications exceed a three-minute requirement', async () => {
		for (const interval of [240000, 300000, 900000]) {
			const f = fixture();
			try {
				const first = f.now;
				await f.push();
				assert.equal((await f.read()).value?.val, 21);
				f.advance(180001);
				assert.equal((await f.read()).value?.val, null);
				f.advance(interval - 180001);
				await f.push();
				const result = await f.read();
				assert.equal(result.value?.val, 21);
				assert.equal(result.value?.ts, first);
				assert.equal(result.proof?.val, f.now);
				assert.equal(f.forbiddenCalls, 0);
			} finally {
				f.observer.close();
			}
		}
	});
	it('does not renew quiet settings by local polling, online heartbeats or another entity publication', async () => {
		const f = fixture();
		try {
			const received = f.now;
			await f.push();
			for (let i = 0; i < 10; i++) {
				f.advance(60000);
				f.states[`${f.backend}.info.connection`].ts = f.now;
				await f.push(true);
				const result = await f.read();
				if (i >= 3) {
					assert.equal(result.value?.val, null);
				} else {
					assert.equal(result.proof?.val, received);
				}
			}
			assert.equal(f.forbiddenCalls, 0);
		} finally {
			f.observer.close();
		}
	});
	it('permits separately configured evidence budgets without silently changing the existing requirement', async () => {
		const f = fixture();
		try {
			await f.push();
			f.advance(240000);
			assert.equal((await f.read()).value?.val, null);
			assert.equal((await f.read(300000)).value?.val, 21);
			f.advance(60001);
			assert.equal((await f.read(300000)).value?.val, null);
			assert.equal((await f.read()).value?.val, null);
			assert.equal(f.forbiddenCalls, 0);
		} finally {
			f.observer.close();
		}
	});
	it('does not treat a metadata session replacement as a fresh report of an unchanged field', async () => {
		const f = fixture();
		try {
			await f.push();
			assert.equal((await f.read()).value?.val, 21);
			const next = createHmipPublicationEvidence(
				f.backend,
				[{ stateId: f.id, path: hmipEvidencePath(f.backend, f.id) }],
				{
					readState: async key => f.states[key] ?? null,
					writeReceipt: async (key, json) => {
						f.states[key] = { val: json, ts: f.now, ack: true };
					},
				},
				() => f.now,
			);
			try {
				await next.drain();
				assert.equal((await f.read()).value?.val, null);
			} finally {
				next.close();
			}
			assert.equal(f.forbiddenCalls, 0);
		} finally {
			f.observer.close();
		}
	});
});
