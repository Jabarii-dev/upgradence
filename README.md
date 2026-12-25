# Upgradence

[Independent fourth-repository review and local reproduction](INDEPENDENT-REVIEW.md)

[Three-repository evaluation and reproduction](EVALUATION.md) · [Open the dashboard and select Benchmark](https://upgradence-dashboard.vercel.app/examples)

[Run the public dashboard](https://upgradence-dashboard.vercel.app) · [Shop draft](https://github.com/Jabarii-dev/upgradence-demo-shop/pull/1) · [Reading-list draft](https://github.com/Jabarii-dev/upgradence/pull/1)

Upgradence checks Express 4 to 5 migrations against original tests and independently observed HTTP and SQLite behavior. [Connect GitHub](https://upgradence-dashboard.vercel.app/connect) to run the migration in temporary Vercel sandboxes on a selected personal public repository. Review the evidence and explicitly authorize a draft. See the [workspace guide](dashboard/README.md) or [try the demos](https://upgradence-dashboard.vercel.app/examples). The CLI and read-only Actions workflow use Docker and a separate operator publisher.

## Reproduce the two examples

Use Node 22.23.2, npm, Git and Docker with Linux containers. Run from the root of a clean clone on main.

```sh
npm ci --ignore-scripts
npm test
npm run typecheck
npm run migrate -- profiles/reading.json . check
npm run migrate -- profiles/reading.json . rules
npm run migrate -- profiles/shop.json . rules
```

| Profile | Application | Independent cases | Verified run |
| --- | --- | ---: | --- |
| [Reading list](profiles/reading.json) | CommonJS, node:test, node:sqlite | 8 | [Workflow](https://github.com/Jabarii-dev/upgradence/actions/runs/51667638131) |
| [Shop](profiles/shop.json) | TypeScript, Vitest, better-sqlite3, synthetic JWT | 14 | [Workflow](https://github.com/Jabarii-dev/upgradence/actions/runs/51667645046) |

Both recorded workflow runs used deterministic source rules. For Gemini planning and proposed edits, use `gemini` instead of `rules` only with explicit permission to send the configured source and diagnostics to Google. Set GEMINI_API_KEY in the ignored local .env. This consumes quota. Keys are never passed into the Docker runner. The AI path uses the Vercel AI SDK, Google adapter, Zod and up to three proposals. The demonstrated live Gemini migration was on the original shop only.

## Add an authorized checkout

Copy a profile outside the target. Set root to . for a standalone Git repository or a relative application directory in a monorepo. Set source to the editable JS, CJS or TS module, entry to the Node server after building, database to the environment variable for a fresh SQLite path, and tables to rowid tables to observe. Define case names, expected statuses, methods, paths, optional bodies and content types. Use synthetic data only.

```sh
npm run migrate -- /path/to/profile.json /path/to/checkout check
npm run migrate -- /path/to/profile.json /path/to/checkout rules
```

Check reads tracked files from the current Git commit. It validates configuration, the locked Express major, scripts and supported source patterns. Only the full run proves the selected build, test and replay commands actually work. The app must listen on loopback using PORT, seed its SQLite file deterministically, and use a node entry script. The engine supports a single npm package with a pinned Express 4 release, npm registry lock v2 or v3, regular text files, test files and build/test scripts. It currently recognizes selected single-line delete, JSON status, body destructuring and form parsing patterns in one configured module. Unsupported projects can fail compatibility or block during execution. Review dependencies and scripts before running. This is not a general untrusted-code service.

The engine snapshots the commit and hashes the selected files. It provisions dependencies separately, builds and tests with external networking disabled, and runs a fresh process and database per case. A separate observer shares loopback and mounts test databases read-only. The host compares seed, final rows, status, content type, location and body. A changed revision or changed protected file blocks review. Files under .runs include logs, structured evidence and migration.patch. The source checkout is not edited. Passing covers observed cases only.

## Run controls

Start `npm run api` on loopback. The local operator API accepts shop or reading and rejects browser origins. It starts one rules job at a time. Read status using GET /runs, GET /runs/:id and SSE /runs/:id/events.

```powershell
Invoke-RestMethod http://127.0.0.1:3010/runs -Method Post -ContentType application/json -Headers @{'x-upgradence'='local-run'} -Body '{"project":"reading"}'
```

For the demo replay UI locally, run `npm ci`, `npm run build` and `npm start` inside dashboard. It includes the reviewed runtime samples, source edits and patches. The shop uses a Node SQLite adapter on Vercel. Live replay compares both versions to recorded Docker observations. It does not install arbitrary repositories, run a new model request or perform GitHub writes. An [anonymous health check](https://github.com/Jabarii-dev/upgradence/actions/runs/51668813129) exercises the page and both endpoints. To refresh bundled samples, download the two named Actions artifacts into .runs/ci-<run-id>, review their contents and run node prepare.mjs inside dashboard.

## Trusted draft publisher

The workflow uses contents read permission and exports a review artifact. With a fresh matching local rules run, use GitHub CLI from an authorized machine to preview the proposed change.

```sh
npm run draft -- OWNER/REPO ACTIONS_RUN_ID reading LOCAL_RUN_UUID
```

The publisher checks the workflow identity and result, revision, manifest, profile, exact patch, local observations and staged file list in an isolated checkout. It refuses changed main branches. Only after explicit human authorization append `--publish PATCH_SHA256` using the reviewed preview hash. This pushes one new branch and opens a draft. A failed PR request can leave a branch behind. There is no merge or deployment step. Actions never receives publisher credentials.

The earlier shop-only benchmark, reference control and dossier remain available under shop:legacy, benchmark and review. Historical IDs are isolated in profiles/shop-history.json. They are not required by the configurable migration command. See the [Express migration guide](https://expressjs.com/en/guide/migrating-5/) and [official codemod recipe](https://github.com/expressjs/codemod/blob/main/codemods/v5-migration-recipe/README.md).
