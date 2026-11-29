"""Read-only layout audit against actual ARK local/staging; optional saved Playwright login state."""
import argparse,json,os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

def run(url,report,state):
 results=[]
 with sync_playwright() as p:
  exe=os.environ.get('ARK_CHROMIUM') or shutil.which('chromium')
  browser=p.chromium.launch(headless=True,args=['--no-sandbox'],**({'executable_path':exe} if exe else {}))
  for w in (320,360,390,430,768,1440):
   context=browser.new_context(viewport={'width':w,'height':844},is_mobile=w<500,has_touch=w<500,**({'storage_state':state} if state else {}));page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   try:
    page.goto(url,wait_until='domcontentloaded',timeout=30000);page.wait_for_timeout(500)
    ids=['initial']
    if page.locator('#modesBox').count():ids += page.locator('#modesBox button[id]').evaluate_all('(nodes)=>nodes.filter(x=>!x.hidden).map(x=>x.id)')
    if page.locator('#tabs').count():ids+=['arkQuizAdminTab'] if page.locator('#arkQuizAdminTab').is_visible() else []
    for id in ids:
     try:
      if id!='initial':
       loc=page.locator('#'+id)
       if not loc.is_visible() and page.locator('#modeMenu').is_visible():page.locator('#modeMenu').click(timeout=2500)
       loc.click(timeout=3000);page.wait_for_timeout(300)
      d=page.evaluate('''()=>{const d=document.documentElement;const bad=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&(r.right>innerWidth+2||r.left< -2)}).slice(0,30).map(e=>({tag:e.tagName,id:e.id,cls:typeof e.className==='string'?e.className:''}));const fields=[...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]),textarea,select')].filter(e=>e.getBoundingClientRect().width>0&&getComputedStyle(e).visibility==='visible'&&parseFloat(getComputedStyle(e).fontSize)<16).slice(0,30).map(e=>e.id||e.name||e.tagName);const before=scrollY;scrollTo(0,Math.max(0,d.scrollHeight-innerHeight));const reached=scrollY;scrollTo(0,before);return {width:d.clientWidth,scrollWidth:d.scrollWidth,scrollHeight:d.scrollHeight,viewport:innerHeight,scrollReached:reached,overflowCandidates:bad,smallFields:fields,font:getComputedStyle(document.body).fontFamily,quizPanel:!!document.getElementById('arkQuizPanel')?.offsetHeight,adminPanel:!!document.getElementById('v-ark-quiz-admin')?.offsetHeight};}''')
      # Overflow candidates include intentionally clipped code/menus; manual review needed.
      warning=bool(errors or d['scrollWidth']>d['width']+2 or (w<500 and d['smallFields']) or (d['scrollHeight']>d['viewport']+2 and d['scrollReached']==0));results.append({'width':w,'tab':id,'layout':d,'jsErrors':errors[:],'status':'CHECK' if warning else 'PASS_LAYOUT_ONLY'})
     except Exception as e:results.append({'width':w,'tab':id,'status':'CHECK','error':str(e)[:300]})
   except Exception as e:results.append({'width':w,'status':'CHECK','error':str(e)[:300]})
   finally:context.close()
  browser.close()
 Path(report).write_text(json.dumps({'scope':'Live layout only; authentication and actual quiz flows not inferred from layout','checks':results},ensure_ascii=False,indent=2),encoding='utf8');print('Report:',report)
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('--url',required=True);a.add_argument('--report',required=True);a.add_argument('--storage-state',help='Optional private Playwright storage state; never commit this file');args=a.parse_args();run(args.url,args.report,args.storage_state)
