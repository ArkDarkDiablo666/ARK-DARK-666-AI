"""Chromium fixture of V97 media persistence and Performance Lab; no external network."""
from pathlib import Path
import sys, shutil, json, base64
try:
 from playwright.sync_api import sync_playwright
 from bs4 import BeautifulSoup
except ImportError:
 print('SKIP V97 Chromium: install playwright and beautifulsoup4.');sys.exit(0)
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
 if not exe and not Path(p.chromium.executable_path).is_file():print('SKIP V97 Chromium: browser not installed.');sys.exit(0)
 b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 html='<div id="workspace"></div><div id="filmPane"></div><div id="chatOpts"></div><textarea id="prompt"></textarea><input id="aspect"><input id="fIdea"><input id="fPicIdea">'+''.join(f'<button id="m{n}"></button>' for n in ['Chat','Image','Code','Video'])
 page.route('**/*',lambda r:r.abort());page.set_content(html)
 page.add_script_tag(content='''const $=id=>document.getElementById(id);let mode='image',startTab='image',imgs=[],files=[],projects=[],script=null,film={title:'',pics:[],shots:[],cards:[]};function loadScript(){}function showRealVideo(){}function renderImgs(){}function renderFiles(){}function renderProjBar(){}function renderCodeLog(){}function renderPics(){}function renderScript(){}function renderClips(){}function setBusy(){}function setMode(m){mode=m}function saveCur(){}function updateCodeBtn(){}const Toast={notify(){}};''')
 history=(root/'js/history.js').read_text('utf8')
 # Use a storage adapter in the fixture because some Chromium CI policies block navigation/IDB origins.
 a=history.index('  let idbPromise;');z=history.index('  async function verifyBrowserIdentity',a)
 history=history[:a]+"  const fakeStore97=new Map();const idbGet=async k=>structuredClone(fakeStore97.get(k));const idbSet=async(k,v)=>{fakeStore97.set(k,structuredClone(v));};\n"+history[z:]
 page.add_script_tag(content=history)
 page.wait_for_function('ARKHistoryV97.inspect().scans===4');page.wait_for_timeout(2300);assert page.evaluate('ARKHistoryV97.inspect().scans')==4
 page.evaluate("imgs.push({url:'data:image/png;base64,eA=='});renderImgs();renderImgs();renderImgs();")
 page.wait_for_function('ARKHistoryV97.inspect().scans===5');page.wait_for_function("async()=>{const v=await idbGet('hist');return v?.H?.image?.length===1;}")
 page.evaluate("setMode('film');film.cards=[{title:'Scene 1'}];renderScript();")
 page.wait_for_function("async()=>{const v=await idbGet('hist');return v?.H?.film?.[0]?.data?.cards?.[0]?.title==='Scene 1';}")
 assert not errors,errors;page.close();print('PASS V97 Chromium history: storage adapter; idle no 2s rescan; renderer coalescing; film cards persisted.')
 page=b.new_page(viewport={'width':1650,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 soup=BeautifulSoup((root/'admin.html').read_text('utf8'),'html.parser');card=soup.find(id='ark97Performance');assert card
 fixture={'checkedAt':1,'sample':2,'maxSample':1000,'hours':24,'groups':[{'task':'chat','requests':2,'failed':1,'measured':2,'p50':30,'p95':50,'calls':2,'tokens':75}],'scope':'fixture'}
 page.route('**/*',lambda r:r.abort());page.set_content('<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font:14px sans-serif}.card{max-width:100%;min-width:0}button{height:38px}table{border-collapse:collapse}td,th{padding:6px}</style>'+str(card))
 page.evaluate("fixture=>{window.notices=[];window.calls97=0;window.fail97=false;window.ARKUIV71={notify:(m,k)=>{notices.push([m,k]);return{finish:(m,k)=>notices.push([m,k])}}};window.fetch=async()=>{calls97++;return window.fail97?Response.json({error:'Fixture failed'},{status:503}):Response.json(fixture)}}",fixture)
 boot=(root/'js/ark-performance-boot-v97.js').read_text('utf8');assert "import('/js/ark-performance-v97.js?v=97')" in boot
 module='data:text/javascript;base64,'+base64.b64encode((root/'js/ark-performance-v97.js').read_bytes()).decode('ascii')
 page.add_script_tag(content=boot.replace('/js/ark-performance-v97.js?v=97',module))
 assert page.evaluate('calls97')==0;page.locator('#ark97Measure').click();page.wait_for_function("notices.some(x=>x[1]==='ok')");assert page.evaluate('calls97')==1;assert '75' in page.locator('#ark97Results').inner_text();assert page.locator('#ark97Export').is_enabled()
 for width in (1650,768,390,320):
  page.set_viewport_size({'width':width,'height':900});assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
 page.evaluate('window.fail97=true');page.locator('#ark97Measure').click();page.wait_for_function("notices.some(x=>x[1]==='err')");assert page.locator('#ark97Export').is_disabled();assert not errors,errors
 print('PASS V97 Chromium Performance Lab: lazy import, manual request, success/error shared toast, export guarded, 4 widths (fixture).');b.close()
