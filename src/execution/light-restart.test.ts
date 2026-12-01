import { strict as assert } from 'node:assert';
import { inspectLightRestartSafety, lightRestartPlanSchema, type LightRestartObservation } from './light-restart';

describe('Prepared light restart protection', () => {
	const now = 1000000,
		plan = { physicalId: 'example-led', configRevision: 7, holdMs: 300000, maxRunMs: 300000 };
	function observation(): LightRestartObservation {
		return {
			physicalId: plan.physicalId,
			configRevision: 7,
			checkedAt: now,
			on: false,
			exclusiveWriter: true,
			manualActive: false,
			timer: {
				verified: 'hardware',
				atomicWithOn: true,
				independentOfController: true,
				manualCancelsOrReplaces: true,
				motionRenewalVerified: true,
				maxRunMs: 300000,
			},
		};
	}
	it('prepares only a new bounded command from a fresh OFF; never provides a replay writer', () => {
		const result = inspectLightRestartSafety(plan, observation(), now);
		assert.equal(result.readyForNewAutomaticOn, true);
		assert.deepEqual(result.replayCommands, []);
	});
	it('requires hardware evidence of atomic expiry, controller independence, renewal and manual priority', () => {
		for (const key of [
			'atomicWithOn',
			'independentOfController',
			'manualCancelsOrReplaces',
			'motionRenewalVerified',
		] as const) {
			const o = observation();
			o.timer[key] = false;
			assert.equal(inspectLightRestartSafety(plan, o, now).reason, 'light_restart_device_timer_unverified');
		}
		for (const verified of ['contract', 'unknown'] as const) {
			const o = observation();
			o.timer.verified = verified;
			assert.equal(inspectLightRestartSafety(plan, o, now).readyForNewAutomaticOn, false);
		}
	});
	it('never adopts an observed ON, including a manual OFF/ON ending in the same boolean value', () => {
		const o = observation();
		o.on = true;
		assert.equal(inspectLightRestartSafety(plan, o, now).reason, 'light_restart_unknown_on');
		o.lease = {
			commandId: 'old-command',
			physicalId: plan.physicalId,
			configRevision: 7,
			sentAt: now - 1000,
			confirmedAt: now - 500,
			expiresAt: now + 299000,
			readbackAt: now,
			manualUnchanged: false,
		};
		assert.equal(inspectLightRestartSafety(plan, o, now).reason, 'light_restart_unknown_on');
	});
	it('observes an independently expiring device lease after restart without restoring old ownership', () => {
		const o = observation();
		o.on = true;
		o.lease = {
			commandId: 'own-command',
			physicalId: plan.physicalId,
			configRevision: 7,
			sentAt: now - 1000,
			confirmedAt: now - 500,
			expiresAt: now + 299000,
			readbackAt: now,
			manualUnchanged: true,
		};
		const result = inspectLightRestartSafety(plan, o, now);
		assert.equal(result.next, 'observe_device_expiry');
		assert.equal(result.readyForNewAutomaticOn, false);
		assert.deepEqual(result.replayCommands, []);
		o.lease.expiresAt = now - 1;
		assert.equal(inspectLightRestartSafety(plan, o, now).reason, 'light_restart_expiry_not_confirmed');
	});
	it('rejects stale/future/mismatched readback, conflicts, manual mode and an extended lease', () => {
		for (const mode of ['stale', 'future', 'physical', 'revision', 'writer', 'manual', 'unknown']) {
			const o = observation();
			if (mode === 'stale') {
				o.checkedAt = now - 60001;
			}
			if (mode === 'future') {
				o.checkedAt = now + 1;
			}
			if (mode === 'physical') {
				o.physicalId = 'other-led';
			}
			if (mode === 'revision') {
				o.configRevision++;
			}
			if (mode === 'writer') {
				o.exclusiveWriter = false;
			}
			if (mode === 'manual') {
				o.manualActive = true;
			}
			if (mode === 'unknown') {
				o.on = null;
			}
			assert.equal(inspectLightRestartSafety(plan, o, now).readyForNewAutomaticOn, false, mode);
		}
		assert.equal(lightRestartPlanSchema.safeParse({ ...plan, maxRunMs: 3600000 }).success, false);
	});
});
