from pathlib import Path
import sys,shutil,os
try:
 from bs4 import BeautifulSoup
 from playwright.sync_api import sync_playwright
except ImportError:
 print('SKIP Chromium: install playwright and beautifulsoup4, then python -m playwright install chromium.');sys.exit(0)
from urllib.parse import urlsplit
import json
root=Path(__file__).resolve().parents[1]
def markup(name):
 s=BeautifulSoup((root/name).read_text(),'html.parser')
 for tag in s.find_all('script'):tag.decompose()
 for link in s.find_all('link'):
  u=urlsplit(link.get('href',''));f=root/u.path.lstrip('/')
  if 'stylesheet' in link.get('rel',[]) and not u.scheme and not u.netloc and f.is_file():
   st=s.new_tag('style');st.string=f.read_text();link.replace_with(st)
  else:link.decompose()
 for fr in s.find_all('iframe'):fr.attrs.pop('src',None)
 return str(s)
with sync_playwright() as p:
 exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
 if not exe and sys.platform=='win32':
  for base in (os.environ.get('PROGRAMFILES(X86)'),os.environ.get('PROGRAMFILES'),os.environ.get('LOCALAPPDATA')):
   if base:
    for tail in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
     candidate=Path(base)/tail
     if candidate.is_file():exe=str(candidate);break
   if exe:break
 if not exe and not Path(p.chromium.executable_path).is_file():
  print('SKIP Chromium: browser executable not installed. Run python -m playwright install chromium.');sys.exit(0)
 b=p.chromium.launch(**({'executable_path':exe} if exe else {}),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1650,'height':900});page.route('**/*',lambda r:r.abort())
 count=0
 for name,sel in [('ark-workspace-v65.html','[data-panel]'),('admin.html','section[id^="v-"]'),('index.html','#ark80Suite > section'),('connections.html',None)]:
  page.set_content(markup(name),wait_until='domcontentloaded',timeout=7000)
  page.add_style_tag(content='*{transition:none!important;animation:none!important}')
  panels=page.locator(sel).count() if sel else 1
  for w in [1650,390]:
   page.set_viewport_size({'width':w,'height':900})
   for i in range(panels):
    out=page.evaluate('''({sel,i,w,name})=>{if(sel){const a=[...document.querySelectorAll(sel)],p=a[i];a.forEach(x=>x.hidden=x!==p);for(let e=p;e;e=e.parentElement)e.hidden=false;if(name==='index.html'){document.documentElement.dataset.ark80Tab=p.id.replace('ark80-','');document.documentElement.dataset.mode='chat';}if(name==='admin.html'){const app=document.getElementById('app');if(app){app.hidden=false;app.style.removeProperty('display');}const l=document.getElementById('login');if(l)l.hidden=true;}}let p=sel?document.querySelectorAll(sel)[i]:document.body;const visible=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility!=='hidden';const els=[...p.querySelectorAll('button,input,select,textarea')].filter(visible);return {panel:p.id||p.dataset.panel||name,docOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),panelOverflow:Math.max(0,p.scrollWidth-p.clientWidth),visible:els.length,clipped:els.filter(e=>{const r=e.getBoundingClientRect();return r.right>w+1||r.left< -1}).map(e=>({id:e.id,text:(e.textContent||'').trim().slice(0,35)})).slice(0,8),tiny:els.filter(e=>e.tagName==='BUTTON'&&e.getBoundingClientRect().height<28).map(e=>({id:e.id,h:Math.round(e.getBoundingClientRect().height),text:e.textContent.trim().slice(0,35)})).slice(0,10)};}''',{'sel':sel,'i':i,'w':w,'name':name})
    count+=1;assert out['docOverflow']<=1 and out['panelOverflow']<=1,(name,w,out)
 print('PASS V87 static layouts:',count,'panel/viewport states; no horizontal overflow. No live API or dynamic data.')
 # Actual User notification renderer + shared adapter + normalization.
 page.set_content('<html><body><div id="status"></div></body></html>')
 page.evaluate("""()=>{window.$=id=>document.getElementById(id);window.mode='chat';window.frames87=0;const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){window.frames87++;return raf.call(window,cb)}}""")
 for f in ['notify.js','ark-ui-v71.js','ark-ui-unified.js']:
  page.add_script_tag(content=(root/'js'/f).read_text(encoding='utf-8'))
 page.wait_for_timeout(200);a=page.evaluate('frames87');page.wait_for_timeout(250);assert page.evaluate('frames87')==a,'idle animation'
 page.evaluate("""()=>{window.t87=ARKUIV71.notify('Processing V87','run',0);t87.update('Updating V87');t87.finish('Failed V87','err',300);t87.finish('False success','ok');}""")
 assert page.locator('#toasts .toast').count()==1
 assert page.locator('#toasts .tm').inner_text()=='Failed V87'
 assert page.locator('#toasts .toast').get_attribute('role')=='alert'
 page.wait_for_timeout(500)
 assert page.locator('#toasts .toast').count()==0
 page.evaluate("""()=>{window.answer87=null;ARKUIV71.ask('Confirm V87').then(v=>window.answer87=v)}""")
 page.locator('#toasts .dlg-c').click();page.wait_for_function('answer87===false')
 page.wait_for_timeout(400)
 page.evaluate("""()=>{window.answer87=null;ARKUIV71.ask('Confirm V87').then(v=>window.answer87=v)}""")
 page.locator('#toasts .dlg-ok').click();page.wait_for_function('answer87===true')
 page.wait_for_timeout(450);a=page.evaluate('frames87');page.wait_for_timeout(200);assert page.evaluate('frames87')==a,'animation after dialogs'
 print('PASS V87 Chromium toast: one terminal error, shared confirm yes/no, zero idle RAF before/after.')
 b.close()
