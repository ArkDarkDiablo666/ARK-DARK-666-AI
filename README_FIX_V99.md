# ARK AI V99 - Compiler UI & shared notifications

Cumulative installer from V98. Run `python FIX_ARK_FULL_V99.py` in the project root. `--check` is read-only; `--skip-install` applies source without building or claiming tests passed. No backup, secret overwrite, database migration, remote deployment, or new dependency.

- New-file language and editor language remain independent; one clearly labelled control group. Changing language retains the V98 explicit confirmation listing old source files. Other languages and shared files remain intact.
- Compiler create/switch operations use ARKUIV71 and the native shared Admin renderer, not a new toast system. Lock the affected toolbar while a confirmation or save is pending. Only report success after the storage transaction succeeds; cancellation uses the information toast. If storage fails, changes may remain in memory: inspect the project and save again. A failed write is never represented as a successful save.
- Retire V13's click/file-count success inference. Preserve its compatibility object. Remove the V20 global confirmation styling override. Do not change toast colors for unrelated Admin features. Correct the legacy creation-button label and duplicate-notification fallback.
- Main compiler toolbar controls have a 38px height and the mobile editor/explorer stack vertically. Theme tokens are reused. Browser-close confirmation remains a browser-native limitation.
- Preserve V97/V98 Agent/Skill policies, 11 User tabs, Admin-only Workspace, and the existing technical runner limits. No new VPS capabilities are claimed.

Tests: `scripts/test-compiler-v98.mjs` now includes V99 mutation/notification cases; `scripts/test-ui-v99.py` checks actual Chromium geometry and shared toast behavior. The existing V98 browser test still requires an accessible local test origin to verify IndexedDB. The full installer runs the previous regression suites. On a machine without Playwright/Chromium the relevant optional suites explicitly report SKIP. Actual production provider and runner remain separate smoke tests.

If upgrading from a successfully deployed V98, rebuild and deploy Pages using the existing deploy:pages command. No additional Cloud Worker deployment is required by this UI-only patch. If V97 Worker changes were not deployed, deploy them as described in README_FIX_V97.md.
