"""V91 browser test on real markup with mock API/notifications; no production access."""
from pathlib import Path
import json, sys, shutil, subprocess
try:
 from bs4 import BeautifulSoup
 from playwright.sync_api import sync_playwright
except ImportError:
 print('SKIP V91 Chromium: install playwright and beautifulsoup4.');sys.exit(0)
root=Path(__file__).resolve().parents[1]
from urllib.parse import urlsplit
raw=subprocess.check_output(['node','--input-type=module','-e',"import {defaultPolicy} from './lib/user-policy-v88.js';import {LABELS,USER_PROFILES,ADMIN_TABS,WORKSPACE_TABS} from './lib/agent-profile-v91.js';console.log(JSON.stringify({policy:defaultPolicy(),labels:LABELS,groups:[{label:'User',keys:USER_PROFILES},{label:'Admin User',keys:USER_PROFILES.map(x=>'admin-user-'+x)},{label:'Admin',keys:Object.keys(ADMIN_TABS)},{label:'Workspace',keys:Object.keys(WORKSPACE_TABS)}]}))"],cwd=root)
fixture=json.loads(raw)
fixture['catalog']={k:[{'id':'alpha','kind':'text'},{'id':'beta','kind':'text'}] for k in fixture['policy']['models']}
fixture['agents']=[{'id':'main','name':'Main','tasks':'all','role':'orchestrator','enabled':True},{'id':'sub','name':'Sub','tasks':'all','role':'worker','enabled':True}]
def markup(name):
 s=BeautifulSoup((root/name).read_text('utf-8'),'html.parser')
 for tag in s.find_all('script'):tag.decompose()
 for link in s.find_all('link'):
  u=urlsplit(link.get('href',''));f=root/u.path.lstrip('/')
  if 'stylesheet' in link.get('rel',[]) and not u.scheme and not u.netloc and f.is_file():
   st=s.new_tag('style');st.string=f.read_text('utf-8');link.replace_with(st)
  else:link.decompose()
 for fr in s.find_all('iframe'):fr.attrs.pop('src',None)
 return str(s)
with sync_playwright() as p:
 exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
 if not exe and not Path(p.chromium.executable_path).is_file():print('SKIP V91 Chromium: browser not installed.');sys.exit(0)
 b=p.chromium.launch(**({'executable_path':exe} if exe else {}),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1650,'height':900});page.route('**/*',lambda r:r.abort());page.set_content(markup('admin.html'));page.evaluate('''fixture=>{document.getElementById('app').hidden=false;document.getElementById('app').style.removeProperty('display');document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-settings');document.getElementById('login').hidden=true;window.fixture91=fixture;window.notices91=[];window.calls91=[];window.ARKUIV71={notify:(m,k)=>{notices91.push([m,k]);return{finish:(m,k)=>notices91.push([m,k])}},requireAsk:async()=>{if(window.cancel91)throw Object.assign(Error('Đã hủy.'),{arkCancelled:true});return true}};window.fetch=async(u,i)=>{calls91.push([String(u),i?.method]);if(i?.method==='POST'){fixture91.policy=JSON.parse(i.body);return Response.json({ok:true,policy:fixture91.policy});}return Response.json(fixture91);};}''',fixture)
 page.add_script_tag(content=(root/'js/ark-admin-policy-v88.js').read_text('utf-8'));page.wait_for_function("document.querySelectorAll('#ark88Models details').length===48")
 user=page.locator('[data-profile="documents"]');user.locator('summary').click();user.locator('select').nth(1).select_option('main');user.locator('select').nth(2).select_option('parallel');user.locator('input[value="sub"]').check();assert user.locator('input[type=number]').count()==5
 adm=page.locator('[data-profile="admin-user-documents"]');adm.locator('summary').click();adm.locator('input[type=number]').first.wait_for();assert adm.locator('input[type=number]').count()==1
 adm.locator('select').nth(1).select_option('main');page.locator('#ark88Save').click();page.wait_for_function("fixture91.policy.teams.documents.members.includes('sub')&&fixture91.policy.teams['admin-user-documents'].agent==='main'")
 assert page.evaluate("notices91.some(x=>x[1]==='ok')")
 for width in (1650,768,390,320):
  page.set_viewport_size({'width':width,'height':900});assert page.evaluate("document.getElementById('ark88Settings').scrollWidth<=document.getElementById('ark88Settings').clientWidth+1"),width
 print('PASS V91 Chromium: 48 profiles, main/worker selection, User-only budget fields, save and shared toast fixture, four viewport widths.');b.close()
