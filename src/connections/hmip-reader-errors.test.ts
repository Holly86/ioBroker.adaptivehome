import { strict as assert } from 'node:assert';
import { createHmipPublicationEvidence } from './hmip-publication';
import { hmipEvidencePath } from './hmip-evidence';
import type { HmipEvidenceError } from './hmip-evidence';
import type { StateValue } from '../integrations/registry';

describe('Passive publication reader failure recovery', () => {
	it('does not classify a successful late completion of a retired session as an application timeout', async () => {
		let now = 100000;
		const id = 'hmip.42.groups.a.actualTemperature',
			errors: (HmipEvidenceError | undefined)[] = [];
		let resolve!: (s: StateValue) => void;
		const state = new Promise<StateValue>(yes => {
			resolve = yes;
		});
		const observer = createHmipPublicationEvidence(
			'hmip.42',
			[{ stateId: id, path: hmipEvidencePath('hmip.42', id) }],
			{ readState: () => state, writeReceipt: async () => undefined, error: code => errors.push(code) },
			() => now,
		);
		const work = observer.snapshot({ groups: { a: { actualTemperature: 20 } } }).applied();
		observer.close();
		now += 31000;
		resolve({ val: 20, ts: now, ack: true });
		await work;
		assert.deepEqual(errors, []);
	});
	it('retains failed metadata writes for the next explicit drain without a retry loop or renewed source time', async () => {
		let now = 100000,
			fail = true,
			writes = 0;
		const errors: (HmipEvidenceError | undefined)[] = [],
			id = 'hmip.42.groups.zone.actualTemperature';
		let batch: { states: { receivedAt: number }[] } | undefined;
		const observer = createHmipPublicationEvidence(
			'hmip.42',
			[{ stateId: id, path: hmipEvidencePath('hmip.42', id) }],
			{
				readState: async () => ({ val: 20, ts: 1000, ack: true }),
				writeReceipt: async (_, json) => {
					writes++;
					if (fail) {
						throw Error('secret');
					}
					batch = JSON.parse(json);
				},
				error: code => errors.push(code),
			},
			() => now,
		);
		try {
			await observer.snapshot({ groups: { zone: { actualTemperature: 20 } } }).applied();
			await observer.drain();
			assert.equal(writes, 1);
			assert.deepEqual(errors, ['receipt_write']);
			fail = false;
			now += 1000;
			await observer.drain();
			assert.equal(writes, 2);
			assert.equal(batch?.states[0].receivedAt, 100000);
		} finally {
			observer.close();
		}
	});
	it('classifies a failed field read while preserving other fields and omits unnecessary cache reads for absent full-snapshot fields', async () => {
		const ids = [
				'hmip.42.groups.a.actualTemperature',
				'hmip.42.groups.b.actualTemperature',
				'hmip.42.groups.c.actualTemperature',
			],
			errors: (HmipEvidenceError | undefined)[] = [],
			reads: string[] = [];
		let batch: { states: { stateId: string }[] } | undefined;
		const observer = createHmipPublicationEvidence(
			'hmip.42',
			ids.map(stateId => ({ stateId, path: hmipEvidencePath('hmip.42', stateId) })),
			{
				readState: async id => {
					reads.push(id);
					if (id === ids[0]) {
						throw Error('secret');
					}
					return { val: 21, ts: 1000, ack: true };
				},
				writeReceipt: async (_, json) => {
					batch = JSON.parse(json);
				},
				error: code => errors.push(code),
			},
			() => 100000,
		);
		try {
			await observer
				.snapshot({ groups: { a: { actualTemperature: 20 }, b: { actualTemperature: 21 } } })
				.applied();
			await observer.drain();
			assert.deepEqual(errors, ['state_read_failed']);
			assert.deepEqual(reads, ids.slice(0, 2));
			assert.deepEqual(
				batch?.states.map(s => s.stateId),
				[ids[1]],
			);
		} finally {
			observer.close();
		}
	});
	it('uses the completed local verification time for cache publication without moving original receipt time', async () => {
		let now = 100000;
		const id = 'hmip.42.groups.a.actualTemperature';
		let batch: { states: { receivedAt: number; appliedAt: number; stateTs: number }[] } | undefined;
		const observer = createHmipPublicationEvidence(
			'hmip.42',
			[{ stateId: id, path: hmipEvidencePath('hmip.42', id) }],
			{
				readState: async () => {
					now += 5;
					return { val: 20, ts: now, ack: true };
				},
				writeReceipt: async (_, json) => {
					batch = JSON.parse(json);
				},
			},
			() => now,
		);
		try {
			await observer.snapshot({ groups: { a: { actualTemperature: 20 } } }).applied();
			await observer.drain();
			assert.equal(batch?.states[0].receivedAt, 100000);
			assert.equal(batch?.states[0].stateTs, 100005);
			assert.equal(batch?.states[0].appliedAt, 100005);
		} finally {
			observer.close();
		}
	});
	it('ignores a rejected in-flight cache read after close rather than reporting a new live fault', async () => {
		const id = 'hmip.42.groups.a.actualTemperature',
			errors: (HmipEvidenceError | undefined)[] = [];
		let reject!: (e: Error) => void;
		const state = new Promise<StateValue>((_, no) => {
			reject = no;
		});
		const observer = createHmipPublicationEvidence(
			'hmip.42',
			[{ stateId: id, path: hmipEvidencePath('hmip.42', id) }],
			{ readState: () => state, writeReceipt: async () => undefined, error: code => errors.push(code) },
			() => 100000,
		);
		const work = observer.snapshot({ groups: { a: { actualTemperature: 20 } } }).applied();
		observer.close();
		reject(Error('session gone'));
		await work;
		assert.deepEqual(errors, []);
	});
});
