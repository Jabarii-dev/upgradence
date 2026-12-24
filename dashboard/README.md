# Upgradence workspace

[Connect your own GitHub account](https://upgradence-dashboard.vercel.app/connect) or [explore the sample projects](https://upgradence-dashboard.vercel.app/examples).

## What users do

1. Sign in with GitHub. Jabarii-dev owns the GitHub App. Every user signs in as themselves.
2. Install Upgradence on selected personal public repositories. The app requests repository contents and pull request write permissions for publication. GitHub Actions is read-only and unrelated to the OAuth flow.
3. Select an installed repository. Supply a synthetic verification profile based on the [examples](../profiles). Set root to . for an application at the repository root. Do not include actual credentials or customer data.
4. Check compatibility. Verify the source revision and the proposed number of changes. Start the migration to build and test both versions in separate temporary Vercel sandboxes.
5. Review the old and new files, selected HTTP fields, database snapshots and comparison. Download the evidence before leaving. The hosted run is synchronous and the review is kept in the current tab.
6. On PASS only, type the repository name and explicitly authorize the draft within 20 minutes. If the base revision has changed, rerun. Upgradence creates a new branch and draft PR. If branch creation succeeds and PR creation fails, the branch remains for manual recovery. No automatic merge or deployment.

## Boundaries

The hosted path uses deterministic source rewrites. It does not call Gemini. Code access is constrained to repositories the signed-in personal account owns and has installed. Organizations and private projects are excluded. At most 500 installed repositories are scanned. Applications must fit the CLI compatibility profile plus the hosted limits of 60 small tracked UTF-8 files, 1.2 MB total, 800 lock entries and up to 20 deterministic cases. The native SQLite path expects better-sqlite3 12.11.1. Standard registry dependencies only. Dependency lifecycle scripts are disabled except for the supported native adapter. The worker disables external network access before staging source and running application scripts. No user GitHub token enters the VM.

Host logic validates the verdict and binds the review to the authenticated user, session, revision and exact file contents. The observer runs under a separate user within the same VM. These checks measure configured behavior and do not guarantee correctness or detect every malicious repository. One-minute cooldowns are per function instance. This is a bounded prototype without durable job recovery or global quota enforcement.

## Operations

Set UPG_CLIENT_ID, UPG_CLIENT_SECRET, UPG_APP_SLUG and UPG_SESSION_KEY as sensitive production environment variables for the Vercel project. Use a random 32-byte base64url session key. Configure the GitHub App callback at /api/github/callback and setup URL at /connect on the production origin declared in lib/github.mjs. No GitHub App private key, Actions write permission or webhooks are required. Sessions expire after at most one hour. Signing out clears the local session. Revoke grants through GitHub settings.

Use Node 22 and npm ci in this directory. Run node sync-worker.mjs after changing the shared CLI rules, compatibility or probe modules, then node --test test/github.test.mjs and npm run build. The auth tests use mocked GitHub writes. Use the production origin for OAuth. The hosted workspace needs Vercel Sandbox access through project OIDC.
