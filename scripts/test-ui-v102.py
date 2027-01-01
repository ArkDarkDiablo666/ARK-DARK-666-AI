"""Real Chromium + V100 Admin markup/CSS/toast. Mock only network API, no production calls."""
from pathlib import Path
import shutil
import sys
import os
from urllib.parse import urlsplit
try:
    from bs4 import BeautifulSoup
    from playwright.sync_api import sync_playwright
except ImportError:
    raise SystemExit('FAIL V102 browser gate: install playwright and beautifulsoup4, then install Chromium.')
ROOT=Path(__file__).resolve().parents[1]
raw=(ROOT/'admin.html').read_text('utf8');soup=BeautifulSoup(raw,'html.parser')
card=soup.select_one('#ark102Autonomy');assert card and len(soup.select('#ark102Autonomy'))==1
assert not (ROOT/'index.html').read_text('utf8').count('ark102Autonomy')
styles=[]
for t in soup.find_all(['style','link']):
    if t.name=='style':styles.append(t.get_text())
    elif 'stylesheet' in t.get('rel',[]):
        u=urlsplit(t.get('href',''));p=ROOT/u.path.lstrip('/')
        if not u.scheme and not u.netloc and p.is_file():styles.append(p.read_text('utf8'))
start=raw.index('  // Thông báo nổi góc phải');end=raw.index('  // Báo lỗi thống nhất:',start)
native=raw[start:end];assert 'window.ARKAdminToast' in native and 'window.ARKAdminAsk' in native
fixture='<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+'\n'.join(styles)+'</style></head><body><main style="width:100%;min-width:0;padding:8px;box-sizing:border-box">'+str(card)+'</main></body></html>'
with sync_playwright() as pw:
    exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
    if not exe and sys.platform=='win32':
        for base in (os.environ.get('PROGRAMFILES(X86)'),os.environ.get('PROGRAMFILES'),os.environ.get('LOCALAPPDATA')):
            if base:
                for tail in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
                    candidate=Path(base)/tail
                    if candidate.is_file():exe=str(candidate);break
            if exe:break
    if not exe and not Path(pw.chromium.executable_path).is_file():raise SystemExit('FAIL V102 browser gate: Chromium not installed.')
    browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1650,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.abort());page.set_content(fixture,wait_until='domcontentloaded');page.add_style_tag(content='*{animation:none!important;transition:none!important}')
    page.evaluate("()=>{if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> '12345678-1234-4234-8234-123456789abc'})}")
    page.add_script_tag(content='const $=id=>document.getElementById(id);\n'+native)
    page.add_script_tag(content=(ROOT/'js/ark-ui-v71.js').read_text('utf8'));page.add_script_tag(content=(ROOT/'js/ark-ui-unified.js').read_text('utf8'))
    page.evaluate("""()=>{window.calls102=[];window.runs102={};window.broken102=false;window.fetch=async(url,opts={})=>{const b=opts.body?JSON.parse(opts.body):null;calls102.push(b?.action||'get');if(broken102)return Response.json({error:'Fixture V102 error'},{status:503});if(!b){const id=new URL(url,'https://fixture.invalid').searchParams.get('id');return Response.json(id?{run:runs102[id]}:{runs:Object.values(runs102),cron:false,runnerConfigured:false});}if(b.action==='create')runs102[b.id]={id:b.id,created:Date.now(),status:'queued',nodes:[{id:'observe',status:'queued',attempts:0}]};const r=runs102[b.id];if(b.action==='advance'){r.status='done';r.nodes[0]={id:'observe',status:'done',attempts:1,result:{hash:'a'.repeat(64),findings:['fixture evidence']}};}if(b.action==='cancel')r.status='cancelled';if(b.action==='runner-health')return Response.json({ready:true,profiles:['python']});if(b.action==='runner-submit')return Response.json({job:{id:b.id,status:'queued'}});if(b.action==='runner-get')return Response.json({job:{id:b.id,status:'passed',output:'fixture'}});return Response.json({run:r});}}""")
    page.add_script_tag(content=(ROOT/'js/ark-autonomy-v102.js').read_text('utf8'));assert page.evaluate('calls102.length')==0
    page.locator('#ark102Refresh').click();page.wait_for_function("!document.getElementById('ark102Create').disabled")
    page.locator('#ark102Create').click();page.wait_for_function("!document.getElementById('ark102Advance').disabled")
    page.locator('#ark102Cancel').click();ask=page.locator('#toasts .toast.ask');ask.wait_for();ask.locator('.dlg-c').click();assert page.evaluate("!calls102.includes('cancel')")
    page.locator('#ark102Advance').click();page.wait_for_function("document.getElementById('ark102Results').textContent.includes('1/1')");page.locator('#ark102Results details summary').click()
    page.locator('#ark102Autonomy details').evaluate_all('(e)=>e.forEach(x=>x.open=true)')
    for theme in ('dark','light'):
        page.evaluate('(theme)=>{document.documentElement.dataset.theme=theme;document.body.dataset.theme=theme}',theme)
        for width in (320,390,768,1280,1650):
            page.set_viewport_size({'width':width,'height':900})
            sizes=page.evaluate("()=>({overflow:document.documentElement.scrollWidth-innerWidth,card:document.getElementById('ark102Autonomy').scrollWidth-document.getElementById('ark102Autonomy').clientWidth,buttons:[...document.querySelectorAll('#ark102Autonomy button')].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return [Math.round(r.height),r.left,r.right]})})")
            assert sizes['overflow']<=1 and sizes['card']<=1,(theme,width,sizes);assert all(x[1]>=-1 and x[2]<=width+1 for x in sizes['buttons']),(theme,width,sizes)
    page.locator('#ark102RunnerHealth').click();page.wait_for_function("!document.getElementById('ark102Submit').disabled")
    page.locator('#ark102RunnerFiles').fill('[{"path":"main.py","content":"print(123)"}]');page.locator('#ark102Submit').click();ask=page.locator('#toasts .toast.ask');ask.wait_for();ask.locator('.dlg-ok').click();page.wait_for_function("document.getElementById('ark102RunnerOut').textContent.includes('queued')");page.locator('#ark102JobGet').click();page.wait_for_function("document.getElementById('ark102RunnerOut').textContent.includes('passed')")
    page.evaluate('broken102=true');page.locator('#ark102Refresh').click();page.wait_for_function("Array.from(document.querySelectorAll('#toasts .toast.err .tm')).some(e=>e.textContent==='Fixture V102 error')");assert page.locator('#toasts').count()==1;assert not errors,errors
    browser.close()
print('PASS V102 Chromium: existing native toast/dialog, workflow create/resume/cancel confirmation, runner fixture, errors and 10 responsive states with all new panels expanded.')
