const assert = require('node:assert/strict');
const { emptyConfiguration, validateConfiguration } = require('../build/config/configuration');
const { contextProfiles } = require('../build/integrations/context-profiles');
const { seed, preconfigure, operator, until, delay } = require('./controller-suite.cjs');

function defineReadRegressionTests({ suite }) {
	suite('Independent field and guard freshness through actual controller', getHarness => {
		it('separates last reported values, expired fields and expired guards without backend messages', async function () {
			this.timeout(45000);
			const h = getHarness(),
				c = emptyConfiguration();
			const { hmipPassiveConnection } = require('../build/integrations/sdk');
			const temp = 'hmip.42.groups.example.actualTemperature',
				profile = 'hmip.42.groups.example.activeProfile',
				reach = 'hmip.42.devices.example.unreach',
				online = 'hmip.42.info.connection';
			c.connections = [
				hmipPassiveConnection({
					id: 'fields',
					backend: 'hmip.42',
					enabled: true,
					intervalMs: 1000,
					maxAgeMs: 2000,
					fields: [
						{
							key: 'temperature',
							stateId: temp,
							type: 'number',
							maxAgeMs: 60000,
							guards: [{ stateId: reach, equals: false, maxAgeMs: 15000 }],
						},
						{ key: 'profile', stateId: profile, type: 'string', maxAgeMs: 60000 },
						{ key: 'strict', stateId: temp, type: 'number' },
					],
				}),
			];
			const cfg = validateConfiguration(c);
			await seed(h, cfg);
			await preconfigure(h, cfg);
			for (const [id, type] of [
				[temp, 'number'],
				[profile, 'string'],
				[reach, 'boolean'],
				[online, 'boolean'],
			]) {
				await h.objects.setObjectAsync(id, {
					type: 'state',
					common: { name: 'Anonymous freshness fixture', type, read: true, write: false, role: 'state' },
					native: {},
				});
			}
			const reported = Date.now() - 10000;
			await h.states.setStateAsync(temp, { val: 20, ts: reported, ack: true });
			await h.states.setStateAsync(profile, { val: 'PROFILE_1', ts: reported, ack: true });
			await h.states.setStateAsync(reach, { val: false, ack: true });
			await h.states.setStateAsync(online, { val: true, ack: true });
			let requests = 0,
				commands = 0;
			const listener = (id, value) => {
				if (id === 'messagebox.system.adapter.hmip.42') {
					requests++;
				}
				if (id.startsWith('hmip.42.') && value && !value.ack) {
					commands++;
				}
			};
			await h.states.subscribeMessage('system.adapter.hmip.42');
			h.on('stateChange', listener);
			const rpc = await operator(h),
				prefix = 'adaptivehome.0.connections.fields.';
			try {
				await h.startAdapterAndWait(true);
				const first = await until(async () => {
					const s = (await rpc('status')).result;
					return s.sourceEvidence?.[`${prefix}temperature`]?.quality === 'valid' ? s : null;
				}, 'independent field tolerance');
				assert.equal(first.sourceEvidence[`${prefix}profile`].reportedAt, reported);
				assert.equal(first.sourceEvidence[`${prefix}strict`].reason, 'report_expired');
				assert.equal(first.sourceEvidence[`${prefix}strict`].reportedValue, 20);
				await h.states.setStateAsync(reach, { val: false, ts: Date.now() - 30000, ack: true });
				const second = await until(async () => {
					const s = (await rpc('status')).result;
					return s.sourceEvidence?.[`${prefix}temperature`]?.reason === 'guard_expired' ? s : null;
				}, 'independent guard expiry');
				assert.equal(second.sourceEvidence[`${prefix}profile`].quality, 'valid');
				assert.equal(second.commands.length, 0);
				assert.equal(requests, 0);
				assert.equal(commands, 0);
			} finally {
				h.removeListener('stateChange', listener);
				await h.states.unsubscribeMessage('system.adapter.hmip.42');
			}
		});
	});
	suite('Mapped HmIP percent publications through actual controller', getHarness => {
		it('accepts exact published valve percentages, rejects mismatches and expires without manufacturer messages', async function () {
			this.timeout(45000);
			const h = getHarness(),
				c = emptyConfiguration();
			const {
				hmipPassiveConnection,
				createHmipPublicationEvidence,
				hmipBatchReceiptId,
				hmipEvidencePath,
			} = require('../build/integrations/sdk');
			const input = 'hmip.42.devices.example.channels.1.valvePosition',
				link = 'hmip.42.info.connection',
				receipt = hmipBatchReceiptId('hmip.42');
			c.connections = [
				hmipPassiveConnection({
					id: 'percent',
					backend: 'hmip.42',
					enabled: true,
					intervalMs: 1000,
					maxAgeMs: 5000,
					receipts: { [input]: receipt },
					fields: [{ key: 'valve', stateId: input, type: 'number', scale: 0.01, min: 0, max: 1 }],
				}),
			];
			c.bindings = [
				{
					id: 'valve',
					physicalId: 'anonymous-valve',
					integrationId: 'generic',
					family: 'Anonymous',
					backendVersion: 'test',
					capabilities: [
						{
							capability: 'valvePosition',
							valueType: 'number',
							unit: '',
							readId: 'adaptivehome.0.connections.percent.valve',
							freshness: {
								verifiedAtId: 'adaptivehome.0.connections.percent.valve.verifiedAt',
								maxAgeMs: 5000,
							},
						},
					],
				},
			];
			c.sources = [{ id: 'valve', kind: 'generic', ref: { entityId: 'valve', capability: 'valvePosition' } }];
			const cfg = validateConfiguration(c);
			await seed(h, cfg);
			await preconfigure(h, cfg);
			for (const [id, type] of [
				[input, 'number'],
				[link, 'boolean'],
				[receipt, 'string'],
			]) {
				await h.objects.setObjectAsync(id, {
					type: 'state',
					common: {
						name: 'Anonymous passive percent fixture',
						type,
						read: true,
						write: false,
						role: 'state',
					},
					native: {},
				});
			}
			await h.states.setStateAsync(link, { val: true, ack: true });
			let requests = 0,
				commands = 0;
			const listener = (id, value) => {
				if (id === 'messagebox.system.adapter.hmip.42') {
					requests++;
				}
				if (id.startsWith('hmip.42.') && value && !value.ack) {
					commands++;
				}
			};
			await h.states.subscribeMessage('system.adapter.hmip.42');
			h.on('stateChange', listener);
			const observer = createHmipPublicationEvidence(
				'hmip.42',
				[{ stateId: input, path: hmipEvidencePath('hmip.42', input), publicationValue: 'fractionToPercent' }],
				{
					readState: id => h.states.getStateAsync(id),
					writeReceipt: (id, val) => h.states.setStateAsync(id, { val, ack: true }),
				},
			);
			const rpc = await operator(h);
			const publish = async (raw, cached = raw * 100) => {
				const event = observer.event({
					pushEventType: 'DEVICE_CHANGED',
					device: { id: 'example', functionalChannels: { 1: { valvePosition: raw } } },
				});
				await h.states.setStateAsync(input, { val: cached, ack: true });
				await delay(2);
				await event.applied();
				await observer.drain();
			};
			try {
				await h.startAdapterAndWait(true);
				await publish(0.72);
				await until(async () => {
					const s = (await rpc('status')).result.sources.valve;
					return s?.quality === 'valid' && s.value === 0.72;
				}, 'mapped 72 percent publication');
				const batch = JSON.parse((await h.states.getStateAsync(receipt)).val);
				assert.equal(batch.states[0].value, 72);
				await publish(0.09);
				await until(async () => {
					const s = (await rpc('status')).result.sources.valve;
					return s?.quality === 'valid' && s.value === 0.09;
				}, 'mapped 9 percent publication');
				await publish(0.72, 71);
				await until(
					async () => (await rpc('status')).result.sources.valve?.quality !== 'valid',
					'mismatched percent invalidation',
				);
				await publish(1);
				await until(async () => {
					const s = (await rpc('status')).result.sources.valve;
					return s?.quality === 'valid' && s.value === 1;
				}, 'fully open mapped valve');
				await until(
					async () => (await rpc('status')).result.sources.valve?.quality !== 'valid',
					'mapped percent receipt expiry',
				);
				assert.equal(requests, 0);
				assert.equal(commands, 0);
				assert.equal((await rpc('status')).result.commands.length, 0);
			} finally {
				observer.close();
				h.removeListener('stateChange', listener);
				await h.states.unsubscribeMessage('system.adapter.hmip.42');
			}
		});
	});
	suite('Passive HmIP through existing manufacturer states', getHarness => {
		it('validates passive batch receipts for an unchanged old value without backend messages or device commands', async function () {
			this.timeout(45000);
			const h = getHarness(),
				c = emptyConfiguration();
			const {
				hmipPassiveConnection,
				attachHmipEvidence,
				createHmipPublicationEvidence,
				hmipBatchReceiptId,
				hmipEvidencePath,
			} = require('../build/integrations/sdk');
			const input = 'hmip.9.groups.example-group.actualTemperature',
				link = 'hmip.9.info.connection';
			const receipt = hmipBatchReceiptId('hmip.9');
			c.connections = [
				hmipPassiveConnection({
					id: 'passive',
					backend: 'hmip.9',
					enabled: true,
					intervalMs: 1000,
					maxAgeMs: 5000,
					receipts: { [input]: receipt },
					fields: [{ key: 'temperature', stateId: input, type: 'number', unit: '°C' }],
				}),
			];
			c.bindings = [
				{
					id: 'sensor',
					physicalId: 'anonymous-passive-sensor',
					integrationId: 'generic',
					family: 'Anonymous',
					backendVersion: 'test',
					capabilities: [
						{
							capability: 'temperatureSensor',
							valueType: 'number',
							unit: '°C',
							readId: 'adaptivehome.0.connections.passive.temperature',
							freshness: {
								verifiedAtId: 'adaptivehome.0.connections.passive.temperature.verifiedAt',
								maxAgeMs: 5000,
							},
						},
					],
				},
			];
			c.sources = [
				{ id: 'temperature', kind: 'generic', ref: { entityId: 'sensor', capability: 'temperatureSensor' } },
			];
			const cfg = validateConfiguration(c);
			await seed(h, cfg);
			await preconfigure(h, cfg);
			for (const [id, type] of [
				[input, 'number'],
				[link, 'boolean'],
				[receipt, 'string'],
			]) {
				await h.objects.setObjectAsync(id, {
					type: 'state',
					common: { name: 'Anonymous manufacturer input', type, read: true, write: false, role: 'state' },
					native: {},
				});
			}
			await h.states.setStateAsync(link, { val: true, ack: true });
			await h.states.setStateAsync(input, { val: 21, ack: true, ts: 1000, lc: 500 });
			const old = await h.states.getStateAsync(input);
			let existingCalls = 0;
			const api = {
				callRestApi: async () => {
					existingCalls++;
					return { groups: { 'example-group': { actualTemperature: 21 } } };
				},
			};
			const observer = attachHmipEvidence(
				api,
				'hmip.9',
				[{ stateId: input, path: hmipEvidencePath('hmip.9', input) }],
				{
					readState: id => h.states.getStateAsync(id),
					writeReceipt: (id, val) => h.states.setStateAsync(id, { val, ack: true }),
				},
			);
			let requests = 0,
				commands = 0;
			let publication;
			const listener = (id, value) => {
				if (id === 'messagebox.system.adapter.hmip.9') {
					requests++;
				}
				if (id.startsWith('hmip.9.') && value && !value.ack) {
					commands++;
				}
			};
			await h.states.subscribeMessage('system.adapter.hmip.9');
			h.on('stateChange', listener);
			const rpc = await operator(h);
			try {
				await h.startAdapterAndWait(true);
				assert.notEqual((await rpc('status')).result.sources.temperature?.quality, 'valid');
				assert.equal(existingCalls, 0);
				await api.callRestApi('home/getCurrentState');
				await observer.drain();
				await until(
					async () => (await rpc('status')).result.sources.temperature?.quality === 'valid',
					'passive manufacturer observation',
				);
				await until(
					async () => (await rpc('status')).result.sources.temperature?.quality !== 'valid',
					'passive receipt expiration',
				);
				assert.equal(existingCalls, 1);
				await api.callRestApi('home/getCurrentState');
				await observer.drain();
				await until(
					async () => (await rpc('status')).result.sources.temperature?.quality === 'valid',
					'unchanged confirmed passive report',
				);
				assert.equal(requests, 0);
				assert.equal(commands, 0);
				assert.equal(existingCalls, 2);
				const unchanged = await h.states.getStateAsync(input);
				assert.equal(unchanged.ts, old.ts);
				assert.equal(unchanged.lc, old.lc);
				assert.equal((await rpc('status')).result.commands.length, 0);
				observer.close();
				publication = createHmipPublicationEvidence(
					'hmip.9',
					[{ stateId: input, path: hmipEvidencePath('hmip.9', input) }],
					{
						readState: id => h.states.getStateAsync(id),
						writeReceipt: (id, val) => h.states.setStateAsync(id, { val, ack: true }),
					},
				);
				const event = publication.event({
					pushEventType: 'GROUP_CHANGED',
					group: { id: 'example-group', actualTemperature: 22 },
				});
				const receivedBefore = Date.now();
				await delay(25);
				await h.states.setStateAsync(input, { val: 22, ack: true });
				await delay(2);
				await event.applied();
				await publication.drain();
				const batch = JSON.parse((await h.states.getStateAsync(receipt)).val);
				assert.equal(batch.protocol, 'adaptivehome.passive-publication-batch.v1');
				assert(batch.states[0].receivedAt <= receivedBefore);
				assert(batch.states[0].stateTs > batch.states[0].receivedAt);
				await until(async () => {
					const value = (await rpc('status')).result.sources.temperature;
					return value?.quality === 'valid' && value.value === 22;
				}, 'existing push publication with a later cache timestamp');
				await until(
					async () => (await rpc('status')).result.sources.temperature?.quality !== 'valid',
					'per-field push receipt expiration',
				);
				assert.equal(requests, 0);
				assert.equal(commands, 0);
				assert.equal(existingCalls, 2);
				assert.equal((await rpc('status')).result.commands.length, 0);
			} finally {
				observer.close();
				publication?.close();
				h.removeListener('stateChange', listener);
				await h.states.unsubscribeMessage('system.adapter.hmip.9');
			}
		});
	});
	suite('Source-only regression through actual controller', getHarness => {
		it('processes derived proof, textual warning severity and a missing state without actuator commands', async function () {
			this.timeout(30000);
			const h = getHarness(),
				c = emptyConfiguration();
			c.connections = [
				{
					id: 'gate',
					enabled: true,
					kind: 'state-json',
					stateId: 'fixture.9.document',
					intervalMs: 1000,
					maxAgeMs: 60000,
					outputs: [
						{
							key: 'allowed',
							type: 'boolean',
							path: [],
							timestampPath: ['at'],
							transform: 'cases',
							defaultValue: false,
							cases: [{ requires: [{ path: ['enabled'], equals: true }], value: true }],
						},
					],
				},
			];
			c.bindings = [
				{
					id: 'gate',
					physicalId: 'anonymous-gate',
					integrationId: 'generic',
					family: 'Anonymous',
					backendVersion: 'test',
					capabilities: [
						{
							capability: 'context',
							valueType: 'boolean',
							readId: 'adaptivehome.0.connections.gate.allowed',
							freshness: {
								verifiedAtId: 'adaptivehome.0.connections.gate.allowed.verifiedAt',
								maxAgeMs: 60000,
							},
						},
					],
				},
			];
			const profiles = contextProfiles();
			const vacuum = profiles
				.find(p => p.id === 'mihome-vacuum')
				.discover({ 'mihome-vacuum.9.info.is_charging': { type: 'boolean', read: true } })[0];
			const warning = profiles
				.find(p => p.id === 'nina')
				.discover({ 'nina.9.region.warning.severity': { type: 'string', read: true } })[0];
			c.bindings.push(vacuum, warning);
			c.sources = [
				{ id: 'gate', kind: 'generic', ref: { entityId: 'gate', capability: 'context' } },
				{ id: 'charging', kind: 'generic', ref: { entityId: vacuum.id, capability: 'charging' } },
				{ id: 'warning', kind: 'generic', ref: { entityId: warning.id, capability: 'alertSeverity' } },
			];
			const cfg = validateConfiguration(c),
				receipt = Date.now() - 10000;
			await seed(h, cfg, { 'nina.9.region.warning.severity': 'Severe' });
			await new Promise((resolve, reject) =>
				h.states.delState('mihome-vacuum.9.info.is_charging', e => (e ? reject(e) : resolve())),
			);
			await h.objects.setObjectAsync('fixture.9.document', {
				type: 'state',
				common: { name: 'Anonymous document', type: 'string', read: true, write: false, role: 'json' },
				native: {},
			});
			await h.states.setStateAsync('fixture.9.document', {
				val: JSON.stringify({ at: receipt, enabled: true }),
				ack: true,
				ts: Date.now(),
			});
			await preconfigure(h, cfg);
			await h.startAdapterAndWait(true);
			const rpc = await operator(h);
			const status = await until(async () => {
				const r = (await rpc('status')).result;
				return r.sources.gate?.quality === 'valid' &&
					r.sources.warning?.value === 'Severe' &&
					r.sources.charging?.quality === 'unavailable'
					? r
					: null;
			}, 'three source-only observations');
			assert.equal(status.sources.gate.verifiedAt, receipt);
			assert.ok(status.sources.gate.measuredAt > receipt);
			assert.equal(status.commands.length, 0);
			await delay(2500);
			const history = JSON.parse((await h.states.getStateAsync('adaptivehome.0.journal.history')).val);
			assert.equal(history.observations.filter(o => o.sourceId === 'mihome-vacuum.9.info.is_charging').length, 1);
			assert.equal((await rpc('status')).result.commands.length, 0);
		});
	});
}
module.exports = { defineReadRegressionTests };
