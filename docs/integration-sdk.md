# Integration SDK v1

The preferred extension is a declarative JSON profile. See
examples/integrations/lumenlab.json for an independent synthetic manufacturer.
No executable plugin, URL download or model-generated script is loaded.

1. Name an integration id and the existing ioBroker backend prefixes.
2. Declare reviewed supportedVersions. List exact suffixes, raw type, unit, scale,
   and read-only status. The backend must expose actual permissions.
3. Run `npm run build` and `node scripts/validate-integration.cjs profile.json`.
4. Run the shared `runIntegrationContract` with synthetic state/metadata fixtures.
5. Install the profile in the adapter instance's technical `integrationProfiles`
   setting. Only the operator controls this list; learning cannot change it.
6. Discover, confirm physical identity and exclusive ownership, select exact
   write/feedback paths, limits and purpose in the Admin. Discovery never authorizes.

The package exports `iobroker.adaptivehome/sdk` and `/contracts`. More involved
trusted code integrations may contribute an IntegrationManifest in source: discovery
receives selected metadata and returns binding proposals. Reading/subscription,
normalization, dispatch, feedback, quotas and failure handling remain shared core
services. An integration receives no arbitrary state-write port or model journal.

API v1 also accepts an optional second discovery argument, `{ resources }`, keyed by parent object ID.
Each resource contains only `role`, native `type` and native `id`; instance credentials and other native
configuration are never included. Older one-argument profiles continue to work. Resource-aware profiles
must scope resource IDs by backend instance and kind, and reject ambiguous aliases and aggregates.
Declarative rules may add `sourceUnit` for exact raw-unit matching before `scale`; `unit` is the normalized
unit. If omitted, the raw unit must equal `unit`. A scale does not authorize arbitrary source units.

Physical identity must identify each actual output, including channel. Aggregates must
declare all memberPhysicalIds and must not include excluded devices. Normalize into
capabilities without assigning a user's semantic function. Preserve source type/unit
and conversion; specify raw enumerations with valueMap and allowed values. Unmapped
codes are invalid. Only explicitly documented device feedback warrants device proof;
same-state ack is backend evidence. No native schedule/deadline is inferred from a relay.

API major mismatches, unknown fields, duplicate registrations, incompatible units,
missing confirmations and out-of-backend paths are rejected. Migrate definitions
explicitly for a new API major; v1 has no automatic permissive migration. A new
capability must document unit/type/quality semantics and policies that can consume it.
Do not reuse actual installation identifiers or publish raw evidence in fixtures.

Beta-4 additive v1 contracts are described in [policy-parity.md](policy-parity.md).
Explicit mappings can select device-scoped read evidence and a separate event
timestamp. `writeValues` limits commands without invalidating readable feedback.
RGBW components have separate declared mappings and require all feedback.
The SDK exports `nativeHeatingProgramSchema`, `nativeHeatingReportSchema`,
`parseNativeHeatingReport`, `compileNativeHeatingProgram` and `NativeHeatingProgram`
for the finite native-heating extension. A conforming backend must actually
provide correlated full-content feedback, automatic activation and autonomous
absolute expiry/fallback. These exports do not supply a vendor transport or
establish standard hmip support. Never set backend verification from schema
validation alone; keep unsupported configurations disabled.

Development source now also exports executable source adapters and the backend-hosted
transport. See [connections](connections.md) for shared-session integration, sender/authority
gates, virtual paths and the still-required real absolute-expiry capability. It is not installed
in an existing backend automatically and does not modify installed third-party modules.

The Beta 8 SDK additionally exports `ReadFailure`, `readFailure` and
`ReadDiagnostic` for finite, sanitized read failures. A backend can preserve an
HTTP status and `retryAfterMs`/absolute `retryAt` without exposing the original
exception. Registered hosts serialize only validated diagnostic fields; clients
also validate the reply. Keep the existing authenticated session and its shared
cooldown. Registering a read host grants no native writes or physical acceptance.

Development source after Beta 10 exports `attachHmipEvidence`, `hmipEvidencePath`,
`hmipBatchReceiptId`, `hmipReceiptId`, `HmipEvidencePort`, `passiveFileContext` and
`passiveContextSchema`. They provide passive evidence, described in
[connections](connections.md), with no native heating or device-write authority.

```js
const { attachHmipEvidence, hmipEvidencePath, hmipBatchReceiptId,
    hmipPassiveConnection } = require('iobroker.adaptivehome/sdk');
const backend = 'hmip.9';
const stateId = backend + '.groups.example-room.actualTemperature';
// existingApi belongs to the maintained backend; receiptPort writes metadata only.
const observer = attachHmipEvidence(existingApi, backend,
    [{ stateId, path: hmipEvidencePath(backend, stateId) }], receiptPort);
const connection = hmipPassiveConnection({
    id: 'passive', backend, enabled: false,
    fields: [{ key: 'temperature', stateId, type: 'number', unit: '°C' }],
    receipts: { [stateId]: hmipBatchReceiptId(backend) },
});
// Lifecycle: observer.close(); await observer.drain();
```

## Passive initial and push publications (development after Beta 11)

`createHmipPublicationEvidence(backend, fields, receiptPort, clock?)` observes
publications supplied by a maintained host. Register it **before** the ordinary
initial request begins, even when `api.home` does not yet exist. There is no API,
socket or request method on this observer. Installing the public adapter alone
does not register it inside a manufacturer backend.

```js
const { createHmipPublicationEvidence, hmipEvidencePath } = require('iobroker.adaptivehome/sdk');
const stateId = 'hmip.9.groups.example-room.actualTemperature';
const evidence = createHmipPublicationEvidence('hmip.9',
    [{ stateId, path: hmipEvidencePath('hmip.9', stateId) }], receiptPort);
// Immediately before the manufacturer's existing request is dispatched (this starts no request):
const pending = evidence.beginSnapshot();
// When that existing reply arrives, before publishing its ioBroker states:
const initial = pending.received(existingReply);
// After the manufacturer's existing state publisher successfully completes:
void initial.applied();
// On failure use pending.cancel()/initial.cancel(); never retry the manufacturer's request here.
// For an existing GROUP_CHANGED/DEVICE_CHANGED publication, use the same lifecycle:
const change = evidence.event(existingEvent);
// After its existing publisher completes: void change?.applied();
// Test/shutdown observation: await evidence.drain(); evidence.close();
```

The host must discard replies from superseded requests. The request marker also
prevents a delayed full reply from replacing fields received in intervening pushes.
`snapshot(document)` is available for hosts that already enforce request ordering;
marking the existing request with `beginSnapshot()` is preferred.
The host must preserve the original publisher's receiver, arguments, result,
promise and errors. Its optional evidence work must not delay or reject that
publisher. Do not fetch a cached home to seed this observer after attachment.
Run only one receipt publisher per backend; do not co-register the older REST
observer on the same metadata state.
`snapshot` and `event` copy only selected scalar fields, not complete home data.
`event` accepts selected group/device add/change/remove events; ping/pong,
channel events and unrelated entities certify nothing. A full snapshot replaces
coverage. A partial push preserves other fields' original dates, while removal,
invalid received values, failed publication and superseding events revoke the
affected proof. Incoming work is bounded to 64 request markers, 64 publication tickets and 512 fields;
superseded work cannot overwrite newer field evidence.

One coalesced metadata state, at `hmipBatchReceiptId(backend)`, uses the additive
`adaptivehome.passive-publication-batch.v1` protocol. Each entry contains
`stateId`, exact `stateTs`/scalar `value`, genuine `receivedAt` and `appliedAt`.
The last date is taken when the existing state publisher completes, at most
30 seconds after receipt. The consumer requires the exact acknowledged cache
version/value and uses **receivedAt** for expiration. Local cache publication
may occur after remote receipt; that difference cannot renew freshness. Old
single/batch receipt formats remain supported. A new observer starts with an
empty new-session batch; no old proof is imported. Close restores no old control
queue. An already offered metadata write cannot be cancelled by this contract.

The prepared private loader connects the initial publication barrier and
existing event callback without changing installed manufacturer source files.
Its isolated tests do not establish device support or a live installation.
Static fields that are not received remain unknown/expire under their selected
age limits. Do not extend those limits globally or treat connection liveness as
a receipt merely to obtain a green dashboard.

The port reads confirmed cached states and writes one JSON metadata state per
observed response, with `ack: true` and a read-only object. It must never write a
measurement, setpoint or actuator state. Create the metadata object once; do not
recreate objects per input/response. Registration itself must cause zero API calls.
Do not run a timer to call the wrapped API. Supply every identity guard required
by the connection, preserving exact raw values/units and state timestamps.
