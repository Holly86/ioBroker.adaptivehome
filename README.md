# Adaptive Home

Configurable ioBroker automation for rooms and freely named installations: motion lighting, climate,
air quality, scheduled equipment and continuous minimum service. Start with one function. Add local
learning up to an automatic observe → learn → plan → execute → check effect → rollback cycle.
No language model, notification account, Node-RED or separate web app is required.

**0.1.0-beta.15** adds bounded passive state continuity and exact Hue light identity.
The previous release added explicit per-field/guard freshness, last-reported diagnostics,
independent local read failure handling and optional preservation of continuously
observed quiet across device-only gaps. No automatic actuator handoff.
See [Beta 15 verification](docs/verification/beta15-release.md).

**0.1.0-beta.13** certifies explicitly mapped HmIP device valve percentages against
exact published cache values/versions. Passive receipt times and expiry remain
unchanged; no polling or automatic actuator handoff is introduced. Manufacturer
loader installation is separate. See [Beta 13 verification](docs/verification/beta13-release.md).

**0.1.0-beta.12** captures existing HmIP initial replies and push publications,
retaining per-field receipt times without extra manufacturer polling. Independent
motion lighting can preserve quiet-time OFF when an optional departure source fails.
Restart protection is a review contract; no physical timer driver or actor handoff
is enabled. See [Beta 12 verification](docs/verification/beta12-release.md).

**0.1.0-beta.11** includes interactive instance settings, bounded shutdown,
recoverable automatic light leases and passive context/HmIP freshness evidence.
Existing manufacturer responses can confirm unchanged values without extra requests.
Private source producers must be installed separately; physical handoff remains unaccepted.
See [Beta 11 verification](docs/verification/beta11-release.md).

**0.1.0-beta.10** adds passive HmIP reads from existing manufacturer states without extra
cloud requests, an SDK configuration helper and corrected forecast receipt evaluation.
Original receipt times and expiry limits remain authoritative; missing data stay unknown.
See [Beta 10 verification](docs/verification/beta10-release.md).

**0.1.0-beta.9** adds guided setup for existing manufacturer adapters, disabled everyday
function templates, SQL selection, validated advanced JSON and offline German/English
help. Shared-session cache tests preserve original read receipts. Physical control
acceptance remains separate.

**0.1.0-beta.8** adds corrected source freshness, warning severity/history handling
and aligned read deadlines. Its [isolated release checks](docs/verification/beta8-release.md)
are separate from private long-term observation and physical actuator acceptance.

**0.1.0-beta.7** adds bounded manual commissioning and executable handoff/rollback
services with durable reservations, current manual-wish transfer and guarded recovery.
Their gateways start disabled; scoped provider deployment and physical acceptance remain
separate from the [isolated software checks](docs/connections.md#manual-commissioning-and-executable-handoff-after-beta-6).
Earlier beta packages remain unchanged.

**0.1.0-beta.6** adds independent source receipts, operator/calendar/presence projections,
read-only shared-session profile inspection, optional native dated heating leases with App priority,
and guarded handoff/rollback preparation. It includes the seven optional read-only data profiles
and SQL telemetry from Beta 5. Tested on a real js-controller with synthetic devices.
Physical devices and cloud accounts have not been certified. See [compatibility](docs/compatibility.md)
and [connection and native expiry requirements](docs/connections.md).

[Deutsche Anleitung](docs/guide.de.md) · [English guide](docs/guide.en.md) ·
[SDK](docs/integration-sdk.md) · [Verification](docs/verification/scenarios.md) ·
[Releases](https://github.com/Holly86/ioBroker.adaptivehome/releases)

Beta 9 adds [guided setup in German](docs/setup.de.md) and
[English](docs/setup.en.md): select existing manufacturer adapters, import devices,
prepare disabled everyday functions and configure optional SQL logging with forms.
The Admin correction after Beta 10 opens these same forms directly in instance settings, with a separate Technical connections section and instance-pinned editing. Earlier published archives remain unchanged.
Advanced forms and a validated JSON draft editor remain available. The Admin also
ships offline setup help. Earlier published packages remain unchanged.

## Install the built beta

Use Node.js 22.19+ or 24, js-controller 7.2.5+ and Admin 8.3.11+.
Tested locally: Node 24.22.1, controller 7.2.5, Admin 8.3.11 on Windows.
Download the release's `.tgz` and `SHA256SUMS.txt`. Verify its checksum, then run in the ioBroker directory:

```sh
npm install ./iobroker.adaptivehome-0.1.0-beta.15.tgz
iobroker upload adaptivehome
iobroker add adaptivehome --enabled
```

Open Adaptive Home in Admin's tab menu. Use the built `.tgz`; the source archive needs a development
build. GitHub beta, npm publication and ioBroker latest/stable inclusion are separate statuses.
This beta does not claim catalog inclusion.

Beta 7 includes the [freshness and policy corrections](docs/policy-parity.md).
Device read-evidence and normalized context sources must actually be connected.
The native heating profile extension is contract-tested; the standard hmip backend
does not provide its full-profile/absolute-expiry transport. Keep unsupported
functions disabled. Dated leases additionally require a commissioned constant fallback,
scoped physical acceptance and an explicitly authorized control host. Beta 7 does not
authorize a production handoff. Its executable coordinator requires registered scoped
providers, current request-store/owner evidence and a separately approved handoff plan.

## Configure

Create rooms/installations, confirm physical device identities, map required read/write/feedback
capabilities, then add functions and operating limits. Discovery offers proposals, never permission
to switch. Remove competing automation writers before activating an output. Validate and activate
the whole draft. Invalid or conflicting revisions leave the previous valid configuration active.

Included synthetic examples: [apartment](examples/apartment.json) with light and climate,
[aquarium](examples/aquarium.json) with independent lighting and essential circulation, and
[air-quality area](examples/air.json). Replace every synthetic path before real use. A pool is not required.

## Learning modes

| Mode | Behavior |
| --- | --- |
| Classic | Configured deterministic rules only |
| Observe | Local training, no learned activation |
| Suggest | Candidate parameters; operator accepts a plan |
| Bounded | Automatic changes to explicitly granted parameter ranges |
| Full | Automatic permitted parameters and rule combinations; effect checks and rollback |

Each function needs an explicit grant, allowed capabilities/blocks/ranges, change budget and data-quality
limits. Hard limits, exclusions, essential service and manual priority continue to apply. Missing
evidence keeps a plan inactive or restores classical control. Pause, resume, cancel and revert
are available per function. Command acceptance, backend feedback, device evidence and useful effect
remain separate facts.

## Integrations and privacy

Profiles use existing ioBroker backends:
[Shelly](https://github.com/iobroker-community-adapters/ioBroker.shelly),
[Homematic CCU](https://github.com/ioBroker/ioBroker.hm-rpc),
[Homematic IP Cloud](https://github.com/iobroker-community-adapters/ioBroker.hmip),
[Hue](https://github.com/iobroker-community-adapters/ioBroker.hue),
[Philips Air](https://github.com/iobroker-community-adapters/ioBroker.philips-air), and optional
[Tradfri](https://github.com/AlCalzone/ioBroker.tradfri),
[Matter](https://github.com/ioBroker/ioBroker.matter) or [Zigbee](https://github.com/ioBroker/ioBroker.zigbee).
Only present, verified capabilities are executable. Additional manufacturers use the declarative SDK
without changing existing policies.

Telegram, Pushover, email and model providers are optional and disabled by default. No telemetry is
sent. Observations remain in the private ioBroker database; history is bounded to seven days/10,000
entries. Provider calls require summary-sharing consent and durable budgets. Support export strips
observations, IDs and recipients. Keep database backups and ordinary configuration exports private.

## Development

```sh
npm ci
npm run build
npm run check
npm test
npm run lint
npm run test:integration
```

[Test reproduction](docs/testing.md) · [Operations/rollback](docs/operations.md) ·
[Release procedure](docs/releasing.md) · [Authoritative AP manifest](docs/implementation/work-packages.json).
Meter readings, power integration and estimates have distinct labels and coverage. No measured
household energy-saving claim is made.

## Changelog

### 0.1.0-beta.15

* Add opt-in bounded continuity for reported HmIP settings, identity, windows and reachability using exact field and incoming-stream evidence. Measurements retain genuine ages.
* Fence reconnects and late socket callbacks in the prepared maintained reader; never add manufacturer requests.
* Select Hue lights by hardware identity and distinguish missing, ambiguous and unreachable resources from confirmed OFF.
* Verify the built package in isolation; keep physical expiry, App priority and writer handoff as separate acceptance gates.

### 0.1.0-beta.14

* Add separate passive output and guard age limits; preserve original receipt/event timestamps.
* Separate last-reported diagnostics from valid control inputs and isolate local input read failures.
* Categorize passive reader failures, retain failed metadata for bounded later processing and fence closed work.
* Add opt-in continuous quiet-time preservation through bounded device-only gaps.
* Verify compatible persisted configurations and exact frozen packages without manufacturer queries.

### 0.1.0-beta.13

* Explicitly map maintained manufacturer valve fractions to published percentages before exact receipt/cache validation.
* Preserve identity publishers, field receipt times, invalid-value rejection and superseded-publication protection.
* Document passive cadence limits and keep freshness budgets unchanged; quiet settings are not new measurements.
* Keep manufacturer loader installation, physical acceptance and actuator handoff separate.

### 0.1.0-beta.12

* Observe existing initial/push publications without polling and bind per-field receipts to exact cache versions.
* Preserve later push fields against delayed full replies and separate receipt from publication time.
* Keep independent motion ownership during optional departure-source outages using explicit configuration.
* Prepare restart protection through a review-only independent-expiry contract; do not adopt unknown ON or replay old commands.
* Keep loader installation, hardware expiry/manual-priority checks and actor handoff separate.

### 0.1.0-beta.11

* Open guided forms directly in instance settings, with validated advanced JSON.
* Bound unload below host deadlines and block late startup/dispatch during shutdown.
* Recover confirmed own light leases after short read gaps, with a complete new quiet period and preserved manual priority.
* Preserve independent file evidence and bind passive HmIP receipts to exact cached values/versions; batch metadata from existing responses only.
* Keep physical commissioning, actor handoff, npm and catalog acceptance separate.

### 0.1.0-beta.10

* Passive HmIP SDK helper and importable state-map example use existing manufacturer states without additional cloud requests. Original receipt times, quality checks and complete aggregates remain required.
* Correct selected forecast evidence during staged updates and window changes; reject silent value changes, future receipts and timestamp rollback.
* Isolate passive and source-only controller regression fixtures. Physical acceptance remains separate.

### 0.1.0-beta.9

* Guided manufacturer/source setup, disabled everyday templates, optional SQL forms, validated advanced JSON and offline German/English documentation.
* Verify shared read-cache pacing without replacing original source receipts. Private backend/reader deployment and physical acceptance remain separate.

### 0.1.0-beta.8

* Preserve original source evidence for time-derived calendar, forecast and window values.
* Deduplicate missing-value history and persist history only after content changes.
* Recognize textual NINA severity and offer polling-aware freshness defaults for NINA and PV.
* Keep safe backend diagnostics and minimum retry waits; allow slow existing-session reads without premature consumer timeouts.
* Verify delayed read recovery, source-only processing and the exact installable package in isolation. Physical commissioning remains separate.

### 0.1.0-beta.7
* Add a separately bounded manual commissioning executor without granting routine physical acceptance.
* Execute durable writer handoff and rollback, preserving newer human wishes and verifying actual stop/start feedback.
* Guard constant-profile recovery, original-request reconciliation, concurrent journal recovery and late responses.
* Retry bounded atomic journal replacement on transient file-sharing denial, rechecking ownership before each attempt.
* Verify the frozen package with isolated controller messages, real test processes and SQL/SQLite; require fresh SQL startup evidence.

### 0.1.0-beta.6

- Add independent original-receipt operator, calendar and per-device presence projections.
- Add credential references and maintained read-only full-profile inspection through an existing session.
- Preserve actual native group/member feedback times independently of API read receipts.
- Add optional native heating leases with a fifteen-minute maximum, shared deadline and App priority.
- Require fixed commissioned fallback profiles, scoped physical acceptance and durable send journals.
- Add pure guarded writer-handoff/rollback proposals that preserve newer manual wishes and wait for native expiry.
- Keep new control deployment, hardware expiry and actual writer handoff as separate commissioning gates.

### 0.1.0-beta.5

- Add explicit read evidence, configured read sources and shared-session native heating transport.
- Add cache-only mihome-vacuum, radar2, solarmanpv, openweathermap, nina, harmony and alexa2 profiles.
- Process selected sources independently of actuator functions; show source quality in Admin.
- Add optional bounded SQL export of generated observations/events with persistent uncertainty handling.
- Native backend registration and real absolute-expiry hardware evidence remain deployment prerequisites.


### 0.1.0-beta.4

* Separate device read evidence from event time; support continuous twenty-minute quiet without replaying old movement.
* Add quiet-based manual OFF rearm, manual input/signature handling, departure/welcome/session rules and confirmed compound light activation.
* Restrict command values independently of readable feedback, including OFF-only outputs that are currently ON.
* Preserve correlated own-device feedback across millisecond timestamp jitter so it does not create false manual ownership.
* Add context-aware climate and a finite native-profile SDK contract with explicit dynamic fallback choices and correlated delayed activation/expiry.
* Expose the optional settings in Admin and add anonymized regression tests. Real source connections, native backend transport and hardware acceptance remain separate prerequisites.

### 0.1.0-beta.3

* Separate measured temperatures from thermostat targets; validate raw units before conversion.
* Classify Hue resources from parent metadata, exclude sensor/group controls and quarantine duplicate light aliases.
* Add Shelly Wh/Celsius/gain detection and read-only legacy Air power/percent telemetry.
* Add anonymous discovery regressions and actual controller-view verification; repeat private read-only shadow checks.
* Includes the tested source corrections in the built installable package; earlier release assets remain immutable.

### 0.1.0-beta.2

* Reject overlapping function owners in configuration and at the executor boundary. Combine rules and limits in one function per physical output.
* Beta 1 configurations with overlapping aliases must be corrected before upgrading.

### 0.1.0-beta.1

* Dynamic bilingual Admin, exact capability mapping, revision validation and rollback.
* Independent lighting, climate, air and equipment through one audited executor.
* Manufacturer profiles and SDK; manual priority and persistent command budgets.
* Local worker learning, scoped full automation, device/effect checks and automatic rollback.
* Optional notifications, authenticated controls and bounded model providers.
* Real controller, browser, restart, failure and five-minute quiet-time verification.

### 0.0.1

* Independent TypeScript scaffold and public implementation specification.

## License

MIT. Copyright (c) 2026 Holly86.
