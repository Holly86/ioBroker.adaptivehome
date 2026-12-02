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
