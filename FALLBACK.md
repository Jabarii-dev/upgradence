# Automatic Gemini fallback

The dashboard checks a protected baseline twice. It verifies the dependency-only candidate before deterministic edits. If the original tests, build or HTTP/SQLite comparisons still fail, it checks the current run's consent, server key, time remaining, source size, policy and supported edit sites. The plan and patch roles receive only numbered masked expressions, opaque module IDs, line numbers and constrained diagnostics. The model proposes replacement expressions; the host validates their AST and restores local bindings before execution. Unchecked consent means zero requests. A verified migration always stops for human review.

The earlier response-only fallback support covered literal JavaScript Express routes with direct response statements or returns in inline handlers. The supported forms are a numeric status send and a JSON or send call with trailing numeric status. The existing rules handle other recognized patterns first. Unrecognized edits, no remaining sites, invalid baselines, infrastructure failures and policy violations cannot trigger an unrestricted repair. There is one planner request and up to three patch requests with at most 2,048 output tokens each. Duplicate patches consume budget and skip execution. Distinct allowed candidates get fresh verification using the same target lock, original tests and frozen observations. A failed run has no publishable files.

## Current expression-based fallback

The newer repair path gives Gemini masked JavaScript handler expressions and sanitized failure categories. Rather than select preconstructed edit IDs, it diagnoses the failing request/response semantics and proposes replacement expressions. The host validates the AST, restores opaque bindings, and permits only bounded request access and response compatibility changes across up to six statically detected compatible route modules. Source preview and per-run consent are required. Deterministic successes still make zero model calls. The Catalog fixture exercises Express 5 null-prototype query-object behavior (`req.query.hasOwnProperty`) using a different repair from the previous response-overload experiment. Historical stock measurements below refer to the previous implementation, not the current expression-based path.

## Measured current Catalog fallback

The synthetic Catalog fixture was assessed through the same Vercel Sandbox migration service from the existing local checkout. Two clean baseline captures matched. The Express 5 dependency-only candidate failed the original tests because the query object no longer exposed hasOwnProperty. Gemini diagnosed the issue. The first live run rejected a proposal outside the approved expression grammar, without executing it. After the generic planner guidance was aligned with the AST grammar (no policy changes), a second independent run generated Object.hasOwn(req.query ?? {}, 'KEY1'), restored the opaque key locally, and passed the original test suite plus both frozen HTTP/SQLite cases: GET /catalog and GET /catalog?limit=0.

| Run | Verdict | Time | Reported model tokens |
| --- | --- | ---: | ---: |
| Initial expression proposal | REJECT (policy) | 66.888 s | 655 |
| Revised generic planner guidance | PASS (2/2) | 70.879 s | 775 |

Both runs used the same fixture snapshot and protected baseline digest. See [authentic captured evidence](evaluation/catalog-fallback.json). The successful run is a Vercel Sandbox test with live Gemini, not yet a browser-based production OAuth run. This validates two observed requests and the original tests, not all inputs. No application repository was modified or draft PR published. Dashboard tests: 40/40; local production build and TypeScript checks passed.

## Multi-file fallback verification (December 26)

The synthetic modular Catalog fixture uses an unchanged entry server and two mounted route files. On the same Vercel Sandbox service, Express 5 dependency-only failed the original tests (query-object inherited method). In one live Gemini proposal, the model authored two bounded expressions for distinct route modules. Both were validated and all four frozen HTTP/SQLite cases and the original tests passed in 83.461 seconds (1,003 reported model tokens). The exact evidence is in [modular-fallback.json](evaluation/modular-fallback.json). The greedy single-file scope is gone: the server maps global excerpt IDs to local AST locations, limits the total to 40 sites and 4 KiB, excludes protected files, and publishes only the approved verified change set. Invalid multi-file proposals are rejected atomically; tests cover unknown IDs, injected paths, unsafe expressions, shadowed handlers and protected publication paths. Deterministic successes still use zero model calls. This remains a bounded CommonJS inline-handler grammar, not arbitrary multi-file editing.

## Reproduce the synthetic stock API experiment

Run from this project with Node 22, Docker Linux containers and installed root and dashboard dependencies. The generator creates an ignored local checkout using the existing synthetic dependency lock. Its test checks inventory and a pending synchronization response. No benchmark fixture or external repository changes.

```powershell
$repo, $revision = (node engine/fallback-example.mjs) -split ' '
node --experimental-strip-types engine/review.mjs $repo $revision
```

After inspecting the proposed requests, append `--reviewed` for rules only. To authorize live Google Gemini fallback for this synthetic example with the configured local key, use the following command instead.

```powershell
node --env-file=.env --experimental-strip-types engine/review.mjs $repo $revision --reviewed-with-gemini
```

Each invocation writes a new ignored review directory containing the stage logs, observations and review.json. No branch is published. Each new checkout gets a new Git commit ID.

## Measured results

The successful local Docker run used revision `058907c6e5cc907b35c3f59c24903fcb2e5d382b` and took 39.252 seconds. The dependency upgrade broke app.del. Rules fixed the alias but the synchronization test still received HTTP 200 instead of 202. Gemini selected two allowed changes to preserve numeric status sends and the JSON status overload. The original test and all four frozen HTTP and SQLite observations passed. The observed statuses were 200, 200, 404 and 202. No test, seed, configuration or expected outcome was changed.

| Gemini 3.5 Flash-Lite call | Input tokens | Output tokens | Time |
| --- | ---: | ---: | ---: |
| Planner | 94 | 58 | 1.210 s |
| Patch 1 | 120 | 58 | 0.650 s |

The successful run used 330 reported tokens. Cost was unavailable. Two earlier runs stopped without a publishable result, one at patch generation and another at planner HTTP 503. Those runs are separate from the successful run's timing and usage.

All four regression runs used rules only. Shop matched 20/20, reading list 13/13, parcel desk 7/7, and the unchanged independent Quiz fork 13/13. The production-mode localhost browser checks used recorded service results with simulated account and transport responses at 1366 and 390 pixels. Live provider calls used the same migration service with Docker as its execution adapter. These checks do not establish hosted Vercel Sandbox or live GitHub OAuth behavior for this revision.

For the hosted walkthrough, select the installed platform repository, discover fixtures/stock, load its inferred profile, check compatibility, inspect the probes and allow Gemini fallback for this run. Stop at the verification report. This example is synthetic and separate from the comparative benchmark.
