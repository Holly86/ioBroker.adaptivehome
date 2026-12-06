# Beta 14: passive field freshness and reader recovery

Version `0.1.0-beta.14` includes the
[field freshness and reader corrections](passive-field-freshness.md).
Passive outputs and their guards have independent explicit age limits. Last
reported diagnostic values never renew control eligibility. A failed local
input read invalidates dependent outputs without hiding independent sources.
Receipt times, exact cache/version checks and the default decision tolerance
remain unchanged unless explicitly configured.

Reader diagnostics distinguish finite error categories. Metadata write failures
remain pending for later ordinary processing, without busy retry or manufacturer
requests. Late work from a closed observer cannot restore receipts or create
spurious live failures. Prepared maintained hosts retire evidence on native
reinitialization and serialize old/new-session metadata writes.

`behavior.preserveQuietOnDeviceGap` is opt-in. It preserves only continuously
observed sensor quiet across bounded actuator-only read gaps. New motion,
sensor/evaluation gaps, ownership loss and restart retain their existing gates.
This does not implement independent physical device expiry or a persisted
ownership lease.

Release verification uses the exact frozen built archive in an isolated real
js-controller, including passive field/guard/status, receipt and percent cases,
complete quiet timing, optional SQL and bilingual Admin workflows. A fresh public
download is checked again. Source/tag CI and completed installation evidence are
recorded in the authoritative implementation ledger. Earlier release tags and
assets remain immutable. The source zip is not the built installable package.

Private deployment is source-only: no active actuator functions, confirmed
actuator bindings, write mappings or native heating transports. New review-only
age tolerances and the complete disabled house-rule draft are not activated.
The maintained reader is separate from the public product. If activating it
requires a manufacturer restart, ordinary native startup requests are real cloud
traffic and require authorization consistent with the task's cloud restriction.
A disk-prepared loader is not an active in-process reader update.

No npm/catalog publication, physical heating expiry/App priority, hardware light
expiry, ownership handoff or uninterrupted 24-hour acceptance is implied.

## Completed release and bounded Shadow installation (2026-12-06)

[GitHub prerelease](https://github.com/Holly86/ioBroker.adaptivehome/releases/tag/v0.1.0-beta.14), immutable source/tag
`fc1743b74a3ba1cb806b545a315030a515bf6b97`. Archive SHA-256:
`ac002f0672aac95863e6b395604cea4e5329cd43d9e183af08ac5c36bacb6504`. The public unauthenticated download matches the
frozen and uploaded/downloaded tested archive. All thirteen earlier releases and
all previous tag references were preserved. Source and tag CI passed seven jobs
each. The frozen archive passed 25 real-controller checks and its uploaded asset
download passed seven additional checks. All 149 runtime/Admin files matched.

The own adapter is installed in source-only mode at revision 13, with all 185
package files and 23 uploaded Admin files verified. Existing decision age limits
and protected native settings are retained; explicit guard-age checks are added.
No actuator functions, write mappings or native heating transports are enabled.
The fresh scoped backup was restored and checked on a separate PC. Private
installer helpers required a corrected existing-HTTP scope check and host-level
rollback invocation; 26 recovery/revision/compatibility tests plus four driver
checks pass after correction. The configuration change then completed without
an additional own-adapter restart or a production rollback.

The new maintained reader/SDK and guarded startup entry are installed on disk.
At the operator's explicit choice, no manufacturer restart or extra cloud request
was initiated to activate them. The existing producer remains active until the
next ordinary manufacturer process start. This is not a live acceptance of the
new producer. Historical undifferentiated counters reset by external maintenance
are not evidence that those historical causes were diagnosed.

Twenty-one Shadow samples over 305834 ms had no actuator commands or
process changes within the window. Required passive field evidence remained
incomplete; last-reported diagnostics did not make expired values eligible.
A parallel heating maintenance changed an existing house file and restarted
existing services before the own installation. The entire work period is not an
uninterrupted cross-service acceptance. This task initiated only one own-adapter
restart and no manufacturer/house-service restart or actuator/house-rule change.
The new external manual-confirmation behavior must be included in the future
handoff review. Physical expiry/App priority, field evidence, new 24-hour
acceptance and exclusive handoff/rollback remain open. No npm/catalog publication
is implied.
