# Beta 12: passive publications and isolated rule verification

Version `0.1.0-beta.12` includes the [passive publication corrections](passive-publications.md).
Earlier release tags and archives remain unchanged. GitHub prerelease distribution
is separate from npm publication and ioBroker latest/stable catalog acceptance.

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
