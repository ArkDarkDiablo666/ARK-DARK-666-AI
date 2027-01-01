#!/usr/bin/env python3
"""Audit committed Git objects only. Never run code from the repository."""
from __future__ import annotations
import argparse
import ast
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import time

MAX_TREE = 4 * 1024 * 1024
MAX_FILES = 20000
MAX_BLOB = 1024 * 1024
MAX_SECONDS = 18
HEX = re.compile(r"^(?:[a-f0-9]{40}|[a-f0-9]{64})$")
SAFE = re.compile(r"^[-a-zA-Z0-9_./ ]+$")
BLOCK = {"node_modules", "vendor", "dist", "build", "coverage", "venv", "__pycache__", "credentials", "secrets", "secret", "assets", "fonts"}

class AuditError(Exception):
    pass


def eligible(path: str) -> bool:
    if not SAFE.fullmatch(path) or len(path) > 180:
        return False
    parts = path.split('/')
    if any(not p or p.startswith('.') or p.lower() in BLOCK for p in parts):
        return False
    return not re.search(r"(?:^|/)(?:id_rsa|id_ed25519|.*\.(?:pem|key|p12|pfx|bak))$", path, re.I)


def git(repo: Path, *args: str, timeout: float = 5) -> bytes:
    # Ignore inherited Git/credential settings; repository location and command are fixed by operator.
    exe = shutil.which('git')
    if not exe:
        raise AuditError('Git is not installed.')
    env = {k:v for k,v in os.environ.items() if k in ('PATH','SystemRoot','WINDIR','TEMP','TMP','LANG','LC_ALL')}
    env.update(GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull, GIT_TERMINAL_PROMPT='0', GIT_OPTIONAL_LOCKS='0', GIT_NO_REPLACE_OBJECTS='1', GIT_NO_LAZY_FETCH='1', GIT_PAGER='cat')
    # ls-tree/cat-file read objects only. Never checkout, apply, fetch, run hooks or build code.
    try:
        result = subprocess.run([exe, '--no-pager', '-c', f'safe.directory={repo}', '-C', str(repo), *args], env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise AuditError('Git read unavailable or timed out.') from exc
    if result.returncode:
        raise AuditError('Git snapshot is not readable.')
    return result.stdout


def commit_at(repo: Path) -> str:
    try:
        rev = git(repo, 'rev-parse', '--verify', 'HEAD^{commit}').decode('ascii').strip()
    except UnicodeError as exc:
        raise AuditError('Invalid commit.') from exc
    if not HEX.fullmatch(rev):
        raise AuditError('Invalid commit.')
    return rev


def audit(repo: Path, *, check_js: bool = True, limit: int = 500) -> dict:
    repo = repo.resolve(strict=True)
    if not repo.is_dir() or not 1 <= limit <= 500:
        raise AuditError('Invalid audit configuration.')
    start = time.monotonic()
    commit = commit_at(repo)
    tree = git(repo, 'ls-tree', '-rlz', commit, timeout=5)
    if len(tree)>MAX_TREE:
        raise AuditError('Git tree exceeds audit limit.')
    entries=[]
    for item in tree.split(b'\0'):
        if not item:
            continue
        header, sep, rawpath = item.partition(b'\t')
        if not sep:
            raise AuditError('Invalid Git tree.')
        mode, kind, object_id, size = header.split()
        if kind!=b'blob' or mode not in (b'100644',b'100755'):
            continue
        path=rawpath.decode('utf-8','replace')
        if not eligible(path):
            continue
        entries.append((path,object_id.decode('ascii'),int(size)))
        if len(entries)>MAX_FILES:
            raise AuditError('Too many tracked files for audit.')
    # Prioritize application entrypoints over auxiliary scripts; all skipped candidates are reported.
    entries.sort(key=lambda e:(0 if e[0].startswith(('functions/','lib/','js/','ark66-worker/')) else 1,e[0]))
    node=shutil.which('node') if check_js else None
    checked=failed=skipped=0
    failures=[]
    for path,oid,size in entries:
        ext=PurePosixPath(path).suffix.lower()
        kind='python' if ext=='.py' else 'js' if ext in ('.js','.mjs','.cjs') else None
        if kind is None:
            continue
        remaining=MAX_SECONDS-(time.monotonic()-start)
        if checked>=limit or size>MAX_BLOB or remaining<1 or (kind=='js' and not node) or not HEX.fullmatch(oid):
            skipped+=1
            continue
        try:
            blob=git(repo,'cat-file','blob',oid,timeout=min(3,remaining))
        except AuditError:
            skipped+=1
            continue
        if len(blob)!=size:
            skipped+=1
            continue
        bad=False
        try:
            if kind=='python':
                ast.parse(blob,filename='snapshot.py')
            else:
                # Node parser only: syntax check on stdin, no module resolution or evaluation.
                env={k:v for k,v in os.environ.items() if k in ('PATH','SystemRoot','WINDIR','TEMP','TMP','LANG','LC_ALL')}
                module=ext=='.mjs' or (ext=='.js' and re.search(rb'(?m)^\s*(?:import\s+(?!\()|export\s+)',blob))
                args=[node,'--check','--input-type='+('module' if module else 'commonjs')]
                p=subprocess.run(args,input=blob,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=min(3,max(.1,remaining)),env=env,check=False)
                bad=p.returncode!=0
        except (SyntaxError,ValueError):
            bad=True
        except (OSError, subprocess.TimeoutExpired, RecursionError, MemoryError):
            skipped+=1
            continue
        checked+=1
        if bad:
            failed+=1
            if len(failures)<30:
                failures.append({'path':path,'kind':kind})
    return {'schema':'ark-source-audit-v101','commit':commit,'files':len(entries),'bytes':sum(e[2] for e in entries),'syntaxChecked':checked,'syntaxFailed':failed,'syntaxSkipped':skipped,'failures':failures}


def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',type=Path,default=Path.cwd())
    p.add_argument('--output',type=Path,help='Write a new JSON report; refuses to overwrite any existing file.')
    p.add_argument('--no-js',action='store_true')
    p.add_argument('--limit',type=int,default=500)
    a=p.parse_args(argv)
    try:
        report=audit(a.root,check_js=not a.no_js,limit=a.limit)
        body=json.dumps(report,ensure_ascii=False,indent=2)+'\n'
        if a.output:
            with a.output.open('x',encoding='utf-8') as f:
                f.write(body)
            print('Audit JSON saved. Commit:',report['commit'])
        else:
            print(body,end='')
        return 2 if report['syntaxFailed'] else 0
    except (AuditError,OSError,ValueError) as e:
        print('Audit failed:',str(e),file=sys.stderr)
        return 1

if __name__=='__main__':
    sys.exit(main())
