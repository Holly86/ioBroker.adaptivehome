import { strict as assert } from 'node:assert';
import { passiveFileContext } from './passive-files';

describe('Passive file context evidence', () => {
	const now = 1000000;
	function fixture() {
		const config = {
			presenceKey: 'presence',
			people: [{ key: 'person', row: 'phone' }],
			signatures: [{ key: 'signature', device: 'lamp' }],
			usage: [{ key: 'usage', room: 'room' }],
		};
		const heat = {
			at: now - 50,
			state: { presence: { status: 'home', sessionId: 'session', checkedAt: now - 100 } },
			observed: { presence: { sessionId: 'session', healthy: true, complete: true } },
			calendarInput: {
				fetchedAt: now - 1000,
				complete: true,
				from: now - 100000,
				through: now + 100000,
				events: [],
			},
		};
		const light = {
			at: now - 80,
			observed: { devices: { lamp: { healthy: true, signature: '[true,60]' } } },
			context: { room: { healthy: true, fresh: true, checkedAt: now - 90, light: true, motion: false } },
		};
		const scan = {
			schemaVersion: 1,
			session: 'scan-session',
			scanSucceeded: true,
			at: now - 100,
			scanAt: now - 200,
			rows: { phone: { value: false, valid: true, verifiedAt: now - 150, evaluatedAt: now - 120 } },
		};
		return { config, heat, light, scan };
	}
	it('fills separate presence, negative person, signature, usage and calendar fields without borrowing read time', () => {
		const f = fixture(),
			r = passiveFileContext(f.config, f, now);
		assert.deepEqual(r.values, { presence: true, person: false, signature: '[true,60]', usage: true });
		assert.equal(r.receipts.presence, now - 100);
		assert.equal(r.receipts.signature, now - 80);
		assert.equal(r.receipts.usage, now - 90);
		assert.equal(r.receipts.person, now - 200);
		assert.deepEqual(r.calendar, f.heat.calendarInput);
		assert.equal(passiveFileContext(f.config, f, now + 10000).receipts.signature, now - 80);
	});
	it('expires a stopped producer despite repeated reads and does not turn missing data into absence', () => {
		const f = fixture();
		const r = passiveFileContext(f.config, f, now + 120001);
		assert.deepEqual(r.values, {});
		assert.equal(r.calendar, undefined);
		assert.equal(r.health.person, false);
	});
	it('rejects unverified negative scans, future source dates, unknown presence and mismatched sessions independently', () => {
		for (const fault of ['negative', 'future', 'unknown', 'session']) {
			const f = fixture();
			if (fault === 'negative') {
				f.scan.rows.phone.valid = false;
			}
			if (fault === 'future') {
				f.light.at = now + 1;
			}
			if (fault === 'unknown') {
				f.heat.state.presence.status = 'unknown';
			}
			if (fault === 'session') {
				f.heat.observed.presence.sessionId = 'other';
			}
			const r = passiveFileContext(f.config, f, now);
			assert.equal(
				r.health[fault === 'negative' ? 'person' : fault === 'future' ? 'signature' : 'presence'],
				false,
			);
		}
	});
	it('does not refresh a stale calendar from a fresh heat report or stale individual data from household presence', () => {
		const f = fixture();
		f.heat.calendarInput.fetchedAt = now - 3600001;
		f.scan.rows.phone.verifiedAt = now - 120001;
		const r = passiveFileContext(f.config, f, now);
		assert.equal(r.health.presence, true);
		assert.equal(r.health.person, false);
		assert.equal(r.calendar, undefined);
	});
});
