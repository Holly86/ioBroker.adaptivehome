import { strict as assert } from 'node:assert';
import { hmipPassiveConnection } from './hmip-passive';
import { SourceConnections } from './sources';
import type { StateValue } from '../integrations/registry';

describe('Explicit passive field and guard evidence limits', () => {
	it('reads persisted legacy outputs that omit all additive freshness options', async () => {
		const f = fixture();
		for (const o of f.connection.outputs) {
			delete o.evidenceRequirements;
			delete o.maxAgeMs;
		}
		await f.read();
		assert.equal(f.value('temperature')?.val, 20);
		assert.deepEqual(f.source.errors, {});
	});
	function fixture() {
		let now = 1000000,
			failed = false;
		const root = 'hmip.42',
			temp = `${root}.groups.zone.actualTemperature`,
			profile = `${root}.groups.zone.activeProfile`,
			reach = `${root}.devices.sensor.unreach`;
		const states: Record<string, StateValue> = {
			[temp]: { val: 20, ts: now, lc: now - 100, ack: true },
			[profile]: { val: 'PROFILE_1', ts: now, ack: true },
			[reach]: { val: false, ts: now, ack: true },
			[`${root}.info.connection`]: { val: true, ts: now, ack: true },
		};
		const connection = hmipPassiveConnection({
			id: 'passive',
			backend: root,
			enabled: true,
			intervalMs: 1000,
			maxAgeMs: 180000,
			fields: [
				{
					key: 'temperature',
					stateId: temp,
					type: 'number',
					maxAgeMs: 900000,
					guards: [{ stateId: reach, equals: false, maxAgeMs: 300000 }],
				},
				{ key: 'profile', stateId: profile, type: 'string', maxAgeMs: 3600000 },
				{ key: 'strictTemperature', stateId: temp, type: 'number' },
			],
		});
		const forbidden = async (): Promise<never> => {
			throw Error('network_forbidden');
		};
		const source = new SourceConnections(
			'adaptivehome.9',
			{
				readState: async id => {
					if (failed && id === temp) {
						throw Error('private token must not escape');
					}
					return states[id] ?? null;
				},
				readFile: forbidden,
				getJSON: forbidden,
				readBackend: forbidden,
			},
			() => now,
		);
		return {
			connection,
			source,
			states,
			temp,
			profile,
			reach,
			advance: (ms: number) => (now += ms),
			fail: () => {
				failed = true;
			},
			recover: () => {
				failed = false;
			},
			read: () => source.refresh([connection]),
			value: (key: string) => source.read(`adaptivehome.9.connections.passive.${key}`),
			proof: (key: string) => source.read(`adaptivehome.9.connections.passive.${key}.verifiedAt`),
			get now() {
				return now;
			},
		};
	}
	it('uses explicit field limits without renewing receipt or event times and leaves default strict', async () => {
		const f = fixture();
		await f.read();
		const proof = f.proof('profile')?.val;
		f.advance(240000);
		await f.read();
		assert.equal(f.value('temperature')?.val, 20);
		assert.equal(f.value('strictTemperature')?.val, null);
		assert.deepEqual(f.source.evidence['adaptivehome.9.connections.passive.strictTemperature'], {
			quality: 'stale',
			reason: 'report_expired',
			maxAgeMs: 180000,
			reportedAt: 1000000,
			reportedValue: 20,
		});
		assert.equal(f.value('profile')?.val, 'PROFILE_1');
		assert.equal(f.proof('profile')?.val, proof);
		assert.equal(f.value('temperature')?.ts, 999900);
		f.advance(3600000);
		await f.read();
		assert.equal(f.value('profile')?.val, null);
	});
	it('expires a silent reachability guard even when the guarded measurement reports again', async () => {
		const f = fixture();
		await f.read();
		f.advance(300001);
		f.states[f.temp].ts = f.now;
		await f.read();
		assert.equal(f.value('temperature')?.val, null);
		assert.equal(f.source.evidence['adaptivehome.9.connections.passive.temperature'].reason, 'guard_expired');
		assert.equal(f.value('strictTemperature')?.val, 20);
		f.advance(1000);
		f.states[f.reach].ts = f.now;
		await f.read();
		assert.equal(f.value('temperature')?.val, 20);
	});
	it('isolates local input read failures, exposes only finite diagnostic codes and recovers on the next local read', async () => {
		const f = fixture();
		await f.read();
		f.fail();
		f.advance(1000);
		await f.read();
		assert.equal(f.value('temperature')?.val, null);
		assert.equal(f.value('profile')?.val, 'PROFILE_1');
		assert.deepEqual(Object.values(f.source.inputErrors.passive), [{ code: 'source_unavailable' }]);
		assert(!JSON.stringify(f.source.inputErrors).includes('token'));
		f.recover();
		f.advance(1000);
		await f.read();
		assert.equal(f.value('temperature')?.val, 20);
		assert.equal(f.source.inputErrors.passive, undefined);
	});
	it('requires every aggregate member, plus fresh acknowledged guard evidence', async () => {
		const f = fixture();
		const c = hmipPassiveConnection({
			id: 'aggregate',
			backend: 'hmip.42',
			enabled: true,
			maxAgeMs: 180000,
			fields: [
				{
					key: 'maximum',
					stateIds: [f.temp, 'hmip.42.groups.other.actualTemperature'],
					aggregate: 'maximum',
					type: 'number',
					maxAgeMs: 900000,
					guards: [{ stateId: f.reach, equals: false, maxAgeMs: 300000 }],
				},
			],
		});
		await f.source.refresh([c]);
		assert.equal(f.source.read('adaptivehome.9.connections.aggregate.maximum')?.val, null);
	});
});
