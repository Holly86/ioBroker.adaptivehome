# Beta 12: passive publications and isolated rule verification

Version `0.1.0-beta.12` includes the [passive publication corrections](passive-publications.md).
Earlier release tags and archives remain unchanged. GitHub prerelease distribution
is separate from npm publication and ioBroker latest/stable catalog acceptance.

Later follow-up: [passive HmIP activation and remaining gaps](beta12-hmip-activation.md).
The installation measurements below describe the state before that authorized restart.

## Behavior

The SDK can observe the existing initial reply before home initialization and
existing selected group/device publications. Each field retains its genuine
receipt time, exact cache value/version and publication completion time. Partial
pushes do not refresh unrelated fields; delayed full replies cannot replace newer
push evidence. No manufacturer request or polling API exists on the collector.
The maintained backend integration is separate from installing this public package.

`motionRequiresPresence: 0` explicitly separates local motion/lux control from a
presence input used only for departure behavior. Default presence requirements
remain compatible. An outage of that optional departure source does not discard
a confirmed motion lease or prevent its complete quiet-time OFF. Manual priority,
inhibit, fresh motion/actuator evidence and exclusive ownership still apply.

The light restart SDK is a review-only contract. A new automatic ON needs a
hardware-verified independent timer installed atomically with ON, actual renewal
semantics and manual cancellation/replacement. No device timer driver or physical
acceptance is supplied by this release. Unknown ON is never adopted after restart.

## Release checks and boundaries

The release procedure checks the built archive, package whitelist, installed
runtime/Admin bytes, real isolated js-controller tests, Admin/browser flows,
read-only passive evidence and synthetic command/confirmation behavior. Source
and immutable-tag CI results are recorded after completion in the authoritative
implementation ledger. Public checks use anonymous devices and no household files.

Private rule and loader preparations remain private. A complete disabled rule
draft and isolated software checks do not authorize a live writer. During a scoped
read/shadow installation, functions/native transports and commissioning remain
disabled and no actuator write paths are enabled.

Install the new consumer before enabling the new publication producer: this
consumer still accepts earlier receipt formats, while earlier consumers cannot
read the additive publication format. Run exactly one metadata publisher. Staging
a passive loader does not activate it in a running manufacturer process. Never
restart that process just to force a fresh receipt when additional cloud requests
are prohibited; use its next otherwise-planned start and keep missing proof visible.

Physical timer behavior, heating expiry/App priority, exclusive handoff/rollback
and a new uninterrupted 24-hour acceptance remain separate requirements. No full
production cutover is implied by installing this release in read/shadow mode.

## Published artifact verification (2026-12-01)

[GitHub prerelease](https://github.com/Holly86/ioBroker.adaptivehome/releases/tag/v0.1.0-beta.12)
contains the installable archive and `SHA256SUMS.txt`. Its source/tag commit is
`07c343c8e769407914ec2293023cca7bc6387ecf`; the archive SHA-256 is
`5800b33ec34e6cee0c73de327985e67eb436788729816005742732326fa76f4f`.
The published download is byte-identical to the frozen, tested archive.
All eleven preceding releases, assets and tag references were preserved.

Both [source CI](https://github.com/Holly86/ioBroker.adaptivehome/actions/runs/46701237591)
and [tag CI](https://github.com/Holly86/ioBroker.adaptivehome/actions/runs/46703074101)
passed all seven jobs. Local build, type checking and lint passed, together with
262 TypeScript tests, 18 Admin/entry contracts and 59 package checks.

The frozen archive passed 23 checks in a real isolated js-controller 7.2.5,
including a complete five-minute quiet interval, SQLite logging and English/German
Admin browser flows. A second isolated installation of the public download passed
six selected controller/browser/source-only checks. In both installations, all
149 runtime/Admin files matched the archive. Private anonymous preparation passed
88 complete-rule scenarios, nine passive-loader checks, nine installer/recovery
checks and five deferred-loader compare-and-swap/rollback checks.

These are software and isolated installation results. The release does not claim
npm publication, ioBroker catalog acceptance or physical hardware acceptance.

## Bounded private read/shadow installation

The published archive was installed with one own-adapter restart. All 180 package
files and 23 uploaded Admin files matched. Active configuration revision 12 and
its hash remained unchanged: zero functions, scenes, native transports and actuator
write bindings; commissioning and SQL logging stayed disabled. A fresh scoped
backup was restored and checked on a separate PC before installation.

The five-minute observation completed 21 samples in 301796 ms without
connection errors or commands. All fourteen context fields were valid in 21
samples. Current local-input replay accepted weather, four operator, three presence,
two calendar and nine handoff-context outputs. At a separate source snapshot, 74 of
105 optional fields were valid, 30 stale and one unavailable. Valid counts ranged
from 62 to 74 during observation. Installation did not renew stale values.

The manufacturer process/source/guard hashes, all other adapter instance settings
and processes, 119 protected house files and four existing service lifecycles were
preserved. Only the passive startup trampoline was replaced on disk. Its tested
producer is staged for the next otherwise-planned manufacturer start and remains
inactive in the current process. HmIP independent receipts consequently remain
0/39; raw cache freshness does not replace those receipts. The installation initiated
no additional cloud request; existing house services continued ordinary traffic.
The isolated-tested rollback restores the old trampoline
before the old consumer and refuses changed manufacturer processes or newer
configuration/file state. No production rollback or 24-hour acceptance was run.
