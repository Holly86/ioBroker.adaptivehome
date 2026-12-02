# Beta 13: exact valve percent evidence

Version `0.1.0-beta.13` includes the explicit
[HmIP valve representation correction](hmip-percent-freshness.md).
The manufacturer host selects `publicationValue: 'fractionToPercent'` only for
verified canonical device valve fields. The SDK compares the exact converted
value with the acknowledged published cache version and writes metadata only.
Identity remains the default. No manufacturer request API or poller is added.

Receipt times, 180-second default budgets and unknown/stale handling are unchanged.
The cadence review distinguishes measurements, settings, contacts and reachability;
it does not establish a universal maximum publication interval or justify an
automatic age increase. The [SDK documentation](../integration-sdk.md) describes
the public contract and separate host installation.

The release procedure checks the frozen built archive in an isolated real
js-controller, including percent publication/expiry, source-only behavior,
Admin/browser flows and SQLite. A new download of the public asset is checked
again before scoped private installation. Public source/tag CI, archive hashes
and actual completed installation evidence are recorded in the authoritative
implementation ledger after verification. Prior tags/assets remain immutable.

The private installation retains its source-only configuration and no actuator
authority. The publisher's channel-conversion definition is additionally pinned
in the private loader. A targeted manufacturer restart activates that loader;
existing ordinary startup traffic is separate from zero observer/probe requests.
Rollback must restore a compatible loader/consumer pair and preserve newer state.

No npm/catalog publication, physical heating expiry/App priority, hardware light
expiry, ownership handoff or uninterrupted 24-hour acceptance is implied.

## Completed release and scoped installation (2026-12-02)

[GitHub prerelease](https://github.com/Holly86/ioBroker.adaptivehome/releases/tag/v0.1.0-beta.13), immutable source/tag
`f288e5f9d5f5c6e558b0838e021b322a319d7608`. Archive SHA-256:
`b8ccd97bbacbfd35a0957a326167287a2f242e3a706fbe3a7ff379556c112523`. The public download matches the frozen
archive. All twelve prior releases/assets and earlier tag references were preserved.
Source and tag CI passed seven jobs each. Local build/type/lint and 275 TypeScript,
18 Admin/entry and 59 package checks passed. The frozen archive passed 24 real
controller checks; its public download passed six selected checks again. All 149
installed runtime/Admin files matched. Recovery checks passed in isolation and the
fresh pre-install backup was restored and checked on a separate PC.

The published archive and pinned manufacturer loader are installed in source-only
mode. All 183 package files and 23 uploaded Admin files match. Configuration
revision 12 and own native settings remain unchanged. Exactly one own-adapter and
one manufacturer restart were performed. Other instance settings/processes, four
existing service lifecycles and 119 selected protected house files were preserved
during installation and its subsequent five-minute shadow window.

The first local replay accepted 39/39 derived HmIP outputs. All ten selected valve
positions had exact matching receipts, including 5 nonzero values. The
21-sample shadow observation ran 304980 ms without connection errors
or commands; its final sample accepted 12/39 outputs. A separate final replay
accepted 12/39. Silent fields still expire under unchanged age limits; this is
not sustained completeness or a 24-hour acceptance. No observer/probe request was
issued; existing ordinary startup and house traffic continued.

The rollback restores the previous consumer and exact previous startup entry only
under known configuration/file/process guards. The active new observer may remain
until the next ordinary manufacturer start; isolated testing proves its normalized
receipts remain compatible with the exact previous Beta 12 consumer. No extra
manufacturer restart is needed solely for that consumer rollback. No production
rollback was performed. Physical handoff and evidence requirements remain open.

A parallel house-control maintenance task deployed lighting changes before and
after that bounded window, with corresponding lighting-service restarts. Those
deployments were separate from this adapter task; the selected protected-file
snapshot does not cover that separately maintained lighting application. The
overall work period is therefore not uninterrupted cross-service acceptance.
Reconcile the current private house-rule draft before a future actuator handoff.
