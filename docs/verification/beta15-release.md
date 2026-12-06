# Beta 15: passive state continuity and Hue identity

Version `0.1.0-beta.15` includes the
[passive continuity and identity correction](passive-state-continuity.md).
Explicitly selected reported HmIP states require exact field/version receipts,
matching socket-session evidence, post-open synchronization and bounded holding
and delivery gaps. Measurement age limits remain unchanged. Missing proof stays
unknown; no manufacturer request or automatic actuator handoff is introduced.

Hue outputs can select exact hardware identity independently of bridge resource
numbers. Missing, duplicate and unreachable identities have distinct diagnostics.
An old cached OFF value is never substituted for a current device read.

The immutable built package is verified in isolation before publication. Source
and tag CI, frozen archive checks, fresh public download and authorized Shadow
installation evidence are recorded in the implementation ledger after completion.
The built tgz is the installable artifact; the source zip is not its substitute.
Earlier release assets and tags remain immutable. npm/catalog publication is a
separate maintainer step.

Private deployment is source-only: no active functions, native heating transports,
confirmed actuator bindings or device-write mappings. A maintained HmIP reader is
separate from the product and is staged for the next ordinary manufacturer start.
Disk preparation does not replace a running observer. A manufacturer restart may
issue native cloud initialization requests and is not authorized by this rollout.
Only the own adapter is restarted. Existing source intervals and measurement age
limits are retained; new state holding limits are review-only for Shadow operation.

Normal field-delivery evidence, missing physical Hue devices, new 24-hour stability,
native expiry, App priority, exclusive writer handoff and physical rollback remain
separate acceptance gates. This prerelease does not establish readiness for cutover.
