import { strict as assert } from 'node:assert';
import { referenceConfiguration } from '../config/examples';
import { lightingDecision } from './lighting';
import { houseDecision } from './house';
import { commonDecision, type PolicyContext, type PolicyMemory } from './policy';
import type { Observation } from '../model/contracts';

describe('Independent motion lighting with an optional house presence source', () => {
	const sample = (value: boolean | number, now: number): Observation => ({
		entityId: 'example',
		capability: 'example',
		value,
		unit: '',
		sourceId: 'example.8.value',
		quality: 'valid',
		measuredAt: now,
		verifiedAt: now,
		receivedAt: now,
		lastChange: 1000,
	});
	function fixture() {
		const fn = referenceConfiguration('apartment').functions[0];
		fn.inputs.presence = { entityId: 'example', capability: 'context' };
		fn.parameters.motionRequiresPresence = 0;
		fn.behavior = { continuityMs: 30000, awayOff: true, manualSignals: [], manualSignatureInputs: [] };
		const ctx: PolicyContext = {
			now: 10000,
			startedAt: 1000,
			timezone: 'UTC',
			inputs: {
				motion: sample(true, 10000),
				lux: sample(0, 10000),
				presence: { ...sample(false, 10000), quality: 'unavailable' },
			},
			actual: sample(false, 10000),
			owns: false,
			manual: false,
		};
		const decide = (memory: PolicyMemory) => {
			const base = lightingDecision(fn, ctx, memory),
				house = houseDecision(fn, ctx, memory);
			return commonDecision(fn, ctx) ?? house ?? base;
		};
		return { fn, ctx, decide };
	}
	it('allows fresh local motion while a presence source used for departure behavior is unavailable', () => {
		const f = fixture();
		assert.equal(f.decide({}).reason, 'motion_on');
		delete f.fn.parameters.motionRequiresPresence;
		assert.equal(lightingDecision(f.fn, f.ctx, {}).reason, 'presence_unconfirmed');
	});
	it('preserves confirmed motion ownership and completes quiet-time OFF during a house-source outage', () => {
		const f = fixture(),
			memory: PolicyMemory = { commandId: 'confirmed-motion-on', lastMotion: 9000 };
		f.ctx.owns = true;
		f.ctx.actual = sample(true, f.ctx.now);
		f.ctx.inputs.motion = sample(false, f.ctx.now);
		assert.equal(f.decide(memory).reason, 'motion_hold');
		for (let i = 0; i < 60; i++) {
			f.ctx.now += 5000;
			f.ctx.actual.verifiedAt = f.ctx.now;
			f.decide(memory);
		}
		assert.equal(memory.commandId, 'confirmed-motion-on');
		assert.equal(f.decide(memory).reason, 'motion_quiet_expired');
	});
	it('still discards a lost welcome lease and preserves a newer manual intervention', () => {
		const f = fixture(),
			memory: PolicyMemory = { commandId: 'welcome-on', welcomeUntil: 20000 };
		f.ctx.owns = true;
		f.ctx.actual = sample(true, f.ctx.now);
		assert.equal(f.decide(memory).reason, 'house_continuity_lost');
		assert.equal(memory.commandId, undefined);
		f.ctx.manual = true;
		assert.equal(f.decide({}).reason, 'manual_priority');
	});
});
