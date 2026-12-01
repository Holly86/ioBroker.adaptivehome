# Passive publications and prepared restart protection

This is a development correction after Beta 11. No release, installed backend,
house rule, device timer, actuator ownership or existing service is changed.

The preceding observer attached after the initial home had been populated and
only inspected complete REST responses. The additive publication collector now
accepts the existing initial reply before initialization and existing selected
group/device events. The maintained host completes each ticket only after its
ordinary ioBroker publication finishes. Receipt time, cache version and apply time
remain distinct. Partial messages cannot refresh unrelated fields; full omissions,
removal, invalid values, failed publication and superseding events invalidate
affected evidence. No request/poll API exists on the collector. Metadata batches
are bounded and coalesced. Older receipt protocols remain supported.

The full private rule review also found that using a presence input for departure
behavior implicitly gated motion ON and discarded motion ownership on presence
loss. Explicit `motionRequiresPresence: 0` now separates these configured roles.
Its default preserves previous presence requirements. Real runtime tests verify
complete quiet-time OFF while an optional departure source is unavailable.

Restart protection is prepared as a separate review contract. It requires a
physically verified independent expiry installed with a new ON, actual renewal
semantics, manual priority and exclusive ownership. It cannot adopt an unknown
ON or replay an old OFF after restart. No installed relay/timer support is claimed.

The public tests exercise old/new receipt consumers, publication ordering, partial
updates, deletion, rejection, future/version/quality checks, clock regression,
closure and bounded processing. Private anonymized tests check preload order,
the actual initial publication barrier, promise/error preservation and API-session
replacement. The complete private draft is checked separately against current
read-only rule settings and exercised through anonymous policy/runtime fixtures.
Private identities, source paths, calendars and raw records are not published.

The complete draft remains disabled and unconfirmed; its semantic activation is
rejected until binding review. In the anonymous fixture alone, synthetic binding
identities can be confirmed to exercise rules. Heating execution stays blocked
without the real native backend contract. Synthetic acceptance is not physical
timer, heating expiry, manual priority, handoff, rollback or 24-hour acceptance.

Detailed API and lifecycle guidance: [Integration SDK](../integration-sdk.md).
Configuration and restart constraints: [Policy behavior](../policy-parity.md).

## Checked software scope

- Build/typecheck and lint pass; 262 TypeScript checks, 18 Admin/entry contracts
  and 59 package checks pass.
- The selected real js-controller 7.2.5 check installs the development package
  in an isolated PC fixture. It accepts both prior receipt batches and changed
  push values whose cache timestamp follows receipt, then expires both forms
  without backend messages or actuator commands.
- Nine private anonymized loader/bridge checks cover the actual prepared preload
  entry, registration before the initial ordinary request, publication barriers,
  original promise/error preservation, superseded responses, closure, unload and
  API-session replacement.
- Eighty-eight anonymous full-draft scenarios cover every selected function,
  manual priority, departure/welcome/session edges, complete quiet periods,
  source loss, climate gates, weekly windows, humidity and bounded thermal trials.
  The real HomeRuntime/Executor uses only anonymous in-memory ports. Heating
  hardware authority is simulated only for individual policy checks; the complete
  draft does not gain a verified heating transport.

There is no new published release or production installation in this correction.
