#!/usr/bin/env python3
"""Real staging browser journeys using operator-reviewed synthetic test fixtures.
Requires a separate staging origin and test session; never uses production accounts.
"""
import argparse,json,os,re,sys,time,urllib.parse
from pathlib import Path
TABS={'chat','image','video','code','movie','docs','data','marketing','audio','research','library','admin'}

def req(v,m):
    if not v:raise ValueError(m)
def origin(s):
    u=urllib.parse.urlsplit(s);req(u.scheme=='https' and u.hostname and not u.port and not u.username and not u.password and not u.query and not u.fragment and u.path in ('','/'),'Exact HTTPS origin required');return 'https://'+u.hostname

def validate(d):
    req(isinstance(d,dict) and d.get('schema')=='ark105-staging-journeys' and isinstance(d.get('journeys'),list),'Invalid reviewed journey fixture');rows=d['journeys'];req(len(rows)==len(TABS) and {x.get('tab') for x in rows}==TABS,'All 11 User tabs and Admin must have journeys')
    for x in rows:
        req(set(x)=={'tab','page','steps'} and x['page']==('/admin.html' if x['tab']=='admin' else '/index.html'),'Unexpected page');steps=x['steps'];req(isinstance(steps,list) and 2<=len(steps)<=20,'Bound each journey to 2-20 steps')
        seen_action=False;seen_assertion=False
        for s in steps:
            req(isinstance(s,dict) and s.get('op') in ('click','fill','select','assert-visible','assert-text','assert-nonempty') and isinstance(s.get('selector'),str) and 0<len(s['selector'])<=300,'Invalid journey step')
            op=s['op'];req(set(s)<= {'op','selector','value','timeoutMs'} and type(s.get('timeoutMs',15000)) is int and 100<=s.get('timeoutMs',15000)<=120000,'Invalid step timeout')
            if op in ('fill','select','assert-text'):req(isinstance(s.get('value'),str) and 0<len(s['value'])<=2000,'Required synthetic value')
            if op in ('click','fill','select'):seen_action=True
            elif seen_action:seen_assertion=True
        req(seen_action and seen_assertion,'Require action plus subsequent output assertion')
    return rows

def run(fixture,storage=None):
    from playwright.sync_api import sync_playwright
    req(os.environ.get('ARK105_ALLOW_LIVE_SMOKE')=='1','Explicit live staging test authorization required')
    stage=origin(os.environ.get('ARK105_STAGING_ORIGIN',''));prod=origin(os.environ.get('ARK105_PRODUCTION_ORIGIN',''));req(stage!=prod,'Staging cannot be production')
    req(fixture.is_file() and not fixture.is_symlink() and fixture.stat().st_size<200000,'Fixture missing/oversized');rows=validate(json.loads(fixture.read_text('utf-8-sig')))
    if storage:req(storage.is_file() and not storage.is_symlink() and storage.stat().st_size<2000000,'Invalid staging test storage state')
    report=[]
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        # Credentials are confined to the test profile. No screenshot, response body or session dump.
        context=browser.new_context(**({'storage_state':str(storage)} if storage else {}),service_workers='block')
        try:
            for row in rows:
                page=context.new_page();start=time.monotonic();errors=[];page.on('pageerror',lambda _:errors.append(True))
                # Restrict top-level navigations to the exact staging origin; block production requests.
                def route(r):
                    url=urllib.parse.urlsplit(r.request.url);target=url.scheme+'://'+url.netloc
                    if target==prod or r.request.is_navigation_request() and target!=stage:r.abort()
                    else:r.continue_()
                page.route('**/*',route)
                passed=False
                try:
                    response=page.goto(stage+row['page'],wait_until='domcontentloaded',timeout=30000);req(response and response.status==200 and page.url.startswith(stage+'/'),'Staging navigation failed')
                    for step in row['steps']:
                        l=page.locator(step['selector']);op=step['op'];timeout=step.get('timeoutMs',15000)
                        if op=='click':l.click(timeout=timeout)
                        elif op=='fill':l.fill(step['value'],timeout=timeout)
                        elif op=='select':l.select_option(step['value'],timeout=timeout)
                        elif op=='assert-visible':l.wait_for(state='visible',timeout=timeout)
                        elif op=='assert-text':
                            from playwright.sync_api import expect
                            expect(l).to_contain_text(step['value'],timeout=timeout)
                        else:
                            from playwright.sync_api import expect
                            expect(l).to_have_text(re.compile(r'\S'),timeout=timeout)
                        req(page.url.startswith(stage+'/'),'Unexpected navigation')
                    req(not errors,'Browser JavaScript error');passed=True
                except Exception:passed=False
                finally:page.close()
                report.append({'tab':row['tab'],'passed':passed,'ms':round((time.monotonic()-start)*1000)})
                print(row['tab']+': '+('PASS' if passed else 'FAIL'),flush=True)
        finally:context.close();browser.close()
    return {'passed':all(r['passed'] for r in report),'journeys':report,'scope':'Real browser actions using reviewed staging-specific assertions; assertions must verify final provider/artifact results, not only tab visibility.'}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--fixture',type=Path,required=True);p.add_argument('--storage-state',type=Path);a=p.parse_args()
    try:r=run(a.fixture,a.storage_state);print(json.dumps(r,indent=2));return 0 if r['passed'] else 2
    except Exception as e:print('BLOCKED:',str(e) if isinstance(e,ValueError) else type(e).__name__,file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
