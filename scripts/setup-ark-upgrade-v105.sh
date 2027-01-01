#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"; CONFIG=""; MANIFEST=""; MONITOR=0; CHECK=0
while (($#));do case "$1" in --root) ROOT="$2";shift 2;; --env-file) CONFIG="$2";shift 2;; --manifest) MANIFEST="$2";shift 2;; --monitor) MONITOR=1;shift;; --check) CHECK=1;shift;; *) echo 'Usage: --setup-server --role upgrade --env-file /etc/ark-ai/upgrade.env [--manifest /etc/ark-ai/upgrade-job.json | --monitor] [--check]';exit 2;;esac;done
[[ "$CONFIG" =~ ^/etc/ark-ai/[-a-zA-Z0-9_.]+$ && -f "$CONFIG" && ! -L "$CONFIG" ]] || { echo 'Supply private root-owned env under /etc/ark-ai.';exit 1; }
if ((MONITOR));then [[ -z "$MANIFEST" ]] || exit 1;MODE="--monitor";else [[ "$MANIFEST" =~ ^/etc/ark-ai/[-a-zA-Z0-9_.]+$ && -f "$MANIFEST" && ! -L "$MANIFEST" ]] || { echo 'Supply manifest or --monitor.';exit 1; }; MODE="--manifest $MANIFEST";fi
command -v python3 >/dev/null;command -v git >/dev/null;command -v node >/dev/null;command -v systemctl >/dev/null
python3 - "$CONFIG" "$MANIFEST" "$MONITOR" <<'PY'
import os,re,sys,stat,json
from pathlib import Path
p=Path(sys.argv[1]);s=p.stat();assert s.st_uid==0 and not stat.S_IMODE(s.st_mode)&0o077,'Environment file must be root-owned 0600'
allowed={'ARK102_GITHUB_REPOSITORY','ARK102_GITHUB_BASE_BRANCH','ARK105_SOURCE_READ_TOKEN','ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE','ARK102_GITHUB_TOKEN','ARK103_CI_READ_TOKEN','ARK102_CODE_API_URL','ARK102_CODE_API_KEY','ARK102_CODE_MODEL','ARK102_REVIEW_MODEL','ARK105_SOURCE_CONSENT','ARK105_ALLOW_DRAFT','ARK105_AUTO_DRAFT','ARK105_MONITOR_ENABLED','ARK105_MONITOR_TASKS','ARK103_FEED_URL','ARK103_FEED_TOKEN','ARK103_CI_WORKFLOW_ID','ARK103_CI_WORKFLOW_PATH','ARK103_CI_WORKFLOW_SHA256','ARK103_CI_REQUIRED_JOBS','ARK103_CI_REQUIRED_STEPS','ARK105_STAGING_BRANCH','ARK105_STAGING_WORKFLOW_ID','ARK105_STAGING_WORKFLOW_PATH','ARK105_STAGING_WORKFLOW_SHA256','ARK105_STAGING_JOB','ARK105_STATUS_ORIGIN','ARK105_STATUS_TOKEN','ARK105_SEND_CI_RECEIPT','ARK104_RECEIPT_ORIGIN','ARK104_CI_RECEIPT_TOKEN'}
keys=set()
for line in p.read_text().splitlines():
 if not line.strip() or line.lstrip().startswith('#'):continue
 m=re.fullmatch(r'([A-Z][A-Z0-9_]+)=([^\r\n]*)',line)
 assert m and m[1] in allowed and m[1] not in keys,'Invalid or unauthorized environment key (release credentials forbidden)';keys.add(m[1])
required={'ARK102_GITHUB_REPOSITORY','ARK102_GITHUB_BASE_BRANCH','ARK102_CODE_API_URL','ARK102_CODE_API_KEY','ARK102_CODE_MODEL','ARK102_REVIEW_MODEL','ARK105_SOURCE_CONSENT','ARK103_CI_WORKFLOW_ID','ARK103_CI_WORKFLOW_PATH','ARK103_CI_WORKFLOW_SHA256','ARK103_CI_REQUIRED_JOBS','ARK103_CI_REQUIRED_STEPS','ARK105_STAGING_BRANCH','ARK105_STAGING_WORKFLOW_ID','ARK105_STAGING_WORKFLOW_PATH','ARK105_STAGING_WORKFLOW_SHA256','ARK105_STAGING_JOB'}
if sys.argv[3]=='1':required|={'ARK105_MONITOR_ENABLED','ARK105_MONITOR_TASKS','ARK103_FEED_URL','ARK103_FEED_TOKEN'}
assert required<=keys,'Missing keys: '+', '.join(sorted(required-keys))
if sys.argv[2]:
 m=Path(sys.argv[2]);s=m.stat();assert s.st_uid==0 and not stat.S_IMODE(s.st_mode)&0o022,'Manifest must be root-owned and not writable by service';assert m.stat().st_size<200000;assert json.loads(m.read_text()).get('schema')=='ark-upgrade-v105'
PY
if ((CHECK));then echo 'Prerequisites present; no changes. Verify access tokens, manifest and providers separately.';exit 0;fi
[[ $EUID -eq 0 && -d /run/systemd/system ]] || { echo 'Use sudo on trusted systemd Linux host.';exit 1; }
if [[ -e /etc/systemd/system/ark-runner.service ]] || systemctl is-active --quiet ark-runner.service;then echo 'Do not run trusted controller on untrusted runner VM.';exit 1;fi
if systemctl is-active --quiet ark-controller.timer;then echo 'Disable old V103 controller timer before installing V105 to avoid duplicate jobs.';exit 1;fi
for d in /opt/ark-ai /opt/ark-ai/upgrade /var/lib/ark-upgrade;do [[ ! -L "$d" ]] || exit 1;done
if ! id ark-upgrade >/dev/null 2>&1;then useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin ark-upgrade;fi
if [[ -n "$MANIFEST" ]];then runuser -u ark-upgrade -- test -r "$MANIFEST" || { echo 'Grant ark-upgrade read-only manifest access (root-owned 0640/group).';exit 1; };fi
install -d -m 0755 -o root -g root /opt/ark-ai/upgrade
install -d -m 0700 -o ark-upgrade -g ark-upgrade /var/lib/ark-upgrade
for f in ark-upgrade-v105.py ark-autonomy-code-v102.py ark-evolution-v86.py ark-platform-v103.py ark-operations-v104.py ark-controller-v103.py;do [[ -f "$ROOT/scripts/$f" && ! -L "/opt/ark-ai/upgrade/$f" ]] || exit 1;install -m 0644 -o root -g root "$ROOT/scripts/$f" "/opt/ark-ai/upgrade/$f";done
T=$(mktemp -d);trap 'rm -rf "$T"' EXIT
cat > "$T/ark-upgrade.service" <<UNIT
[Unit]
Description=ARK supervised upgrade workflow
After=network-online.target
[Service]
Type=oneshot
User=ark-upgrade
Group=ark-upgrade
EnvironmentFile=$CONFIG
Environment=PATH=/usr/local/bin:/usr/bin:/bin
Environment=PYTHONDONTWRITEBYTECODE=1
ExecStart=/usr/bin/python3 /opt/ark-ai/upgrade/ark-upgrade-v105.py --state /var/lib/ark-upgrade tick $MODE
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
ReadWritePaths=/var/lib/ark-upgrade
UMask=0077
TimeoutStartSec=840
MemoryMax=768M
TasksMax=64
UNIT
cat > "$T/ark-upgrade.timer" <<'UNIT'
[Unit]
Description=Advance ARK supervised upgrade every ten minutes
[Timer]
OnBootSec=2min
OnUnitInactiveSec=10min
RandomizedDelaySec=60
[Install]
WantedBy=timers.target
UNIT
for f in ark-upgrade.service ark-upgrade.timer;do [[ ! -L "/etc/systemd/system/$f" ]] || exit 1;if [[ -e "/etc/systemd/system/$f" ]] && ! cmp -s "$T/$f" "/etc/systemd/system/$f";then echo 'Existing unit differs; review manually.';exit 1;fi;done
for f in ark-upgrade.service ark-upgrade.timer;do install -m 0644 "$T/$f" "/etc/systemd/system/$f";done
systemctl daemon-reload
echo 'Units installed. Not enabled. Review consent, GitHub protection and CI. Then: sudo systemctl enable --now ark-upgrade.timer'
