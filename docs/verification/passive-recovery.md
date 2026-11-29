# Light recovery and passive freshness correction

This development source correction follows Beta 10. Published release tags and
archives remain unchanged. No household installation or service restart is part
of this work.

## Defects and resulting behavior

A single actuator read failure or evaluation gap previously discarded automatic
light ownership. A returning ON then correctly remained foreign, but no automatic
quiet-time OFF followed. Recovery now retains only a confirmed own command in the
same runtime generation, bounded by an unrenewable deadline. Fresh unchanged power,
source/change markers and all configured manual signatures/events must agree.
Recovery starts the complete configured quiet period again. Manual changes,
missing history, expired evidence and restart cannot authorize an old OFF.
Unresolved loss becomes an incident with an explicit reason.

Some file consumers pointed to a retired context producer while the reduced
reader exported only a subset of their inputs. The prepared private reader now
projects all selected fields from stable existing reports and scan receipts into
one output. Calendar, per-person scans, household presence, manual mode and light
signatures preserve their independent dates. No input file or house rule is
written, and no retired service is started.

Unchanged HmIP values could lack current per-field proof even when the ordinary
manufacturer request received them again. The optional SDK observer binds that
existing response to the exact selected cached value and version. One bounded
metadata batch replaces the prior proof; mismatched fields remain invalid. It
never requests a response itself. The prepared private integration remains
disabled until a separately authorized installation of its maintained loader.

## Verification boundaries

Build, typecheck and lint pass. The local checks comprise 241 TypeScript tests,
18 Admin/entry contracts, 59 package checks, four isolated controller checks and
28 private anonymized reader/bridge tests.
An unpublished local development candidate was also npm-installed in the isolated
controller: 145 installed runtime/Admin files matched, and all four selected
controller checks passed against that frozen archive. It is not a replacement
for the published Beta 10 package.

- TypeScript checks include policy recovery, real HomeRuntime/Executor with a
  manual clock, unchanged-value receipts, source expiration, response ordering,
  coalescing, closure and field isolation. The recovery fixture waits the complete
  five-minute quiet period in simulated time and confirms exactly one OFF.
- The isolated js-controller 7.2.5 fixture keeps an old manufacturer measurement
  byte-equivalent, accepts fresh matching batch metadata, expires it, and accepts
  a later ordinary response. It sends zero backend messages and device commands.
  Three isolated shutdown budget regressions also pass.
- Private anonymized file tests cover publication races, finite retries, clock
  regression, stale/future sources, false/unknown semantics, generation mismatch,
  safe output boundaries and a separate reader process. Original files remain
  unchanged. The prepared metadata bridge writes only its read-only metadata
  object and makes zero startup requests.
- A PC replay of copied existing reports provides 14/14 context fields and all
  selected context/calendar outputs (4/4, 3/3, 2/2 and 9/9). Original receipt dates
  are preserved. This is offline evidence, not a live installation or 24-hour run.

The current household still needs the source update, corrected reader routing and
the optional passive producer installed in a later scoped maintenance window.
No timestamp is fabricated to turn old cached HmIP values into current evidence.
The read-only boundary comparison also observed an independently changed heating
worker process identity. This task issued no restart; its cause remains unproven
and an unchanged-service acceptance cannot be inferred from the offline replay.
Physical light behavior, autonomous heating expiry/App priority, exclusive actor
handoff and rollback acceptance remain outstanding. Cutover is not approved by
these software checks.

All seven [source CI jobs](https://github.com/Holly86/ioBroker.adaptivehome/actions/runs/46278151423) pass for commit
`1fed4b2ad6371bbf5b98e3e62deb1f7774f193a5`: Node 22/24 on Linux, Windows and macOS, plus
type/lint/Admin checks. The private bridge also rejects proof from an API session
that was replaced while its response was pending.
