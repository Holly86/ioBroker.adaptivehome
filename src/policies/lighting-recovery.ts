import type { FunctionConfig, Observation } from '../model/contracts';
import type { PolicyContext, PolicyDecision, PolicyMemory } from './policy';
import { noAction } from './policy';

/** Live-generation recovery only. Never reconstruct ownership from an observed ON or a saved timer. */
export function lightingRecovery(
	fn: FunctionConfig,
	ctx: PolicyContext,
	memory: PolicyMemory,
	gap: boolean,
): PolicyDecision | undefined {
	const motion = ctx.inputs.motion;
	const missing = ctx.actual?.quality !== 'valid' || motion?.quality !== 'valid';
	const abandon = (reason: string): PolicyDecision => {
		delete memory.commandId;
		delete memory.lastMotion;
		delete memory.quietSince;
		delete memory.lightEvidence;
		delete memory.lightRecoverySince;
		memory.baselineAt = ctx.now;
		memory.lightOwnerLoss = reason;
		return noAction(reason, 'Automatic light ownership requires review; no OFF was issued');
	};
	if (!ctx.owns || ctx.manual) {
		delete memory.lightEvidence;
		delete memory.lightRecoverySince;
		return undefined;
	}
	if (memory.lightEvidence?.commandId !== memory.commandId) {
		delete memory.lightEvidence;
		delete memory.lightRecoverySince;
	}
	const sources: Record<string, Observation | null> = { actuator: ctx.actual };
	for (const name of new Set([
		...(fn.behavior?.manualSignatureInputs ?? []),
		...(fn.behavior?.manualSignals ?? []).map(s => s.input),
	])) {
		sources[`input:${name}`] = ctx.inputs[name] ?? null;
	}
	const markers: NonNullable<PolicyMemory['lightEvidence']>['markers'] = {};
	for (const [name, value] of Object.entries(sources)) {
		if (
			value?.quality !== 'valid' ||
			!Number.isFinite(value.lastChange) ||
			value.lastChange! < 0 ||
			value.lastChange! > ctx.now
		) {
			continue;
		}
		markers[name] = {
			sourceId: value.sourceId,
			value: value.value,
			changedAt: value.lastChange!,
			...(fn.behavior?.manualSignals.some(s => `input:${s.input}` === name) ? { eventAt: value.measuredAt } : {}),
		};
	}
	if (gap || missing || memory.lightRecoverySince !== undefined) {
		const proof = memory.lightEvidence;
		if (!proof || Object.keys(proof.markers).length !== Object.keys(sources).length) {
			return abandon('light_recovery_evidence_missing');
		}
		memory.lightRecoverySince ??= proof.at;
		delete memory.quietSince;
		if (ctx.now < proof.at || ctx.now - memory.lightRecoverySince > (fn.behavior?.maxRecoveryGapMs ?? 120000)) {
			return abandon('light_recovery_expired');
		}
		if (missing) {
			return noAction(
				'light_recovery_waiting',
				'Automatic light lease paused until fresh source evidence returns',
			);
		}
		if (
			Object.keys(markers).length !== Object.keys(sources).length ||
			JSON.stringify(markers) !== JSON.stringify(proof.markers)
		) {
			return abandon('light_recovery_changed');
		}
		if (Object.values(sources).some(value => !value || (value.verifiedAt ?? value.measuredAt) <= proof.at)) {
			return noAction('light_recovery_waiting', 'A cached value alone does not prove recovery');
		}
		delete memory.lightRecoverySince;
		memory.quietSince = ctx.now;
		memory.lightEvidence = { ...proof, at: ctx.now };
		return noAction(
			'light_recovery_resumed',
			'Unchanged own light verified; a complete new quiet period starts now',
		);
	}
	if (memory.commandId && ctx.actual?.value !== false && ctx.actual?.value !== 0) {
		memory.lightEvidence = { commandId: memory.commandId, at: ctx.now, markers };
		delete memory.lightOwnerLoss;
	}
	return undefined;
}
