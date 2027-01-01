#!/usr/bin/env python3
"""Prepare a reviewed V86 patch in a new Git worktree, never on the base branch.
This is not an execution sandbox; no candidate code, test, push or deploy is run.
Use only a trusted development checkout and a new external worktree path.
"""
from __future__ import annotations
import argparse
import importlib.util
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import uuid
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('ark86_trusted',HERE/'ark-evolution-v86.py')
legacy=importlib.util.module_from_spec(spec);spec.loader.exec_module(legacy)

def git(root,*args,hooks=None):
    command=['git','-C',str(root)]
    if hooks is not None:command+=['-c','core.hooksPath='+str(hooks)]
    return subprocess.check_output(command+list(args),stderr=subprocess.STDOUT,timeout=90).decode('utf-8','replace').strip()

def prepare(root,plan,*,target=None,approve='',base=''):
    root=legacy.root_check(root)
    if git(root,'rev-parse','--show-toplevel').replace('\\','/').rstrip('/').casefold()!=root.as_posix().rstrip('/').casefold():raise ValueError('Root phải là thư mục chính của repository Git.')
    if git(root,'status','--porcelain','--untracked-files=no'):raise ValueError('Commit hoặc xử lý thay đổi tracked trước; không tự stash.')
    head=git(root,'rev-parse','--verify','HEAD^{commit}')
    if plan.stat().st_size>legacy.MAX_PLAN:raise ValueError('Plan vượt giới hạn V86.')
    raw=plan.read_bytes();changes=legacy.plan_changes(root,raw)
    if not any(x[-1]=='pending' for x in changes):raise ValueError('Plan không có thay đổi mới.')
    # Keep existing UI and toast immutable in this helper. UI edits require explicit manual review.
    if any(name in ('index.html','admin.html') or name.startswith('css/') or 'toast' in name.lower() or 'notify' in name.lower() or 'ui-' in name.lower() for _,name,*_ in changes):raise ValueError('V101 branch helper chỉ nhận patch logic; thay đổi UI/toast phải review thủ công.')
    if target is None:
        legacy.inspect(root,raw);print('BASE COMMIT:',head);return None
    if base!=head or approve!=legacy.sha(raw):raise ValueError('Sai base commit hoặc SHA-256 đã duyệt. Chạy --check lại.')
    target=target.absolute()
    if target.exists() or target.is_symlink() or not target.parent.is_dir():raise ValueError('Đích worktree phải chưa tồn tại và thư mục cha phải tồn tại.')
    target=target.parent.resolve()/target.name
    if root==target or root in target.parents or target in root.parents:raise ValueError('Worktree phải nằm ngoài checkout gốc.')
    branch='ark/evolution/v101-'+uuid.uuid4().hex[:12]
    # Disable repository hooks. Checkout filters/config from the trusted base still apply;
    # run only on a trusted development repository, not arbitrary remote content.
    with tempfile.TemporaryDirectory(prefix='ark101-empty-hooks-') as hooks:
        git(root,'worktree','add','-b',branch,str(target),head,hooks=hooks)
    try:
        legacy.apply(target,raw,approve)
        print('Candidate branch:',branch);print('Candidate worktree:',str(target));print('Source gốc và production chưa bị sửa; chưa commit, test, push hoặc deploy.')
    except Exception:
        print('Worktree được giữ để kiểm tra lỗi: '+str(target),file=sys.stderr);raise
    return target

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=HERE.parent);mode=p.add_mutually_exclusive_group(required=True);mode.add_argument('--check',type=Path);mode.add_argument('--prepare',type=Path);p.add_argument('--worktree',type=Path);p.add_argument('--approve',default='');p.add_argument('--base',default='');a=p.parse_args()
    if a.prepare and not a.worktree:p.error('--prepare requires --worktree')
    if a.check and a.worktree:p.error('--check does not create a worktree')
    try:prepare(a.root,a.check or a.prepare,target=a.worktree,approve=a.approve,base=a.base);return 0
    except (ValueError,OSError,subprocess.SubprocessError) as e:print('LỖI:',str(e),file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
