import type { StateMetadata, StateValue } from '../integrations/registry';
import { DERIVED_SOURCE_TIME } from '../integrations/registry';
import type { SourceConnection, SourceOutput } from './schema';
import { connectionPrefix } from './schema';
import { deadline } from '../runtime/clock';
import { windowMatches } from '../config/schedule';
import { createHash } from 'node:crypto';
import { calendarAvailable, type CalendarRead } from '../context/read-observer';
import { backendReadDocument, readFailure, ReadBackoff, type ReadDiagnostic } from './read-errors';
import { passiveReceiptTime } from './passive-receipt';
import { hmipDeliveryReceiptId, hmipRetainedTime } from './hmip-delivery';
import { hmipBatchReceiptId } from './hmip-evidence';

export function select(document: unknown, path: (string | number)[]): unknown {
	let current = document;
	for (const part of path) {
		if (
			!current ||
			typeof current !== 'object' ||
			!Object.hasOwn(current, part) ||
			['__proto__', 'constructor', 'prototype'].includes(String(part))
		) {
			return undefined;
		}
		current = (current as Record<string, unknown>)[part];
	}
	return current;
}
export function sourceTimestamp(value: unknown): number {
	return typeof value === 'number'
		? value
		: typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?$/.test(value)
			? Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`)
			: NaN;
}
interface ForecastRow {
	slot: number;
	at: number;
	minimum: unknown;
	maximum: unknown;
	temperature: number;
	times: number[];
	checkedAt: number;
}
function stateForecast(output: SourceOutput, document: unknown, now: number, all = false): ForecastRow[] | undefined {
	if (!output.forecast?.points) {
		return undefined;
	}
	const rows = output.forecast.points.map((p, slot) => {
		const at = select(document, p.at),
			lo = select(document, p.minimum),
			hi = select(document, p.maximum),
			times = p.timestamps.map(path => sourceTimestamp(select(document, path)));
		return {
			slot,
			minimum: lo,
			maximum: hi,
			times,
			at: typeof at === 'number' ? at : NaN,
			temperature: typeof lo === 'number' && typeof hi === 'number' && lo <= hi ? (lo + hi) / 2 : NaN,
			checkedAt: times.every(Number.isFinite) ? Math.min(...times) : NaN,
		};
	});
	return all
		? rows
		: rows
				.filter(p => !Number.isFinite(p.at) || p.at > now)
				.sort((a, b) => a.at - b.at)
				.slice(0, output.forecast.samples);
}
function forecastProgresses(rows: ForecastRow[], prior?: Map<number, ForecastRow>): boolean {
	return rows.every(row => {
		const old = prior?.get(row.slot);
		if (!old) {
			return true;
		}
		if (row.times.some((time, i) => time < old.times[i])) {
			return false;
		}
		// One receipt covers the complete point; two cover min/max; three cover at/min/max.
		const receipts = (part: number): number[] =>
			row.times.length === 1 ? [0] : row.times.length === 2 ? (part === 0 ? [0, 1] : [part - 1]) : [part];
		return [row.at, row.minimum, row.maximum].every(
			(value, part) =>
				value === [old.at, old.minimum, old.maximum][part] ||
				receipts(part).every(index => row.times[index] > old.times[index]),
		);
	});
}
function decoded(output: SourceOutput, document: unknown, now: number): unknown {
	let raw = output.paths ? output.paths.map(path => select(document, path)) : select(document, output.path);
	if (output.transform === 'forecastMedian' && output.forecast?.points) {
		raw = stateForecast(output, document, now);
	}
	if (output.jsonPath) {
		if (typeof raw !== 'string' || raw.length > 16384) {
			return undefined;
		}
		try {
			raw = select(JSON.parse(raw), output.jsonPath);
		} catch {
			return undefined;
		}
	}
	if (output.transform === 'calendarAvailable') {
		raw = output.calendar ? calendarAvailable(raw as CalendarRead, output.calendar, now) : undefined;
	} else if (output.transform === 'cases') {
		const match = output.cases?.find(
			c =>
				c.requires.every(r => select(document, r.path) === r.equals) &&
				(!c.window || windowMatches(c.window, now, c.timezone)),
		);
		raw = match ? match.value : output.defaultValue;
	} else if (output.transform !== 'scalar') {
		if (!Array.isArray(raw) || !raw.length || raw.length > 10000) {
			return undefined;
		}
		if (output.transform === 'forecastMedian') {
			const f = output.forecast;
			if (!f || raw.length !== f.samples) {
				return undefined;
			}
			const rows = raw as { at: number; temperature: number }[];
			if (
				rows.some(
					(r, i) =>
						!r ||
						!Number.isFinite(r.at) ||
						!Number.isFinite(r.temperature) ||
						r.temperature < -50 ||
						r.temperature > 55 ||
						r.at < now ||
						(i > 0 && r.at - rows[i - 1].at !== f.cadenceMs),
				) ||
				rows[0].at - now > f.cadenceMs ||
				rows.at(-1)!.at - now < f.horizonMs
			) {
				return undefined;
			}
			const sorted = rows.map(r => r.temperature).sort((a, b) => a - b),
				half = Math.floor(sorted.length / 2);
			raw = sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
		} else if (output.transform === 'maximum') {
			if (!raw.every(v => typeof v === 'number' && Number.isFinite(v))) {
				return undefined;
			}
			raw = Math.max(...raw);
		} else {
			// Missing members may not be converted into absence/closed windows.
			if (!raw.every(v => typeof v === 'boolean')) {
				return undefined;
			}
			raw = output.transform === 'any' ? raw.some(Boolean) : raw.every(Boolean);
		}
	}
	if (output.map) {
		raw = output.map[String(raw)];
	}
	if (typeof raw !== output.type || (typeof raw === 'string' && raw.length > 512)) {
		return undefined;
	}
	if (typeof raw === 'number') {
		raw = raw * output.scale + output.offset;
		if (
			!Number.isFinite(raw) ||
			Number(raw) < (output.min ?? -Infinity) ||
			Number(raw) > (output.max ?? Infinity)
		) {
			return undefined;
		}
	}
	return raw;
}
export interface SourceDocument {
	document: unknown;
	fetchedAt?: number;
}
export interface SourcePort {
	readState(id: string): Promise<StateValue | null>;
	readFile(key: string): Promise<unknown>;
	getJSON(key: string): Promise<SourceDocument>;
	readBackend?(backend: string): Promise<unknown>;
}
export interface SourceEvidence {
	quality: 'valid' | 'stale' | 'unknown' | 'invalid';
	reason:
		| 'accepted'
		| 'report_expired'
		| 'guard_expired'
		| 'evidence_missing'
		| 'requirements_failed'
		| 'source_read_failed'
		| 'device_missing'
		| 'device_ambiguous'
		| 'device_unreachable'
		| 'device_identity_invalid'
		| 'continuity_expired';
	// Device-level failures stay independent from a successful bridge GET.
	maxAgeMs: number;
	/** Last reported is diagnostic only; it does not make an expired output eligible for control. */
	reportedAt?: number;
	reportedValue?: string | number | boolean;
	verifiedAt?: number;
	evidenceKind?: 'field-report' | 'retained-state';
}
/** In-memory derived states only. No foreign/device writer exists on this port. */
export class SourceConnections {
	private values = new Map<string, StateValue>();
	private validUntil = new Map<string, number>();
	private definitions = new Map<string, StateMetadata>();
	private attempted = new Map<string, number>();
	private pending = new Set<string>();
	private backoffs = new Map<string, ReadBackoff>();
	private accepted = new Map<
		string,
		{
			checkedAt: number;
			eventAt?: number;
			value: unknown;
			ts: number;
			lc?: number;
			evaluatedAt: number;
			basis?: string;
			phase?: string;
		}
	>();
	private sessions = new Map<string, string>();
	private forecastEvidence = new Map<string, Map<number, ForecastRow>>();
	private signature = '';
	readonly errors: Record<string, string> = {};
	readonly diagnostics: Record<string, ReadDiagnostic> = {};
	readonly inputErrors: Record<string, Record<string, ReadDiagnostic>> = {};
	private readonly evidenceValues: Record<string, SourceEvidence> = {};
	get evidence(): Record<string, SourceEvidence> {
		for (const [path, expires] of this.validUntil) {
			if (this.now() > expires && this.evidenceValues[path]) {
				this.evidenceValues[path].quality = 'stale';
				this.evidenceValues[path].reason = 'continuity_expired';
			}
		}
		return this.evidenceValues;
	}
	constructor(
		private namespace: string,
		private port: SourcePort,
		private now: () => number = Date.now,
	) {}
	configure(connections: SourceConnection[]): void {
		const signature = JSON.stringify(connections);
		if (signature === this.signature) {
			return;
		}
		this.signature = signature;
		this.values.clear();
		this.validUntil.clear();
		this.definitions.clear();
		this.attempted.clear();
		this.pending.clear();
		this.backoffs.clear();
		for (const key of Object.keys(this.errors)) {
			delete this.errors[key];
		}
		for (const key of Object.keys(this.diagnostics)) {
			delete this.diagnostics[key];
		}
		for (const key of Object.keys(this.inputErrors)) {
			delete this.inputErrors[key];
		}
		for (const key of Object.keys(this.evidenceValues)) {
			delete this.evidenceValues[key];
		}
		this.accepted.clear();
		this.forecastEvidence.clear();
		this.sessions.clear();
		for (const c of connections) {
			for (const o of c.outputs) {
				const p = `${connectionPrefix(this.namespace, c.id)}.${o.key}`;
				for (const [suffix, type, unit] of [
					['', o.type, o.unit],
					['.verifiedAt', 'number', ''],
					['.eventAt', 'number', ''],
				] as const) {
					this.definitions.set(p + suffix, { type, unit, read: true, write: false });
				}
			}
		}
	}
	metadata(id: string): StateMetadata | null {
		return this.definitions.get(id) ?? null;
	}
	read(id: string): StateValue | null {
		const path = id.replace(/\.(?:verifiedAt|eventAt)$/, ''),
			expires = this.validUntil.get(id) ?? this.validUntil.get(path);
		if (expires !== undefined && this.now() > expires) {
			return { val: null, ts: this.now(), ack: true, q: 1 };
		}
		return this.values.get(id) ?? null;
	}
	async refresh(connections: SourceConnection[]): Promise<void> {
		this.configure(connections);
		const signature = this.signature;
		await Promise.all(
			connections.map(async c => {
				if (!c.enabled) {
					return;
				}
				const at = this.now(),
					previous = this.attempted.get(c.id);
				const backoff = this.backoffs.get(c.id) ?? new ReadBackoff();
				this.backoffs.set(c.id, backoff);
				if (this.pending.has(c.id) || backoff.blocked(at)) {
					return;
				}
				if (previous !== undefined && at >= previous && at - previous < c.intervalMs) {
					return;
				}
				this.attempted.set(c.id, at);
				this.pending.add(c.id);
				const attemptVersion = backoff.version;
				try {
					let data: SourceDocument;
					const inputErrors: Record<string, ReadDiagnostic> = {};
					if (c.kind === 'json-file') {
						data = { document: await deadline(this.port.readFile(c.fileKey), 5000) };
					} else if (c.kind === 'http-json') {
						data = await deadline(this.port.getJSON(c.endpointKey), 5000);
					} else if (c.kind === 'backend-json') {
						if (!this.port.readBackend) {
							throw Error('source_backend_unavailable');
						}
						// The maintained backend allows 15s for its shared-session REST read, plus message delivery.
						// Refresh runs in the background; this bounded wait never suspends independent functions.
						data = backendReadDocument(await deadline(this.port.readBackend(c.backend), 20000));
					} else if (c.kind === 'state-map') {
						const receiptReads = new Map<string, Promise<StateValue | null>>();
						const receipt = (id: string): Promise<StateValue | null> => {
							if (!receiptReads.has(id)) {
								receiptReads.set(id, deadline(this.port.readState(id), 5000));
							}
							return receiptReads.get(id)!;
						};
						const document: Record<string, Record<string, unknown>> = {
							values: {},
							timestamps: {},
							changedAt: {},
							reportedAt: {},
							validUntil: {},
							valid: {},
						};
						await Promise.all(
							c.inputs.map(async input => {
								try {
									const state = await deadline(this.port.readState(input.stateId), 5000);
									const receiptAt = input.receiptStateId
										? passiveReceiptTime(
												input.stateId,
												state,
												await receipt(input.receiptStateId),
												this.now(),
											)
										: state?.ts;
									const valid =
										!!state?.ack &&
										!state.q &&
										Number.isFinite(state.ts) &&
										state.ts >= 0 &&
										state.ts <= this.now() &&
										receiptAt !== null &&
										receiptAt !== undefined;
									let verifiedAt = receiptAt;
									if (input.retainedState) {
										const r = input.retainedState,
											backend = /^hmip\.\d+/.exec(input.stateId)?.[0];
										verifiedAt =
											backend &&
											input.receiptStateId === hmipBatchReceiptId(backend) &&
											r.deliveryStateId === hmipDeliveryReceiptId(backend)
												? hmipRetainedTime(
														input.stateId,
														state,
														await receipt(input.receiptStateId),
														await receipt(r.deliveryStateId),
														this.now(),
														r.maxSilenceMs,
														r.maxHoldMs,
													)
												: null;
										document.validUntil[input.key] =
											verifiedAt === null || receiptAt === null || receiptAt === undefined
												? null
												: Math.min(verifiedAt + r.maxSilenceMs, receiptAt + r.maxHoldMs);
									}
									document.valid[input.key] =
										valid && verifiedAt !== null && verifiedAt !== undefined;
									document.values[input.key] = valid ? state.val : null;
									document.timestamps[input.key] = valid ? verifiedAt : null;
									document.reportedAt[input.key] = valid ? receiptAt : null;
									document.changedAt[input.key] = valid ? (state.lc ?? state.ts) : null;
								} catch (error) {
									inputErrors[input.key] = readFailure(error, this.now()).diagnostic;
									document.valid[input.key] = false;
									document.values[input.key] = null;
									document.timestamps[input.key] = null;
									document.changedAt[input.key] = null;
									document.reportedAt[input.key] = null;
								}
							}),
						);
						data = { document };
					} else {
						const s = await deadline(this.port.readState(c.stateId), 5000);
						if (
							!s?.ack ||
							s.q ||
							!Number.isFinite(s.ts) ||
							s.ts > this.now() ||
							this.now() - s.ts > c.maxAgeMs ||
							typeof s.val !== 'string' ||
							s.val.length > 1048576
						) {
							throw Error('source_state_invalid');
						}
						data = { document: JSON.parse(s.val) };
					}
					if (JSON.stringify(data.document).length > 1048576) {
						throw Error('source_document_too_large');
					}
					if (signature !== this.signature) {
						return;
					}
					// Separate Node processes can straddle the same millisecond at message delivery.
					// Wait once for a one-millisecond receipt to become eligible; never rewrite its time.
					if (c.kind === 'backend-json' && data.fetchedAt === this.now() + 1) {
						await new Promise<void>(resolve => setTimeout(resolve, 1));
						if (signature !== this.signature) {
							return;
						}
					}
					for (const output of c.outputs) {
						this.project(c, output, data);
					}
					if (Object.keys(inputErrors).length) {
						this.inputErrors[c.id] = inputErrors;
					} else {
						delete this.inputErrors[c.id];
					}
					delete this.errors[c.id];
					delete this.diagnostics[c.id];
					backoff.success(attemptVersion);
				} catch (error) {
					if (signature !== this.signature) {
						return;
					}
					const failure = backoff.failure(error, this.now(), c.intervalMs);
					this.errors[c.id] = failure.diagnostic.code;
					this.diagnostics[c.id] = failure.diagnostic;
					for (const output of c.outputs) {
						const path = `${connectionPrefix(this.namespace, c.id)}.${output.key}`;
						this.evidenceValues[path] = {
							quality: 'unknown',
							reason: 'source_read_failed',
							maxAgeMs: output.maxAgeMs ?? c.maxAgeMs,
						};
						this.invalidate(path);
					}
				} finally {
					if (signature === this.signature) {
						this.pending.delete(c.id);
					}
				}
			}),
		);
	}
	private invalidate(p: string): void {
		this.validUntil.delete(p);
		for (const suffix of ['', '.verifiedAt', '.eventAt']) {
			this.values.set(p + suffix, { val: null, ts: this.now(), ack: true, q: 0x01 });
		}
	}
	private project(c: SourceConnection, o: SourceOutput, data: SourceDocument): void {
		const p = `${connectionPrefix(this.namespace, c.id)}.${o.key}`,
			now = this.now();
		const maxAgeMs = o.maxAgeMs ?? c.maxAgeMs;
		const expires = o.validUntilPaths?.map(path => sourceTimestamp(select(data.document, path)));
		if (o.hueLight) {
			const lights =
				data.document && typeof data.document === 'object' && !Array.isArray(data.document)
					? Object.values(data.document)
					: [];
			const matches = lights.filter(light => {
				const identity = select(light, ['uniqueid']);
				return typeof identity === 'string' && identity.toLowerCase() === o.hueLight!.uniqueId.toLowerCase();
			});
			const reason =
				c.kind !== 'http-json'
					? 'device_identity_invalid'
					: matches.length === 0
						? 'device_missing'
						: matches.length !== 1
							? 'device_ambiguous'
							: select(matches[0], ['state', 'reachable']) !== true
								? 'device_unreachable'
								: undefined;
			if (reason) {
				this.evidenceValues[p] = { quality: 'unknown', reason, maxAgeMs };
				this.invalidate(p);
				return;
			}
			data = { ...data, document: matches[0] };
		}
		const forecastRows = o.forecast?.points ? stateForecast(o, data.document, now) : undefined;
		const stamps = o.timestampPaths?.map(path => sourceTimestamp(select(data.document, path)));
		const evidenceTimes = forecastRows?.flatMap(p => p.times) ?? stamps ?? [];
		const checkedAt = forecastRows
			? Math.min(...forecastRows.map(p => p.checkedAt))
			: stamps
				? Math.min(...stamps)
				: o.timestampPath
					? sourceTimestamp(select(data.document, o.timestampPath))
					: c.kind === 'http-json'
						? data.fetchedAt
						: undefined;
		const eventAt = o.eventTimestampPath ? sourceTimestamp(select(data.document, o.eventTimestampPath)) : undefined;
		const reportedAt = o.reportedTimestampPaths
			? Math.min(...o.reportedTimestampPaths.map(path => sourceTimestamp(select(data.document, path))))
			: o.reportedTimestampPath
				? sourceTimestamp(select(data.document, o.reportedTimestampPath))
				: checkedAt;
		const value = decoded(o, data.document, now);
		const expiredGuard = (o.evidenceRequirements ?? []).some(r => {
			const time = sourceTimestamp(select(data.document, r.timestampPath));
			return Number.isFinite(time) && time >= 0 && time <= now && now - time > r.maxAgeMs;
		});
		const reported =
			checkedAt !== undefined &&
			Number.isFinite(checkedAt) &&
			checkedAt >= 0 &&
			checkedAt <= now &&
			value !== undefined;
		const expired = reported && now - checkedAt > maxAgeMs;
		const hasReport =
			reportedAt !== undefined &&
			Number.isFinite(reportedAt) &&
			reportedAt >= 0 &&
			reportedAt <= now &&
			value !== undefined;
		this.evidenceValues[p] = {
			quality: expired || expiredGuard ? 'stale' : 'unknown',
			reason: expired
				? 'report_expired'
				: expiredGuard
					? 'guard_expired'
					: reported
						? 'requirements_failed'
						: 'evidence_missing',
			maxAgeMs,
			...(hasReport ? { reportedAt, reportedValue: value as string | number | boolean } : {}),
			...(reported && reportedAt !== checkedAt
				? { verifiedAt: checkedAt, evidenceKind: 'retained-state' as const }
				: {}),
		};
		if (
			expires?.some(time => !Number.isFinite(time) || time < now) ||
			evidenceTimes.some(t => !Number.isFinite(t) || t < 0 || t > now || now - t > maxAgeMs) ||
			(o.evidenceRequirements ?? []).some(r => {
				const time = sourceTimestamp(select(data.document, r.timestampPath));
				return !Number.isFinite(time) || time < 0 || time > now || now - time > r.maxAgeMs;
			}) ||
			checkedAt === undefined ||
			!Number.isFinite(checkedAt) ||
			checkedAt > now ||
			checkedAt < 0 ||
			now - checkedAt > maxAgeMs ||
			(eventAt !== undefined && (!Number.isFinite(eventAt) || eventAt > now || eventAt < 0)) ||
			value === undefined ||
			!o.requires.every(r => select(data.document, r.path) === r.equals) ||
			(forecastRows && !forecastProgresses(forecastRows, this.forecastEvidence.get(p)))
		) {
			this.invalidate(p);
			return;
		}
		const previous = this.accepted.get(p);
		const timed = o.transform === 'cases' || o.transform === 'calendarAvailable' || !!o.forecast?.points;
		const basis = timed
			? createHash('sha256')
					.update(
						JSON.stringify(
							o.transform === 'calendarAvailable'
								? select(data.document, o.path)
								: o.transform === 'cases'
									? o.cases?.map(c => c.requires.map(r => select(data.document, r.path)))
									: forecastRows!.map(row => [row.slot, row.at, row.minimum, row.maximum]),
						),
					)
					.digest('hex')
			: undefined;
		const phase = forecastRows
			? JSON.stringify(forecastRows.map(row => row.at))
			: o.transform === 'calendarAvailable'
				? value === true
					? 'available'
					: value === false
						? 'unavailable'
						: 'unknown'
				: o.transform === 'cases'
					? String(
							o.cases?.findIndex(
								c =>
									c.requires.every(r => select(data.document, r.path) === r.equals) &&
									(!c.window || windowMatches(c.window, now, c.timezone)),
							),
						)
					: undefined;
		const timedTransition =
			!!forecastRows || (timed && !!previous && previous.basis === basis && previous.phase !== phase);
		if (
			previous &&
			(now < previous.evaluatedAt ||
				checkedAt < previous.checkedAt ||
				(timed && !forecastRows && checkedAt === previous.checkedAt && basis !== previous.basis) ||
				(checkedAt === previous.checkedAt && value !== previous.value && !timedTransition) ||
				(eventAt !== undefined && previous.eventAt !== undefined && eventAt < previous.eventAt))
		) {
			this.invalidate(p);
			return;
		}
		if (o.sessionPath) {
			const session = select(data.document, o.sessionPath),
				previous = this.sessions.get(p);
			if (typeof session !== 'string' || !session || session.length > 256) {
				this.invalidate(p);
				return;
			}
			this.sessions.set(p, session);
			if (previous !== undefined && previous !== session) {
				this.accepted.delete(p);
				this.forecastEvidence.delete(p);
				this.invalidate(p);
				return;
			}
		}
		const changed = previous?.value !== value;
		if (forecastRows) {
			const evidence = this.forecastEvidence.get(p) ?? new Map<number, ForecastRow>();
			// Remember trustworthy unused rows without letting their updates block the selected window.
			// A silent rewrite cannot become trusted merely by moving into the window later.
			for (const row of stateForecast(o, data.document, now, true)!) {
				if (
					Number.isFinite(row.at) &&
					typeof row.minimum === 'number' &&
					Number.isFinite(row.minimum) &&
					typeof row.maximum === 'number' &&
					Number.isFinite(row.maximum) &&
					row.minimum <= row.maximum &&
					row.times.every(time => Number.isFinite(time) && time >= 0 && time <= now) &&
					forecastProgresses([row], evidence)
				) {
					evidence.set(row.slot, row);
				}
			}
			this.forecastEvidence.set(p, evidence);
		}
		// A repeat read advances proof only. It cannot manufacture a new physical event.
		const ts = eventAt ?? (changed ? (timed ? now : checkedAt) : previous.ts),
			lc = changed ? ts : previous?.lc;
		this.accepted.set(p, { checkedAt, eventAt, value, ts, lc, evaluatedAt: now, basis, phase });
		this.evidenceValues[p].quality = 'valid';
		this.evidenceValues[p].reason = 'accepted';
		if (expires) {
			this.validUntil.set(p, Math.min(...expires));
		} else {
			this.validUntil.delete(p);
		}
		this.values.set(p, {
			val: value,
			ts,
			lc,
			ack: true,
			q: 0,
			// A publication receipt can precede the local cache's change timestamp.
			...((timed && eventAt === undefined) ||
			(c.kind === 'state-map' && c.inputs.some(input => input.receiptStateId))
				? { [DERIVED_SOURCE_TIME]: checkedAt }
				: {}),
		});
		this.values.set(`${p}.verifiedAt`, { val: checkedAt, ts: checkedAt, ack: true, q: 0 });
		if (eventAt !== undefined) {
			this.values.set(`${p}.eventAt`, { val: eventAt, ts: checkedAt, ack: true, q: 0 });
		}
	}
}
