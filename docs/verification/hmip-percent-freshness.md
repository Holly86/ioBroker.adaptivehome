# HmIP valve representation correction and freshness review

This development correction follows the [Beta 12 activation](beta12-hmip-activation.md).
It does not replace the published Beta 12 archive or install code into a running
manufacturer adapter. No manufacturer request, actuator/house-rule change or
service restart is part of this task.

## Corrected publication representation

The maintained manufacturer publisher converts device valve positions from a
fraction into percent. The SDK now accepts the explicit per-field declaration
`publicationValue: 'fractionToPercent'`. It converts only canonical device valve
positions, requires a finite raw value in `[0, 1]`, and compares the exact product
with the acknowledged published cache scalar/version. Receipts contain that
published value. Identity remains the default; no cache-based unit guessing or
automatic conversion is introduced. See the [SDK contract](../integration-sdk.md).

Tests cover zero, partial and fully open positions, floating-point preservation,
bad/out-of-range values, double scaling, cache mismatches, acknowledgement/quality,
exact versions, partial omissions, null/removal and superseded full replies.
The compiled passive source accepts the normalized receipt, applies its explicit
consumer scale, expires it at the original arrival limit and does not borrow a
later unrelated publication's freshness.

The private preparation enables this contract for all ten selected valve fields
and additionally pins the actual manufacturer's channel-conversion definition.
An anonymous preload test exercises registration before the sole ordinary initial
request, the real publication barrier and a `0.72 -> 72` cache publication. A second
test rejects changed or unpinned conversion definitions. Preparation remains local.

## Passive cadence review

Nineteen local-only samples over approximately nine minutes read existing receipt
metadata and cache states. Only exact matching receipt/cache versions contribute
to the review. The live consumer, manufacturer code and configuration stayed on
the previously installed Beta 12. These are observations of that existing version,
not live acceptance of the correction.

| Data kind | Selected inputs | Largest verified receipt age seen |
| --- | ---: | ---: |
| Setpoint/profile/type settings | 24 | 26.7 minutes |
| Temperature | 8 | 26.7 minutes |
| Reachability | 10 | 26.7 minutes |
| Contact state | 6 | 21.2 minutes |
| Valve position | 10 | 26.7 minutes for matching fields |
| Humidity | 1 | 3.4 minutes |

Six valve inputs had no matching receipt during this window because the installed
producer still has the representation gap. Their missing receipts do not prove
a lack of manufacturer pushes. Other observed field-receipt transitions exceeded
three minutes, and some quiet fields retained the original startup receipt.
The existing consumer accepted between 8 and 21 of its 39 derived outputs across
the samples. A metadata write or process heartbeat did not renew silent fields.

The 180-second requirement cannot be treated as a supported universal publication
interval for this installation. The review does **not** establish a guaranteed
maximum interval: samples can skip intermediate publications, the window is short,
and quiet settings/contacts need an event/delivery contract rather than a guessed
period. No percentile, average or observed maximum automatically changes a limit.
The current 180-second budgets remain unchanged. The private review separates
measurement, contact, setting and reachability requirements and leaves replacement
budgets unapproved. Different justified budgets can already be compiled as separate
passive connections; synthetic tests demonstrate that this remains explicit.

## Checked scope and remaining work

Build, type checking and lint pass. The suite passes 275 TypeScript tests, including
13 new normalization/freshness checks, 18 Admin/entry checks and 59 package checks.
Two anonymous private preload/pin checks and five cadence-analysis checks pass.
Synthetic sparse-delivery scenarios exercise four-, five- and fifteen-minute
updates, duplicate reads, unrelated pushes, session replacement, censored silence
and mismatched caches. These illustrate delivery conditions; they do not claim
those are guaranteed hardware periods.

The final read-only boundary check confirms all 180 installed package files,
active configuration revision 12, own native settings, all adapter processes,
119 protected house files and four service lifecycles unchanged. Observer and
validation issued no manufacturer request. Existing house traffic continued.

A later release/install task is needed to activate the correction. Before actuator
handoff, verify normal delivery over a longer interval, define evidence requirements
by data kind (including dynamic reachability guards), and prove any required
session/delivery continuity. Do not equate last reported settings with fresh live
measurements. Physical heating/App priority, hardware light expiry, ownership,
rollback and a new 24-hour acceptance remain separate requirements.
