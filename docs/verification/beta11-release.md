# Beta 11 release scope

Beta 11 packages the post-Beta-10 instance-settings forms, bounded shutdown,
light-lease recovery and passive context/HmIP receipt corrections. Its built tgz
is the installation artifact. Earlier tags and archives remain immutable.

The shared-snapshot observer makes no API request. Exact cached ID/value/version
and original response time are required; metadata is batched and stale or
contradictory fields remain invalid. Private producers are separate maintained
integrations. Installation does not enable control functions, native transports
or commissioning automatically.

Release checks cover build/type/lint, anonymized contracts, actual isolated
js-controller installation, Admin/browser flows, SQL logging, reference variants,
the real five-minute quiet soak, passive receipts and shutdown budgets. A frozen
artifact and a fresh published download are checked separately. Detailed results
are recorded in the implementation ledger after completion.

GitHub prerelease publication does not imply npm publication, ioBroker catalog
acceptance, physical expiry verification or household actor handoff. Device and
account limitations remain in the compatibility matrix. A private source-only
installation needs its own backup, exact package comparison, read-source checks
and unchanged-rule evidence; a bounded start check is not a new 24-hour acceptance.

## Completed artifact checks

The [GitHub prerelease](https://github.com/Holly86/ioBroker.adaptivehome/releases/tag/v0.1.0-beta.11)
contains the built tgz and SHA256SUMS.txt. Its SHA-256 is
`57df2da2889b786f6dda4fb93d3049286f6358b15bb397af15184bbb7b1f63e4`.
The frozen archive was npm-installed in isolated js-controller 7.2.5; 145
runtime/Admin files matched. A fresh published download matched both the frozen
bytes and GitHub's asset digest and passed six further controller/browser checks.
Earlier release tags and asset identities/digests remained unchanged.

Build/type/lint, 241 TypeScript tests, 18 Admin/entry contracts and 59 package
checks pass. There are 23 distinct frozen controller checks, including actual
SQLite persistence, three reference homes/variants, German/English Admin flows,
1280/390-pixel layouts and a 301422-ms actual quiet period before confirmed OFF
to a synthetic device. The initial full run passed 22 cases; SQL could not start
because of an obsolete local fixture junction. Removing only the verified test
link allowed its isolated repeat to pass against unchanged archive bytes.

All seven [source CI jobs](https://github.com/Holly86/ioBroker.adaptivehome/actions/runs/46279800727)
and seven [tag CI jobs](https://github.com/Holly86/ioBroker.adaptivehome/actions/runs/46280896742)
pass for runtime source `11a3549a1676944c2c2e8a01d8f0dbf42c2040f1`.

## Bounded read/shadow installation

The published archive and corrected private file readers were installed with
functions, write mappings, scenes, native transports and commissioning disabled.
All 174 installed package files and 23 uploaded Admin files matched. The fresh
backup restored 161 prior module files and 59 loader files on the PC; metadata
and configuration checks passed. Twenty-nine private installation/access/return
checks include interruption recovery, concurrent-edit protection, passive attach
and detach, optional preload failures and original-time file copying.

Separate service accounts required a selected-proof file copy with original
timestamps and group-readable output. Source-file permissions were preserved;
the reader retains its original unprivileged account, network isolation and
read-only inputs. Two access-dependent reader attempts rolled back automatically.
A private loader integrity rejection caused by transferred line endings was
corrected using byte-exact checked files before activation. Existing rule/code
files, other adapter processes and house-service containers remained unchanged.
Only the new adapter and its reader had targeted restarts. The manufacturer
process and its source/REST guard were preserved; its observer attached without
a restart or a request. Temporary local diagnostic listeners were closed.

A preliminary internal heap inspection delayed the shadow adapter and caused a
status timeout; that diagnostic run is excluded. The separate five-minute
observation without heap inspection collected 21 samples with no connection
error or actor command. Twenty samples had all selected context proofs; one
briefly lacked two individual scan proofs and recovered in the next sample.
The final file/state replay accepts all selected context/calendar outputs and
the cached forecast. A technical file-source limit was aligned to the already
configured binding limit; binding/function limits stayed unchanged.

The passive manufacturer observer is registered, but no ordinary full response
arrived during this observation. Strict independent HmIP receipts therefore
remain unavailable; fresh raw manufacturer states are a separate evidence level.
No extra request, expiry extension or cooldown reset was used to manufacture
confirmation. Optional stale/offline telemetry remains visible. First live
receipt confirmation, a new unchanged 24-hour run, physical heating expiry/App
priority, exclusive actor handoff and rollback acceptance remain open. The
installed light correction does not take over the existing house light control
while this instance remains source-only.
