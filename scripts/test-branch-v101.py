from pathlib import Path
import hashlib, json, os, shutil, subprocess, sys, tempfile
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    t=Path(tmp);r=t/'base';r.mkdir()
    def git(*a):return subprocess.check_output(['git','-C',str(r),*a],stderr=subprocess.STDOUT).decode().strip()
    git('init');git('config','user.name','fixture');git('config','user.email','test@example.com');git('config','commit.gpgsign','false')
    for n in ['index.html','functions/api/generate.js','ark66-worker/test-all74.mjs','js/chat-stream.js']:
        p=r/n;p.parent.mkdir(parents=True,exist_ok=True);p.write_text('const n = 1;\n')
    git('add','.');git('commit','-m','fixture');base=git('rev-parse','HEAD')
    old='const n = 1;\n';new='const n = 2;\n';sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
    plan={'schema':'ark-evolution-v86','verification':'proposed_not_executed','files':[{'path':'js/chat-stream.js','content':new,'original_sha256':sha(old),'patched_sha256':sha(new)}]};f=t/'plan.json';f.write_text(json.dumps(plan));h=hashlib.sha256(f.read_bytes()).hexdigest();target=t/'candidate'
    cmd=[sys.executable,str(ROOT/'scripts/ark-evolution-branch-v101.py'),'--root',str(r),'--prepare',str(f),'--base',base,'--approve',h,'--worktree',str(target)]
    fail=cmd[:];fail[fail.index('--approve')+1]='bad';assert subprocess.run(fail,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode!=0 and not target.exists()
    subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL);assert (r/'js/chat-stream.js').read_text()==old;assert (target/'js/chat-stream.js').read_text()==new;assert git('rev-parse','HEAD')==base and git('status','--porcelain')==''
    assert subprocess.check_output(['git','-C',str(target),'branch','--show-current']).decode().startswith('ark/evolution/v101-')
print('PASS V101 approved patch in new Git worktree: wrong hash rejected, original branch and working tree unchanged, candidate not executed.')
