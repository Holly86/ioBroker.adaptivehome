import { strict as assert } from 'node:assert';
import { SourceConnections } from './sources';
import { connectionSchema } from './schema';

describe('Hue light identity and device-level evidence', () => {
	const uniqueId = '00:11:22:33:44:55:66:77-01';
	const light = (reachable = true, on = false) => ({
		uniqueid: uniqueId,
		name: 'Anonymous lamp',
		state: { reachable, on },
	});
	for (const [label, document, reason, value] of [
		['confirmed off', { 8: light() }, 'accepted', false],
		['changed resource number', { 912: light(true, true) }, 'accepted', true],
		['hexadecimal identity casing', { 8: { ...light(), uniqueid: uniqueId.toUpperCase() } }, 'accepted', false],
		['removed resource', {}, 'device_missing', null],
		[
			'unrelated same-name device',
			{ 8: { ...light(), uniqueid: '00:11:22:33:44:55:66:88-01' } },
			'device_missing',
			null,
		],
		['unreachable off', { 8: light(false) }, 'device_unreachable', null],
		['unreachable on', { 8: light(false, true) }, 'device_unreachable', null],
		['missing reachability', { 8: { uniqueid: uniqueId, state: { on: false } } }, 'device_unreachable', null],
		['duplicate identity', { 8: light(), 19: light() }, 'device_ambiguous', null],
	] as const) {
		it(`${label} stays distinct from a successful bridge GET`, async () => {
			let gets = 0;
			const connection = connectionSchema.parse({
				id: 'bridge',
				enabled: true,
				kind: 'http-json',
				endpointKey: 'lights',
				outputs: [{ key: 'chain', type: 'boolean', hueLight: { uniqueId }, path: ['state', 'on'] }],
			});
			const source = new SourceConnections(
				'adaptivehome.5',
				{
					readState: async () => {
						throw Error('unexpected');
					},
					readFile: async () => {
						throw Error('unexpected');
					},
					getJSON: async () => {
						gets++;
						return { document, fetchedAt: 100000 };
					},
				},
				() => 100000,
			);
			await source.refresh([connection]);
			const p = 'adaptivehome.5.connections.bridge.chain';
			assert.equal(gets, 1);
			assert.equal(source.read(p)?.val, value);
			assert.equal(source.evidence[p].reason, reason);
			assert.equal(source.read(p)?.q, value === null ? 1 : 0);
		});
	}
});
