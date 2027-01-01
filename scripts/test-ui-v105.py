"""Real Chromium rendering of the Admin card with native V100 CSS and ARKUIV71; HTTP fixtures only."""
from pathlib import Path
from urllib.parse import urlsplit
import shutil,sys,os
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]; raw=(root/'admin.html').read_text('utf8');soup=BeautifulSoup(raw,'html.parser');card=soup.select_one('#ark105Upgrade');assert card and len(soup.select('#ark105Upgrade'))==1;assert 'ark105Upgrade' not in (root/'index.html').read_text('utf8')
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
    if not exe and not Path(pw.chromium.executable_path).is_file():raise SystemExit('FAIL V105: Chromium required.')
    browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1650,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda route:route.abort());page.set_content(fixture,wait_until='domcontentloaded');page.add_style_tag(content='*{animation:none!important;transition:none!important}')
    page.evaluate("()=>{if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> '12345678-1234-4234-8234-123456789abc'})}")
    page.add_script_tag(content='const $=id=>document.getElementById(id);\n'+native);page.add_script_tag(content=(root/'js/ark-ui-v71.js').read_text('utf8'));page.add_script_tag(content=(root/'js/ark-ui-unified.js').read_text('utf8'))
    page.evaluate("""()=>{window.calls105=0;window.broken105=false;window.fetch=async()=>{calls105++;return broken105?Response.json({error:'Fixture V105 error'},{status:503}):Response.json({enabled:true,jobs:[{id:'fixture-job',phase:'waiting_ci',milestone:1,total:2,base:'a'.repeat(40),head:'b'.repeat(40),pr:8,ci:0,staging:0,updated:1700000000}],scope:'Fixture only'});}}""")
    page.add_script_tag(content=(root/'js/ark-upgrade-v105.js').read_text('utf8'));assert page.evaluate('calls105')==0
    page.locator('#ark105Upgrade details').evaluate_all('(e)=>e.forEach(x=>x.open=true)');page.locator('#ark105Refresh').click();page.wait_for_function("document.getElementById('ark105Status').textContent.includes('Chờ CI độc lập')")
    assert 'fixture-job' in page.locator('#ark105Status').inner_text()
    for theme in ('dark','light'):
        page.evaluate('(theme)=>{document.documentElement.dataset.theme=theme;document.body.dataset.theme=theme}',theme)
        for width in (320,390,768,1280,1650):
            page.set_viewport_size({'width':width,'height':900});sizes=page.evaluate("()=>({overflow:document.documentElement.scrollWidth-innerWidth,card:document.getElementById('ark105Upgrade').scrollWidth-document.getElementById('ark105Upgrade').clientWidth})");assert sizes['overflow']<=1 and sizes['card']<=1,(theme,width,sizes)
    page.evaluate('broken105=true');page.locator('#ark105Refresh').click();page.wait_for_function("Array.from(document.querySelectorAll('#toasts .toast.err .tm')).some(e=>e.textContent==='Fixture V105 error')");assert page.locator('#toasts').count()==1;assert not errors,errors;browser.close()
print('PASS V105 Chromium: 10 theme/viewport states, actual native toast, status rendering/error; mocked HTTP.')
