import { z } from 'zod';
import type { Scalar } from '../model/contracts';

const key = z
	.string()
	.regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
	.refine(k => !['constructor', 'prototype', '__proto__'].includes(k));
export const passiveContextSchema = z.strictObject({
	maxAgeMs: z.number().int().min(1000).max(300000).default(120000),
	calendarMaxAgeMs: z.number().int().min(1000).max(86400000).default(3600000),
	presenceKey: key.optional(),
	people: z
		.array(z.strictObject({ key, row: z.string().min(1).max(256) }))
		.max(64)
		.default([]),
	signatures: z
		.array(z.strictObject({ key, device: key }))
		.max(64)
		.default([]),
	usage: z
		.array(z.strictObject({ key, room: key }))
		.max(64)
		.default([]),
});
function get(value: unknown, ...parts: string[]): unknown {
	for (const part of parts) {
		if (!value || typeof value !== 'object' || !Object.hasOwn(value, part)) {
			return undefined;
		}
		value = (value as Record<string, unknown>)[part];
	}
	return value;
}

/** File snapshots only: original report/scan receipts survive repeated reads and producer outages. */
export function passiveFileContext(
	input: z.input<typeof passiveContextSchema>,
	documents: { heat?: unknown; light?: unknown; scan?: unknown },
	now: number,
): {
	values: Record<string, Scalar>;
	health: Record<string, boolean>;
	receipts: Record<string, number>;
	errors: Record<string, string>;
	calendar?: unknown;
} {
	const c = passiveContextSchema.parse(input);
	const keys = [
		c.presenceKey,
		...c.people.map(x => x.key),
		...c.signatures.map(x => x.key),
		...c.usage.map(x => x.key),
	].filter(Boolean);
	if (new Set(keys).size !== keys.length || !Number.isSafeInteger(now) || now < 0) {
		throw Error('passive_context_configuration');
	}
	const result: ReturnType<typeof passiveFileContext> = { values: {}, health: {}, receipts: {}, errors: {} };
	const fresh = (at: unknown, age = c.maxAgeMs): at is number =>
		typeof at === 'number' && Number.isSafeInteger(at) && at >= 0 && at <= now && now - at <= age;
	const put = (key: string, value: unknown, stamps: unknown[], valid: boolean): void => {
		if (
			!valid ||
			!stamps.length ||
			!stamps.every(at => fresh(at)) ||
			!['boolean', 'number', 'string'].includes(typeof value) ||
			(typeof value === 'number' && !Number.isFinite(value))
		) {
			result.health[key] = false;
			result.errors[key] = 'passive_context_evidence_unavailable';
			return;
		}
		result.values[key] = value as Scalar;
		result.health[key] = true;
		result.receipts[key] = Math.min(...stamps);
	};
	if (c.presenceKey) {
		const state = get(documents.heat, 'state', 'presence'),
			report = get(documents.heat, 'observed', 'presence');
		const status = get(state, 'status'),
			session = get(state, 'sessionId');
		put(
			c.presenceKey,
			status === 'home',
			[get(documents.heat, 'at'), get(state, 'checkedAt')],
			['home', 'away'].includes(String(status)) &&
				typeof session === 'string' &&
				!!session &&
				session === get(report, 'sessionId') &&
				get(report, 'healthy') === true &&
				get(report, 'complete') === true,
		);
	}
	for (const p of c.people) {
		const row = get(documents.scan, 'rows', p.row),
			verified = get(row, 'verifiedAt'),
			evaluated = get(row, 'evaluatedAt');
		const session = get(documents.scan, 'session');
		put(
			p.key,
			get(row, 'value'),
			[get(documents.scan, 'scanAt'), get(documents.scan, 'at'), verified, evaluated],
			get(documents.scan, 'schemaVersion') === 1 &&
				typeof session === 'string' &&
				!!session &&
				get(documents.scan, 'scanSucceeded') === true &&
				get(row, 'valid') === true &&
				typeof get(row, 'value') === 'boolean' &&
				typeof verified === 'number' &&
				typeof evaluated === 'number' &&
				verified <= evaluated &&
				typeof get(documents.scan, 'scanAt') === 'number' &&
				typeof get(documents.scan, 'at') === 'number' &&
				verified >= (get(documents.scan, 'scanAt') as number) &&
				evaluated <= (get(documents.scan, 'at') as number),
		);
	}
	for (const s of c.signatures) {
		const device = get(documents.light, 'observed', 'devices', s.device),
			value = get(device, 'signature');
		put(
			s.key,
			value,
			[get(documents.light, 'at')],
			get(device, 'healthy') === true && typeof value === 'string' && value.length <= 512,
		);
	}
	for (const u of c.usage) {
		const context = get(documents.light, 'context', u.room),
			light = get(context, 'light'),
			motion = get(context, 'motion');
		put(
			u.key,
			light === true || motion === true,
			[get(documents.light, 'at'), get(context, 'checkedAt')],
			get(context, 'fresh') === true &&
				get(context, 'healthy') === true &&
				typeof light === 'boolean' &&
				typeof motion === 'boolean',
		);
	}
	const calendar = get(documents.heat, 'calendarInput');
	if (
		fresh(get(documents.heat, 'at')) &&
		fresh(get(calendar, 'fetchedAt'), c.calendarMaxAgeMs) &&
		get(calendar, 'complete') === true &&
		Array.isArray(get(calendar, 'events')) &&
		typeof get(calendar, 'from') === 'number' &&
		typeof get(calendar, 'through') === 'number' &&
		(get(calendar, 'from') as number) <= now &&
		(get(calendar, 'through') as number) > now
	) {
		result.calendar = structuredClone(calendar);
	} else {
		result.errors.calendar = 'passive_calendar_evidence_unavailable';
	}
	return result;
}
