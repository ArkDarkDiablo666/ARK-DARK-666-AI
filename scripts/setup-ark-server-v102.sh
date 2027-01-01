#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROLE=trusted; CHECK=0; ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"; PROFILES=""; DEDICATED=0; PASS=()
if [[ -d "$ROOT/../services" && ! -d "$ROOT/services" ]]; then ROOT="$(cd "$ROOT/.." && pwd)"; fi
usage(){ echo 'Usage: SETUP_ARK_SERVER.sh --role trusted --root /path/to/ARK --repo /srv/ark-ai/source [--with-data] [--check]'; echo '       SETUP_ARK_SERVER.sh --role runner --root /path/to/ARK --profiles /path/to/reviewed.json --dedicated-runner [--check]'; }
while (($#)); do case "$1" in
 --role) ROLE="$2";shift 2;; --root) ROOT="$2";shift 2;; --profiles) PROFILES="$2";shift 2;; --dedicated-runner) DEDICATED=1;shift;; --check) CHECK=1;shift;; --repo) PASS+=(--repo "$2");shift 2;; --with-data) PASS+=(--with-data);shift;; -h|--help) usage;exit 0;; *) usage;exit 2;; esac; done
ROOT="$(cd "$ROOT" && pwd -P)"
if [[ "$ROLE" == trusted ]]; then
 [[ -f "$ROOT/scripts/setup-ark-server-v101.sh" ]] || { echo 'Apply V102 installer first.';exit 1; }
 ((CHECK)) && PASS+=(--check)
 exec bash "$ROOT/scripts/setup-ark-server-v101.sh" --root "$ROOT" "${PASS[@]}"
fi
[[ "$ROLE" == runner && $DEDICATED == 1 && -f "$ROOT/services/ark-runner/runner.py" && -f "$PROFILES" ]] || { usage;echo 'Runner must use a dedicated VM; configure approved runtime profiles first.';exit 1; }
[[ ! -L "$PROFILES" && ! -L "$ROOT/services/ark-runner/runner.py" ]] || { echo 'Symlink refused.';exit 1; }
command -v python3 >/dev/null;command -v docker >/dev/null
ARK102_RUNNER_PROFILES="$PROFILES" python3 "$ROOT/services/ark-runner/runner.py" --check
if ((CHECK)); then echo 'Check only. Host isolation and runtime smoke must be verified separately.';exit 0;fi
[[ $EUID -eq 0 && -d /run/systemd/system ]] || { echo 'Requires sudo on a systemd dedicated Linux VM.';exit 1; }
# The trusted runner gateway controls Docker; never place this service on a credential-bearing host.
if [[ -e /etc/systemd/system/ark-evolution-audit.service || -e /etc/systemd/system/ark-controller.service ]] || systemctl is-active --quiet ark-evolution-audit.service; then echo 'Refuse runner on trusted Audit host.';exit 1;fi
getent group docker >/dev/null || { echo 'Configure Docker group and runsc runtime first.';exit 1; }
for d in /etc/ark-ai /opt/ark-ai /opt/ark-ai/runner /var/lib/ark-runner; do [[ ! -L "$d" ]] || exit 1;done
install -d -o root -g root -m 0700 /etc/ark-ai
install -d -o root -g root -m 0755 /opt/ark-ai /opt/ark-ai/runner
if ! id ark-runner >/dev/null 2>&1; then useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin ark-runner;fi
install -d -o ark-runner -g ark-runner -m 0700 /var/lib/ark-runner
for f in /opt/ark-ai/runner/runner.py /etc/ark-ai/runner-profiles.json /etc/ark-ai/runner.env /etc/systemd/system/ark-runner.service;do [[ ! -L "$f" ]] || exit 1;done
install -o root -g root -m 0644 "$ROOT/services/ark-runner/runner.py" /opt/ark-ai/runner/runner.py
if [[ -e /etc/ark-ai/runner-profiles.json ]];then cmp -s "$PROFILES" /etc/ark-ai/runner-profiles.json || { echo 'Existing profiles differ; review and update manually.';exit 1; };else install -o root -g root -m 0600 "$PROFILES" /etc/ark-ai/runner-profiles.json;fi
python3 - <<'PY'
from pathlib import Path
import os,secrets
p=Path('/etc/ark-ai/runner.env')
if not p.exists():
    fd=os.open(p,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    with os.fdopen(fd,'w') as f:f.write('ARK102_RUNNER_TOKEN='+secrets.token_urlsafe(48)+'\n')
else:
    if not any(line.startswith('ARK102_RUNNER_TOKEN=') and len(line.partition('=')[2].strip())>=32 for line in p.read_text().splitlines()):raise SystemExit('Existing token invalid; not overwritten')
os.chmod(p,0o600)
PY
# systemd passes token through EnvironmentFile. Profiles are readable only to service group.
chown root:ark-runner /etc/ark-ai/runner-profiles.json;chmod 0640 /etc/ark-ai/runner-profiles.json
install -o root -g ark-runner -m 0640 /etc/ark-ai/runner-profiles.json /opt/ark-ai/runner/profiles.json
cat > /etc/systemd/system/ark-runner.service <<'UNIT'
[Unit]
Description=ARK V102 isolated runner gateway (dedicated VM only)
After=docker.service
Requires=docker.service
[Service]
User=ark-runner
Group=ark-runner
SupplementaryGroups=docker
EnvironmentFile=/etc/ark-ai/runner.env
Environment=ARK102_RUNNER_PROFILES=/opt/ark-ai/runner/profiles.json
Environment=ARK102_RUNNER_STATE=/var/lib/ark-runner
Environment=ARK102_RUNNER_PORT=8742
Environment=PYTHONDONTWRITEBYTECODE=1
WorkingDirectory=/opt/ark-ai/runner
ExecStart=/usr/bin/python3 /opt/ark-ai/runner/runner.py
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/ark-runner
UMask=0077
TasksMax=64
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload;systemctl enable --now ark-runner.service;systemctl restart ark-runner.service;systemctl is-active --quiet ark-runner.service
printf '%s\n' 'Runner gateway started on 127.0.0.1:8742. Token retained in /etc/ark-ai/runner.env; not printed. Verify runsc isolation and each runtime smoke before exposing authenticated HTTPS.'
