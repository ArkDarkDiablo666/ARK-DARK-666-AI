#!/bin/sh
# Install as /opt/ark-ci/test-project.sh in the operator-approved runner image.
# Executes candidate tests ONLY in the network-none runsc container.
set -eu
cd /work
found=0
for dir in . frontend backend; do
  [ -d "$dir" ] || continue
  if [ -f "$dir/package.json" ];then
    found=1
    (cd "$dir"; test -f package-lock.json; npm ci --offline --ignore-scripts --no-audit --no-fund; npm test; npm run build --if-present)
  fi
  if [ -d "$dir/tests" ] && [ -n "$(find "$dir/tests" -type f -name 'test_*.py' -print -quit)" ];then
    found=1
    (cd "$dir"; python3 -m unittest discover -s tests -p 'test_*.py')
  fi
done
[ "$found" = 1 ] || { echo 'No recognized tests; no PASS.'; exit 2; }
