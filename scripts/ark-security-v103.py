#!/usr/bin/env python3
"""Fail-closed security scan for a credential-free, trusted CI environment. No remediation or model tool calls."""
from __future__ import annotations
import argparse,json,os,re,shutil,subprocess,sys,time
from pathlib import Path

def gate(root,rules,which=shutil.which,execute=subprocess.run):
    if not rules.is_file() or rules.is_symlink() or rules.suffix not in ('.yml','.yaml'):raise ValueError('Set independently reviewed local Semgrep rules file.')
    # Must be operator-supplied outside candidate checkout: candidate cannot edit security rules.
    try:rules.resolve().relative_to(root.resolve())
    except ValueError:pass
    else:raise ValueError('Semgrep rules must be outside candidate checkout.')
    if not (root/'.git').exists():raise ValueError('Run from credential-free CI Git checkout.')
    configs=[('gitleaks',['git','--redact=100','--no-banner','--exit-code','1',str(root)]),('osv-scanner',['scan','source','--recursive',str(root)]),('semgrep',['scan','--config',str(rules.resolve()),'--metrics=off','--error',str(root)])]
    env={k:v for k,v in os.environ.items() if k.upper() in ('PATH','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LANG','LC_ALL','SSL_CERT_FILE','SSL_CERT_DIR','REQUESTS_CA_BUNDLE')};env.update(SEMGREP_SEND_METRICS='off',CI='true')
    report=[]
    for name,args in configs:
        exe=which(name);start=time.monotonic()
        if not exe:report.append({'tool':name,'status':'blocked_missing_tool'});continue
        try:
            r=execute([exe,*args],cwd=root,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,stdin=subprocess.DEVNULL,timeout=300,check=False)
            report.append({'tool':name,'status':'passed' if r.returncode==0 else 'blocked_nonzero','exitCode':r.returncode,'ms':round((time.monotonic()-start)*1000)})
        except (OSError,subprocess.TimeoutExpired):report.append({'tool':name,'status':'blocked_execution'})
    return {'passed':all(x['status']=='passed' for x in report),'scanners':report,'scope':'Scanner exit status only; vulnerability database coverage and rules must be independently reviewed. Output suppressed to avoid leaking source/credentials.'}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,required=True);p.add_argument('--rules',type=Path,required=True);a=p.parse_args()
    try:r=gate(a.root.resolve(),a.rules.resolve());print(json.dumps(r,indent=2));return 0 if r['passed'] else 2
    except (ValueError,OSError) as e:print('BLOCKED:',str(e),file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
