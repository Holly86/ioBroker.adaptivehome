import { strict as assert } from 'node:assert';
import { referenceConfiguration } from '../config/examples';
import type { Observation } from '../model/contracts';
import type { PolicyContext, PolicyMemory } from './policy';
import { lightingDecision } from './lighting';

describe('Automatic light recovery without adopting foreign ON states', () => {
	function fixture() {
		const fn = referenceConfiguration('apartment').functions[0];
		fn.behavior ??= { continuityMs: 30000, awayOff: false, manualSignals: [], manualSignatureInputs: [] };
		fn.parameters.holdMs = 300000;
		let now = 1000000;
		const sample = (value: boolean | number, capability: string): Observation => ({
			entityId: 'anonymous',
			capability,
			value,
			sourceId: `synthetic.0.${capability}`,
			unit: '',
			quality: 'valid',
			measuredAt: now,
			receivedAt: now,
			verifiedAt: now,
			lastChange: 999000,
		});
		const ctx: PolicyContext = {
			now,
			startedAt: 900000,
			timezone: 'UTC',
			inputs: { motion: sample(false, 'motion'), lux: sample(1, 'lux') },
			actual: sample(true, 'switch'),
			owns: true,
			manual: false,
		};
		const memory: PolicyMemory = { commandId: 'own-confirmed-command', lastMotion: 999000 };
		const step = (ms = 5000) => {
			now += ms;
			ctx.now = now;
			ctx.actual!.verifiedAt = now;
			ctx.inputs.motion!.verifiedAt = now;
			ctx.owns = !!memory.commandId;
			return lightingDecision(fn, ctx, memory);
		};
		assert.equal(lightingDecision(fn, ctx, memory).reason, 'motion_hold');
		return { fn, ctx, memory, step };
	}
	it('restarts the full quiet period after a single failed actuator read', () => {
		const f = fixture();
		f.ctx.actual!.quality = 'unavailable';
		assert.equal(f.step().reason, 'light_recovery_waiting');
		assert.equal(f.memory.commandId, 'own-confirmed-command');
		f.ctx.actual!.quality = 'valid';
		assert.equal(f.step().reason, 'light_recovery_resumed');
		for (let i = 0; i < 59; i++) {
			assert.equal(f.step().value, undefined);
		}
		assert.equal(f.step().value, false);
	});
	it('optionally retains continuous sensor quiet through repeated device-only gaps at the original five- and twenty-minute deadline', () => {
		for (const holdMs of [300000, 1200000]) {
			const f = fixture();
			f.fn.behavior!.preserveQuietOnDeviceGap = true;
			f.fn.parameters.holdMs = holdMs;
			const start = f.memory.quietSince!;
			for (let elapsed = 5000; elapsed <= holdMs; elapsed += 5000) {
				f.ctx.actual!.quality = elapsed % 30000 === 5000 ? 'unavailable' : 'valid';
				const result = f.step();
				assert.equal(f.memory.quietSince, start);
				assert.equal(result.value, elapsed === holdMs ? false : undefined);
			}
		}
	});
	it('still discards unobserved quiet time on a sensor gap or a missed evaluation with preservation enabled', () => {
		for (const sensorGap of [true, false]) {
			const f = fixture();
			f.fn.behavior!.preserveQuietOnDeviceGap = true;
			if (sensorGap) {
				f.ctx.inputs.motion!.quality = 'unavailable';
				f.step();
				f.ctx.inputs.motion!.quality = 'valid';
				f.step();
			} else {
				f.step(31000);
			}
			assert.equal(f.memory.quietSince, f.ctx.now);
			assert.equal(f.step(5000).value, undefined);
		}
	});
	it('new movement during a device-only gap resets retained quiet time', () => {
		const f = fixture();
		f.fn.behavior!.preserveQuietOnDeviceGap = true;
		f.ctx.actual!.quality = 'unavailable';
		f.step();
		f.ctx.inputs.motion!.value = true;
		f.step();
		assert.equal(f.memory.quietSince, undefined);
		f.ctx.inputs.motion!.value = false;
		f.step();
		const start = f.ctx.now;
		f.ctx.actual!.quality = 'valid';
		f.step();
		assert.equal(f.memory.quietSince, start);
	});
	it('recovers a short evaluation gap and never counts unknown quiet time', () => {
		const f = fixture();
		assert.equal(f.step(31000).reason, 'light_recovery_resumed');
		assert.equal(f.memory.quietSince, f.ctx.now);
		for (let i = 0; i < 60; i++) {
			const d = f.step();
			if (i < 59) {
				assert.equal(d.value, undefined);
			} else {
				assert.equal(d.value, false);
			}
		}
	});
	it('pauses on missing motion and new motion restarts the recovered quiet period', () => {
		const f = fixture();
		f.ctx.inputs.motion!.quality = 'unavailable';
		assert.equal(f.step().reason, 'light_recovery_waiting');
		f.ctx.inputs.motion!.quality = 'valid';
		assert.equal(f.step().reason, 'light_recovery_resumed');
		f.step();
		f.ctx.inputs.motion!.value = true;
		f.ctx.inputs.motion!.measuredAt = f.ctx.now + 5000;
		assert.equal(f.step().reason, 'motion_active');
		assert.equal(f.memory.quietSince, undefined);
		f.ctx.inputs.motion!.value = false;
		assert.equal(f.step().reason, 'motion_hold');
	});
	it('does not renew the recovery deadline through repeated failed reads', () => {
		const f = fixture();
		f.ctx.actual!.quality = 'unavailable';
		for (let i = 0; i < 24; i++) {
			assert.equal(f.step().value, undefined);
		}
		assert.equal(f.step().reason, 'light_recovery_expired');
		assert.equal(f.memory.commandId, undefined);
		f.ctx.actual!.quality = 'valid';
		assert.equal(f.step().reason, 'light_recovery_expired');
	});
	it('rejects missing change markers and same-value OFF/ON changes during a gap', () => {
		for (const change of [undefined, 1001000]) {
			const f = fixture();
			f.ctx.actual!.quality = 'unavailable';
			f.step();
			f.ctx.actual!.quality = 'valid';
			f.ctx.actual!.lastChange = change;
			assert.equal(f.step().reason, 'light_recovery_changed');
			assert.equal(f.memory.commandId, undefined);
		}
	});
	it('requires newly verified data, not just a repeat of a cached state', () => {
		const f = fixture();
		const proof = f.ctx.actual!.verifiedAt!;
		f.ctx.actual!.quality = 'unavailable';
		f.step();
		f.ctx.actual!.quality = 'valid';
		f.ctx.now += 1000;
		f.ctx.actual!.verifiedAt = proof;
		assert.equal(lightingDecision(f.fn, f.ctx, f.memory).reason, 'light_recovery_waiting');
	});
	it('preserves manual priority even after its hold interval and never adopts ON after restart', () => {
		const f = fixture();
		f.ctx.actual!.quality = 'unavailable';
		f.step();
		delete f.memory.commandId;
		f.ctx.owns = false;
		f.ctx.actual!.quality = 'valid';
		assert.equal(f.step().value, undefined);
		assert.equal(f.memory.commandId, undefined);
		const restarted: PolicyMemory = {};
		f.ctx.owns = false;
		assert.equal(lightingDecision(f.fn, f.ctx, restarted).value, undefined);
	});
	it('checks appearance and repeated-code manual events, not only power', () => {
		for (const event of [false, true]) {
			const f = fixture();
			f.fn.inputs.button = f.fn.inputs.motion;
			f.fn.behavior = {
				continuityMs: 30000,
				awayOff: false,
				manualSignatureInputs: event ? [] : ['button'],
				manualSignals: event ? [{ input: 'button', offValues: [] }] : [],
			};
			f.ctx.inputs.button = { ...f.ctx.inputs.motion!, value: 7, sourceId: 'synthetic.0.button' };
			lightingDecision(f.fn, f.ctx, f.memory);
			f.ctx.actual!.quality = 'unavailable';
			f.step();
			f.ctx.actual!.quality = 'valid';
			f.ctx.inputs.button.verifiedAt = f.ctx.now + 5000;
			if (event) {
				f.ctx.inputs.button.measuredAt = f.ctx.now;
			} else {
				f.ctx.inputs.button.value = 8;
			}
			assert.equal(f.step().reason, 'light_recovery_changed');
		}
	});
});
