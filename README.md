# Upgradence

Upgradence proposes an Express 4 to 5 migration and checks the result against protected HTTP and SQLite observations. The current implementation supports the [synthetic shop](https://github.com/Jabarii-dev/upgradence-demo-shop). It is restricted to reviewed call sites in that fixture.

## Quick start

Use Node 22.23.2 and Docker Desktop with Linux containers. Keep the full Git history. Run these commands in PowerShell from the project root.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd run typecheck
node --experimental-strip-types verification/run.mts pinned
```

Use the printed run directory and digest as the last two arguments to the following command.

```powershell
npm.cmd run migrate -- --reference <run-directory> <digest>
```

For a live run, set GEMINI_API_KEY in the ignored root .env and replace --reference with --gemini only if authorized to send the synthetic source and diagnostics to Google. The local journal starts empty. Use your own run ID for the benchmark.

## Day 4 benchmark and local review

Use the project root with Docker Desktop, Git and Node 22. Install the root dependencies with `npm.cmd ci --ignore-scripts`. Keep the local Gemini run, SQLite journal and protected baseline from Day 3. For a new checkout, capture the pinned baseline and perform a separately authorized Gemini run first.

```powershell
npm.cmd run benchmark -- <gemini-run-id>
# Set $batch to the printed .runs/benchmark-... directory.
npm.cmd run diagnose -- $batch
npm.cmd run review -- $batch
# Set $digest to the SHA-256 printed by review.
npm.cmd run preview -- $batch $digest
```

Benchmark runs the registry recipe via codemod 2.2.1 in a disposable networked container on the synthetic fixture. Only reviewed source edits are tested against the common Express 5 lockfile. The recipe release can change. The raw recipe diff is retained. The agent entry replays the specified saved Gemini patch with no extra model call. Checks stop before HTTP replay when build or tests fail. Diagnose is optional and only applies to the observed TS2578 codemod failure. It disables type checking in an isolated copy and cannot change the verdict.

Review creates a separate local Git repository at review/repo and an unsigned review/evidence dossier. Keep its digest separately. The smoke script's success message says Express 4 even on the migrated branch. Confirm the installed version with `npm.cmd ls express --depth=0`.

Preview checks evidence, protected files, base commit, candidate patch and Git status locally. The optional publisher requires explicit authorization, an exact GitHub owner/repository and a main branch at the pinned base. It pushes a new branch and uses GitHub CLI to request draft review only. It does not merge, deploy or upload the evidence archive. A failed PR creation can leave the branch on GitHub. Remote operations remain untested.

## Day 3 migration

Use Node 22.23.2, npm and Docker Desktop in Linux container mode. From the project root run

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd run typecheck
npm.cmd run migrate -- --reference
npm.cmd run trace
npm.cmd run api
```

The default uses the original local Day 2 vault. On another checkout with the full Git history, run `node --experimental-strip-types verification/run.mts pinned` first. Append the resulting run directory and trusted digest as two arguments after `--reference`. The runner supports only the pinned synthetic shop. The original application remains untouched.

The reference mode applies hand-written edits for a control run. It reads no API key. Explicit `--gemini` mode instead sends the synthetic app.ts (including the public demo signing string), failure logs and repair feedback to Google. Only enable this with permission to disclose those inputs and use quota. It reads GEMINI_API_KEY from the ignored root .env. Gemini 3.5 Flash-Lite uses the Vercel AI SDK, Google adapter and Zod schemas. The planner uses a summary of the [Express migration guide](https://expressjs.com/en/guide/migrating-5/). The recorded Gemini run reached review on proposal three.

The controller checks the baseline digest, reproduces a dependency-only upgrade, then permits model proposals at six reviewed lines in src/app.ts. The pinned target manifests are controlled by the engine. Rejected proposals consume one of three attempts. Infrastructure errors block the run. A pass stops at local review. No repository writeback or publication occurs.

The original tests run in a disposable container. A fresh candidate container runs 14 isolated app instances with separate seeded databases on loopback. An observer joins its network namespace and reads the shared temporary database volume read-only. Only the host compares the recorded HTTP responses and final rows against the protected baseline. The candidate has no outbound network, Docker socket, credentials or baseline report. Instances share a process, so these results apply only to the stateless reviewed fixture. This is unsuitable for arbitrary untrusted code.

Find proposals, source, logs, observations and comparisons in .runs under the run ID. The local read-only API serves http://127.0.0.1:3010/runs, /runs/:id and /runs/:id/events (SSE). The event journal uses Node's experimental SQLite module. It records state and timing, plus reported model token counts when available. Interrupted jobs do not auto-resume.

## Day 2 verification

Run from the project root with Node 22.23.2 and Docker Desktop running Linux containers. Use only the reviewed shop fixture. The runner reads the committed fixture from HEAD and the current verification scripts from disk. Uncommitted shop edits are excluded.

```powershell
node --experimental-strip-types verification/run.mts
```

Save the printed run directory and SHA-256 digest separately. Substitute them below to check a completed baseline and exercise the assertion tamper test on a copy.

```powershell
node --experimental-strip-types verification/run.mts check <run-directory> <digest>
node --experimental-strip-types verification/check-stress.mts <run-directory> <digest>
```

The Docker build installs locked dependencies with network access. Each execution uses a fresh non-root container with no external network, a read-only root, temporary writable mounts, two CPUs, 768 MiB, 128 processes and a 120-second timeout. It builds TypeScript and runs the original tests. The harness starts a fresh server per case, copies the SQLite seed, and records status, content type, location, JSON or text, and ordered product and order rows. JSON object key order is ignored. IDs and array order are preserved.

Inside each ignored .runs directory, manifest.json covers the vault including source, tests, harness, seed.sqlite, tests.log, report.json and deltas.json. replay.json and stress.json are separate comparisons outside that manifest. A failed command may leave partial output. Require a successful exit before using a run.

Observed on fixture 762c7e0 with Express 4.22.3, all three tests passed and all 14 clean replay cases matched. A deliberately faulty parser with extended disabled passed the three tests but changed the nested form result from 201 to 400. Stock remained eight instead of six and the second order was absent. Changing a test assertion on a separate copy also failed integrity verification.

These checks cover the reviewed fixture. The manifest is unsigned and needs a trusted digest. The harness shares a container and writable temporary storage with the app. Do not use this runner for untrusted submissions. Independent candidate isolation, migration path policy and Express 5 execution remain future work.

## Run the baseline
From this folder in PowerShell with Node 22 and npm (verified with 22.23.2 and 12.0.2 on Windows)

```powershell
Set-Location fixtures/shop
npm.cmd ci
npm.cmd run build
npm.cmd test
node smoke.mjs
npm.cmd start -- --demo-token
```

The last command prints Alice's synthetic JWT and serves http://127.0.0.1:3001 until Ctrl+C. Omit the flag to suppress token output. The signing key is deliberately public. Use synthetic data on loopback only. Each start uses fresh in-memory SQLite unless SHOP_DB names a dedicated fixture file. PORT overrides 3001. Each Vitest case uses a fresh database.

In another PowerShell window

```powershell
$base = 'http://127.0.0.1:3001'
$headers = @{ Authorization = 'Bearer ' + (Read-Host 'Paste the demo JWT') }
Invoke-RestMethod "$base/products"
$order = Invoke-RestMethod "$base/orders" -Method Post -Headers $headers -ContentType 'application/json' -Body '{"item":{"productId":2,"qty":3}}'
Invoke-RestMethod "$base/orders/$($order.id)" -Headers $headers
Invoke-RestMethod "$base/orders/$($order.id)" -Headers $headers -Method Delete
Invoke-RestMethod "$base/products"
```

Alice's seeded order accounts for two notebooks. Eight remain, plus four pens. Buying three pens costs 375 cents and leaves one. Cancellation restores four. Missing credentials return 401, hidden orders 404, invalid items 400 and unavailable stock or repeated cancellation 409.

## Baseline notes
Express 4.22.3 intentionally exercises deprecated app.del, res.json(object,status) and implicit nested form parsing. Two scoped TypeScript directives cover APIs missing from current v4 typings. Remove them when migrating those calls. The compiled smoke check observed empty and text requests returning 400 and a nested form returning 201 with notebook stock falling from eight to six. This local check is part of the fixture and has no independent trust boundary.

Dependencies include Express, better-sqlite3, jsonwebtoken, TypeScript, DefinitelyTyped declarations and Vitest. See package-lock.json for resolved versions. npm allows the SQLite native install script. A matching prebuilt binary or local native build toolchain is needed.
