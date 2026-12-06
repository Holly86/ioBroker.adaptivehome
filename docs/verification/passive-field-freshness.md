# Passive field evidence and rule alignment after Beta 13

This is a development correction. It does not replace the published Beta 13
archive, install a new SDK, restart a service or enable a control function.

## Freshness and failure corrections

- Passive outputs accept explicit per-field age limits. Guards have independent
  limits; a fresh measurement cannot conceal an expired reachability witness.
  Aggregates require all selected members. Existing limits never change from
  observed averages or a connection heartbeat.
- Source evidence distinguishes expired reports, expired guards and missing
  evidence. Last reported values/times remain diagnostic; expired control inputs
  stay null. Original receipt and physical event times are preserved.
- A local input read rejection affects its dependent outputs/guards, not every
  independent output in the connection. Finite input error codes are exposed in
  operator status and cleared after a successful local read.
- The publisher verifies cache timestamps at completed local verification,
  preserving the original remote receipt time and the 30-second application
  bound. Absent snapshot fields are revoked without redundant cache reads.
  Failed metadata writes remain pending for a later explicit drain or ordinary
  publication, without a busy retry loop or manufacturer request.
- Optional SDK error categories distinguish clock, write, capacity, application
  delay, local read timeout and local read failure. Work rejected after close
  cannot manufacture a new live failure or field receipt.
- The prepared private host rotates evidence on native reinitialization even
  when the API object is reused. Old/new-session metadata writes are ordered;
  native return values and failures are preserved. This host is not installed.

## Rule alignment

The opt-in `behavior.preserveQuietOnDeviceGap` retains only continuously
observed sensor quiet across a bounded actuator-only outage. Repeated short
device outages cannot indefinitely extend the original five- or twenty-minute
deadline. Sensor/evaluation gaps reset quiet evidence; changed manual evidence,
unknown ownership and expired recovery remain blocked. The default retains
previous behavior. No device-independent expiry or ownership restoration after
restart is implemented by this option.

The private complete draft was compared with existing house configuration and
the current mounted lighting implementation. Its functions and transports remain
disabled and real bindings unconfirmed. Updated review tolerances are explicitly
unapproved for actuation. Persisted ownership behavior in an existing controller
is not silently imported into the adapter's restart contract.

## Verification

- Build/type checking and lint pass; 288 TypeScript tests, 18 Admin/entry contracts
  and 59 package checks pass.
- Fourteen anonymous private reader/preload tests cover initial publication,
  native promise preservation, failure, same-object reinitialization, session
  fencing, delayed metadata ordering, integrity pins and finite diagnostics.
- Eighty-eight anonymous full-draft scenarios cover 23 functions with isolated
  in-memory runtime/executor ports. No real actuator is used.
- Six tests pass against the frozen development archive in an isolated real
  js-controller 7.2.5. They include the new field/guard/status case, percent
  publications, passive receipts and source normalization. The archive's 149
  runtime/Admin files match the tested build. This local development archive
  retains the base version string; it is not the immutable published Beta 13.

Local-cache replay is not a new field-delivery acceptance. Short observations
cannot establish a guaranteed manufacturer cadence. Historical undifferentiated
reader counters cannot be assigned a retrospective cause. A manufacturer socket
or recovery failure is not repaired by extending source age limits.

Release, authorized installation, normal-delivery observation and a new 24-hour
shadow acceptance remain separate tasks. Native expiry, App priority, exclusive
writer handoff and physical rollback are still required before full cutover.
