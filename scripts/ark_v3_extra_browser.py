from pathlib import Path
import json,shutil
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
bank=json.loads((root/'data/ark-quiz-bank.json').read_text(encoding='utf8'))
css=(root/'css/ark-quiz.css').read_text(encoding='utf8')+(root/'css/ark-mobile-safe.css').read_text(encoding='utf8')
js=(root/'js/ark-quiz.js').read_text(encoding='utf8')
html='''<html data-theme="dark" data-ark-mobile-safe><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--accent:#3478ee;--bg:#111;--ink:#eee}body{margin:0;color:#eee;background:#111}header{background:#111;padding:10px}'''+css+'''</style></head><body><header class="top"><div id="modesBox"><button>Chat</button></div></header><div id="shell"></div><script>Object.defineProperty(window,'localStorage',{value:{getItem:k=>k==='ptv_gid'?'token':null}});let status=200;const bank='''+json.dumps(bank,ensure_ascii=False).replace('</','<\\/')+''';window.fetch=async(url,opt)=>new Response(JSON.stringify(status!==200?{error:'test error'}:opt.method==='PUT'?{revision:1}:{bank,owner:'test',version:1,latest:1,versions:[1],revision:0,state:{history:[],bookmarks:[],session:null}}),{status});</script><script>'''+js+'''</script></body></html>'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
 for width in (390,1440):
  page=b.new_page(viewport={'width':width,'height':800});page.set_default_timeout(5000);page.set_content(html);page.locator('#arkQuizTab').click();page.get_by_role('heading',name='Trắc nghiệm XLA').wait_for();page.locator('#arkQuizPanel input[type=number]').first.fill('500');page.get_by_role('button',name='Bắt đầu làm bài').click();assert page.locator('.aq-map button').count()==25;page.get_by_label('Số câu cần đến').fill('500');page.get_by_role('button',name='Đến câu').click();assert page.locator('.aq-map .current').inner_text()=='500';assert page.locator('.aq-map button').count()==25;assert page.locator('.aq-map').evaluate('(e)=>getComputedStyle(e).overflowY')=='visible';assert page.locator('#arkQuizPanel').evaluate('(e)=>getComputedStyle(e).getPropertyValue("--aq-accent").trim()')=='#3478ee';assert page.evaluate('document.documentElement.scrollWidth')<=width+1;page.close();print('[PASS] 500 question pagination, jump, theme, no nested scroll '+str(width))
 for status in (401,503):
  page=b.new_page();page.set_content(html);page.evaluate(f'status={status}');page.locator('#arkQuizTab').click();page.get_by_role('heading',name='Không mở được Quiz').wait_for();assert page.get_by_role('button',name='Đăng nhập',exact=True).count()==(1 if status==401 else 0);page.close();print('[PASS] HTTP '+str(status)+' login button condition')
 b.close()
