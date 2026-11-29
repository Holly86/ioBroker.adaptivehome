import { strict as assert } from 'node:assert';
import { attachHmipEvidence, hmipEvidencePath, hmipBatchReceiptId } from './hmip-evidence';
import { hmipPassiveConnection } from './hmip-passive';
import { SourceConnections } from './sources';
import type { StateValue } from '../integrations/registry';
import { passiveReceiptTime } from './passive-receipt';

describe('Passive HmIP receipt evidence', () => {
	it('preserves the existing API receiver, arguments and cooldown rejection without any evidence I/O', async () => {
		const backend = 'hmip.8',
			id = `${backend}.groups.room.actualTemperature`,
			failure = Error('existing_cooldown');
		const body = { existing: true },
			options = { timeout: 15000 };
		let calls = 0;
		const api = {
			callRestApi: async function (this: unknown, endpoint: string, b: unknown, o: unknown) {
				assert.equal(this, api);
				assert.equal(endpoint, 'home/getCurrentState');
				assert.equal(b, body);
				assert.equal(o, options);
				calls++;
				throw failure;
			},
		};
		const observer = attachHmipEvidence(api, backend, [{ stateId: id, path: hmipEvidencePath(backend, id) }], {
			readState: async () => assert.fail('no cache read on rejected response'),
			writeReceipt: async () => assert.fail('no receipt on rejected response'),
		});
		await assert.rejects(api.callRestApi('home/getCurrentState', body, options), error => error === failure);
		await observer.drain();
		assert.equal(calls, 1);
		observer.close();
	});
	it('does not certify a cached state that changed after the ordinary request began', async () => {
		const backend = 'hmip.8',
			id = `${backend}.groups.room.actualTemperature`;
		let now = 1000,
			batch: { states: unknown[] } | undefined;
		const api = {
			callRestApi: async (_endpoint: string) => {
				now += 2;
				return { groups: { room: { actualTemperature: 21 } } };
			},
		};
		const observer = attachHmipEvidence(
			api,
			backend,
			[{ stateId: id, path: hmipEvidencePath(backend, id) }],
			{
				readState: async () => ({ val: 21, ts: 1001, ack: true }),
				writeReceipt: async (_id, json) => {
					batch = JSON.parse(json);
				},
			},
			() => now,
		);
		await api.callRestApi('home/getCurrentState');
		await observer.drain();
		assert.deepEqual(batch?.states, []);
		observer.close();
	});
	it('batches a full response into one metadata write, omits failed fields and reads the batch once', async () => {
		const backend = 'hmip.8',
			now = 1000000,
			receipt = hmipBatchReceiptId(backend);
		const fields = Array.from({ length: 60 }, (_, n) => ({
			stateId: `${backend}.groups.room${n}.actualTemperature`,
			path: ['groups', `room${n}`, 'actualTemperature'],
		}));
		const states: Record<string, StateValue> = Object.fromEntries(
			fields.map(f => [f.stateId, { val: 21, ts: 1000, lc: 500, ack: true }]),
		);
		states[`${backend}.info.connection`] = { val: true, ts: 1000, ack: true };
		const reply = { groups: Object.fromEntries(fields.map((_, n) => [`room${n}`, { actualTemperature: 21 }])) };
		let writes = 0,
			receiptReads = 0;
		const api = { callRestApi: async () => reply };
		const observer = attachHmipEvidence(
			api,
			backend,
			fields,
			{
				readState: async id => {
					if (id === fields[59].stateId) {
						throw Error('isolated_read_failure');
					}
					return states[id];
				},
				writeReceipt: async (id, val) => {
					writes++;
					states[id] = { val, ts: now, ack: true };
				},
			},
			() => now,
		);
		await (api as { callRestApi(endpoint: string): Promise<unknown> }).callRestApi('home/getCurrentState');
		await observer.drain();
		assert.equal(writes, 1);
		const batch = JSON.parse(states[receipt].val as string);
		assert.equal(batch.states.length, 59);
		const connection = hmipPassiveConnection({
			id: 'batch',
			backend,
			enabled: true,
			receipts: Object.fromEntries(fields.map(f => [f.stateId, receipt])),
			fields: fields.map((f, n) => ({ key: `t${n}`, stateId: f.stateId, type: 'number' as const })),
		});
		const forbidden = async (): Promise<never> => {
			throw Error('network_forbidden');
		};
		const sources = new SourceConnections(
			'adaptivehome.9',
			{
				readState: async id => {
					if (id === receipt) {
						receiptReads++;
					}
					return states[id] ?? null;
				},
				readFile: forbidden,
				getJSON: forbidden,
				readBackend: forbidden,
			},
			() => now,
		);
		await sources.refresh([connection]);
		assert.equal(receiptReads, 1);
		assert.equal(sources.read('adaptivehome.9.connections.batch.t0')?.val, 21);
		assert.equal(sources.read('adaptivehome.9.connections.batch.t59')?.val, null);
		batch.states.push(batch.states[0]);
		states[receipt].val = JSON.stringify(batch);
		assert.equal(passiveReceiptTime(fields[0].stateId, states[fields[0].stateId], states[receipt], now), null);
		observer.close();
	});
	it('coalesces pending responses and fences publication after close or a newer request', async () => {
		const backend = 'hmip.8',
			id = `${backend}.groups.room.actualTemperature`;
		let release: ((s: StateValue) => void) | undefined,
			reads = 0;
		const receipts: string[] = [],
			cached = { val: 21, ts: 10, ack: true };
		const api = { callRestApi: async (_endpoint: string) => ({ groups: { room: { actualTemperature: 21 } } }) };
		const observer = attachHmipEvidence(
			api,
			backend,
			[{ stateId: id, path: hmipEvidencePath(backend, id) }],
			{
				readState: async () => {
					reads++;
					return reads === 1
						? new Promise<StateValue>(r => {
								release = r;
							})
						: cached;
				},
				writeReceipt: async (_id, json) => {
					receipts.push(json);
				},
			},
			() => 1000,
		);
		await api.callRestApi('home/getCurrentState');
		await api.callRestApi('home/getCurrentState');
		await api.callRestApi('home/getCurrentState');
		release!(cached);
		await observer.drain();
		assert.equal(reads, 2);
		assert.equal(receipts.length, 1);
		observer.close();
		const closed = attachHmipEvidence(
			api,
			backend,
			[{ stateId: id, path: hmipEvidencePath(backend, id) }],
			{
				readState: async () =>
					new Promise<StateValue>(r => {
						release = r;
					}),
				writeReceipt: async () => assert.fail('closed write'),
			},
			() => 1000,
		);
		await api.callRestApi('home/getCurrentState');
		closed.close();
		release!(cached);
		await closed.drain();
	});
	function fixture() {
		let now = 1000000,
			calls = 0;
		const backend = 'hmip.7',
			id = `${backend}.groups.room.actualTemperature`,
			receipt = hmipBatchReceiptId(backend);
		const states: Record<string, StateValue> = {
			[id]: { val: 21, ts: 1000, lc: 500, ack: true },
			[`${backend}.info.connection`]: { val: true, ts: 1000, ack: true },
		};
		const reply = { groups: { room: { actualTemperature: 21 } } };
		const api = {
			callRestApi: async (_endpoint: string, ..._args: unknown[]): Promise<unknown> => {
				calls++;
				return reply;
			},
		};
		const observed = attachHmipEvidence(
			api,
			backend,
			[{ stateId: id, path: hmipEvidencePath(backend, id) }],
			{
				readState: async key => states[key] ?? null,
				writeReceipt: async (key, val) => {
					states[key] = { val, ack: true, ts: now };
				},
			},
			() => now,
		);
		const connection = hmipPassiveConnection({
			id: 'passive',
			backend,
			enabled: true,
			intervalMs: 1000,
			maxAgeMs: 30000,
			receipts: { [id]: receipt },
			fields: [{ key: 'temperature', stateId: id, type: 'number', unit: '°C' }],
		});
		const forbidden = async (): Promise<never> => {
			throw Error('extra_request_forbidden');
		};
		const source = new SourceConnections(
			'adaptivehome.9',
			{
				readState: async key => states[key] ?? null,
				readFile: forbidden,
				readBackend: forbidden,
				getJSON: forbidden,
			},
			() => now,
		);
		return {
			states,
			api,
			observed,
			connection,
			source,
			id,
			receipt,
			reply,
			advance: (ms: number) => (now += ms),
			get calls() {
				return calls;
			},
			get now() {
				return now;
			},
			prefix: 'adaptivehome.9.connections.passive.temperature',
		};
	}
	it('makes no startup request, and confirms an unchanged value only from an already existing response', async () => {
		const f = fixture();
		await f.source.refresh([f.connection]);
		assert.equal(f.calls, 0);
		assert.equal(f.source.read(f.prefix)?.val, null);
		const reply = await f.api.callRestApi('home/getCurrentState', { unchanged: true });
		assert.equal(reply, f.reply);
		await f.observed.drain();
		f.advance(1000);
		await f.source.refresh([f.connection]);
		assert.equal(f.calls, 1);
		assert.equal(f.source.read(f.prefix)?.val, 21);
		assert.equal(f.source.read(f.prefix)?.ts, 500);
		assert.equal(f.source.read(`${f.prefix}.verifiedAt`)?.val, 1000000);
		f.advance(31000);
		await f.source.refresh([f.connection]);
		assert.equal(f.source.read(f.prefix)?.val, null);
		assert.equal(f.calls, 1);
		f.observed.close();
	});
	it('rejects wrong values, versions, fields, future receipts and unconfirmed receipt states', async () => {
		for (const kind of ['value', 'version', 'field', 'future', 'ack']) {
			const f = fixture();
			await f.api.callRestApi('home/getCurrentState');
			await f.observed.drain();
			const s = f.states[f.receipt],
				r = JSON.parse(s.val as string);
			if (kind === 'value') {
				r.states[0].value = 22;
			}
			if (kind === 'version') {
				r.states[0].stateTs++;
			}
			if (kind === 'field') {
				r.states[0].stateId = 'hmip.7.groups.other.actualTemperature';
			}
			if (kind === 'future') {
				r.receivedAt = f.now + 10000;
			}
			if (kind === 'ack') {
				s.ack = false;
			}
			s.val = JSON.stringify(r);
			f.advance(1000);
			await f.source.refresh([f.connection]);
			assert.equal(f.source.read(f.prefix)?.val, null, kind);
			f.observed.close();
		}
	});
	it('revokes a previous receipt when a complete response omits or contradicts the field', async () => {
		const f = fixture();
		await f.api.callRestApi('home/getCurrentState');
		await f.observed.drain();
		f.reply.groups.room.actualTemperature = 22;
		f.advance(1000);
		await f.api.callRestApi('home/getCurrentState');
		await f.observed.drain();
		await f.source.refresh([f.connection]);
		assert.equal(f.source.read(f.prefix)?.val, null);
		f.observed.close();
	});
	it('ignores a superseded in-flight read and restores the original API without altering its errors', async () => {
		const f = fixture();
		f.observed.close();
		const waiting: ((v: unknown) => void)[] = [];
		f.api.callRestApi = async () => new Promise(r => waiting.push(r));
		const original = f.api.callRestApi;
		const observer = attachHmipEvidence(
			f.api,
			'hmip.7',
			[{ stateId: f.id, path: hmipEvidencePath('hmip.7', f.id) }],
			{
				readState: async () => f.states[f.id],
				writeReceipt: async (id, val) => {
					f.states[id] = { val, ts: f.now, ack: true };
				},
			},
			() => f.now,
		);
		const first = f.api.callRestApi('home/getCurrentState'),
			second = f.api.callRestApi('home/getCurrentState');
		waiting[1](f.reply);
		await second;
		await observer.drain();
		const accepted = f.states[f.receipt].val;
		waiting[0]({ groups: { room: { actualTemperature: 22 } } });
		await first;
		await observer.drain();
		assert.equal(f.states[f.receipt].val, accepted);
		observer.close();
		assert.equal(f.api.callRestApi, original);
	});
	it('does not observe unrelated API responses, or let optional persistence failures fail the owner', async () => {
		const f = fixture();
		await f.api.callRestApi('group/heating/getProfile');
		await f.observed.drain();
		assert.equal(f.states[f.receipt], undefined);
		f.observed.close();
		const observer = attachHmipEvidence(
			f.api,
			'hmip.7',
			[{ stateId: f.id, path: hmipEvidencePath('hmip.7', f.id) }],
			{
				readState: async () => {
					throw Error('db_offline');
				},
				writeReceipt: async () => assert.fail(),
				error: () => {
					throw Error('logger_offline');
				},
			},
			() => f.now,
		);
		assert.equal(await f.api.callRestApi('home/getCurrentState'), f.reply);
		await observer.drain();
		observer.close();
	});
	it('rejects a sibling-field receipt selector and a foreign receipt namespace', () => {
		const f = fixture();
		f.observed.close();
		assert.throws(
			() =>
				attachHmipEvidence(
					f.api,
					'hmip.7',
					[{ stateId: f.id, path: ['groups', 'room', 'setPointTemperature'] }],
					{ readState: async () => null, writeReceipt: async () => undefined },
				),
			/scope/,
		);
		assert.throws(
			() =>
				hmipPassiveConnection({
					id: 'bad',
					backend: 'hmip.7',
					fields: [{ key: 't', stateId: f.id, type: 'number' }],
					receipts: { [f.id]: 'other.0.receipt' },
				}),
			/receipt_scope/,
		);
	});
});
