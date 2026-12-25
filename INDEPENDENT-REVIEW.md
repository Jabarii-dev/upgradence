# Independent Express migration review

This fourth-repository check is separate from the three-way benchmark in [EVALUATION.md](EVALUATION.md). It used the [authorized public fork at 463c664](https://github.com/Jabarii-dev/mcq-quiz-api/tree/463c664fba04beb583169bb576b5277b837d54ce) of [Serkanbyx/mcq-quiz-api](https://github.com/Serkanbyx/mcq-quiz-api), MIT. The original source and tests stayed unchanged. No upstream write, model call or draft PR was made.

## What the product inferred

The dashboard's repository adapter found one root, Express ^4.22.1 locked to 4.22.1, better-sqlite3 12.6.2, node src/server.js, node --test and no build script. It used node --check src/server.js before the original tests. Static analysis found three CommonJS router mounts, 15 routes, DB_PATH and four tables. The template .env.example was excluded before fetching its contents. Its Git object ID is recorded in the protected report.

The only operator inputs were selecting the repository and revision and approving the inferred plan for disposable execution. No profile was written for this repository. The local adapter reads the pinned Git tree in place of GitHub transport and invokes scan, checkout and migrate with Docker in place of Vercel Sandbox. The browser check used recorded local service results and stubbed authentication. This does not test production OAuth, hosted time limits or remote publishing.

## Results

| Check | Original tests | Independent observations |
| --- | --- | --- |
| Express 4, two clean captures | 11/11 each | Two inferred requests and 12 generated. One unstable response excluded |
| Express 5.3.0, dependency change alone | 11/11 | 9/13 matched. Rejected |
| Express 5.3.0, automatic parser guard | 11/11 | 13/13 matched. Ready for human review |

Empty and text POSTs to /api/questions and /api/quizzes changed from HTTP 400 to 500. After observing this failure, a fixed guard immediately after the JSON parser supplied an empty object only when the parsed body was undefined. The parser location came from the JavaScript syntax tree. No endpoint-specific edit or arbitrary model output was accepted. Both candidates used the same target lock and replay inputs. Only src/app.js, package.json and package-lock.json changed in the successful sandbox.

The final run took 67.752 seconds locally. The protected evidence SHA-256 was `1f1985a3afd7d07026fa585b3fccb8188c6bb085a96874928577404f6ede2dba`. Nine of 15 method/path pairs were covered by frozen probes. Health timestamps differed and were excluded without normalization. The server started with empty questions, options, quizzes and quiz_questions tables in each replay. No SQLite drift occurred. The original tests separately seed sample data. Replay does not establish successful randomized quiz creation, score transitions, timeouts, populated database equivalence or safety for all requests.

## Reproduce locally

Use Node 22, Docker Linux containers and the root and dashboard npm dependencies. From the Upgradence root, substitute a fresh checkout directory if the example path exists.

```powershell
npm.cmd ci
npm.cmd ci --prefix dashboard
git clone -c core.autocrlf=false https://github.com/Jabarii-dev/mcq-quiz-api.git .runs/independent
$revision = '463c664fba04beb583169bb576b5277b837d54ce'
git -C .runs/independent checkout --detach $revision
node --experimental-strip-types engine/review.mjs .runs/independent $revision
```

Read the profile, proposed requests, exclusions and warnings first. To authorize the local checks against disposable data, run the following command.

```powershell
node --experimental-strip-types engine/review.mjs .runs/independent $revision --reviewed
```

The command writes review.json, staged inputs, isolated logs and observations under a unique ignored .runs/review-* directory. It has no publisher. The lock for the Express 5 target is resolved once per run, so future npm metadata may change transitive versions. The original lock is retained. The Docker runtime uses no external network, non-root users, read-only mounts and resource limits. Dependency provisioning needs network access.

## Boundaries

The hosted editor accepts a reviewed JSON profile when entry, routes, auth or reset behavior needs clarification. Only public owned npm applications with a supported Express 4 setup, runnable tests and resettable SQLite qualify. Discovery uses literal routes, bounded CommonJS router mounts and conservative static evidence. Dynamic routes, arbitrary services, multiple editable source modules and unknown native packages need additional support. A successful check covers the frozen requests only.
