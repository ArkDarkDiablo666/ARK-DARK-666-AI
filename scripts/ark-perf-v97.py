#!/usr/bin/env python3
"""Read-only performance inventory and opt-in external audit tools. No secrets, no automatic downloads."""
import argparse, hashlib, importlib, json, os, re, shutil, subprocess, sys, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def inventory(root=ROOT):
    result={}
    for page in ('index.html','admin.html','ark-workspace-v65.html'):
        s=(root/page).read_text(encoding='utf-8')
        paths=[]
        for uri in re.findall(r'<(?:script|link)\b[^>]*?(?:src|href)=["\']([^"\']+)["\']',s):
            if re.match(r'^(?:https?:|data:|//)',uri):continue
            name=uri.split('?',1)[0].split('#',1)[0].lstrip('/')
            p=root/name
            if p.suffix not in ('.js','.css') or not p.is_file() or p.is_symlink():continue
            paths.append(p)
        result[page]={'references':len(paths),'unique':len(set(paths)),'rawBytes':sum(p.stat().st_size for p in set(paths))}
    return {'scope':'Direct local assets only; not network transfer, parse time or production metrics','pages':result}

def parser_check(path):
    # Use only already-installed maintained grammar packages, never execute code from a repo.
    grammars={'.js':('javascript','language'),'.mjs':('javascript','language'),'.ts':('typescript','language_typescript'),'.tsx':('typescript','language_tsx'),'.py':('python','language'),'.rs':('rust','language'),'.go':('go','language'),'.java':('java','language'),'.c':('c','language'),'.cpp':('cpp','language'),'.cs':('c_sharp','language')}
    p=Path(path).resolve(strict=True);p.relative_to(ROOT.resolve())
    if p.suffix.lower() not in grammars or p.stat().st_size>2*1024*1024:raise ValueError('Unsupported file type or >2 MiB')
    lang,method=grammars[p.suffix.lower()]
    try:
        from tree_sitter import Language,Parser
        grammar=importlib.import_module('tree_sitter_'+lang)
    except ImportError as e:raise RuntimeError('Missing optional Tree-sitter grammar: '+str(e.name)) from None
    src=p.read_bytes();parser=Parser(Language(getattr(grammar,method)()));t=time.perf_counter();tree=parser.parse(src);elapsed=(time.perf_counter()-t)*1000
    return {'path':str(p.relative_to(ROOT)),'bytes':len(src),'sha256':hashlib.sha256(src).hexdigest(),'syntaxError':tree.root_node.has_error,'parseMs':round(elapsed,3),'engine':'Tree-sitter native binding (local, not Worker Rust/WASM)'}

def command(name,args,cwd=ROOT,env=None):
    exe=shutil.which(name)
    if not exe:raise RuntimeError('Missing optional CLI: '+name+'; install a reviewed version from its official repository.')
    # Do not invoke through a shell on POSIX or download packages via npx.
    return subprocess.run([exe,*args],cwd=cwd,env=env,check=False,timeout=600).returncode

def main():
    p=argparse.ArgumentParser(description=__doc__)
    g=p.add_mutually_exclusive_group();g.add_argument('--tree-sitter',metavar='SOURCE');g.add_argument('--osv',action='store_true');g.add_argument('--promptfoo',action='store_true')
    p.add_argument('--allow-network',action='store_true',help='Allow OSV dependency metadata queries (never auto-fix).')
    a=p.parse_args()
    try:
        if a.tree_sitter:
            r=parser_check(a.tree_sitter);print(json.dumps(r,ensure_ascii=False,indent=2));return 1 if r['syntaxError'] else 0
        if a.osv:
            if not a.allow_network:raise RuntimeError('OSV sends dependency metadata to the vulnerability service. Re-run with --allow-network if approved.')
            files=[ROOT/'ark66-worker/package-lock.json',ROOT/'compiler/browser-v9/package-lock.json'];files=[x for x in files if x.is_file() and not x.is_symlink()]
            if not files:raise RuntimeError('No known package lockfiles found.')
            # Relative paths avoid Windows drive-letter parsing in the lockfile argument.
            return command('osv-scanner',['scan','source',*[f'--lockfile={x.relative_to(ROOT).as_posix()}' for x in files]])
        if a.promptfoo:
            env={**os.environ,'PROMPTFOO_DISABLE_TELEMETRY':'1','PROMPTFOO_DISABLE_UPDATE':'1'}
            # Local synthetic fixture only; no provider credentials required.
            return command('promptfoo',['eval','-c','ark-promptfoo-v97.json','--no-cache','--no-write','--no-share'],ROOT/'scripts',env)
        print(json.dumps(inventory(),ensure_ascii=False,indent=2));return 0
    except (OSError,ValueError,RuntimeError,subprocess.TimeoutExpired) as e:
        print('ERROR:',str(e),file=sys.stderr);return 2
if __name__=='__main__':sys.exit(main())
