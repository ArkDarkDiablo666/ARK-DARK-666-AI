from pathlib import Path
import sys,shutil
try:
 from playwright.sync_api import sync_playwright
except ImportError:
 print("SKIP V94 Chromium: install playwright.");sys.exit(0)
import base64
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 exe=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome')
 if not exe and not Path(p.chromium.executable_path).is_file():print('SKIP V94 Chromium: browser not installed.');sys.exit(0)
 b=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page();page.route('**/*',lambda route:route.abort());page.set_content('<iframe id="preview" sandbox="allow-scripts"></iframe>');page.add_script_tag(content=(root/'ark-browser-assets-v9/esbuild/browser.min.js').read_text());
 # Actual compiler module, with WASM supplied in memory rather than an HTTP server.
 wasm=base64.b64encode((root/'ark-browser-assets-v9/esbuild/esbuild.wasm').read_bytes()).decode()
 page.evaluate('''async b64=>{const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));await esbuild.initialize({wasmModule:await WebAssembly.compile(bytes),worker:false});}''',wasm)
 js=(root/'js/ark-project-runtime-v94.js').read_text().replace("await globalThis.esbuild.initialize({wasmURL:ASSET+'esbuild.wasm',worker:true});",'/* Test uses initialized real WASM module. */')
 page.add_script_tag(content=js)
 print(page.evaluate('''async()=>{const f=[{path:'index.html',content:'<html><head><link rel="stylesheet" href="css/a.css"></head><body><p id="out">Wait</p><script src="js/a.js"></script><script type="module" src="js/main.ts"></script></body></html>'},{path:'css/a.css',content:'@import "./b.css"; #out {background:#112233;}'},{path:'css/b.css',content:'#out { color: rgb(10,20,30); }'},{path:'js/a.js',content:'document.querySelector("#out").dataset.classic="yes"'},{path:'js/main.ts',content:'import {sum} from "./sum"; const n:number=sum(2,3);document.querySelector("#out").textContent="Result "+n;'},{path:'js/sum.ts',content:'export const sum=(a:number,b:number)=>a+b;'}];const r=await ARKProjectRuntimeV94.preview(f,'index.html',document.querySelector('iframe'));return {length:r.html.length,warnings:r.warnings};}'''))
 frame=page.frame_locator('#preview');frame.locator('#out').wait_for();page.wait_for_timeout(300);print(frame.locator('#out').inner_text());assert frame.locator('#out').inner_text()=='Result 5';assert frame.locator('#out').get_attribute('data-classic')=='yes';assert frame.locator('#out').evaluate('(e)=>getComputedStyle(e).color')=='rgb(10, 20, 30)';print('PASS browser real CSS import + classic JS + TypeScript module')
 assert page.evaluate("ARKProjectRuntimeV94.mapFiles([{path:'.env',content:'secret'},{path:'index.html',content:'ok'}]).size")==1
 assert page.evaluate("ARKProjectRuntimeV94.pickEntry([{path:'index.html'},{path:'style.css'}],'style.css')")== 'index.html'
 assert page.evaluate("async()=>{try{await ARKProjectRuntimeV94.buildWeb([{path:'index.html',content:'<script src=missing.js></script>'}],'index.html');return false;}catch{return true;}}")
 assert page.locator('#preview').get_attribute('sandbox')=='allow-scripts'
 manifests=page.evaluate("ARKProjectRuntimeV94.inspectProject97([{path:'api/Cargo.toml'},{path:'web/package.json'},{path:'csharp/App.csproj'},{path:'../package.json'},{path:'index.html'}]).manifests.map(x=>x.kind)")
 assert manifests==['Rust/Cargo','Node/npm','.NET/MSBuild'],manifests
 print('PASS V97 compiler manifest detection; no dependency installs.')
 b.close()
