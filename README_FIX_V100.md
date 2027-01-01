# ARK AI V100 - Compiler toolbar alignment

Cumulative from V99. Run `python FIX_ARK_FULL_V100.py` in the project root. `--check` is read-only. `--skip-install` only applies source. No backup, secret overwrite, new dependency, database migration, or automatic deployment.

The old creation group used flex-wrap internally, which allowed its File button to move beneath the language selector. Replace only that group's layout with a three-column grid. The outer toolbar can wrap the whole group; the label, selector and button stay aligned, with a fluid middle column. The compact layout uses the full available toolbar width. Preserve the existing IDs, language logic, UI theme, 38px controls, shared toast/dialog, and keyboard/disabled behavior. Refresh the CSS asset cache version in admin.html.

The expanded `scripts/test-ui-v99.py` measures same-row center alignment, ordered non-overlapping controls, containment and 38px heights, using actual Admin CSS and Notebook markup with representative dynamically populated language choices and toolbar buttons. 156 added layout states (13 viewport sizes, two parent widths, two themes, three language selections) plus the 10 original geometry states; shared dialog and error-toast checks remain. These are browser layout fixtures, not live deployment or IndexedDB integration. The existing V98 runtime/persistence suite and all other regression tests remain enabled in the installer.

If V99 and the V97 Worker changes were already deployed, only Pages needs rebuilding/deployment for this change. No new keys or bindings. See README_FIX_V97.md for any outstanding earlier Worker deployment.
