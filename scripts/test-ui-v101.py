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
    raise SystemExit('FAIL V101 browser gate: install playwright and beautifulsoup4, then install Chromium.')
ROOT=Path(__file__).resolve().parents[1]
raw=(ROOT/'admin.html').read_text('utf8');soup=BeautifulSoup(raw,'html.parser')
card=soup.select_one('#ark101Evolution');assert card and len(soup.select('#ark101Evolution'))==1
assert not (ROOT/'index.html').read_text('utf8').count('ark101Evolution')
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
    if not exe and not Path(pw.chromium.executable_path).is_file():raise SystemExit('FAIL V101 browser gate: Chromium not installed.')
    browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1650,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.abort());page.set_content(fixture,wait_until='domcontentloaded');page.add_style_tag(content='*{animation:none!important;transition:none!important}')
    page.evaluate("()=>{if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> '12345678-1234-4234-8234-123456789abc'})}")
    page.add_script_tag(content='const $=id=>document.getElementById(id);\n'+native)
    page.add_script_tag(content=(ROOT/'js/ark-ui-v71.js').read_text('utf8'));page.add_script_tag(content=(ROOT/'js/ark-ui-unified.js').read_text('utf8'))
    page.evaluate('''()=>{window.calls101=[];window.schema101=false;window.jobs101={};window.bad101=false;window.fetch=async(url,opts={})=>{const b=opts.body?JSON.parse(opts.body):null;calls101.push(b?.action||'get');if(bad101)return Response.json({error:'Fixture API error'},{status:503});if(!b){const id=new URL(url,'https://fixture.invalid').searchParams.get('id');return Response.json(id?{job:jobs101[id]}:{status:{schema:schema101,bindings:{auditConfigured:false}},jobs:Object.values(jobs101)})};if(b.action==='create')jobs101[b.id]={id:b.id,stage:0,created:Date.now(),status:'queued',attempts:0,checkpoint:{}};const j=jobs101[b.id];if(b.action==='advance'){j.stage++;if(j.stage===1)j.checkpoint.observation={at:Date.now(),groups:{chat:{}}};if(j.stage===2)j.checkpoint.findings=[{severity:'high',task:'chat',evidence:'8/20 failed',action:'Trace failures'}];if(j.stage===3){j.status='review';j.checkpoint.plan={automaticDeployment:false}}}if(b.action==='cancel')j.status='cancelled';return Response.json({job:j})}}''')
    page.add_script_tag(content=(ROOT/'js/ark-evolution-v101.js').read_text('utf8'));assert page.evaluate('calls101.length')==0
    page.locator('#ark101Refresh').click();page.wait_for_function("document.querySelector('#toasts .toast.warn .tm')?.textContent.includes('migration')");assert page.locator('#ark101Create').is_disabled()
    page.evaluate('schema101=true');page.locator('#ark101Refresh').click();page.wait_for_function("!document.getElementById('ark101Create').disabled")
    page.locator('#ark101Create').click();page.wait_for_function("!document.getElementById('ark101Advance').disabled")
    page.locator('#ark101Cancel').click();ask=page.locator('#toasts .toast.ask');ask.wait_for();assert ask.locator('.dlg-ok').inner_text()=='Hủy lượt';ask.locator('.dlg-c').click();assert page.evaluate("!calls101.includes('cancel')")
    page.locator('#ark101Advance').click();page.wait_for_function("document.getElementById('ark101Result').textContent.includes('3/3')");page.wait_for_function("!document.getElementById('ark101Export').disabled");assert page.evaluate("calls101.filter(x=>x==='advance').length") ==3;assert '8/20 failed' in page.locator('#ark101Result').inner_text();assert page.locator('#ark101Remote').is_disabled()
    for theme in ('dark','light'):
        page.evaluate('(theme)=>{document.documentElement.dataset.theme=theme;document.body.dataset.theme=theme}',theme)
        for width in (320,390,768,1280,1650):
            page.set_viewport_size({'width':width,'height':900})
            sizes=page.evaluate("()=>({overflow:document.documentElement.scrollWidth-innerWidth,card:document.getElementById('ark101Evolution').scrollWidth-document.getElementById('ark101Evolution').clientWidth,buttons:[...document.querySelectorAll('#ark101Evolution button')].map(b=>{const r=b.getBoundingClientRect();return [Math.round(r.height),r.left,r.right]})})")
            assert sizes['overflow']<=1 and sizes['card']<=1,(theme,width,sizes);assert all(x[1]>=-1 and x[2]<=width+1 for x in sizes['buttons']),(theme,width,sizes)
    page.evaluate('bad101=true');page.locator('#ark101Refresh').click();page.wait_for_function("Array.from(document.querySelectorAll('#toasts .toast.err .tm')).some(e=>e.textContent==='Fixture API error')");assert page.locator('#toasts').count()==1;assert not errors,errors
    browser.close()
print('PASS V101 Chromium: existing native Admin toast/dialog (not a replacement), no eager API, migration warning, cancellation, three-step UI, error toast, 10 responsive theme/viewport states. API fixture; not production E2E.')
