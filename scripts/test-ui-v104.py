"""Real Chromium rendering of the Admin card with native V100 CSS and ARKUIV71; HTTP fixtures only."""
from pathlib import Path
from urllib.parse import urlsplit
import shutil,sys,os
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]; raw=(root/'admin.html').read_text('utf8');soup=BeautifulSoup(raw,'html.parser');card=soup.select_one('#ark104Operations');assert card and len(soup.select('#ark104Operations'))==1;assert 'ark104Operations' not in (root/'index.html').read_text('utf8')
styles=[]
for t in soup.find_all(['style','link']):
    if t.name=='style':styles.append(t.get_text())
    elif 'stylesheet' in t.get('rel',[]):
        u=urlsplit(t.get('href',''));p=root/u.path.lstrip('/')
        if not u.scheme and not u.netloc and p.is_file():styles.append(p.read_text('utf8'))
start=raw.index('  // Thông báo nổi góc phải');end=raw.index('  // Báo lỗi thống nhất:',start);native=raw[start:end]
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
    if not exe and not Path(pw.chromium.executable_path).is_file():raise SystemExit('FAIL V104: Chromium required.')
    browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1650,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda route:route.abort());page.set_content(fixture,wait_until='domcontentloaded');page.add_style_tag(content='*{animation:none!important;transition:none!important}')
    page.evaluate("()=>{if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> '12345678-1234-4234-8234-123456789abc'})}")
    page.add_script_tag(content='const $=id=>document.getElementById(id);\n'+native);page.add_script_tag(content=(root/'js/ark-ui-v71.js').read_text('utf8'));page.add_script_tag(content=(root/'js/ark-ui-unified.js').read_text('utf8'))
    page.evaluate("""()=>{window.calls104=[];window.broken104=false;window.receipts104=[{id:'ark/demo:1:1',repository:'ark/demo',pr:8,head_sha:'a'.repeat(40),run_id:'1',attempt:1}];window.lessons104=[];window.events104=[];window.fetch=async(url,opts={})=>{const b=opts.body?JSON.parse(opts.body):null;calls104.push(b?.action||'get');if(broken104)return Response.json({error:'Fixture V104 error'},{status:503});if(!b)return Response.json({receipts:receipts104,lessons:lessons104,events:events104,configuration:{receiptEnabled:true},scope:'Fixture evidence',rollbackCandidate:null});if(b.action==='learn'){lessons104.push({lesson:b.lesson});return Response.json({saved:true});}if(b.action==='release'){events104.push(b);return Response.json({recorded:true});}return Response.json({error:'Unexpected action'},{status:400});}}""")
    page.add_script_tag(content=(root/'js/ark-operations-v104.js').read_text('utf8'));assert page.evaluate('calls104.length')==0
    page.locator('#ark104Operations details').evaluate_all('(e)=>e.forEach(x=>x.open=true)');page.locator('#ark104Load').click();page.wait_for_function("document.getElementById('ark104Receipt').options.length===2");page.locator('#ark104Receipt').select_option('ark/demo:1:1');page.locator('#ark104Lesson').fill('Fixture lesson');page.locator('#ark104Learn').click();ask=page.locator('#toasts .toast.ask');ask.wait_for();ask.locator('.dlg-c').click();assert not page.evaluate("calls104.includes('learn')")
    page.locator('#ark104Learn').click();ask=page.locator('#toasts .toast.ask');ask.wait_for();ask.locator('.dlg-ok').click();page.wait_for_function("document.getElementById('ark104Lessons').textContent.includes('Fixture lesson')")
    page.locator('#ark104ReleaseReceipt').select_option('ark/demo:1:1');page.locator('#ark104Deployment').fill('fixture-deploy');page.locator('#ark104Evidence').fill('Fixture verification');page.locator('#ark104Record').click();ask=page.locator('#toasts .toast.ask');ask.wait_for();ask.locator('.dlg-ok').click();page.wait_for_function("document.getElementById('ark104Releases').textContent.includes('fixture-deploy')")
    for theme in ('dark','light'):
        page.evaluate('(theme)=>{document.documentElement.dataset.theme=theme;document.body.dataset.theme=theme}',theme)
        for width in (320,390,768,1280,1650):
            page.set_viewport_size({'width':width,'height':900});sizes=page.evaluate("()=>({overflow:document.documentElement.scrollWidth-innerWidth,card:document.getElementById('ark104Operations').scrollWidth-document.getElementById('ark104Operations').clientWidth,buttons:[...document.querySelectorAll('#ark104Operations button')].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return [r.left,r.right]})})");assert sizes['overflow']<=1 and sizes['card']<=1,(theme,width,sizes);assert all(x[0]>=-1 and x[1]<=width+1 for x in sizes['buttons']),(theme,width,sizes)
    page.evaluate('broken104=true');page.locator('#ark104Load').click();page.wait_for_function("Array.from(document.querySelectorAll('#toasts .toast.err .tm')).some(e=>e.textContent==='Fixture V104 error')");assert page.locator('#toasts').count()==1;assert not errors,errors;browser.close()
print('PASS V104 Chromium: 10 theme/viewport states, native toast/dialog, CI evidence, lessons, release event and error; mocked HTTP.')
