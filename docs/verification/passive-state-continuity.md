# Passive state continuity and Hue identity correction

This is the development record before Beta 15 publication. For the subsequently
published package and authorized source-only installation, see
[Beta 15 verification](beta15-release.md).

This development change follows Beta 14. It is not a new release, a production
installation or a physical acceptance. Existing age budgets do not change automatically.

## HmIP

Quiet settings, group identity, window state and device reachability are reported
event states. Their last report is distinct from a new temperature, humidity or
valve measurement. An optional bounded retention contract now requires all of:

- An exact acknowledged cached value/version and its publication receipt.
- Delivery metadata with the same publication session, continuously observed from
  one existing manufacturer socket. A field must arrive strictly after that
  observation starts. The startup snapshot before the socket opens cannot seed it.
  A full response also requires that its existing request started after observation
  began; a delayed reply to a pre-open request cannot close the synchronization gap.
- A recent incoming frame within an explicit limit of at most 25 seconds and an
  explicit per-state holding limit of at most 24 hours. These are validity limits,
  not promises about radio measurement or manufacturer reporting cadence.
- Valid online state, selected guards and all aggregate members. Removal, omitted
  full-snapshot fields, failed application and mismatched versions revoke proof.

Retention is restricted to canonical group `setPointTemperature`, `activeProfile`,
`windowState`, `info.type`, and device `channels.0.unreach` states. Temperature,
humidity and valve measurements cannot opt into it, including via a raw state-map.
No cache read or ping/pong creates a new field report. `reportedAt` and physical
event times remain unchanged; `verifiedAt` describes bounded state continuity.
Output reads and diagnostics expire that continuity between refreshes as well.
The protocol is additive; existing strict field and guard ages remain the default.

The SDK exposes the publication session and `createHmipDeliveryEvidence`. The
maintained host must fence the exact socket generation, rotate publication and
delivery sessions on disconnect, replacement, reinitialization or a gap, and reject
late callbacks. Delivery metadata writes coalesce while a previous write is slow.
Only owned evidence states are written. No cloud API, ping, subscription, reconnect
or device-write capability is added to the SDK evidence port.

The prepared private reader and source-only configuration remain local drafts.
An older running producer cannot supply the new delivery contract. It must not be
replaced through a debugger or an unsupported hot reload. Activation and subsequent
normal field-delivery acceptance are separate work. Actual expired measurements
remain unavailable until ordinary manufacturer data arrives or a reviewed decision
tolerance is explicitly configured. A five-minute minimum REST rate limit does not
establish a five-minute maximum reporting interval.

## Hue

An optional `hueLight.uniqueId` selects a light by exact hardware identity inside
the existing finite GET response. Paths and predicates then refer to that selected
resource. A changed bridge resource number requires no name matching or repointing
to another device. Missing, duplicate or unreachable identities remain unknown;
they have distinct device-level diagnostics even when the bridge GET succeeds.
A reachable explicit `on: false` is a valid OFF report. An old cached OFF value is not.

An absent physical light cannot be repaired by software. Reconnecting, restoring
power, re-pairing, or removing an obsolete binding requires a separate household
decision and lies outside this read-only correction.

## Verification scope

Anonymous unit, maintained-reader and real-controller regression tests exercise
quiet states, measurement expiry, pre-open snapshots, missing/future/mismatched
proof, bounded hold/silence, clock reversal, removal, slow metadata, socket reuse,
late old frames and exact Hue identity selection.

Final verification on 2026-12-06 passes: build/type checking, lint, 314 TypeScript
tests, 18 Admin/entry contracts, 59 package checks and 20 anonymous maintained-reader
checks. Two new checks pass against the frozen development archive on real
js-controller 7.2.5. All 151 installed runtime/Admin files match the tested build.
The archive retains the base Beta-14 version string and is not the published Beta-14
release. No new release or production installation was performed.

The isolated fixtures now store protected endpoint settings using controller
encryption and use a separate harness for each controller scenario. Their explicit
state tolerance accommodates startup while the synthetic measurement still expires.
The synchronous frozen-file integrity hook has a bounded 15-second I/O budget;
its previous two-second default was not an adapter startup timeout.

These checks do not prove radio availability, physical lamp state, 24-hour stability
or readiness for actuator handoff. The current source-only production configuration,
observed processes and manufacturer source files remained unchanged. New reader
files and configuration were prepared offhost only during that correction task. Actual missing devices and
expired measurements remain explicit open acceptance items.
