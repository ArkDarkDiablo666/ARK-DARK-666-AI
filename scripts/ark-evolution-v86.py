#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ARK Evolution: inspect a proposed data-only plan, explicitly approve, apply,
and test locally. Never executes commands from a proposal or deploys anything.
No .bak, backups, secret writes, new files or deletion of source.
"""
from __future__ import annotations
import argparse
import ast
import difflib
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parent.parent
MAX_PLAN = 2_000_000
ALLOWED = re.compile(r'^(?:index\.html|admin\.html|css/[\w.-]+\.css|js/(?:chat-[\w.-]+|ark-user-suite-v80|ark-user-tabs-v83|ark-admin-user-suite-v1)\.js|lib/gen/(?:chat|code|image|video|common|agent-v80|agent-v86)\.js)$',re.ASCII)
SECRET = re.compile(r'-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|sk_live_|xoxb-)[A-Za-z0-9_-]{12,}|\bAKIA[A-Z0-9]{16}\b|\bAIza[A-Za-z0-9_-]{30,}|\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+')
PROTECTED = re.compile(r'(^|/)(?:auth|admin-session)\.js$|oauth|csrf|session|account-lock',re.I)
MARKERS = ('index.html','functions/api/generate.js','ark66-worker/test-all74.mjs')

def sha(data): return hashlib.sha256(data).hexdigest()
def text_bytes(data): return data.decode('utf-8-sig').replace('\r\n','\n').encode('utf-8')
def root_check(root):
    root=Path(root).resolve()
    if not all((root/name).is_file() for name in MARKERS): raise ValueError('Không phải thư mục ARK AI.')
    return root

def path_for(root,name):
    if not isinstance(name,str) or len(name)>180 or not ALLOWED.fullmatch(name) or PROTECTED.search(name):
        raise ValueError('Đường dẫn ngoài phạm vi tự cải tiến: '+str(name)[:180])
    parts=PurePosixPath(name).parts
    if any(x in ('','.','..') or x.endswith('.') or re.match(r'^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)',x,re.I) for x in parts): raise ValueError('Đường dẫn không an toàn.')
    path=root.joinpath(*parts)
    for item in (path,*path.parents):
        if item==root: break
        if item.is_symlink() or (hasattr(item,'is_junction') and item.is_junction()): raise ValueError('Không ghi qua symlink/junction: '+name)
    path.resolve().relative_to(root)
    if not path.is_file() or path.stat().st_nlink!=1: raise ValueError('Chỉ cho phép file thường đang tồn tại, không hard link: '+name)
    return path

def plan_changes(root,raw):
    if len(raw)>MAX_PLAN: raise ValueError('Đề xuất quá lớn.')
    plan=json.loads(raw.decode('utf-8-sig'))
    if not isinstance(plan,dict) or plan.get('schema')!='ark-evolution-v86' or plan.get('verification')!='proposed_not_executed':raise ValueError('Schema đề xuất không hợp lệ.')
    files=plan.get('files');changes=[];seen=set()
    if not isinstance(files,list) or not 1<=len(files)<=4:raise ValueError('Mỗi lượt chỉ có 1–4 file được đề xuất.')
    for row in files:
        if not isinstance(row,dict):raise ValueError('Dữ liệu file không hợp lệ.')
        name=row.get('path');path=path_for(root,name)
        if name.casefold() in seen:raise ValueError('Đường dẫn trùng.')
        seen.add(name.casefold())
        content=row.get('content');old_hash=row.get('original_sha256');new_hash=row.get('patched_sha256')
        if not isinstance(content,str) or len(content)>300000 or '\x00' in content:raise ValueError('Nội dung file không hợp lệ.')
        if not all(isinstance(x,str) and re.fullmatch(r'[0-9a-f]{64}',x) for x in (old_hash,new_hash)) or old_hash==new_hash:raise ValueError('Hash không hợp lệ hoặc bản sửa không đổi.')
        old_raw=path.read_bytes();old=text_bytes(old_raw);new=text_bytes(content.encode('utf-8'))
        if SECRET.search(content) or SECRET.search(old.decode('utf-8')):raise ValueError('Phát hiện dạng secret; cần xử lý thủ công: '+name)
        if sha(new)!=new_hash:raise ValueError('Hash nội dung mới sai: '+name)
        status='applied' if sha(old)==new_hash else 'pending' if sha(old)==old_hash else 'conflict'
        if status=='conflict':raise ValueError('Source đã thay đổi, từ chối toàn bộ đề xuất: '+name)
        changes.append((path,name,old_raw,old,new,status))
    return changes

def safe_display(line):
    return ''.join(c if c in '\n\t' or (ord(c)>=32 and not 127<=ord(c)<=159) else f'\\u{ord(c):04x}' for c in line)

def inspect(root,raw):
    changes=plan_changes(root,raw)
    for path,name,old_raw,old,new,status in changes:
        if status=='applied':print('Đã áp dụng:',name);continue
        print(''.join(safe_display(line) for line in difflib.unified_diff(old.decode().splitlines(True),new.decode().splitlines(True),fromfile='a/'+name,tofile='b/'+name)),end='\n')
    print('SHA-256 PHÊ DUYỆT:',sha(raw))
    print('Đây là diff của đề xuất, không phải xác nhận test. Kiểm tra nội dung trước khi --apply.')
    return changes

def apply(root,raw,approved):
    if approved!=sha(raw):raise ValueError('Thiếu hoặc sai SHA-256 đã duyệt. Chạy --check trước.')
    changes=plan_changes(root,raw)
    # Stage all candidates, then verify source once more. No old source copy.
    staged=[]
    try:
        for path,name,old_raw,old,new,status in changes:
            if status=='applied':continue
            # Preserve Windows CRLF and optional UTF-8 BOM.
            actual=new
            if b'\r\n' in old_raw and old_raw.count(b'\r\n')==old_raw.count(b'\n'):actual=new.replace(b'\n',b'\r\n')
            if old_raw.startswith(b'\xef\xbb\xbf'):actual=b'\xef\xbb\xbf'+actual
            with tempfile.NamedTemporaryFile(mode='wb',dir=path.parent,prefix='.ark86-write-',delete=False) as f:
                temp=Path(f.name);staged.append((temp,path,name,old_raw));f.write(actual);f.flush();os.fsync(f.fileno())
            os.chmod(temp,stat.S_IMODE(path.stat().st_mode))
        for temp,path,name,old_raw in staged:
            if path_for(root,name)!=path or path.read_bytes()!=old_raw:raise ValueError('Source thay đổi sau kiểm tra: '+name)
        for temp,path,name,old_raw in staged:
            if path_for(root,name)!=path or path.read_bytes()!=old_raw:raise ValueError('Source thay đổi trong lúc ghi: '+name)
            os.replace(temp,path);print('Đã áp dụng:',name)
    finally:
        for temp,*_ in staged:
            if temp.exists():temp.unlink()
    print('Đã áp dụng',len(staged),'file. Không tạo backup; chưa chạy build/test hoặc deploy. Nếu lỗi ghi giữa chừng, sửa lỗi I/O rồi chạy lại cùng plan đã duyệt.')

def verify(root):
    node=shutil.which('node');worker=root/'ark66-worker'
    if not node:raise ValueError('Chưa có Node.js trong PATH.')
    if not (worker/'node_modules'/'wrangler').exists():raise ValueError('Chưa có dependency. Chạy npm --prefix ark66-worker install --ignore-scripts trước.')
    # Explicit local operation: run only existing fixed project commands, not
    # anything from the model plan. Use a development checkout without production secrets.
    env={k:v for k,v in os.environ.items() if not re.search(r'KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|COOKIE',k,re.I)}
    env.update(WRANGLER_SEND_METRICS='false',WRANGLER_HIDE_BANNER='true',NPM_CONFIG_UPDATE_NOTIFIER='false')
    subprocess.run([sys.executable,str(root/'scripts/test-evolution-v86.py')],cwd=root,env=env,check=True,timeout=60)
    for script in ('build-all74.mjs','test-all74.mjs'):
        print('Chạy:',script,flush=True)
        subprocess.run([node,str(worker/script)],cwd=root,env=env,check=True,timeout=900)
    print('BUILD + TEST PASS. Chưa deploy. Kết quả là kiểm thử local, không chứng minh provider production hoạt động.')

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,default=ROOT)
    mode=parser.add_mutually_exclusive_group(required=True);mode.add_argument('--check',type=Path);mode.add_argument('--apply',type=Path);mode.add_argument('--verify',action='store_true')
    parser.add_argument('--approve',default='',help='SHA-256 của đề xuất đã đọc và duyệt.')
    args=parser.parse_args(argv);root=root_check(args.root)
    if args.verify:verify(root);return 0
    plan=args.check or args.apply
    if plan.stat().st_size>MAX_PLAN:raise ValueError('Đề xuất quá lớn.')
    raw=plan.read_bytes()
    if args.check:inspect(root,raw)
    else:apply(root,raw,args.approve)
    return 0
if __name__=='__main__':
    if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf-8',errors='replace')
    try:sys.exit(main())
    except (ValueError,OSError,subprocess.SubprocessError) as e:print('LỖI:',e,file=sys.stderr);sys.exit(1)
