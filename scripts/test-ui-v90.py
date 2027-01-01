"""V90 geometry and clipboard regressions. Browser tests never call a live API."""
from pathlib import Path
import os, shutil, sys
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
read=lambda n:(ROOT/n).read_text(encoding='utf-8-sig')
# V96: validate real local asset identities and execution order, independently
# of cache-busting query strings. Runs even when Playwright is unavailable.
from html.parser import HTMLParser
from urllib.parse import urljoin

class AssetParser(HTMLParser):
    def __init__(self, page):
        super().__init__(convert_charrefs=True)
        self.page=page
        self.assets=[]
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=='script' and attrs.get('src'):
            key='src'
        elif tag=='link' and 'stylesheet' in (attrs.get('rel') or '').lower().split() and attrs.get('href'):
            key='href'
        else:
            return
        url=urlsplit(urljoin('https://ark-fixture.invalid/'+self.page,attrs[key]))
        if url.scheme!='https' or url.netloc!='ark-fixture.invalid':
            return
        self.assets.append((tag,url.path.lstrip('/'),attrs))

def assets(page, html):
    parser=AssetParser(page);parser.feed(html);parser.close();return parser.assets

def require_one(entries, tag, path):
    matches=[(i,attr) for i,(kind,name,attr) in enumerate(entries) if kind==tag and name==path]
    assert len(matches)==1, f'{path}: expected one local {tag}, found {len(matches)}'
    return matches[0]

def require_order(entries, before, after):
    i,a=require_one(entries,'script',before)
    j,b=require_one(entries,'script',after)
    assert i<j, f'{before} must appear before {after}'
    for path,attr in ((before,a),(after,b)):
        assert 'async' not in attr, f'{path}: async breaks guaranteed clipboard order'
        assert (attr.get('type') or '').lower() in ('','text/javascript','application/javascript'), f'{path}: expected classic script'
        assert 'nomodule' not in attr, f'{path}: nomodule disables script in modern browsers'
    assert 'defer' not in a or 'defer' in b, f'{before}: deferred helper cannot precede blocking consumer'

def assert_assets(page, html):
    entries=assets(page,html)
    require_one(entries,'link','css/ark-layout-v90.css')
    assert ('ark-user-panels-'+'v89.') not in html,page
    for path in ('css/ark-layout-v90.css',):
        assert (ROOT/path).is_file(),f'{page}: missing {path}'
    consumers={'index.html':'js/attachments.js','admin.html':'js/ark-repair-v71.js'}
    if page in consumers:
        helper='js/ark-clipboard-v90.js'; consumer=consumers[page]
        require_order(entries,helper,consumer)
        for path in (helper,consumer):
            assert (ROOT/path).is_file(),f'{page}: missing {path}'

for name in ('index.html','admin.html','ark-workspace-v65.html'):
    assert_assets(name,read(name))
# Guard the regression itself, including wrong script order, duplicates,
# asynchronous execution, comments and a version bump or unversioned assets.
helper='/js/ark-clipboard-v90.js'
consumer='/js/ark-repair-v71.js'
style='<link rel="stylesheet" href="/css/ark-layout-v90.css?v=96">'
def tag(path,extra='defer'):
    return f'<script {extra} src="{path}"></script>'
assert_assets('admin.html',style+tag(helper+'?v=90')+tag(consumer+'?v=91'))
assert_assets('admin.html',style+tag(helper+'?v=100')+tag(consumer))
for bad in (tag(consumer)+tag(helper),tag(helper)+tag(consumer)+tag(helper),
            tag(helper,'async')+tag(consumer),tag(helper)+tag(consumer,''),
            '<!--'+tag(helper)+'-->'+tag(consumer),tag(helper)+tag(consumer,'type="module"')):
    try:
        assert_assets('admin.html',style+bad)
    except AssertionError:
        pass
    else:
        raise AssertionError('Invalid clipboard loading accepted: '+bad)
assert 'image=imageFile,rev=selection' in read('js/ark-repair-v71.js')
assert 'ARKClipboardV90' in read('js/attachments.js')
print('PASS V90: actual child/parent/Workspace assets, clipboard load order, V89 inactive.')
if '--static-only' in sys.argv:
    sys.exit(0)
try:
    from bs4 import BeautifulSoup
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP V90 Chromium: install playwright beautifulsoup4 and chromium; static checks only.');sys.exit(0)
def markup(name):
    soup=BeautifulSoup(read(name),'html.parser')
    for tag in soup.find_all('script'):tag.decompose()
    for tag in soup.find_all('link'):
        u=urlsplit(tag.get('href',''));f=ROOT/u.path.lstrip('/')
        if 'stylesheet' in tag.get('rel',[]) and not u.scheme and not u.netloc and f.is_file():
            style=soup.new_tag('style');style.string=f.read_text(encoding='utf-8-sig');tag.replace_with(style)
        else:tag.decompose()
    for fr in soup.find_all('iframe'):fr.attrs.pop('src',None)
    return str(soup)

def executable(p):
    exe=next((shutil.which(n) for n in ('chromium','chromium-browser','google-chrome') if shutil.which(n)),None)
    if not exe and sys.platform=='win32':
        for base in (os.environ.get('PROGRAMFILES(X86)'),os.environ.get('PROGRAMFILES'),os.environ.get('LOCALAPPDATA')):
            if base:
                for tail in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
                    candidate=Path(base)/tail
                    if candidate.is_file():return str(candidate)
    return exe or (p.chromium.executable_path if Path(p.chromium.executable_path).is_file() else None)

# Deliberately measure actual rectangles and compare neighboring cards. No
# heuristic class assignment; actual CSS and HTML are loaded from repository.
MEASURE='''(sel)=>{const p=document.querySelector(sel),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};const grids=[...p.querySelectorAll('.ark80-grid,.grid')];if(p.matches('.ark80-grid,.grid'))grids.unshift(p);const rows=grids.filter(visible).map(g=>[...g.children].filter(e=>e.matches('article')&&visible(e)).map(rect));const buttons=[...p.querySelectorAll('.ark80-actions > button,.ark71-actions > button,.actions > button,.ark69-actions > button')].filter(visible).map(e=>({id:e.id,...rect(e)}));const checks=[...p.querySelectorAll('input[type=checkbox],input[type=radio]')].filter(visible).map(e=>rect(e).w);return {width:innerWidth,overflow:Math.max(0,p.scrollWidth-p.clientWidth),rows,buttons,checks};}'''
def assert_geometry(out,tag,check_pairs=True):
    assert out['overflow']<=2,(tag,'overflow',out['overflow'])
    assert all(12<=w<=20 for w in out['checks']),(tag,'checkbox',out['checks'])
    for b in out['buttons']:
        assert b['h']>=37,(tag,'button height',b)
        assert b['x']>=-1 and b['right']<=out['width']+2,(tag,'clipped button',b)
    if check_pairs:
        for cards in out['rows']:
            for i,a in enumerate(cards):
                for b in cards[i+1:]:
                    if abs(a['y']-b['y'])<2:
                        assert abs(a['w']-b['w'])<2 and abs(a['h']-b['h'])<2,(tag,'unequal cards',a,b)

with sync_playwright() as p:
    exe=executable(p)
    if not exe:print('SKIP V90 Chromium: browser executable missing.');sys.exit(0)
    browser=p.chromium.launch(executable_path=exe,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    context=browser.new_context(viewport={'width':1650,'height':900})
    context.route('**/*',lambda route:route.abort())
    page=context.new_page();page.set_content(markup('index.html'),wait_until='domcontentloaded');page.add_style_tag(content='*{transition:none!important;animation:none!important}')
    modes=['documents','data','marketing','audio','research','library']; count=0
    for embedded in (False,True):
        for theme in ('dark','light'):
            for width in (1650,1360,1024,768,390,320):
                page.set_viewport_size({'width':width,'height':900})
                for mode in modes:
                    page.evaluate('''({mode,theme,embedded})=>{let h=document.documentElement;h.dataset.theme=theme;h.dataset.ark80Tab=mode;if(embedded)h.dataset.ark57Embedded='suite';else delete h.dataset.ark57Embedded;document.getElementById('ark80Suite').hidden=false;for(const p of document.querySelectorAll('#ark80Suite>section'))p.hidden=p.id!=='ark80-'+mode;const n=document.getElementById('ark80ResearchResults');if(!n.childElementCount){const a=document.createElement('div');a.className='ark80-result';a.textContent='https://example.com/'+('long_source_name_'.repeat(24));n.append(a);}}''',{'mode':mode,'theme':theme,'embedded':embedded})
                    out=page.evaluate(MEASURE,'#ark80-'+mode);assert_geometry(out,(embedded,theme,width,mode));count+=1
                    if mode=='documents':
                        assert page.locator('#ark80-documents > article').count()==4
    print(f'PASS V90: {count} User/embedded theme and viewport states, equal row cards, actions and long result.')
    page.close()
    # Actual handler from attachments.js, with the existing upload function spied.
    page=context.new_page();page.set_content(markup('index.html'),wait_until='domcontentloaded')
    page.evaluate("""()=>{delete document.documentElement.dataset.ark80Tab;document.documentElement.dataset.mode='chat';document.getElementById('ark80Suite').hidden=true;document.getElementById('shell').hidden=false;window.$=id=>document.getElementById(id);window.paste90=[];window.addFiles=fs=>paste90.push(fs.map(f=>({name:f.name,type:f.type,size:f.size})));window.fire90=(target,data)=>{const e=new Event('paste',{bubbles:true,cancelable:true});Object.defineProperty(e,'clipboardData',{value:data});target.dispatchEvent(e);return e.defaultPrevented};}""")
    page.add_script_tag(content=read('js/ark-clipboard-v90.js'))
    attach=read('js/attachments.js');start=attach.index('document.addEventListener("paste", (e) => {');end=attach.index('\n  });',start)+len('\n  });')
    page.add_script_tag(content=attach[start:end])
    assert page.evaluate("""()=>fire90(document.body,{files:[],items:[{kind:'file',getAsFile:()=>new File(['image'],'clipboard.png',{type:'image/png'})}]})""")
    assert page.evaluate("""()=>fire90(document.getElementById('prompt'),{files:[new File(['image'],'clipboard.png',{type:'image/png'})]})""")
    assert page.evaluate("paste90.length===2 && paste90[0][0].name!==paste90[1][0].name")
    assert not page.evaluate("""()=>fire90(document.getElementById('prompt'),{files:[],items:[{kind:'string'}]})""")
    page.evaluate("document.getElementById('loginOv').hidden=false")
    assert not page.evaluate("""()=>fire90(document.body,{files:[new File(['image'],'clipboard.png',{type:'image/png'})]})""")
    page.evaluate("document.getElementById('loginOv').hidden=true;document.documentElement.dataset.ark80Tab='documents';document.getElementById('ark80Suite').hidden=false")
    assert not page.evaluate("""()=>fire90(document.body,{files:[new File(['image'],'clipboard.png',{type:'image/png'})]})""")
    assert page.evaluate('paste90.length===2')
    print('PASS V90: actual Chat paste handler accepts prompt/body and files/items, unique screenshot names; text, modal and other modes untouched.')
    page.close()
    # Admin actual outer markup and actual iframe document. Do not use live login.
    page=context.new_page();page.set_content(markup('admin.html'),wait_until='domcontentloaded')
    page.evaluate('''()=>{const app=document.getElementById('app');app.hidden=false;app.style.removeProperty('display');document.getElementById('login').hidden=true;document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-user-suite');document.documentElement.dataset.ark57Suite='1';}''')
    child=page.locator('#arkUsFrame').content_frame
    fr=page.locator('#arkUsFrame').element_handle().content_frame();fr.set_content(markup('index.html'),wait_until='domcontentloaded')
    fr.evaluate('''()=>{document.documentElement.dataset.ark57Embedded='suite';document.documentElement.dataset.ark80Tab='documents';document.getElementById('ark80Suite').hidden=false;for(const p of document.querySelectorAll('#ark80Suite>section'))p.hidden=p.id!=='ark80-documents';}''')
    assert_geometry(fr.evaluate(MEASURE,'#ark80-documents'),'actual iframe')
    assert page.locator('#arkUsTabs button[data-us-mode]').count()==11
    print('PASS V90: actual Admin iframe renders child layout, all 11 tab controls remain.')
    page.close()
    # All 11 Workspace panels, including selected/hidden project details.
    page=context.new_page();page.set_content(markup('ark-workspace-v65.html'),wait_until='domcontentloaded');count=0
    for width in (1650,1024,768,390,320):
        page.set_viewport_size({'width':width,'height':900})
        for theme in ('dark','light'):
            for panel in ('work','research','projects','artifacts','data','schedule','voice','cloudwork','knowledge','live','cloud'):
                page.evaluate('''({panel,theme})=>{document.documentElement.dataset.theme=theme;document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!==panel);const p=document.querySelector('[data-panel="'+panel+'"]');p.querySelectorAll('details.ark67-legacy').forEach(x=>x.open=true);for(const x of p.querySelectorAll('pre'))if(!x.textContent)x.textContent='Long output '+('long_file_name_'.repeat(24));}''',{'panel':panel,'theme':theme})
                assert_geometry(page.evaluate(MEASURE,'[data-panel="'+panel+'"]'),(width,theme,panel));count+=1
    print(f'PASS V90: {count} Workspace panel/theme/viewport states with equal cards and control geometry.')
    page.close()
    # Specific bug: real repair module + shared clipboard + shared toast renderer.
    page=context.new_page();page.set_content(markup('admin.html'),wait_until='domcontentloaded')
    page.evaluate('''()=>{document.getElementById('app').hidden=false;document.getElementById('app').style.removeProperty('display');document.getElementById('login').hidden=true;document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-studio');document.getElementById('v-studio').dataset.arkWorkflow='github';window.calls90=[];window.fetch=async(u,o)=>{calls90.push(JSON.parse(o.body));return Response.json({text:JSON.stringify({analysis:'fixture',edits:[],tests:[]}),model:'fixture'});};}''')
    for name in ('js/ark-ui-v71.js','js/ark-clipboard-v90.js','js/ark-repair-v71.js'):
        page.add_script_tag(content=read(name))
    for width in (1650,1360,1024,768,390,320):
        page.set_viewport_size({'width':width,'height':900})
        out=page.evaluate('''()=>{const r=id=>{let t=document.getElementById(id).getBoundingClientRect();return {w:t.width,h:t.height,b:t.bottom,y:t.y}};return {model:r('ark71Model'),load:r('ark71Models'),run:r('ark71Run'),image:r('ark71Image'),source:r('ark71Source'),folder:r('ark71Folder'),overflow:document.getElementById('arkFixV71').scrollWidth-document.getElementById('arkFixV71').clientWidth}}''')
        assert out['overflow']<=2,(width,out)
        assert all(37<=out[k]['h']<=40 for k in ('model','image','source','folder')),(width,out)
        if width>900:assert abs(out['model']['b']-out['load']['b'])<2 and abs(out['model']['b']-out['run']['b'])<2 and abs(out['load']['h']-out['run']['h'])<2,(width,out)
    page.set_viewport_size({'width':1650,'height':900})
    page.evaluate('''()=>{const s=document.getElementById('ark71Model');s.append(new Option('Fixture','fixture'));s.value='fixture';s.dispatchEvent(new Event('change'));document.getElementById('ark71Goal').value='Kiểm tra ảnh';document.getElementById('ark71Goal').dispatchEvent(new Event('input'));window.png90=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0));window.fire90=(target,data,type='paste')=>{const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(e,type==='drop'?'dataTransfer':'clipboardData',{value:data});target.dispatchEvent(e);return e.defaultPrevented};}''')
    assert not page.evaluate('''()=>fire90(document.getElementById('ark71Goal'),{files:[],items:[{kind:'string',type:'text/plain'}]})''')
    assert page.evaluate('''()=>{const d=new DataTransfer();d.items.add(new File([png90],'screenshot.png',{type:'image/png'}));return fire90(document.getElementById('ark71Goal'),d)}''')
    page.wait_for_function("!document.getElementById('ark71Preview').hidden && document.getElementById('ark71Preview').naturalWidth>0 && document.getElementById('ark71ImageInfo').textContent.includes('Chưa gửi lên model')")
    assert page.evaluate('calls90.length')==0
    # Items fallback + oversized/invalid inputs preserve last valid image.
    assert page.evaluate('''()=>fire90(document.getElementById('ark71ImageZone'),{files:[],items:[{kind:'file',getAsFile:()=>new File([png90],'item.png',{type:'image/png'})}]})''')
    page.wait_for_function("document.getElementById('ark71Preview').naturalWidth>0 && document.getElementById('ark71ImageInfo').textContent.includes('Chưa gửi lên model')")
    assert page.evaluate('''()=>fire90(document.getElementById('ark71Goal'),{files:[new File([new Uint8Array(5*1024*1024+1)],'large.png',{type:'image/png'})]})''')
    assert page.locator('#ark71ImageInfo').inner_text().find('Chưa gửi lên model')>=0
    page.locator('#ark71Run').click();page.locator('#toasts .dlg-c').click();page.wait_for_function("!document.getElementById('ark71Run').disabled")
    assert page.evaluate('calls90.length')==0
    page.locator('#ark71Run').click();page.locator('#toasts .dlg-ok').click();page.wait_for_function('calls90.length===1')
    sent=page.evaluate('calls90[0].files[0]');assert sent['kind']=='image' and sent['mime']=='image/png' and sent['data'].startswith('iVBORw0KGgo')
    page.wait_for_function("!document.getElementById('ark71Run').disabled")
    page.locator('#ark71ImageClear').click();assert page.locator('#ark71Preview').is_hidden();assert page.locator('#ark71ImageClear').is_disabled()
    # File picker and drop paths use the same state; no additional AI call.
    page.locator('#ark71Image').set_input_files({'name':'selected.png','mimeType':'image/png','buffer':__import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=')})
    page.wait_for_function("document.getElementById('ark71Preview').naturalWidth>0 && document.getElementById('ark71ImageInfo').textContent.includes('Chưa gửi lên model')")
    assert page.evaluate('''()=>fire90(document.getElementById('ark71ImageZone'),{files:[new File([png90],'dropped.png',{type:'image/png'})]},'drop')''')
    page.wait_for_function("document.getElementById('ark71ImageInfo').textContent.includes('dropped.png')")
    assert page.evaluate('calls90.length')==1
    page.evaluate("document.getElementById('v-studio').hidden=true")
    assert not page.evaluate('''()=>fire90(document.getElementById('ark71Goal'),{files:[new File([png90],'ignored.png',{type:'image/png'})]})''')
    print('PASS V90: repair button/file geometry at six widths, paste/files/items/drop, reject oversized, cancel, confirmation sends actual bytes, clear, inactive panel; real shared toast/confirm, mocked provider.')
    browser.close()
