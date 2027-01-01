"""Browser fixture of actual Agent/Skill form and table code, with mocked Admin API/notifications."""
from pathlib import Path
import shutil, sys, json, subprocess
try:
 from bs4 import BeautifulSoup
 from playwright.sync_api import sync_playwright
except ImportError:
 print('SKIP V93 Chromium: install playwright beautifulsoup4.');sys.exit(0)
root=Path(__file__).resolve().parents[1]
from urllib.parse import urlsplit
raw=(root/'admin.html').read_text('utf8')
soup=BeautifulSoup(raw,'html.parser')
for tag in soup.find_all('script'):tag.decompose()
for link in soup.find_all('link'):
 u=urlsplit(link.get('href',''));f=root/u.path.lstrip('/')
 if 'stylesheet' in link.get('rel',[]) and not u.scheme and not u.netloc and f.is_file():
  st=soup.new_tag('style');st.string=f.read_text('utf8');link.replace_with(st)
 else:link.decompose()
for fr in soup.find_all('iframe'):fr.decompose()
rows=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {availableAgents} from './lib/gen/agents.js';console.log(JSON.stringify(await availableAgents({})))"],cwd=root))
assert len(rows)==19
# Reuse the actual functions rather than reimplementing the feature in a test-only mock.
labels=raw[raw.index('  const AG_TASK_LABEL = {'):raw.index("AG_TASK_LABEL.manual='Chỉ Agent được gán';")+len("AG_TASK_LABEL.manual='Chỉ Agent được gán';")]
api=raw[raw.index('  let skillTabs = {};'):raw.index('  async function loadToolsList()')]
agent_render=raw[raw.index('  function renderAgentsAdmin() {'):raw.index('  async function openAgentForm(')]
skills=raw[raw.index('  let skEditing = "";'):raw.index('  $("skDelete").addEventListener')]
with sync_playwright() as p:
 exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
 if not exe and not Path(p.chromium.executable_path).is_file():print('SKIP V93 Chromium: browser not installed.');sys.exit(0)
 b=p.chromium.launch(**({'executable_path':exe} if exe else {}),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1650,'height':900});page.route('**/*',lambda x:x.abort());page.set_content(str(soup))
 page.evaluate('''rows=>{document.getElementById('app').hidden=false;document.getElementById('app').style.removeProperty('display');document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-agents');document.getElementById('login').hidden=true;document.getElementById('s-agents').hidden=false;document.getElementById('s-skills').hidden=true;window.fixtureAgents=rows;window.fixtureSkills=[{id:'doc',name:'docx',description:'Word',instructions:'DOCX',enabled:true,fileCount:2},{id:'draft',name:'github_draft',description:'PDF',instructions:'PDF',enabled:false,fileCount:3}];window.fixtureTabs={};window.notifications93=[];window.requests93=[];window.approve93=false;}''',rows)
 pre='''const $=id=>document.getElementById(id),val=id=>($(id).value||'').trim();const agents=window.fixtureAgents;let skillsList=[];const AG_ROLE_LABEL={worker:'Chuyên trách',solo:'Độc lập',orchestrator:'Điều phối'};const mk=(tag,cl,t)=>{const e=document.createElement(tag);if(cl)e.className=cl;if(t)e.textContent=t;return e;};const btn=(t,fn)=>{const b=mk('button','ghost',t);b.type='button';b.onclick=fn;return b;};const acts=(...bs)=>{const el=mk('span','ag-btnrow');el.append(...bs);return el;};function fill(tbl,headers,rows){const head=mk('thead'),tr=mk('tr');for(const h of headers)tr.append(mk('th','',h));head.append(tr);const body=mk('tbody');for(const row of rows){const tr=mk('tr');for(const value of row.cells){const td=mk('td');if(value instanceof Node)td.append(value);else td.textContent=value;tr.append(td);}body.append(tr);}tbl.replaceChildren(head,body);}const openAgentForm=()=>{},explainRow=()=>{},checkedOf=el=>[...el.querySelectorAll('input:checked')].map(x=>x.value).join(',');const toast=(m,k)=>{notifications93.push([m,k]);return{finish:(m,k)=>notifications93.push([m,k])}};const ask=async()=>window.approve93;async function api(){return {skills:structuredClone(fixtureSkills),tabs:structuredClone(fixtureTabs)}}async function apiSend(path,method,body){requests93.push([method,body]);if(body.action==='activate'){fixtureSkills.find(x=>x.id===body.id).enabled=true;fixtureTabs[body.id]=body.tabs;}else if(method==='POST'){const id='new'+fixtureSkills.length;fixtureSkills.push({...body,id,fileCount:0});fixtureTabs[id]=body.tabs;}return {ok:true};}'''
 page.add_script_tag(content='(()=>{'+pre+'\n'+labels+'\n'+api+'\n'+agent_render+'\n'+skills+'\nwindow.testRender93=async()=>{await loadSkillsList();renderAgentsAdmin();renderSkills();};})()')
 page.evaluate('testRender93()');assert page.locator('#tAgents tbody tr').count()==19;assert '19 Agent hệ thống' in page.locator('#ark93AgentCount').inner_text();assert 'ARK Agent' in page.locator('#tAgents tbody').inner_text()
 page.evaluate("document.getElementById('s-agents').hidden=true;document.getElementById('s-skills').hidden=false;")
 assert page.locator('#tSkills tbody tr').count()==2;assert 'Tự động theo yêu cầu' in page.locator('#tSkills').inner_text()
 page.locator('#ark93SkillFind').fill('docx');assert page.locator('#tSkills tbody tr').count()==1;page.locator('#ark93SkillFind').fill('')
 page.get_by_role('button',name='Bật & tích hợp',exact=True).click();page.wait_for_function("notifications93.some(x=>x[0].includes('hủy kích hoạt'))");assert page.evaluate('requests93.length')==0
 page.evaluate('window.approve93=true');page.get_by_role('button',name='Bật & tích hợp',exact=True).click();page.wait_for_function("notifications93.some(x=>x[0].includes('Đã bật Skill'))");assert page.evaluate("fixtureSkills[1].enabled&&fixtureTabs.draft==='auto'")
 page.locator('#skNewBtn').click();assert page.locator('#ark93SkillMode').input_value()=='auto';assert not page.locator('#skTabs').is_visible()
 page.locator('#ark93SkillMode').select_option('tabs');assert page.locator('#skTabs input').count()>=48;assert page.locator('#skTabs').is_visible();page.locator('#ark93SkillMode').select_option('auto');page.locator('#skName').fill('new_skill');page.locator('#skBody').fill('Instructions');page.locator('#skSave').click();page.wait_for_function("fixtureSkills.length===3&&fixtureTabs.new2==='auto'")
 for width in (1650,768,390,320):
  page.set_viewport_size({'width':width,'height':900});assert page.evaluate("document.getElementById('s-skills').scrollWidth<=document.getElementById('s-skills').clientWidth+2"),width
 print('PASS V93 Chromium: actual Agent/Skill UI, 19 rows, skill search, Auto default, 48+ tab scopes, cancel/enable/save and shared toast callbacks; four viewport widths.');b.close()
