# Upgradence | Discovery and evaluation

Upgradence finds Express migration risks that ordinary tests can miss. It proposes extra cases from the original application, records repeatable HTTP and SQLite behavior, and makes a repair earn approval against that frozen record.

## Try the workspace

Open /examples and select Benchmark. This is recorded Docker evidence. Run live replay on either prepared example separately. No Gemini key is needed to read the matrix or replay the samples. In /connect, use Discover repository after GitHub sign-in. For multiple npm packages, choose the backend. Inspect inferred fields before loading them. Loading replaces the editor contents, so keep any curated profile you need. Check compatibility, inspect generated requests and confirm the synthetic workload. Gemini sharing requires a separate opt-in. The service checks the pinned revision, profile and discovery hashes before execution. Only a server-issued PASS ticket, a matching session, matching digest, exact repository confirmation and unchanged base permit draft publication.

## What was measured

All three repositories are first-party synthetic applications. Git bundles under engine/snapshots preserve one source commit each, including original tests. The packet for each app under dashboard/public/evaluation includes the protected baseline, requests, original file hashes, attempt outcomes, recorded observations and passing patches. The shop JWT string is intentionally public and synthetic. Never reuse it for real authentication.

| Snapshot | Bump | Official recipe plus upgrade | Gemini plus verifier | Setup |
|---|---|---|---|---|
| Shop 762c7e04 | Tests failed | Build failed (TS2578) | 20/20 on proposal 2 | 55.858 s |
| Reading list 4da524ee | Tests failed | Tests passed, 8/13 | 13/13 on proposal 1 | 26.943 s |
| Parcel desk e75377a4 | Tests failed | Tests passed, 4/7 | 7/7 on proposal 1 | 26.489 s |

The shop keeps 14 curated cases, reading list keeps eight. Parcel desk uses an inferred GET and six generated cases without an existing profile. It has a nested HTTP entry, Node SQLite, and its own assertion script. Its generated nested form returned 201 and inserted a row on Express 4. The recipe candidate returned 422 without that insert. Two additional generated probes observed 422 becoming 500. The manual test was green. Each baseline was captured twice. Altering a generated request in a separate copy of each vault raised an integrity error before candidate execution. No staged bad AI attempts were used.

All apps use Express 4.22.3 and target 5.3.0. The TypeScript target uses @types/express 5.0.6. The comparison uses codemod CLI 2.2.1, @expressjs/v5-migration-recipe 1.1.0 and ten cached 1.0.0 workflows. The CLI normally contacts the registry. The offline runner expands the registry references in order, preserving the published transforms and filters. Registry content IDs are checked in engine/offline-recipe.cjs. Only the resulting editable source is admitted, with the same upgraded manifest and target lock for every arm. Protected changes block evaluation. The shop build rejected obsolete TypeScript suppressions after transformation. No assertions were disabled.

The shared setup covers discovery, provisioning and both baseline runs. Each method timer measures its own work through verification, including inference or transformation where applicable. wallWithSetupMs adds the shared setup once per method for comparison. This is a single trial per cell on a local Docker host with caching, not a latency guarantee. The Gemini planner received a constrained summary of the bump arm. No raw test output or database rows were sent. Gemini 3.5 Flash-Lite reported 5,479 / 1,606 / 1,434 tokens for the completed shop, reading and parcel runs. A previous parcel run reported 671 planner tokens before HTTP 503 prevented patch generation. The full parcel comparison ran again with matching vault, target lock and harness digests. The earlier results remain under previous. No prices were inferred. The separate rules control also passed all three. The allowlist already encodes permitted Express fixes, so this experiment demonstrates verification value and bounded proposal selection. It cannot establish that Gemini outperforms the rules control.

## Reproduce in PowerShell

Use Git, Node 22, npm and Docker Desktop with Linux containers. Run from the project root. Put the private Gemini key only in the ignored .env after authorizing the synthetic route files and bounded diagnostics. The final benchmark command uses Gemini quota.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd ci --prefix dashboard --ignore-scripts
npm.cmd run typecheck
npm.cmd test
Set-Location dashboard
node --test test/*.test.mjs
npm.cmd run build
Set-Location ..
node engine/prepare-evaluation.mjs
npm.cmd run discover -- .runs/shop-main
npm.cmd run discover -- .runs/library
npm.cmd run discover -- .runs/dispatch-repo
docker build -t upg-recipe-cache:2.2.1 -f engine/eval-recipe.Dockerfile .runs/recipe-cache
npm.cmd run evaluate:three
```

The preparation command restores missing local Git repositories from the bundled commits and checks existing repositories. The comparison prints a new .runs/matrix-UUID folder. Each revision folder has vault.json, verified.json, tampered.json, logs, plans, proposals, observation JSON, passing patches and dossier.json. No automatic pushes or PRs occur. Use git apply --check inside the corresponding source repository with the absolute patch path. To regenerate the dashboard after reviewing the results, run node engine/export-evaluation.mjs followed by the matrix directory. An optional second directory may replace errored rows only when protection hashes match. This overwrites the recorded dashboard snapshots. Preserve previous runs for comparison.

## Trust boundaries and limits

- Discovery is deterministic static analysis. It examines literal routes, environment variable names, SQL declarations, module patterns, test references and Markdown references inside the selected package. Indirect or mounted routes, dynamic SQL, complex authentication and external services can require manual configuration or be unsupported. A suggested success status is provisional. Review it before capture.
- The separate discovery module receives original files and reviewed synthetic inputs. It generates bounded request shapes and uses the repeated baseline to decide which expectations are admissible. Read probes and failed requests must preserve database state. Only covered POSTs or explicitly approved test-backed POSTs receive generated writes. DELETE, PUT and PATCH require manual cases. The overall limit is 20. An unstable generated observation is excluded with a reason. A failing manual case, failed harness or missing database blocks the run.
- A fresh process and SQLite file are used per case. The verifier compares status, selected headers, parsed JSON or response text and ordered SQLite rows before and after. Hashes bind serialized inputs and evidence. The patch agent receives source and diagnostic summaries and has no interface for editing the verifier. The Docker candidate sees a read-only input mount and temporary writable copy. A separate observer reads the SQLite volume. Runtime uses no external network, a non-root user, two CPUs, 1536 MiB, a PID cap, temporary storage and command deadlines. Networked provisioning is separate. Only these pinned synthetic sources are intended for the local evaluation CLI.
- In the hosted path the vault is request-local. Download the evidence before leaving. The hosted observer and application have separate users in a shared disposable VM. External network access is disabled before staging source. These bounded checks do not prove arbitrary code safe, exhaustively detect malicious behavior, cover every application behavior or guarantee production safety. The CLI evaluation, prepared anonymous replay and authenticated migration are separate operations.
