#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"; REPO=""; CONFIG=""; CHECK=0
while (($#));do case "$1" in --root) ROOT="$2";shift 2;; --repo) REPO="$2";shift 2;; --env-file) CONFIG="$2";shift 2;; --check) CHECK=1;shift;; *) echo 'Usage: --setup-server --role controller --repo /srv/ark-ai/source --env-file /etc/ark-ai/controller.env [--check]';exit 2;;esac;done
[[ -d "$REPO" && -f "$CONFIG" && ! -L "$CONFIG" ]] || { echo 'Supply committed trusted source and protected env file.';exit 1; }
REPO="$(cd "$REPO" && pwd -P)";CONFIG="$(realpath "$CONFIG")"
[[ "$REPO" =~ ^/srv/[-a-zA-Z0-9_./]+$ && "$CONFIG" =~ ^/etc/ark-ai/[-a-zA-Z0-9_.]+$ ]] || { echo 'Use /srv source and /etc/ark-ai env.';exit 1; }
command -v python3 >/dev/null;command -v git >/dev/null;command -v node >/dev/null;command -v systemctl >/dev/null
# Never source the env file. Inspect only permissions and required key names.
python3 - "$CONFIG" <<'PY'
import os,re,stat,sys
from pathlib import Path
p=Path(sys.argv[1]);s=p.stat()
if s.st_uid!=0 or stat.S_IMODE(s.st_mode)&0o077:raise SystemExit('Controller env must be root-owned, mode 0600.')
keys={line.split('=',1)[0] for line in p.read_text().splitlines() if re.match(r'^[A-Z][A-Z0-9_]*=',line)}
required={'ARK103_ALLOW_AUTO_CYCLE','ARK103_SOURCE_CONSENT','ARK103_FEED_URL','ARK103_FEED_TOKEN','ARK102_CODE_API_URL','ARK102_CODE_API_KEY','ARK102_CODE_MODEL'}
if required-keys:raise SystemExit('Missing key names: '+', '.join(sorted(required-keys)))
PY
if ((CHECK));then echo 'Controller prerequisites present. No service started. Verify token, snapshot access and provider separately.';exit 0;fi
[[ $EUID -eq 0 && -d /run/systemd/system ]] || { echo 'Run with sudo on a systemd Linux trusted host.';exit 1; }
if [[ -e /etc/systemd/system/ark-runner.service ]] || systemctl is-active --quiet ark-runner.service;then echo 'Refusing controller on untrusted runner VM.';exit 1;fi
for d in /opt/ark-ai /opt/ark-ai/controller /var/lib/ark-controller;do [[ ! -L "$d" ]] || exit 1;done
if ! id ark-controller >/dev/null 2>&1;then useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin ark-controller;fi
runuser -u ark-controller -- git -c "safe.directory=$REPO" -C "$REPO" rev-parse --verify 'HEAD^{commit}' >/dev/null || { echo 'Give controller read-only snapshot access first.';exit 1; }
install -d -m 0755 -o root -g root /opt/ark-ai/controller
install -d -m 0700 -o ark-controller -g ark-controller /var/lib/ark-controller
for f in ark-controller-v103.py ark-autonomy-code-v102.py ark-evolution-v86.py;do [[ -f "$ROOT/scripts/$f" && ! -L "/opt/ark-ai/controller/$f" ]] || exit 1;install -m 0644 -o root -g root "$ROOT/scripts/$f" "/opt/ark-ai/controller/$f";done
for f in /etc/systemd/system/ark-controller.service /etc/systemd/system/ark-controller.timer;do [[ ! -L "$f" ]] || exit 1;done
T=$(mktemp -d);trap 'rm -rf "$T"' EXIT
cat > "$T/ark-controller.service" <<UNIT
[Unit]
Description=ARK supervised candidate controller
After=network-online.target
[Service]
Type=oneshot
User=ark-controller
Group=ark-controller
EnvironmentFile=$CONFIG
Environment=GIT_CONFIG_COUNT=1
Environment=GIT_CONFIG_KEY_0=safe.directory
Environment=GIT_CONFIG_VALUE_0=$REPO
Environment=PYTHONDONTWRITEBYTECODE=1
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/python3 /opt/ark-ai/controller/ark-controller-v103.py --root $REPO --state /var/lib/ark-controller --service
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
CapabilityBoundingSet=
ReadWritePaths=/var/lib/ark-controller
UMask=0077
TimeoutStartSec=600
MemoryMax=512M
TasksMax=64
UNIT
cat > "$T/ark-controller.timer" <<'UNIT'
[Unit]
Description=Daily ARK improvement candidate scan
[Timer]
OnCalendar=daily
Persistent=true
RandomizedDelaySec=600
[Install]
WantedBy=timers.target
UNIT
for f in ark-controller.service ark-controller.timer;do if [[ -e /etc/systemd/system/$f ]] && ! cmp -s "$T/$f" "/etc/systemd/system/$f";then echo 'Existing customized unit differs. Review manually.';exit 1;fi;done
for f in ark-controller.service ark-controller.timer;do install -m 0644 "$T/$f" "/etc/systemd/system/$f";done
systemctl daemon-reload
# Deliberately do not enable/start until the administrator reviews provider/source consent.
echo 'Installed controller units, timer NOT started. Review env and source consent, then systemctl enable --now ark-controller.timer.'
