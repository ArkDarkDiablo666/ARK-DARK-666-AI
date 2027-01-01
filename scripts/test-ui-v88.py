"""Chromium: real markup/styles, mocked API. No provider calls or production state."""
from pathlib import Path
import os,sys,shutil,json
try:
 from bs4 import BeautifulSoup
 from playwright.sync_api import sync_playwright
except ImportError:
 print('SKIP Chromium V88: install playwright and beautifulsoup4.');sys.exit(0)
from urllib.parse import urlsplit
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
 if not exe and not Path(p.chromium.executable_path).is_file():print('SKIP Chromium V88: browser missing.');sys.exit(0)
 b=p.chromium.launch(**({'executable_path':exe} if exe else {}),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1650,'height':900});page.route('**/*',lambda r:r.abort())
 page.set_content(markup('ark-workspace-v65.html'));page.add_style_tag(content='*{animation:none!important;transition:none!important}')
 count=0
 for theme in ('dark','light'):
  for width in (1650,1360,1024,768,390,320):
   page.set_viewport_size({'width':width,'height':900})
   page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
   assert page.locator('main>aside button[data-view]').count()==11
   nav=page.evaluate('''()=>[...document.querySelectorAll('main>aside button[data-view]')].map(x=>{let r=x.getBoundingClientRect();return {w:r.width,h:r.height,right:r.right,left:r.left}})''')
   assert all(x['w']>30 and x['h']>=38 and x['right']<=width+1 and x['left']>=-1 for x in nav),(width,nav)
   assert len(set(round(x['h']) for x in nav))==1
   for panel in range(11):
    result=page.evaluate('''({panel,width})=>{const ps=[...document.querySelectorAll('[data-panel]')],p=ps[panel];ps.forEach(x=>x.hidden=x!==p);p.querySelectorAll('details.ark67-legacy').forEach(x=>x.open=true);for(const e of p.querySelectorAll('pre'))if(!e.textContent)e.textContent='Long '+('verylongfilename_'.repeat(30))+'\\nDữ liệu tiếng Việt';const visible=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;const c=[...p.querySelectorAll('input[type=checkbox],input[type=radio]')].filter(visible).map(x=>x.getBoundingClientRect().width);return {panel:p.dataset.panel,overflow:Math.max(document.documentElement.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth),checks:c};}''',{'panel':panel,'width':width})
    assert result['overflow']<=1,(theme,width,result);assert all(12<=x<=20 for x in result['checks']),(width,result);count+=1
 # Visible project-list column plus selected detail spanning the two columns.
 page.set_viewport_size({'width':1650,'height':900});page.evaluate('''()=>{document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!=='projects');document.getElementById('projectDetail').hidden=false;const l=document.getElementById('projectList');l.innerHTML='<button>Project with a long title</button>'; }''')
 g=page.evaluate('''()=>{const a=document.getElementById('projectName').closest('article').getBoundingClientRect(),b=document.getElementById('ark88ProjectListCard').getBoundingClientRect(),c=document.getElementById('projectDetail').getBoundingClientRect();return {same:Math.abs(a.width-b.width)<2,span:c.width>=a.width+b.width,below:c.top>=Math.max(a.bottom,b.bottom)}}''');assert all(g.values()),g
 print(f'PASS V88 Workspace: {count} panel/theme/width states, all tabs visible, checkboxes, expanded legacy, long output, Project grid.')
 # Admin actual markup and UI module, stub only API and notification renderer.
 page.set_viewport_size({'width':1360,'height':900});page.set_content(markup('admin.html'));page.evaluate('''()=>{document.getElementById('app').hidden=false;document.getElementById('app').style.removeProperty('display');document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-settings');const l=document.getElementById('login');if(l)l.hidden=true;window.calls88=[];window.notices88=[];window.policy88={batchFiles:20,pendingFiles:60,fileMiB:8,requestMiB:64,outputCap:0,agentSteps:0,models:Object.fromEntries(['chat','image','video','code','film'].map(x=>[x,{ids:[],default:''}]))};window.catalog88=Object.fromEntries(Object.keys(policy88.models).map(k=>[k,[{id:k+'-alpha',kind:'text'},{id:k+'-beta',kind:'text'}]]));window.ARKUIV71={notify:(m,k)=>{notices88.push([m,k]);return{finish:(m,k)=>notices88.push([m,k])}},requireAsk:async()=>{if(window.cancel88)throw Object.assign(Error('Đã hủy.'),{arkCancelled:true});return true}};window.fetch=async(u,i)=>{calls88.push([String(u),i?.method]);if(i?.method==='POST'){policy88=JSON.parse(i.body);return Response.json({ok:true,policy:policy88});}return Response.json({policy:policy88,catalog:catalog88});};}''')
 page.add_script_tag(content=(root/'js/ark-admin-policy-v88.js').read_text());page.wait_for_function("document.querySelectorAll('#ark88Models details').length===5")
 page.locator('#ark88-batchFiles').fill('5');page.locator('[data-profile="chat"] summary').click();page.locator('[data-profile="chat"] input[type=checkbox]').first.check();page.locator('[data-profile="chat"] input[value="chat-beta"]').check();page.locator('[data-profile="chat"] select').first.select_option('chat-beta');page.locator('#ark88Save').click();page.wait_for_function("policy88.batchFiles===5&&policy88.models.chat.default==='chat-beta'");assert page.evaluate("notices88.some(x=>x[1]==='ok')")
 page.evaluate('window.cancel88=true');page.locator('#ark88-batchFiles').fill('6');page.locator('#ark88Save').click();page.wait_for_function("notices88.some(x=>x[0]==='Đã hủy.'&&x[1]==='info')");assert page.evaluate("calls88.filter(x=>x[1]==='POST').length===1")
 for width in (1360,768,390,320):
  page.set_viewport_size({'width':width,'height':900});assert page.evaluate("document.getElementById('ark88Settings').scrollWidth<=document.getElementById('ark88Settings').clientWidth+1"),width
 print('PASS V88 Admin settings UI: load/searchable selection/default/save/cancel, responsive four widths; mocked API and toast interface.')
 b.close()
