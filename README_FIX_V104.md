# ARK AI V104 — unified operations and controlled evolution

One cumulative installer; V100–V103 modules remain. No new npm dependencies, no new User tab, no change to shared CSS or toast renderers. New Additive D1 schema: `0104_operations.sql`.

## Implemented and testable
- Machine CI receipt endpoint (Pages) validates repo, workflow ID/hash, exact required jobs/steps, freshness, dedicated bearer token, unlocked Admin owner. Only trusted `--ops ci-record` directly checks GitHub via V103 verifier before submission. This is not a cryptographically signed attestation or guarantee a lesson is true. Do not give that token to candidate CI or AI.
- Append-only receipt and Admin-reviewed lesson; V102 memory uses linked CI receipts first. Admin manual lessons are distinguished. Release events are operator attestations, rollback candidates are latest recorded healthy deployment not subsequently marked failed; not current provider health.
- V103 benchmark pins explicit configured model ID for new API runs, with no fallback on mismatch. Compare same dataset hash; provider build and external quality not proven. Older runs have unknown model.
- Two-hop graph RAG on existing project graph with at most one additional retrieval query; graph edges are unverified hints; owner-scoped citations refer to returned chunks. Existing V102 hybrid/vector index retained.
- Committed relative JS/TS dependency impact, static deployment SHA comparison, and operator-only exact-target Pages rollback. No arbitrary commands or automatic production action. Worker and DB rollback are separate.
- Source patch guard rejects governance, auth, UI, gateway, runner and control modules in automatic code generation/CI check. Retain independently protected policies and CI outside candidate write authority.

## Gate sequence
1. `python FIX_ARK_FULL_V104.py --check`, `--doctor`, `--self-test`, then normal install. Fixture is not full repository. Full install needs baseline files from the actual repo, dependency installation, Rust and browser builds.
2. Apply migrations 0101, 0102, 0103 if absent and 0104 in staging; deploy Worker and Pages separately using real configs. No remote migrations or deployment occur automatically.
3. Verify integration with real providers, 11 tabs and Admin session; verify runtime on dedicated VPS. Enable feature flags only after migrations, bindings and acceptance.
4. Complete CI in trusted workflow on exact candidate commit, review diff, independently scan security, validate staging and record evidence. CI template is not activated automatically. Production approval stays separate.
5. Validate release and previous version compatibility. Use operator CLI for Pages rollback only when appropriate; never retry ambiguous failure. No automatic production rollback or merge.

## Scope limits
No public full-stack live preview or automatic provider/model training. Existing backend modules of 11 tabs are inherited; all live media, document, provider and artifact flows require actual credentials and full repository. VPS setup is inherited and unverified on target host. No guarantee of 100% production UI or whole-system readiness from fixture tests. No GPU or external services were provisioned. See the embedded manual, environment and server docs.
