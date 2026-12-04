#!/usr/bin/env python3
"""ARK V65 optional local tools. No HTTP listener or remote shell. Run only by local user."""
import argparse, asyncio, importlib.util, json, os, re, shutil, subprocess, sys, tempfile, uuid
from pathlib import Path
from urllib.parse import urlsplit

LANG={
 'python':('python:3.12-slim',['python','/src/{file}']),
 'node':('node:22-slim',['node','/src/{file}']),
 'rust':('rust:1-slim',['sh','-c','rustc "/src/$1" -o /tmp/ark_run && /tmp/ark_run','ark','{file}']),
 'cpp':('gcc:14',['sh','-c','g++ "/src/$1" -o /tmp/ark_run && /tmp/ark_run','ark','{file}']),
 'java':('eclipse-temurin:21-jdk',['java','/src/{file}'])}

def selected_file(root,rel):
    p=Path(rel)
    if p.is_absolute() or not p.parts or any(x in ('..','.') or x.startswith('.') for x in p.parts): raise ValueError('Chỉ chọn file tương đối, không có thư mục ẩn hoặc traversal.')
    if any(not re.fullmatch(r'[\w .-]+',x) for x in p.parts):raise ValueError('Tên file không hợp lệ.')
    if re.search(r'(^|[._-])(secret|credentials?|password|token|private[_-]?key)([._-]|$)',p.name,re.I) or p.suffix.lower() in {'.pem','.key','.p12','.pfx','.env'}:raise ValueError('Không đưa file xác thực vào môi trường thực thi.')
    dest=root/p
    cur=root
    for x in p.parts:
        cur=cur/x
        if cur.is_symlink():raise ValueError('Không cho phép symlink.')
    if not dest.is_file() or not dest.resolve().is_relative_to(root):raise ValueError('File không tồn tại hoặc nằm ngoài project.')
    if dest.stat().st_size>2_000_000:raise ValueError('Mỗi file tối đa 2 MB.')
    return p,dest

def docker_run(a):
    if not a.approve:raise ValueError('Cần --approve sau khi đã xem mã nguồn.')
    if not shutil.which('docker'):raise RuntimeError('Chưa cài Docker.')
    root=Path(a.project).resolve(); image,args=LANG[a.language]; name='ark65-'+uuid.uuid4().hex[:16]
    if len(a.include)>49:raise ValueError('Tối đa 50 file được chọn.')
    if not 1<=a.timeout<=120:raise ValueError('Timeout 1–120 giây.')
    with tempfile.TemporaryDirectory(prefix='ark65-') as t:
        stage=Path(t);p,_=selected_file(root,a.file)
        for r in dict.fromkeys([a.file,*a.include]):
            rel,src=selected_file(root,r);dst=stage/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
        # No project root mount, no host credentials, no network, no privileged mode.
        cmd=['docker','run','--rm','--name',name,'--pull','never','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','64','--memory','512m','--cpus','1','--user','65534:65534','--tmpfs','/tmp:rw,nosuid,nodev,size=128m','--mount',f'type=bind,source={stage},target=/src,readonly','-w','/src',image,*[x.replace('{file}',p.as_posix()) for x in args]]
        # Keep output off memory, limit displayed text. A timeout also removes the named container.
        with tempfile.TemporaryFile() as output:
            try:r=subprocess.run(cmd,stdout=output,stderr=subprocess.STDOUT,timeout=a.timeout,check=False);code=r.returncode
            except subprocess.TimeoutExpired:code=124
            finally:subprocess.run(['docker','rm','-f',name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15,check=False)
            output.seek(0);raw=output.read(200001);print(raw[:200000].decode('utf-8','replace'));print('[EXIT]',code)
            if len(raw)>200000:print('[OUTPUT TRUNCATED]')
        return code

def public_url(v):
    u=urlsplit(v)
    if u.scheme not in ('https','http') or not u.hostname or u.username or u.password:raise ValueError('Chỉ dùng URL HTTP(S) rõ ràng, không kèm thông tin xác thực.')
    return v

def browse(a):
    if not a.approve:raise ValueError('Cần --approve sau khi kiểm tra website.')
    from playwright.sync_api import sync_playwright
    url=public_url(a.url);out=Path(a.output);out.mkdir(parents=True,exist_ok=True)
    # New isolated browser context, no saved login or local profile. Explicit local navigation only.
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True);ctx=browser.new_context(accept_downloads=False);page=ctx.new_page()
        try:
            page.goto(url,wait_until='domcontentloaded',timeout=25000)
            if not page.url.startswith(('http://','https://')):raise ValueError('Trang chuyển sang scheme không được phép.')
            page.screenshot(path=str(out/'screenshot.png'),full_page=False,timeout=10000)
            (out/'page.txt').write_text(page.locator('body').inner_text(timeout=10000)[:180000],encoding='utf-8')
            print(json.dumps({'url':page.url,'title':page.title(),'files':['screenshot.png','page.txt']},ensure_ascii=False))
        finally:ctx.close();browser.close()
    return 0

async def mcp_client(a):
    from mcp import Client # official MCP Python SDK v2, optional dependency
    url=public_url(a.url)
    if a.cmd=='mcp-call' and not a.approve:raise ValueError('Cần --approve để gọi tool; tool có thể thay đổi dữ liệu bên ngoài.')
    async with Client(url) as c:
        if a.cmd=='mcp-list':
            cursor=None;rows=[]
            for _ in range(10):
                result=await c.list_tools(cursor=cursor);rows.extend([{'name':x.name,'description':x.description,'input_schema':x.input_schema} for x in result.tools]);cursor=result.next_cursor
                if not cursor:break
            print(json.dumps({'tools':rows,'more':bool(cursor)},ensure_ascii=False,default=str,indent=2))
        else:
            args=json.loads(a.args)
            if not isinstance(args,dict):raise ValueError('Tham số phải là JSON object.')
            result=await c.call_tool(a.tool,args);print(result.model_dump_json(indent=2));return int(bool(result.is_error))
    return 0

def mcp_server():
    from mcp.server.mcpserver import MCPServer
    server=MCPServer('ARK Local Utilities V65')
    @server.tool()
    def text_stats(text: str) -> dict:
        """Count characters, words and lines for supplied text, no file or network access."""
        if len(text)>1000000:raise ValueError('Text too large')
        return {'characters':len(text),'words':len(text.split()),'lines':len(text.splitlines())}
    @server.tool()
    def numbers_summary(values: list[float]) -> dict:
        """Summarize a small numeric array without AI."""
        import math
        if not 1<=len(values)<=10000 or not all(math.isfinite(x) for x in values):raise ValueError('Invalid values')
        total=math.fsum(values);return {'count':len(values),'sum':total,'mean':total/len(values),'min':min(values),'max':max(values)}
    server.run(transport='stdio');return 0

def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='cmd',required=True)
    sub.add_parser('doctor');r=sub.add_parser('run');r.add_argument('--project',default='.');r.add_argument('--language',choices=LANG,required=True);r.add_argument('--file',required=True);r.add_argument('--include',action='append',default=[]);r.add_argument('--timeout',type=int,default=30);r.add_argument('--approve',action='store_true')
    g=sub.add_parser('git-diff');g.add_argument('--project',default='.');g.add_argument('--staged',action='store_true')
    b=sub.add_parser('browse');b.add_argument('--url',required=True);b.add_argument('--output',default='ark-browser-output');b.add_argument('--approve',action='store_true')
    for mode in ('mcp-list','mcp-call'):
        m=sub.add_parser(mode);m.add_argument('--url',required=True)
        if mode=='mcp-call':m.add_argument('--tool',required=True);m.add_argument('--args',default='{}');m.add_argument('--approve',action='store_true')
    sub.add_parser('mcp-serve');a=p.parse_args()
    if a.cmd=='doctor':
        print(json.dumps({'docker':bool(shutil.which('docker')),'git':bool(shutil.which('git')),'playwright':bool(importlib.util.find_spec('playwright')),'mcp':bool(importlib.util.find_spec('mcp')),'images':LANG},ensure_ascii=False,indent=2));return 0
    if a.cmd=='run':return docker_run(a)
    if a.cmd=='git-diff':return subprocess.run(['git','--no-pager','-C',str(Path(a.project).resolve()),'diff','--no-ext-diff','--no-textconv',*(['--cached'] if a.staged else [])],check=False,timeout=30).returncode
    if a.cmd=='browse':return browse(a)
    if a.cmd=='mcp-serve':return mcp_server()
    return asyncio.run(asyncio.wait_for(mcp_client(a),timeout=90))
if __name__=='__main__':
    try:sys.exit(main())
    except Exception as e:print('[ERROR]',str(e)[:500],file=sys.stderr);sys.exit(1)
