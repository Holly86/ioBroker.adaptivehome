# Beta 12: passive HmIP activation

This follow-up to the [Beta 12 installation](beta12-release.md) activates the
prepared publication observer with one explicitly authorized manufacturer-adapter
restart. It does not update the public archive or change manufacturer code,
polling intervals, house rules or actuator bindings. Adaptive Home stays in its
existing source-only configuration. Installing a passive observer creates only
read-only receipt metadata; it never sends a manufacturer request.

## Confirmed behavior

The new process registered the observer and accepted both its initial ordinary
response and subsequent ordinary push publications. The first independent replay
using the installed consumer accepted 36 of 39 derived fields, compared with zero
before activation. A local-only shadow observation then extended beyond the
configured 180-second maximum age. Counts from the initial reply must not be
reported as sustained freshness: fields expire independently when their next
ordinary publication has not arrived.

## Compatibility gap: manufacturer percent conversion

The manufacturer publisher derives valve positions as percentages: a raw numeric
position is multiplied by 100 before being written to its ioBroker state. The
current passive collector compares the raw payload scalar with that published
cache scalar. A nonzero position therefore fails the exact-value match, whereas
zero happens to match. The collector correctly refuses to issue a false receipt.
Five rejected input positions prevented three derived valve outputs from being
accepted in the initial live replay.

An anonymous PC reproduction using the exact published SDK confirmed the gap for
raw positions `0`, `0.09`, `0.72` and `1` against published positions `0`, `9`, `72`
and `100`: only zero received a matching receipt. This is a characterization of
an unresolved compatibility issue, not a passing normalization acceptance test.

A correction needs an explicit, validated publication mapping with tests for
zero/nonzero positions, exact cache versions, omitted/invalid values and existing
ordering guarantees. It must preserve the distinction between raw values and the
manufacturer's published representation. Do not copy the cache value into a
receipt without proving that mapping. No such correction was deployed in this
activation task.

## Remaining acceptance

Natural per-field push intervals must be measured and freshness requirements
reviewed by data type. Slow-changing profile settings and live measurements need
separate evidence requirements. Re-reading a local cache or a process heartbeat
cannot refresh a silent field. No forced polling or blanket age extension was
used to make the observation pass.

The prior installation rollback is intentionally guarded by the old manufacturer
process identity. After this activation it must refuse automatic old-consumer
restoration. A future rollback needs a compatible consumer/producer plan; do not
bypass that guard. Physical heating expiry, App priority, actuator ownership,
stair-light hardware expiry and a new 24-hour acceptance remain separate gates.

## Observation result

The bounded observation completed 21 samples in 303222 ms with no
connection errors or actuator commands. Valid derived fields ranged from 0 to 36
of 39; the last sample had 0 valid fields after silent fields exceeded the
unchanged age limit. The observer stayed connected and reported zero errors and
zero issued requests. Its latest metadata batch retained 54 exact-value receipts;
that batch size is not a count of currently fresh derived values.

One manufacturer restart was initiated. Adaptive Home and other adapter processes,
all instance settings, active configuration revision 12, the installed public
package, root package metadata and 119 protected house files remained unchanged.
No request was issued by the observer or validation scripts; existing startup,
security-journal and profile traffic remained visible in the shared REST journal.
No new cloud rate-limit event was observed.

A separate lighting-service restart occurred during the observation. No lifecycle
operation on that service was part of this task. Its current health is good and
no OOM flag is set, but the available event history does not identify the cause
or caller. Consequently this is not an uninterrupted cross-service acceptance.
No house-service repair, restart or rule change was performed in response.
