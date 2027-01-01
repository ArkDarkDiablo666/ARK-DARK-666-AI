#!/usr/bin/env python3
"""V86 local-plan tests in isolated temporary source; no credentials or deploy."""
import contextlib, hashlib, io, json, os, runpy, tempfile
from pathlib import Path
m=runpy.run_path(str(Path(__file__).with_name('ark-evolution-v86.py')))
sha=m['sha']; apply=m['apply']; plan_changes=m['plan_changes']

def fixture(root):
    for name in m['MARKERS']:
        p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b'// marker\n')
    a=root/'js/chat-alpha.js';a.parent.mkdir(exist_ok=True);a.write_bytes(b'\xef\xbb\xbfconst x = 1;\r\n')
    b=root/'js/chat-beta.js';b.write_bytes(b'const y = 3;\n')
    return a,b

def row(name,old,new):
    return {'path':name,'original_sha256':sha(old.encode()),'patched_sha256':sha(new.encode()),'content':new}

def pack(*files):
    return json.dumps({'schema':'ark-evolution-v86','verification':'proposed_not_executed','files':files}).encode()

def reject(fn):
    try: fn()
    except (ValueError,OSError): return
    raise AssertionError('Expected rejection')

with tempfile.TemporaryDirectory(prefix='ark86-local-test-') as tmp:
    root=Path(tmp);a,b=fixture(root);initial=a.read_bytes()
    ar=row('js/chat-alpha.js','const x = 1;\n','const x = 2;\n');br=row('js/chat-beta.js','const y = 3;\n','const y = 4;\n');raw=pack(ar,br)
    reject(lambda:apply(root,raw,'invalid'));assert a.read_bytes()==initial
    with contextlib.redirect_stdout(io.StringIO()) as log:m['inspect'](root,raw)
    assert sha(raw) in log.getvalue() and '+const x = 2;' in log.getvalue();assert a.read_bytes()==initial
    reject(lambda:apply(root,pack(ar,{**br,'original_sha256':'0'*64}),sha(pack(ar,{**br,'original_sha256':'0'*64}))))
    assert a.read_bytes()==initial and b.read_bytes()==b'const y = 3;\n'
    for name in ['../index.html','js/../index.html','js/chat-session.js','functions/api/generate.js','.dev.vars','js/chat-con.js','js/chat-con.js.','js/chat-missing.js']:
        reject(lambda:plan_changes(root,pack({**ar,'path':name})))
    reject(lambda:plan_changes(root,pack(ar,ar)))
    reject(lambda:plan_changes(root,pack({**ar,'patched_sha256':'0'*64})))
    reject(lambda:plan_changes(root,pack({**ar,'content':'ghp_'+'x'*20})))
    # On Windows symlink creation may require Developer Mode; exercise it when supported.
    symlink=root/'js/chat-link.js'
    try:symlink.symlink_to(a)
    except OSError:pass
    else:reject(lambda:plan_changes(root,pack({**ar,'path':'js/chat-link.js'})));symlink.unlink()
    hard=root/'js/chat-hard.js'
    try:os.link(a,hard)
    except OSError:pass
    else:reject(lambda:plan_changes(root,raw));hard.unlink()
    apply(root,raw,sha(raw));assert a.read_bytes()==b'\xef\xbb\xbfconst x = 2;\r\n';assert b.read_bytes()==b'const y = 4;\n'
    assert all(x[-1]=='applied' for x in plan_changes(root,raw));apply(root,raw,sha(raw))
    assert not list(root.rglob('*.bak')) and not list(root.rglob('.ark86-write-*'))
    b.write_bytes(b'const y = 5;\n');reject(lambda:plan_changes(root,raw));assert b.read_bytes()==b'const y = 5;\n'
print('PASS V86 local proposal: diff, exact approval, stale conflict, preflight, protected paths, duplicate/hash rejection, links, CRLF/BOM, idempotence, no backup.')
