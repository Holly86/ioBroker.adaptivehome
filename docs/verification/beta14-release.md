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
