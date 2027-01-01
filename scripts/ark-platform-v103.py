#!/usr/bin/env python3
"""Trusted maintenance control plane. No execution of candidate code on credential-bearing hosts."""
from __future__ import annotations
import argparse, hashlib, importlib.util, json, os, re, shutil, sqlite3, subprocess, sys, time, urllib.parse
from pathlib import Path, PurePosixPath
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('code102',HERE/'ark-autonomy-code-v102.py'); code=importlib.util.module_from_spec(spec);spec.loader.exec_module(code)
HEX=re.compile(r'^[a-f0-9]{40}$'); SHA=re.compile(r'^[a-f0-9]{64}$')
SOURCE_EXT={'.js','.mjs','.cjs','.ts','.tsx','.py','.rs','.go','.java','.cpp','.c','.h','.css','.html','.sql','.md'}
SOURCE_DIRS={'lib','js','functions','ark66-worker','ark65-worker','services','migrations','rust','docs','css'}
DENY=re.compile(r'(?:^|/)(?:node_modules|vendor|dist|build|__pycache__|tests?|\.git|\.wrangler)(?:/|$)|(?:^|/)[^/]*(?:secret|credential|password|private[_-]?key|\.env|\.dev\.vars)[^/]*(?:/|$)',re.I)
def emit(d): print(json.dumps(d,ensure_ascii=False,indent=2))
def require(b,m):
    if not b:raise ValueError(m)
def tree_entries(root,commit):
    raw=code.git(root,'ls-tree','-r','-z','-l',commit);require(len(raw)<8_000_000,'Repository tree exceeds index limit')
    for row in raw.split(b'\0'):
        if not row:continue
        meta,name=row.split(b'\t',1);mode,kind,oid,size=meta.decode('ascii').split();name=name.decode('utf-8','strict')
        if kind!='blob' or mode not in ('100644','100755') or not re.fullmatch(r'[a-f0-9]{40,64}',oid):continue
        yield name,oid,int(size)
def source_ok(name,size):
    p=PurePosixPath(name)
    return (len(p.parts)>=2 and p.parts[0] in SOURCE_DIRS or name in ('index.html','admin.html','README.md')) and p.suffix.lower() in SOURCE_EXT and 0<size<=512000 and len(name)<=240 and not any(x.startswith('.') or x in ('..','') for x in p.parts) and not DENY.search(name)
def build_index(root,destination):
    require(not destination.exists() and not destination.is_symlink(),'Index destination already exists; use a new filename')
    require(destination.parent.is_dir(),'Index parent directory does not exist')
    commit=code.head(root);files=0;chunks=0;skipped=0;total=0;truncated=False
    # Exclusive creation: never overwrite an existing database.
    fd=os.open(destination,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
    try:
        with sqlite3.connect(destination) as db:
            db.executescript('CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);CREATE VIRTUAL TABLE snippets USING fts5(path UNINDEXED,line UNINDEXED,body,tokenize="unicode61");')
            for name,oid,size in tree_entries(root,commit):
                if not source_ok(name,size):continue
                if files>=1200 or total+size>12_000_000:truncated=True;break
                data=code.git(root,'cat-file','blob',oid)
                try:text=data.decode('utf-8-sig')
                except UnicodeError:skipped+=1;continue
                if len(data)!=size or '\0' in text or code.legacy.SECRET.search(text):skipped+=1;continue
                files+=1;total+=size
                lines=text.splitlines()
                for i in range(0,len(lines),45):
                    body='\n'.join(lines[i:i+45]);
                    if len(body)>12000:body=body[:12000];truncated=True
                    if body.strip():db.execute('INSERT INTO snippets VALUES(?,?,?)',(name,i+1,body));chunks+=1
            result={'commit':commit,'files':files,'chunks':chunks,'bytes':total,'suspected_or_binary_skips':skipped,'partial':truncated,'scope':'committed allowlisted source only; heuristic secret filtering is not a security scan'}
            db.executemany('INSERT INTO meta VALUES(?,?)',[(k,json.dumps(v)) for k,v in result.items()]);db.commit()
    except BaseException:
        destination.unlink(missing_ok=True);raise
    emit(result);return result

def search_index(index,query,limit=10):
    require(index.is_file() and not index.is_symlink(),'Index not found or unsafe path')
    terms=re.findall(r'[^\W_]+',query,flags=re.UNICODE)[:10];require(terms and 1<=limit<=20,'Use 1–10 search terms; result limit 1–20')
    expr=' OR '.join('"'+x+'"' for x in terms if len(x)<=80);require(bool(expr),'No valid search terms')
    with sqlite3.connect(index.resolve().as_uri()+'?mode=ro&immutable=1',uri=True) as db:
        db.execute('PRAGMA query_only=ON');meta={k:json.loads(v) for k,v in db.execute('SELECT key,value FROM meta')};
        rows=db.execute('SELECT path,line,snippet(snippets,2,\'\',\'\',\' … \',36),bm25(snippets) FROM snippets WHERE snippets MATCH ? ORDER BY bm25(snippets) LIMIT ?',(expr,limit)).fetchall()
    return {'commit':meta['commit'],'partial':meta['partial'],'hits':[{'path':p,'line':l,'excerpt':s,'rank':score} for p,l,s,score in rows],'note':'Local lexical index; not semantic or runtime proof. Do not send excerpts outside without explicit consent.'}

def env_list(name):return [x.strip() for x in os.environ.get(name,'').split(',') if x.strip()]
def release_check(root,number,expected,fetch=None,token_factory=None):
    """Observe exact candidate CI; no merge, deployment, write token or candidate execution."""
    repo=os.environ.get('ARK102_GITHUB_REPOSITORY','');branch=os.environ.get('ARK102_GITHUB_BASE_BRANCH','');wf=os.environ.get('ARK103_CI_WORKFLOW_ID','');wf_path=os.environ.get('ARK103_CI_WORKFLOW_PATH','');wf_hash=os.environ.get('ARK103_CI_WORKFLOW_SHA256','');jobs=env_list('ARK103_CI_REQUIRED_JOBS');steps=env_list('ARK103_CI_REQUIRED_STEPS')
    require(re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',repo) and branch and re.fullmatch(r'\d+',wf) and re.fullmatch(r'\.github/workflows/[A-Za-z0-9_.-]+\.ya?ml',wf_path) and SHA.fullmatch(wf_hash) and jobs and steps,'Set repository/base, trusted workflow ID/path/hash, required jobs and steps')
    require(HEX.fullmatch(expected) and 1<=number<=100000000,'Invalid PR or exact head SHA')
    api=fetch or code.github;token=(token_factory or (lambda name:code.github_token(name,permissions={'contents':'read','pull_requests':'read','actions':'read'},direct_env='ARK103_CI_READ_TOKEN')))(repo)
    def get(path):return api(repo,token,path)
    pr=get('/pulls/'+str(number));base_sha=pr['base']['sha'];require(HEX.fullmatch(base_sha) and pr['head']['sha']==expected and pr['base']['ref']==branch and pr['head']['repo']['full_name'].lower()==repo.lower() and pr['base']['repo']['full_name'].lower()==repo.lower() and pr['state']=='open','PR head/base/repository mismatch')
    count=pr.get('changed_files');require(type(count) is int and 1<=count<=4,'Only bounded Evolution candidate diffs supported')
    files=get('/pulls/'+str(number)+'/files?per_page=100');require(isinstance(files,list) and len(files)==count,'Incomplete candidate file list')
    for f in files:
        name=f['filename'];require(f['status']=='modified' and not f.get('previous_filename'),'Candidate adds/deletes/renames files')
        code.legacy.path_for(root,name);require(name not in ('index.html','admin.html') and not name.startswith('css/') and not re.search(r'toast|notify|ui-|policy|auth|session|gateway|client|operations-v104|evolution|autonomy|platform-v103|model-health|runner-bridge|skill-lifecycle|ci-receipt',name,re.I),'Protected path in candidate')
    # The reviewed CI definition must be identical on base and candidate, independently pinned by operator.
    for commit in (base_sha,expected):
        entry=get('/contents/'+urllib.parse.quote(wf_path,safe='/')+'?ref='+commit)
        import base64
        require(entry.get('type')=='file' and entry.get('encoding')=='base64','CI file not available')
        require(hashlib.sha256(base64.b64decode(entry['content'])).hexdigest()==wf_hash,'Trusted CI definition hash mismatch')
    query=urllib.parse.urlencode({'head_sha':expected,'event':'pull_request','per_page':50})
    runs=get('/actions/workflows/'+wf+'/runs?'+query).get('workflow_runs',[])
    matches=[r for r in runs if r.get('head_sha')==expected and str(r.get('workflow_id'))==wf and r.get('event')=='pull_request' and r.get('path','').split('@')[0]==wf_path and any(x.get('number')==number for x in r.get('pull_requests',[]))]
    require(bool(matches),'No exact PR workflow run found (merge-ref or missing association is blocked)')
    newest=max(matches,key=lambda r:(int(r.get('run_number',0)),int(r.get('run_attempt',0))))
    require(newest.get('status')=='completed' and newest.get('conclusion')=='success','Latest exact workflow run not successful')
    rid=newest.get('id');attempt=newest.get('run_attempt');require(type(rid) is int and type(attempt) is int,'Invalid CI run identity')
    j=get(f'/actions/runs/{rid}/attempts/{attempt}/jobs?per_page=100');rows=j.get('jobs',[]);require(j.get('total_count')==len(rows) and len(rows)<=100,'CI job list incomplete')
    for name in jobs:
        found=[x for x in rows if x.get('name')==name];require(len(found)==1,'Required CI job missing/ambiguous: '+name);job=found[0];require(job.get('status')=='completed' and job.get('conclusion')=='success' and job.get('head_sha')==expected,'Required CI job did not succeed on exact head: '+name)
        for step in steps:
            s=[v for v in job.get('steps',[]) if v.get('name')==step];require(len(s)==1 and s[0].get('status')=='completed' and s[0].get('conclusion')=='success','Required CI step missing, skipped or failed: '+step)
    return {'schema':'ark-ci-evidence-v103','repository':repo,'pull_request':number,'head':expected,'base':base_sha,'workflow_id':int(wf),'workflow_sha256':wf_hash,'run_id':rid,'attempt':attempt,'jobs':jobs,'steps':steps,'observed_at':int(time.time()),'passed':True,'scope':'Observed GitHub CI metadata and immutable workflow definition. Not a signed attestation, release approval, production health or deploy.'}

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=HERE.parent);s=p.add_subparsers(dest='action',required=True)
    q=s.add_parser('index');q.add_argument('--output',type=Path,required=True)
    q=s.add_parser('search');q.add_argument('--index',type=Path,required=True);q.add_argument('--query',required=True);q.add_argument('--limit',type=int,default=10)
    q=s.add_parser('release-check');q.add_argument('--number',type=int,required=True);q.add_argument('--sha',required=True);q.add_argument('--output',type=Path)
    a=p.parse_args(argv)
    try:
        if a.action=='search':emit(search_index(a.index,a.query,a.limit));return 0
        root=code.legacy.root_check(a.root)
        if a.action=='index':build_index(root,a.output);return 0
        evidence=release_check(root,a.number,a.sha)
        if a.output:
            with a.output.open('x',encoding='utf-8') as f:json.dump(evidence,f,ensure_ascii=False,indent=2)
        emit(evidence);return 0
    except (ValueError,KeyError,TypeError,AttributeError,OSError,sqlite3.Error,subprocess.SubprocessError) as e:
        print('BLOCKED:',str(e) if isinstance(e,ValueError) else type(e).__name__,file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
