# Automatic Gemini fallback

The dashboard checks a protected baseline twice. It verifies the dependency-only candidate before deterministic edits. If the original tests, build or HTTP/SQLite comparisons still fail, it checks the current run's consent, server key, time remaining, source size, policy and supported edit sites. The plan and patch roles receive only numbered response shapes, line numbers and constrained diagnostics. The server constructs edits at validated syntax nodes, without model-supplied executable code. Unchecked consent means zero requests. A verified migration always stops for human review.

Current fallback support covers literal JavaScript Express routes with direct response statements or returns in inline handlers. The supported forms are a numeric status send and a JSON or send call with trailing numeric status. The existing rules handle other recognized patterns first. Unrecognized edits, no remaining sites, invalid baselines, infrastructure failures and policy violations cannot trigger an unrestricted repair. There is one planner request and up to three patch requests with at most 2,048 output tokens each. Duplicate patches consume budget and skip execution. Distinct allowed candidates get fresh verification using the same target lock, original tests and frozen observations. A failed run has no publishable files.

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
