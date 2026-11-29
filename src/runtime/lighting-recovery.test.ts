import { strict as assert } from 'node:assert';
import { referenceConfiguration } from '../config/examples';
import { HomeRuntime } from './home';
import { ManualClock } from './clock';
import type { StateValue } from '../integrations/registry';
import type { Scalar } from '../model/contracts';

describe('Light recovery through the real runtime and executor', () => {
	async function fixture() {
		const config = referenceConfiguration('apartment');
		config.functions = [config.functions[0]];
		const fn = config.functions[0];
		fn.parameters.holdMs = 300000;
		fn.limits.manualHoldMs = 1000;
		const clock = new ManualClock(100000),
			states: Record<string, StateValue> = {},
			writes: Scalar[] = [];
		for (const b of config.bindings) {
			for (const m of b.capabilities) {
				states[m.readId] = {
					val: m.valueType === 'boolean' ? false : 1,
					ts: clock.now(),
					lc: clock.now(),
					ack: true,
				};
				m.freshness = { verifiedAtId: `${m.readId}_checked`, maxAgeMs: 30000 };
			}
		}
		const light = config.bindings.find(b => b.id === fn.actuator.entityId)!.capabilities[0],
			motion = config.bindings
				.find(b => b.id === fn.inputs.motion.entityId)!
				.capabilities.find(m => m.capability === 'motion')!;
		let missing = false;
		const runtime = new HomeRuntime(
			() => config,
			{
				read: async id =>
					id.endsWith('_checked')
						? { val: clock.now(), ts: clock.now(), ack: true }
						: missing && id === light.readId
							? null
							: (states[id] ?? null),
				metadata: async id => ({
					type: id.endsWith('_checked') ? 'number' : typeof states[id]?.val,
					write: true,
					unit: id.includes('illuminance') ? 'lx' : '',
				}),
				write: async (id, value) => {
					writes.push(value);
					states[id] = { val: value, ts: clock.now(), lc: clock.now(), ack: true };
				},
				persist: async () => undefined,
			},
			clock,
		);
		await runtime.initialize();
		await runtime.tick();
		clock.advance(1000);
		states[motion.readId] = { val: true, ts: clock.now(), lc: clock.now(), ack: true };
		await runtime.tick();
		assert.deepEqual(writes, [true]);
		clock.advance(1000);
		await runtime.tick();
		clock.advance(1000);
		states[motion.readId] = { val: false, ts: clock.now(), lc: clock.now(), ack: true };
		await runtime.tick();
		return {
			runtime,
			clock,
			light,
			motion,
			states,
			writes,
			setMissing: (v: boolean) => (missing = v),
			async advance(ms = 5000) {
				clock.advance(ms);
				await runtime.tick();
			},
		};
	}
	it('resumes only the confirmed own command, then dispatches and confirms one OFF after a new quiet period', async () => {
		const f = await fixture();
		try {
			f.setMissing(true);
			await f.advance();
			assert.equal(f.runtime.traces.light.reasonCode, 'light_recovery_waiting');
			f.setMissing(false);
			await f.advance();
			assert.equal(f.runtime.traces.light.reasonCode, 'light_recovery_resumed');
			for (let i = 0; i < 59; i++) {
				await f.advance();
			}
			assert.deepEqual(f.writes, [true]);
			await f.advance();
			assert.deepEqual(f.writes, [true, false]);
			await f.advance();
			assert.equal(f.runtime.executor.journal.commands.at(-1)?.feedbackMatched, true);
		} finally {
			f.runtime.close();
		}
	});
	it('preserves a newer external OFF/ON during the read outage even after its short manual hold expires', async () => {
		const f = await fixture();
		try {
			f.setMissing(true);
			await f.advance();
			for (const val of [false, true]) {
				f.clock.advance(1);
				const state = {
					val,
					ack: false,
					ts: f.clock.now(),
					lc: f.clock.now(),
					from: 'system.adapter.synthetic.9',
				};
				await f.runtime.feedback(f.light.writeId!, state);
				f.states[f.light.readId] = { ...state, ack: true };
			}
			f.setMissing(false);
			for (let i = 0; i < 65; i++) {
				await f.advance();
			}
			assert.deepEqual(f.writes, [true]);
			assert.equal(
				f.runtime.executor.journal.manual[f.runtime.executor.journal.commands[0].physicalId].value,
				true,
			);
		} finally {
			f.runtime.close();
		}
	});
});
