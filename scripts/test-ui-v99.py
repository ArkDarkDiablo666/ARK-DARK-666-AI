"""V100: real browser geometry including atomic file creation group and shared toast renderer, isolated from network and storage.
The existing V98 test separately covers live IndexedDB persistence on an allowed origin.
"""
from pathlib import Path
from urllib.parse import urlsplit
import re, shutil, sys, os
try:
    from bs4 import BeautifulSoup
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP V99 Chromium: install playwright and beautifulsoup4.');sys.exit(0)
root=Path(__file__).resolve().parents[1]
soup=BeautifulSoup((root/'admin.html').read_text('utf-8'),'html.parser')
assert len(soup.select('#nbNewFileLang98'))==1 and len(soup.select('#nbNewFile'))==1
assert soup.select_one('.nb-create-file99 #nbNewFileLang98')
styles=[]
for tag in soup.find_all(['style','link']):
    if tag.name=='style':styles.append(tag.get_text())
    elif 'stylesheet' in tag.get('rel',[]):
        u=urlsplit(tag.get('href',''));p=root/u.path.lstrip('/')
        if not u.scheme and not u.netloc and p.is_file():styles.append(p.read_text('utf-8'))
# Use the exact Notebook markup and V94 runner toolbar HTML. No fake API response.
markup=soup.select_one('#arkNotebookV2');markup['class']=['ark20-ide'];markup['data-ark20-layout']='stack'
code=(root/'js/ark-notebook-v2.js').read_text('utf-8');runner=re.search(r"host\.innerHTML='([^']*)';\$\('arkNotebookV2'\)\.querySelector\('\.nb-docbar'\)",code)
assert runner
bar=soup.new_tag('div',id='nbProjectRunBarV94');bar.append(BeautifulSoup(runner.group(1),'html.parser'));markup.select_one('.nb-docbar').insert_after(bar)
# Supply dynamic wrapper normally installed by layout V20.
editor=markup.select_one('.nb-editor-host');results=markup.select_one('.nb-results');panes=soup.new_tag('div');panes['class']='ark20-panes';editor.insert_before(panes);panes.append(editor.extract());panes.append(results.extract())
with sync_playwright() as pw:
    exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
    if not exe and sys.platform=='win32':
        for base in (os.environ.get('PROGRAMFILES(X86)'),os.environ.get('PROGRAMFILES'),os.environ.get('LOCALAPPDATA')):
            if base:
                for tail in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
                    candidate=Path(base)/tail
                    if candidate.is_file():exe=str(candidate);break
            if exe:break
    if not exe and not Path(pw.chromium.executable_path).is_file():
        print('SKIP V99 Chromium: browser missing.');sys.exit(0)
    b=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1650,'height':900});page.route('**/*',lambda route:route.abort())
    page.set_content('<html><head><style>'+'\n'.join(styles)+'</style></head><body><main style="width:100%;min-width:0;padding:8px;box-sizing:border-box"><section id="v-quick-code">'+str(markup)+'</section></main></body></html>',wait_until='domcontentloaded')
    page.add_style_tag(content='*{animation:none!important;transition:none!important}')
    page.add_script_tag(content=(root/'js/ark-project-runtime-v94.js').read_text('utf-8'))
    page.evaluate('''()=>{const el=document.getElementById('nbNewFileLang98');const kit=window.ARKProjectRuntimeV94;for(const lang of kit.known)el.add(new Option(kit.labels(lang),lang));el.value='cpp';const ed=document.getElementById('nbLang');ed.add(new Option('Python','python'));ed.value='python';
    // The live Notebook inserts two more toolbar buttons when its cell UI is ready.
    for(const [id,label] of [['ark41OpenNotebook','Notebook'],['ark41AddText','+ Văn bản']]){const b=document.createElement('button');b.id=id;b.type='button';b.textContent=label;document.querySelector('#nbAddCell').before(b);}
    // Match the live button's icon width rather than testing text alone.
    const btn=document.querySelector('#nbNewFile');btn.insertAdjacentHTML('afterbegin','<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5z" fill="none" stroke="currentColor"/></svg>');}''')
    page.add_script_tag(content=(root/'js/ark-language-actions-v37.js').read_text('utf-8'))
    assert page.locator('#nbNewFile').inner_text()=='+ File'
    assert 'C++' in page.locator('#nbNewFile').get_attribute('title')
    assert page.locator('#nbLang').input_value()=='python'
    controls=['#nbProject','#nbNewFileLang98','#nbNewFile','#nbLang','#nbRun','#nbCheck','#nbSave','#nbRunProjectV94','#nbRefreshRuntimesV94']
    states=0
    aligned_states=0
    for theme in ['dark','light']:
        page.evaluate('(v)=>{document.documentElement.dataset.theme=v;document.body.dataset.theme=v}',theme)
        for width in [320,390,768,1280,1650]:
            page.set_viewport_size({'width':width,'height':900})
            sizes=page.evaluate('''ids=>({controls:ids.map(id=>{const r=document.querySelector(id).getBoundingClientRect();return {id,h:Math.round(r.height),left:r.left,right:r.right}}),overflow:document.documentElement.scrollWidth-innerWidth,direction:getComputedStyle(document.querySelector('.nb-main')).flexDirection})''',controls)
            assert sizes['overflow']<=1,(theme,width,sizes)
            assert all(x['h']==38 and x['left']>=-1 and x['right']<=width+1 for x in sizes['controls']),(theme,width,sizes)
            if width<=700:assert sizes['direction']=='column',(theme,width,sizes)
            states+=1
    # V100: the entire creation group is one toolbar item. Exercise long options,
    # narrow containers inside wide viewports, and both actual theme tokens.
    for theme in ['dark','light']:
        page.evaluate('(v)=>{document.documentElement.dataset.theme=v;document.body.dataset.theme=v}',theme)
        for width in [280,320,390,480,620,700,768,980,1024,1280,1440,1650,1920]:
            page.set_viewport_size({'width':width,'height':900})
            for parent_width in [None, max(240,width-124)]:
                page.locator('main').evaluate("(e,w)=>e.style.width=w===null?'100%':w+'px'",parent_width)
                for value in ['', 'cpp','csharp.net']:
                    page.locator('#nbNewFileLang98').select_option(value)
                    rects=page.evaluate('''()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,cy:r.y+r.height/2}};const group=document.querySelector('.nb-create-file99'),toolbar=group.parentElement;return {group:rect(group),bar:rect(toolbar),items:[...group.children].map(rect),overflow:document.documentElement.scrollWidth-innerWidth}}''')
                    g,t,items=rects['group'],rects['bar'],rects['items']
                    label,select,button=items
                    assert max(x['cy'] for x in items)-min(x['cy'] for x in items)<=1,(theme,width,parent_width,value,rects)
                    assert abs(select['h']-38)<=1 and abs(button['h']-38)<=1,(theme,width,rects)
                    assert label['right']<=select['x']+1 and select['right']<=button['x']+1,(theme,width,rects)
                    assert all(x['x']>=g['x']-1 and x['right']<=g['right']+1 and x['w']>0 for x in items),(theme,width,rects)
                    assert g['x']>=t['x']-1 and g['right']<=t['right']+1 and rects['overflow']<=1,(theme,width,rects)
                    aligned_states+=1
    page.locator('main').evaluate("e=>e.style.width='100%'")
    page.set_viewport_size({'width':1650,'height':900})
    # The Notebook must not alter the common confirmation when another Admin tab opens one.
    page.add_script_tag(content=(root/'js/ark-ui-v71.js').read_text('utf-8'))
    page.evaluate("()=>{window.result99=null;ARKUIV71.ask('Xóa main.py?\\nGiữ helper.cpp.',{danger:true,ok:'Xóa và đổi ngôn ngữ'}).then(v=>window.result99=v)}")
    ask=page.locator('#toasts .toast.ask');ask.wait_for()
    def appearance():return ask.evaluate("e=>({background:getComputedStyle(e).backgroundImage,border:getComputedStyle(e).borderColor,icon:getComputedStyle(e.querySelector('.ti')).color})")
    before=appearance();page.locator('#arkNotebookV2').evaluate("e=>e.classList.remove('ark20-ide')")
    assert appearance()==before,(before,appearance())
    ask.locator('.dlg-c').click();page.wait_for_function('result99===false')
    page.evaluate("()=>{window.result99=null;ARKUIV71.ask('Tạo file mới',{input:true,def:'helper.cpp',ok:'Tạo'}).then(v=>window.result99=v)}")
    page.locator('#toasts .dlg-i').fill('module.cpp');page.locator('#toasts .dlg-ok').click();page.wait_for_function("result99==='module.cpp'")
    page.evaluate("()=>{const h=ARKUIV71.notify('Đang lưu','run',0);h.finish('Không lưu được','err',9000);h.finish('Không được báo thành công','ok')}")
    assert page.locator('#toasts .toast').count()==1
    assert page.locator('#toasts .tm').inner_text()=='Không lưu được'
    b.close()
print(f'PASS V100 Chromium: {aligned_states} grouped-control states + {states} original states, 38px controls, independent file creation label, shared dialog theme, cancellation and one terminal error. Network/IndexedDB are covered separately.')
