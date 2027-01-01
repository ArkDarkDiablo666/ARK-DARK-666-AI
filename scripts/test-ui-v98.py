from pathlib import Path
import shutil,sys
try:
    from playwright.sync_api import sync_playwright
    from bs4 import BeautifulSoup
except ImportError:
    print('SKIP V98 Chromium: install playwright and beautifulsoup4.');sys.exit(0)
root=Path(__file__).resolve().parents[1]
soup=BeautifulSoup((root/'admin.html').read_text('utf-8'),'html.parser')
markup=str(soup.select_one('#arkNotebookV2'))
css=(root/'css/ark-compiler-v94.css').read_text('utf-8')
with sync_playwright() as pw:
    exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
    if not exe and not Path(pw.chromium.executable_path).is_file(): print('SKIP V98 Chromium: browser missing.');sys.exit(0)
    browser=pw.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1280,'height':900})
    page.route('**/*',lambda route: route.fulfill(status=200,content_type='text/html',body='<html><head><style>'+css+'</style></head><body>'+markup+'</body></html>') if route.request.url=='http://localhost:19798/' else route.abort())
    def boot():
        page.goto('http://localhost:19798/')
        page.evaluate("""()=>{window.notices98=[];window.answer98=null;window.ask98=[];window.ARKAdminToast=(m,k)=>notices98.push([m,k]);window.ARKAdminAsk=async(m,o)=>{ask98.push([m,o]);return answer98};window.fetch=async()=>new Response(JSON.stringify({configured:true,languages:[{language:'python',version:'3.12.0'},{language:'cpp',version:'12.0.0'}],expected:['python','cpp','java'],available:['python','cpp'],choices:{python:['3.12.0']}}),{status:200});}""")
        for p in ['js/ark-project-runtime-v94.js','js/ark-notebook-v2.js']:
            page.add_script_tag(content=(root/p).read_text('utf-8'))
        page.wait_for_function("window.ARKNotebookBridgeV7 && document.querySelector('#nbLang').options.length>10 && document.querySelector('#nbRunnerInfo').textContent.includes('runtime') && document.querySelector('#nbNewFileLang98').options.length>10 && document.querySelector('#nbDocName').textContent.includes('.py')")
    boot()
    page.locator('#nbCode').fill('print("unsaved Python")')
    page.locator('#nbNewFileLang98').select_option('cpp');page.evaluate("window.answer98='helper.cpp'")
    page.locator('#nbNewFile').click()
    page.wait_for_function("window.ARKNotebookBridgeV7.get(false).files.some(f=>f.path==='helper.cpp') && notices98.some(x=>x[0].includes('Đã tạo helper.cpp'))")
    assert page.locator('#nbLang').input_value()=='python'
    assert page.locator('#nbCode').input_value()=='print("unsaved Python")'
    assert not any(' · ' in label for label in page.locator('#nbLang option').all_text_contents())
    page.evaluate('window.answer98=false');page.locator('#nbLang').select_option('java')
    page.wait_for_function("notices98.some(x=>x[0].includes('Đã hủy đổi ngôn ngữ'))")
    assert page.locator('#nbLang').input_value()=='python'
    assert page.evaluate("ARKNotebookBridgeV7.get(false).files.some(f=>f.path==='main.py')")
    page.evaluate('window.answer98=true');page.locator('#nbLang').select_option('java')
    page.wait_for_function("notices98.some(x=>x[0].includes('Đã chuyển sang Java'))")
    assert page.locator('#nbLang').input_value()=='java'
    assert page.evaluate("ARKNotebookBridgeV7.get(false).files.some(f=>f.path==='helper.cpp')&&!ARKNotebookBridgeV7.get(false).files.some(f=>f.path==='main.py')")
    assert page.locator('#nbCode').input_value().startswith('public class Main')
    assert page.evaluate("ask98.at(-1)[0].includes('main.py')&&!ask98.at(-1)[0].includes('helper.cpp')")
    page.evaluate("ARKNotebookBridgeV7.open('helper.cpp')")
    assert page.locator('#nbLang').input_value()=='cpp'
    assert page.evaluate("ARKNotebookBridgeV7.get(false).files.some(f=>f.path==='src/Main.java')")
    assert page.locator('#nbNewFileLang98').evaluate('(e)=>Math.round(e.getBoundingClientRect().height)')==38
    # Confirm actual persistence from IndexedDB, not just DOM.
    paths=page.evaluate("""async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('ark-notebook-v2');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});return await new Promise(resolve=>{const r=db.transaction('projects','readonly').objectStore('projects').getAll();r.onsuccess=()=>{const data=r.result[0].files.map(f=>f.path);db.close();resolve(data)}})}""")
    assert 'helper.cpp' in paths and 'src/Main.java' in paths and 'main.py' not in paths,paths
    browser.close()
print('PASS V98 Chromium: actual notebook UI, separate create language, confirm/cancel, opening existing mixed file, clean labels and IndexedDB persistence.')
