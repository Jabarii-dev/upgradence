# Upgradence workspace

[Connect your own GitHub account](https://upgradence-dashboard.vercel.app/connect) or [explore the sample projects](https://upgradence-dashboard.vercel.app/examples).

## What users do

1. Sign in with GitHub. Jabarii-dev owns the GitHub App. Every user signs in as themselves.
2. Install Upgradence on selected personal public repositories. The app requests repository contents and pull request write permissions for publication. GitHub Actions is read-only and unrelated to the OAuth flow.
3. Select an installed repository and use Smart Discovery. It checks up to 12 npm packages in a complete tree of up to 4,000 entries. Eligible means static preflight passed. Runtime behavior still needs verification. One eligible package opens automatically. With several, select the backends to review. Manual selection checks a discovered or custom relative path within five folders under the same policy. No repository code runs during discovery.
4. Review each profile, check compatibility and inspect the proposed requests. Authorize each run separately, including any Gemini consent. The tab queues approved jobs one at a time with at least 61 seconds between starts. Each app has separate results and approval. Keep the tab open and download evidence before changing selection. If the base commit changes, rediscover before running.
5. Review the old and new files, selected HTTP fields, database snapshots and comparison. Download the evidence before leaving. The hosted run is synchronous and the review is kept in the current tab.
6. On PASS only, type the repository name and explicitly authorize the draft within 20 minutes. If the base revision has changed, rerun. Upgradence creates a new branch and draft PR. If branch creation succeeds and PR creation fails, the branch remains for manual recovery. No automatic merge or deployment.

## Boundaries

Run migration always checks the dependency upgrade first, then applicable deterministic repairs. For the shop walkthrough, load the curated profile and review the proposed requests. A deterministic success skips Gemini even if authorized. Publishing a draft is optional.

Set GEMINI_API_KEY as a server-only sensitive secret to offer automatic fallback. Consent defaults off and resets after each run. Only actionable build, original test or comparison failures can escalate. Eligible JavaScript handlers expose bounded request-access and legacy response expressions across up to six statically detected CommonJS route modules (32 KB per file, 40 total sites including existing rule edits). Before consent, the UI previews the reviewed module mapping, masked expressions and line numbers (up to 4 KiB, with opaque module IDs sent to the provider), with field names, keys and payloads replaced by opaque placeholders. The provider receives those expressions, fixed error categories and HTTP status-change summaries, not raw logs, secrets or database values. A planner diagnoses the incompatibility and a patch agent writes replacement JavaScript expressions. A strict AST policy validates the complete expression, preserves original fields, keys, payloads and response statuses, restores bindings locally, and rejects arbitrary statements or ambient access. Neither role has model tools. Up to three code proposals may be attempted; unsafe proposals fail closed. Each distinct permitted patch must pass fresh checks against the same frozen inputs and lock. Policy, infrastructure and provider failures block publication. See [fallback verification](../FALLBACK.md).

For a React and Node repository with independent client and server packages, set the verification profile root to the backend directory (for example, `server`). That directory needs its own npm lockfile, build, tests and entry point. Only the backend is verified. Shared npm workspaces and frontend-only apps are unsupported.

Code access is constrained to repositories the signed-in personal account owns and has installed. Organizations and private projects are excluded. At most 500 installed repositories are scanned. Applications must fit the CLI compatibility profile plus the hosted limits of 60 small tracked UTF-8 files, 1.2 MB total, 800 lock entries and up to 20 deterministic cases. The native SQLite path accepts integrity-checked better-sqlite3 12.6.2 or 12.11.1. Standard registry dependencies only. Dependency lifecycle scripts are disabled except for the supported native adapter. The worker disables external network access before staging source and running application scripts. No user GitHub token enters the VM.

Host logic validates the verdict and binds the review to the authenticated user, session, revision and exact file contents. The observer runs under a separate user within the same VM. These checks measure configured behavior and do not guarantee correctness or detect every malicious repository. One-minute cooldowns are per function instance. This is a bounded prototype without durable job recovery or global quota enforcement.

## Operations

Set UPG_CLIENT_ID, UPG_CLIENT_SECRET, UPG_APP_SLUG and UPG_SESSION_KEY as sensitive production environment variables for the Vercel project. Use a random 32-byte base64url session key. Configure the GitHub App callback at /api/github/callback and setup URL at /connect on the production origin declared in lib/github.mjs. No GitHub App private key, Actions write permission or webhooks are required. Sessions expire after at most one hour. Signing out clears the local session. Revoke grants through GitHub settings.

Use Node 22 and npm ci in this directory. Run node sync-worker.mjs after changing the shared CLI agents, rules, compatibility or probe modules, then node --test test/*.test.mjs and npm run build. The auth tests use mocked GitHub writes. Use the production origin for OAuth. The hosted workspace needs Vercel Sandbox access through project OIDC.

## Live shop verification

In a historical run of the former manual Gemini mode, Jabarii-dev/upgradence-demo-shop at 762c7e04e42145adb8320fa52bb63e79dc9c5391 ran Express 4.22.3 against 5.3.0. The dependency bump alone failed the original tests. Gemini 3.5 Flash-Lite proposal 1 failed source policy at line 19. Proposal 2 reached replay but changed HTTP for empty and unparsed requests. Proposal 3 passed both builds, the original tests and all 14 configured HTTP and SQLite comparisons. The run reached draft authorization. No additional PR was created.

Observed run time was 58.7 seconds including the 13.8-second baseline and 11.6-second final candidate. Reported tokens were 1,703 for planning and 1,838, 1,867 and 1,804 for proposals. Review digest was `004f9e0f5efa6a5bd5be783634ac2b8820df80d247e51608b7111d74d6e80e6c`. This is one observation. Model output and timing may vary.

Express 4 semver ranges require a satisfying exact npm lock. Plain JavaScript without a build script uses node --check on the start file before the test suite. Discovery skips only exact non-executable .env.example templates and records the excluded Git object IDs. Literal CommonJS mounts are followed up to five levels. Review the profile and request plan before execution. See [the independent review](../INDEPENDENT-REVIEW.md).
