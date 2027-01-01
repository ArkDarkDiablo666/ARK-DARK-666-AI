#!/usr/bin/env bash
# ARK V101 server setup. Trusted repository only. Never runs AI-generated code.
set -Eeuo pipefail
umask 077
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
if [[ ! -f "$ROOT/services/ark-evolution/server.py" && -f "$ROOT/../services/ark-evolution/server.py" ]]; then ROOT="$(cd "$ROOT/.." && pwd)"; fi
REPO=/srv/ark-ai/source
WITH_DATA=0
CHECK=0
usage(){ cat <<'EOF'
Usage: sudo bash SETUP_ARK_SERVER.sh --root /path/to/trusted/ARK --repo /srv/ark-ai/source [--with-data]
       bash SETUP_ARK_SERVER.sh --check --root /path/to/trusted/ARK --repo /srv/ark-ai/source

Ubuntu/Debian with systemd. Run V101 installer in the trusted source first.
Creates a loopback-only, read-only Git audit service (port 8741), root-owned code,
non-root service user and token if absent. Optional --with-data builds existing
Docling/Polars service on loopback:8740; Docker Compose must already be installed.
Does not clone private repositories, install untrusted-code runners, open ports,
configure Tunnel/DNS, change Cloudflare secrets, or deploy ARK production.
EOF
}
while (($#)); do case "$1" in
 --root) [[ $# -ge 2 ]] || { usage; exit 2; }; ROOT="$2"; shift 2;;
 --repo) [[ $# -ge 2 ]] || { usage; exit 2; }; REPO="$2"; shift 2;;
 --with-data) WITH_DATA=1; shift;;
 --check) CHECK=1; shift;;
 -h|--help) usage; exit 0;;
 *) usage; exit 2;;
esac; done
[[ -d "$ROOT" && -f "$ROOT/services/ark-evolution/audit.py" && -f "$ROOT/services/ark-evolution/server.py" ]] || { echo 'Missing V101 source; apply FIX_ARK_FULL_V101.py to trusted checkout first.' >&2; exit 1; }
ROOT="$(cd "$ROOT" && pwd -P)"
[[ -d "$REPO" ]] || { echo 'Create a read-only, committed Git snapshot first (see ARK_SERVER_TODO.md).' >&2; exit 1; }
REPO="$(cd "$REPO" && pwd -P)"
[[ "$REPO" =~ ^/srv/[-a-zA-Z0-9_./]+$ ]] || { echo 'Use a safe repository directory below /srv (no spaces, home secrets, symlinks).' >&2; exit 1; }
if ((CHECK)); then
 for c in python3 git systemctl; do command -v "$c" >/dev/null && echo "$c: present" || echo "$c: missing"; done
 command -v node >/dev/null && node --version || echo 'Node unavailable: JS syntax checks will be skipped.'
 if ((WITH_DATA)); then docker compose version || true; fi
 echo 'CHECK ONLY; no changes. Snapshot must be readable by the dedicated service account.'; exit 0
fi
[[ $EUID -eq 0 ]] || { echo 'Use sudo; no automatic privilege escalation.' >&2; exit 1; }
[[ -d /run/systemd/system ]] || { echo 'Requires a systemd Linux host.' >&2; exit 1; }
[[ ! -e /etc/systemd/system/ark-runner.service ]] || { echo 'Refusing trusted services on dedicated runner.' >&2; exit 1; }
if ! command -v python3 >/dev/null || ! command -v git >/dev/null; then
 command -v apt-get >/dev/null || { echo 'Install Python 3 and Git using your OS package manager.' >&2; exit 1; }
 apt-get update; apt-get install -y --no-install-recommends python3 git ca-certificates
fi
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)' || { echo 'Python 3.10+ required.' >&2; exit 1; }
if ((WITH_DATA)); then docker compose version >/dev/null || { echo 'Install supported Docker Engine + Compose plugin first.' >&2; exit 1; }; fi
for d in /etc/ark-ai /opt/ark-ai /opt/ark-ai/evolution; do [[ ! -L "$d" ]] || { echo "Refusing symlink: $d" >&2; exit 1; }; done
install -d -o root -g root -m 0700 /etc/ark-ai
install -d -o root -g root -m 0755 /opt/ark-ai /opt/ark-ai/evolution
if ! id ark-evolution >/dev/null 2>&1; then useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin ark-evolution; fi
# Do not chmod/chown the source repository, or grant Docker access to the service account.
runuser -u ark-evolution -- git -c "safe.directory=$REPO" -C "$REPO" rev-parse --verify 'HEAD^{commit}' >/dev/null || { echo 'Read-only snapshot access denied or no commit. Configure permissions manually.' >&2; exit 1; }
for f in audit.py server.py; do
 [[ -f "$ROOT/services/ark-evolution/$f" && ! -L "$ROOT/services/ark-evolution/$f" && ! -L "/opt/ark-ai/evolution/$f" ]] || exit 1
 install -o root -g root -m 0644 "$ROOT/services/ark-evolution/$f" "/opt/ark-ai/evolution/$f"
done
# O_EXCL, mode 0600, preserve existing keys. Never print a secret.
python3 - "$REPO" <<'PY'
import os,secrets,sys
from pathlib import Path
p=Path('/etc/ark-ai/evolution.env');repo=sys.argv[1]
if p.is_symlink():raise SystemExit('Refusing symlink env file')
if p.exists():
    values=dict(line.rstrip('\n').split('=',1) for line in p.read_text().splitlines() if line and not line.startswith('#') and '=' in line)
    if len(values.get('ARK101_AUDIT_TOKEN',''))<32 or values.get('ARK101_AUDIT_REPO')!=repo or values.get('ARK101_AUDIT_PORT')!='8741':raise SystemExit('Existing config differs or is invalid; inspect manually; not overwritten.')
    print('Existing audit config retained.')
else:
    fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as f:f.write('ARK101_AUDIT_TOKEN='+secrets.token_urlsafe(48)+'\nARK101_AUDIT_REPO='+repo+'\nARK101_AUDIT_PORT=8741\n')
    print('Created audit secret in /etc/ark-ai/evolution.env (not printed).')
os.chmod(p,0o600)
PY
unit=/etc/systemd/system/ark-evolution-audit.service
[[ ! -L "$unit" ]] || { echo 'Refusing unit symlink.'; exit 1; }
tmp=$(mktemp /tmp/ark101-unit.XXXXXX);trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<'EOF'
[Unit]
Description=ARK V101 read-only Git snapshot audit
After=network.target
[Service]
Type=simple
User=ark-evolution
Group=ark-evolution
EnvironmentFile=/etc/ark-ai/evolution.env
Environment=PYTHONDONTWRITEBYTECODE=1
Environment=PATH=/usr/local/bin:/usr/bin:/bin
WorkingDirectory=/opt/ark-ai/evolution
ExecStart=/usr/bin/python3 /opt/ark-ai/evolution/server.py
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectSystem=strict
ProtectHome=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
LockPersonality=yes
CapabilityBoundingSet=
AmbientCapabilities=
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
IPAddressDeny=any
IPAddressAllow=localhost
UMask=0077
TasksMax=64
MemoryMax=512M
CPUQuota=100%
[Install]
WantedBy=multi-user.target
EOF
if [[ -e "$unit" ]] && ! cmp -s "$tmp" "$unit"; then echo 'Existing customized unit differs; review manually. No overwrite.' >&2; exit 1; fi
install -o root -g root -m 0644 "$tmp" "$unit"
systemctl daemon-reload
systemctl enable ark-evolution-audit.service
systemctl restart ark-evolution-audit.service
# Test actual authenticated local endpoint without exposing token in process arguments/logs.
python3 - <<'PY'
import json,time,urllib.request
from pathlib import Path
v=dict(line.split('=',1) for line in Path('/etc/ark-ai/evolution.env').read_text().splitlines() if '=' in line)
for _ in range(30):
    try:
        req=urllib.request.Request('http://127.0.0.1:8741/health',headers={'Authorization':'Bearer '+v['ARK101_AUDIT_TOKEN']})
        with urllib.request.urlopen(req,timeout=5) as r: data=json.load(r)
        if data.get('service')=='ark-audit-v101' and data.get('repoReady'):print('PASS: local Audit Service and read-only Git snapshot.');break
    except Exception:pass
    time.sleep(1)
else:raise SystemExit('Health failed. Check systemctl status and journalctl; not ready.')
PY
if ((WITH_DATA)); then
 src="$ROOT/services/ark-data";dst=/opt/ark-ai/data
 [[ ! -L "$dst" ]] || exit 1;install -d -o root -g root -m 0755 "$dst"
 for f in Dockerfile compose.yaml requirements.txt constraints-cpu.txt app.py worker.py; do
  [[ -f "$src/$f" && ! -L "$src/$f" && ! -L "$dst/$f" ]] || { echo 'Missing data service file.' >&2; exit 1; }
  if [[ -e "$dst/$f" ]] && ! cmp -s "$src/$f" "$dst/$f"; then echo "Existing data service file differs: $f; manual upgrade required." >&2; exit 1; fi
  install -m 0644 "$src/$f" "$dst/$f"
 done
 python3 - <<'PY'
import os,secrets
from pathlib import Path
p=Path('/etc/ark-ai/data.env')
if p.is_symlink():raise SystemExit('Refusing symlink env file')
if not p.exists():
    with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write('ARK74_DATA_SERVICE_TOKEN='+secrets.token_urlsafe(48)+'\n')
    print('Created data token; not printed.')
else:print('Existing data token retained.')
os.chmod(p,0o600)
PY
 compose=(env -u ARK74_DATA_SERVICE_TOKEN docker compose --project-name ark-data-v74 --env-file /etc/ark-ai/data.env -f "$dst/compose.yaml")
 "${compose[@]}" build
 "${compose[@]}" --profile setup run --rm models
 "${compose[@]}" up -d data
 python3 - <<'PY'
import json,time,urllib.request
from pathlib import Path
v=dict(line.split('=',1) for line in Path('/etc/ark-ai/data.env').read_text().splitlines() if '=' in line)
for _ in range(45):
    try:
        with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8740/health',headers={'Authorization':'Bearer '+v['ARK74_DATA_SERVICE_TOKEN']}),timeout=5) as r: data=json.load(r)
        if not (data.get('polars') and data.get('docling') and data.get('modelCachePresent')):raise RuntimeError('Packages/model cache not ready')
        print('Data health returned:',json.dumps({k:x for k,x in data.items() if k in ('polars','docling','ocr','modelCachePresent')},ensure_ascii=False));break
    except Exception:time.sleep(2)
else:raise SystemExit('Data health unavailable; inspect Docker logs. No production deploy.')
PY
fi
printf '%s\n' 'Local setup finished. Audit: http://127.0.0.1:8741 (authenticated).' 'Configure HTTPS Tunnel and Pages secrets manually using ARK_ENV_SETUP.md.' 'Piston, full-stack isolated runner, GitHub App, release automation and GPU are separate tasks; see ARK_SERVER_TODO.md.'
