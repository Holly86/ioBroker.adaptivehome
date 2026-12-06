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

## Completed release and bounded Shadow installation (2026-12-06)

[GitHub prerelease](https://github.com/Holly86/ioBroker.adaptivehome/releases/tag/v0.1.0-beta.15),
immutable source/tag `b96f1cf4c31c0d4c5c6ec61bcbeb0db555e5c28d`. Archive SHA-256:
`b2ab92b78b15a9859425954626d841b67a9384bb9b04b878e9653e774b49833a`.
The public unauthenticated download and GitHub asset digest match the frozen
tested package. All fourteen previous releases, assets and tag references remain
unchanged. Source and tag CI passed seven jobs each.

Build/type checking, lint, 314 TypeScript tests, 18 Admin contracts, 59 package
checks, 20 anonymous reader checks and 26 private recovery/revision checks pass.
The frozen package passed 27 real-controller checks, including actual five-minute
quiet timing, SQL/SQLite and bilingual Admin browser workflows. Its public download
passed nine further checks; all 151 runtime/Admin files match the tested build.

Authorized installation verified all 189 package files and 23 uploaded Admin files.
The fresh scoped backup was restored and checked offhost. The source-only consumer
was restarted once; the maintained reader/startup entry is staged on disk only.
The running manufacturer process, protected native access and measurement age
limits were preserved. New state holding limits remain unapproved for actuation.
No additional manufacturer request, actuator command or house-rule change was
initiated. A private shell helper initially had CRLF endings and was rejected before
any service mutation; normalized helpers passed target-shell syntax checks before
the successful retry. The public adapter archive was unaffected.

Twenty-one Shadow samples over 305493 ms passed without commands or process drift.
Existing container identities and 119 monitored house/manufacturer files were
unchanged. Required HmIP continuity evidence is intentionally missing until the
next ordinary manufacturer start and genuine normal field reports. A missing Hue
identity remains unknown. Other selected read connections were valid at the final
sample. This bounded observation is not a new 24-hour or physical handoff acceptance.
