const assert = require('node:assert/strict');
const http = require('node:http');
const { emptyConfiguration, validateConfiguration } = require('../build/config/configuration');
const { hmipPassiveConnection, hmipBatchReceiptId, hmipDeliveryReceiptId } = require('../build/integrations/sdk');
const { seed, preconfigure, operator, until } = require('./controller-suite.cjs');

function definePassiveContinuityTests({ suite }) {
	suite('Passive continuity through actual controller', getHarness => {
		it('retains explicit event states, expires measurements and rejects another delivery session without manufacturer messages', async function () {
			this.timeout(45000);
			const h = getHarness(),
				cfg = emptyConfiguration(),
				backend = 'hmip.42',
				setting = `${backend}.groups.room.setPointTemperature`,
				temperature = `${backend}.groups.room.actualTemperature`,
				batch = hmipBatchReceiptId(backend),
				delivery = hmipDeliveryReceiptId(backend),
				online = `${backend}.info.connection`;
			cfg.connections = [
				hmipPassiveConnection({
					id: 'continuity',
					backend,
					enabled: true,
					intervalMs: 1000,
					maxAgeMs: 30000,
					delivery: { stateId: delivery, maxSilenceMs: 25000 },
					retainedStates: { [setting]: { maxHoldMs: 120000 } },
					receipts: { [setting]: batch, [temperature]: batch },
					fields: [
						{ key: 'setting', type: 'number', stateId: setting },
						{ key: 'temperature', type: 'number', stateId: temperature, maxAgeMs: 2000 },
					],
				}),
			];
			const c = validateConfiguration(cfg);
			await seed(h, c);
			await preconfigure(h, c);
			for (const [id, type] of [
				[setting, 'number'],
				[temperature, 'number'],
				[online, 'boolean'],
				[batch, 'string'],
				[delivery, 'string'],
			]) {
				await h.objects.setObjectAsync(id, {
					type: 'state',
					common: { name: 'Anonymous passive fixture', type, role: 'state', read: true, write: false },
					native: {},
				});
			}
			const report = Date.now() - 60000;
			await h.states.setStateAsync(setting, { val: 21, ack: true, ts: report });
			await h.states.setStateAsync(temperature, { val: 20, ack: true, ts: report });
			await h.states.setStateAsync(online, { val: true, ack: true });
			await h.states.setStateAsync(batch, {
				val: JSON.stringify({
					protocol: 'adaptivehome.passive-publication-batch.v1',
					session: 'anonymous-stream',
					states: [
						{ stateId: setting, stateTs: report, value: 21, receivedAt: report, appliedAt: report },
						{ stateId: temperature, stateTs: report, value: 20, receivedAt: report, appliedAt: report },
					],
				}),
				ack: true,
			});
			const heartbeat = async session =>
				h.states.setStateAsync(delivery, {
					val: JSON.stringify({
						protocol: 'adaptivehome.passive-delivery.v1',
						session,
						openedAt: report - 1,
						observedAt: Date.now(),
						connected: true,
					}),
					ack: true,
				});
			await heartbeat('anonymous-stream');
			let backendMessages = 0,
				commands = 0;
			const listener = (id, value) => {
				if (id === `messagebox.system.adapter.${backend}`) {
					backendMessages++;
				}
				if (id.startsWith(`${backend}.`) && value && !value.ack) {
					commands++;
				}
			};
			await h.states.subscribeMessage(`system.adapter.${backend}`);
			h.on('stateChange', listener);
			try {
				await h.startAdapterAndWait(true);
				const rpc = await operator(h),
					p = 'adaptivehome.0.connections.continuity.';
				const first = await until(async () => {
					const s = (await rpc('status')).result;
					return s.sourceEvidence?.[`${p}setting`]?.quality === 'valid' ? s : null;
				}, 'retained state in controller');
				assert.equal(first.sourceEvidence[`${p}setting`].reportedAt, report);
				assert.equal(first.sourceEvidence[`${p}setting`].evidenceKind, 'retained-state');
				assert.equal(first.sourceEvidence[`${p}temperature`].reason, 'report_expired');
				await heartbeat('replacement-stream');
				await until(
					async () => (await rpc('status')).result.sourceEvidence?.[`${p}setting`]?.quality === 'unknown',
					'session mismatch rejection',
				);
				assert.equal((await rpc('status')).result.commands.length, 0);
				assert.equal(backendMessages, 0);
				assert.equal(commands, 0);
			} finally {
				h.removeListener('stateChange', listener);
				await h.states.unsubscribeMessage(`system.adapter.${backend}`);
				await h.stopAdapter();
			}
		});
	});
	suite('Hue identity through actual controller', getHarness => {
		it('reads Hue by exact hardware identity and distinguishes confirmed off from missing or unreachable with GET only', async function () {
			this.timeout(45000);
			const h = getHarness(),
				cfg = emptyConfiguration(),
				uniqueId = '00:11:22:33:44:55:66:77-01';
			let document = { 912: { uniqueid: uniqueId, state: { on: false, reachable: true } } },
				gets = 0;
			const server = http.createServer((req, res) => {
				assert.equal(req.method, 'GET');
				assert.equal(req.url, '/api/anonymous-fixture/lights');
				gets++;
				res.writeHead(200, { 'content-type': 'application/json' });
				res.end(JSON.stringify(document));
			});
			await new Promise(r => server.listen(0, '127.0.0.1', r));
			try {
				cfg.connections = [
					{
						id: 'hueIdentity',
						kind: 'http-json',
						enabled: true,
						intervalMs: 1000,
						maxAgeMs: 10000,
						endpointKey: 'fixture',
						outputs: [
							{ key: 'chain', type: 'boolean', hueLight: { uniqueId }, path: ['state', 'on'] },
							{
								key: 'removed',
								type: 'boolean',
								hueLight: { uniqueId: '00:11:22:33:44:55:66:88-01' },
								path: ['state', 'on'],
							},
						],
					},
				];
				const c = validateConfiguration(cfg);
				await seed(h, c);
				await preconfigure(h, c);
				const { tools } = require(require.resolve('@iobroker/js-controller-common', { paths: [h.testDir] }));
				const system = await h.objects.getObjectAsync('system.config');
				await h.objects.extendObjectAsync('system.adapter.adaptivehome.0', {
					native: {
						sourceEndpoints: tools.encrypt(
							system.native.secret,
							JSON.stringify({
								fixture: {
									kind: 'hue-lights',
									origin: `http://127.0.0.1:${server.address().port}/`,
									secret: 'anonymous-fixture',
								},
							}),
						),
					},
				});
				await h.startAdapterAndWait(true);
				const rpc = await operator(h),
					p = 'adaptivehome.0.connections.hueIdentity.';
				const first = await until(async () => {
					const s = (await rpc('status')).result;
					return s.sourceEvidence?.[`${p}chain`]?.quality === 'valid' ? s : null;
				}, 'identity-based Hue off');
				assert.equal(first.sourceEvidence[`${p}chain`].reportedValue, false);
				assert.equal(first.sourceEvidence[`${p}removed`].reason, 'device_missing');
				document = { 912: { uniqueid: uniqueId, state: { on: false, reachable: false } } };
				await until(
					async () =>
						(await rpc('status')).result.sourceEvidence?.[`${p}chain`]?.reason === 'device_unreachable',
					'Hue unreachable',
				);
				assert(gets >= 2);
				assert.equal((await rpc('status')).result.commands.length, 0);
			} finally {
				await h.stopAdapter();
				await new Promise(r => server.close(r));
			}
		});
	});
}
module.exports = { definePassiveContinuityTests };
