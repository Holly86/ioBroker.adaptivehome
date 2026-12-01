import { z } from 'zod';

/** Review contract only. This module has no executor, device writer or timer replayer. */
export const lightRestartPlanSchema = z
	.strictObject({
		physicalId: z.string().min(1).max(256),
		configRevision: z.number().int().nonnegative(),
		holdMs: z.number().int().min(1000).max(86400000),
		maxRunMs: z.number().int().min(1000).max(86400000),
		maxProofAgeMs: z.number().int().min(1000).max(60000).default(15000),
	})
	.refine(p => p.maxRunMs >= p.holdMs && p.maxRunMs <= p.holdMs + 30000, 'bounded quiet-time margin required');
export type LightRestartPlan = z.input<typeof lightRestartPlanSchema>;
export interface LightRestartObservation {
	physicalId: string;
	configRevision: number;
	checkedAt: number;
	on: boolean | null;
	exclusiveWriter: boolean;
	manualActive: boolean;
	/** Hardware acceptance is required; a declared capability or software timer is insufficient. */
	timer: {
		verified: 'hardware' | 'contract' | 'unknown';
		atomicWithOn: boolean;
		independentOfController: boolean;
		manualCancelsOrReplaces: boolean;
		motionRenewalVerified: boolean;
		maxRunMs: number;
	};
	/** An observed ON alone never constructs this device-readback proof. */
	lease?: {
		commandId: string;
		physicalId: string;
		configRevision: number;
		sentAt: number;
		confirmedAt: number;
		expiresAt: number;
		readbackAt: number;
		manualUnchanged: boolean;
	};
}
export interface LightRestartReview {
	readyForNewAutomaticOn: boolean;
	reason: string;
	next: 'prepare_hardware_acceptance' | 'manual_review' | 'observe_device_expiry' | 'new_bounded_command';
	/** Every result remains a review: no retrospective OFF or old queued ON is authorized. */
	replayCommands: never[];
}
export function inspectLightRestartSafety(
	rawPlan: LightRestartPlan,
	observation: LightRestartObservation,
	now: number,
): LightRestartReview {
	const plan = lightRestartPlanSchema.parse(rawPlan);
	const result = (reason: string, next: LightRestartReview['next'], ready = false): LightRestartReview => ({
		readyForNewAutomaticOn: ready,
		reason,
		next,
		replayCommands: [],
	});
	const fresh = (at: number): boolean =>
		Number.isFinite(at) && at >= 0 && at <= now && now - at <= plan.maxProofAgeMs;
	if (
		!Number.isFinite(now) ||
		observation.physicalId !== plan.physicalId ||
		observation.configRevision !== plan.configRevision ||
		!fresh(observation.checkedAt) ||
		typeof observation.on !== 'boolean'
	) {
		return result('light_restart_evidence_missing', 'manual_review');
	}
	if (!observation.exclusiveWriter || observation.manualActive) {
		return result('light_restart_manual_or_writer_conflict', 'manual_review');
	}
	const t = observation.timer;
	if (
		t.verified !== 'hardware' ||
		!t.atomicWithOn ||
		!t.independentOfController ||
		!t.manualCancelsOrReplaces ||
		!t.motionRenewalVerified ||
		t.maxRunMs !== plan.maxRunMs
	) {
		return result('light_restart_device_timer_unverified', 'prepare_hardware_acceptance');
	}
	if (!observation.on) {
		return result('light_restart_new_bounded_on_prepared', 'new_bounded_command', true);
	}
	const lease = observation.lease;
	if (
		!lease ||
		!lease.commandId ||
		lease.physicalId !== plan.physicalId ||
		lease.configRevision !== plan.configRevision ||
		!lease.manualUnchanged ||
		!Number.isFinite(lease.sentAt) ||
		lease.sentAt < 0 ||
		!Number.isFinite(lease.confirmedAt) ||
		lease.confirmedAt < lease.sentAt ||
		!Number.isFinite(lease.expiresAt) ||
		lease.expiresAt <= lease.sentAt ||
		lease.expiresAt > lease.sentAt + plan.maxRunMs ||
		lease.confirmedAt > lease.expiresAt ||
		!fresh(lease.readbackAt) ||
		lease.readbackAt < lease.confirmedAt ||
		lease.readbackAt > observation.checkedAt
	) {
		return result('light_restart_unknown_on', 'manual_review');
	}
	if (now >= lease.expiresAt) {
		return result('light_restart_expiry_not_confirmed', 'manual_review');
	}
	return result('light_restart_device_expiry_observation_only', 'observe_device_expiry');
}
