# ARK AI V86 — Memory, quality and supervised ARK Evolution

V86 is cumulative over V85. Keeps the existing user tabs, Admin-only Workspace, content accents and the shared toast/dialog design. No new mandatory key, paid provider, binding or migration. No production deploy, no .bak or backup directory.

## Conversation understanding

- Chat settings: optional project ID and explicit per-conversation constraints. Save with the existing system toast. Do not enter credentials. Latest user instruction takes precedence.
- Preserve the recent raw conversation alongside its summary. At default context settings preserve at least the last 8 messages from summary removal; a user-selected smaller history window still wins. Summarize only once 16 unsummarized messages accumulate, at most 24 per batch; 48k-character bound. Separate comparison-model histories. Stale, truncated, empty or cross-account summaries are not committed. Original local history remains available; remote snapshots still have the existing 400-message cap per side. This is not unlimited memory.
- Fix missing authenticated owner in Memory API. Search can use the explicit project scope and the most recent substantive request for a short follow-up. D1 FTS works without Vectorize; existing optional vector binding is reused. Old memory API required the existing D1 schema `db/0011_ark_memory_v13.sql` (and account lock/session schema); if not installed, apply the existing schema migration with the correct D1 config. Do not create a new database. No V86 schema change.
- ARK Agent gets common instruction updates and `ark86_verify_delivery` (text manifest checks only, not a binary validator or sandbox). Existing explicit Agent tool allowlists stay unchanged; enable the new tool in Admin if wanted. Existing model selection, quotas, tools and security checks remain.

## ARK Evolution in Admin

1. Open Admin > Phân tích & Cải tiến hệ thống. Read aggregate quality metrics from existing usage rows, last 7 days versus preceding 7 days. Counts are HTTP-level signals only, not proof of quality or root cause; no per-user prompt or email is returned.
2. Choose a development source folder with the existing Self-Review input, select files, and enter a specific problem/acceptance criteria. Review priority: Chat & Memory, Agent & model, UI, Files, or All (prioritizes known Test Lab failure paths where available). Do not upload keys or sensitive code; selected source excerpts will be sent to the configured AI gateway after confirmation.
3. Click Phân tích & đề xuất cải tiến, confirm. One batch: max 6 source excerpts for review and 4 patch API requests; provider fallback can issue extra actual model calls. Exact source evidence is required, existing patch guard used. Partial progress is kept in this page session; next batch reviews remaining excerpts. Export any desired plan before next run. Vòng mới resets progress. No automatic execution, no background job or scheduled self-learning.
4. Export `ARK_EVOLUTION_PLAN_V86.json` only if there are valid candidates. Browser does not write source. Inspect and apply in a development checkout, not production. Example from repo root:

```
python scripts/ark-evolution-v86.py --check ARK_EVOLUTION_PLAN_V86.json
python scripts/ark-evolution-v86.py --apply ARK_EVOLUTION_PLAN_V86.json --approve <SHA-256 from check>
python scripts/ark-evolution-v86.py --verify
```

The helper requires the exact plan hash, verifies original and new normalized file hashes, permits existing allowlisted paths only, rejects protected paths, unsafe links, common credential patterns, stale source and duplicate paths. It stages new content only, preserves CRLF/BOM, does not save old files or deploy. Hash checks are integrity checks, not proof of security or code correctness. Approval is manual. `--verify` runs fixed existing local build/test commands and the V86 Python suite, not commands from the plan. Use an isolated development machine/checkout without production secrets; this is NOT an execution sandbox. Review actual code before running it. There is no automatic rollback (no backups). If a partial I/O failure occurs, inspect and rerun the same approved plan after resolving the failure. Keep normal Git history for optional recovery.

## Installation

```
python FIX_ARK_FULL_V86.py
npm --prefix ark66-worker run deploy:pages -- --project-name=ark-dark-666-ai --branch=production
```

Deploy only after source, build and tests pass. Use the correct existing production branch. Changes are in Pages; no separate Cloud Worker deployment for V86. No new API key required. Existing memory and self-review services must be configured and reachable. The underlying provider model is not retrained; no arbitrary source modification, automatic permission escalation, unattended deploy, or guarantee of perfect self-improvement.

## Test scope

New V86 Node suite uses SQLite with real SQL/schema, token/session fixtures, and VM with mocked provider/DOM; Python test validates local plans in temporary directories. Existing regression suites remain in `ark66-worker/test-all74.mjs`. Full production browser, remote D1 and provider calls require your environment. The installer runs the full existing build/test path after dependency installation.
