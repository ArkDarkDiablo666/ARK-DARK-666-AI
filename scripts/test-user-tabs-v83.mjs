import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const modes=['chat','image','video','code','film','documents','data','marketing','audio','research','library'];
const index=read('index.html'),admin=read('admin.html'),css=read('css/ark-user-tabs-v83.css'),mobile=read('js/ark-mobile-nav-v6.js');
for(const m of modes){
 const id='m'+m[0].toUpperCase()+m.slice(1);
 assert.match(index,new RegExp('id="'+id+'"[^>]*data-ark83-mode="'+m+'"'));
 assert.match(index,new RegExp('data-ark83-locked="1" data-ark83-mode="'+m+'" disabled'));
 assert(admin.includes('data-us-mode="'+m+'"'));
 const attr=modes.slice(0,5).includes(m)?'data-mode':'data-ark80-tab';
 assert.match(css,new RegExp('\\['+attr+'="'+m+'"\\][^{]*\\{--ark85-content:#[a-f0-9]{6};'));
}
const colors=[...css.matchAll(/--ark85-content:(#[0-9a-f]{6});/g)].map(x=>x[1]);
assert.equal(colors.length,24);assert.equal(new Set(colors.filter((_,i)=>i%2===0)).size,12);assert.equal(new Set(colors.filter((_,i)=>i%2===1)).size,12);
assert(!css.includes('--ark83-color'));assert(!css.includes('--ark83-text'));
assert(css.includes('body > :is(#shell,#ark80Suite,#arkIndexConnectionsPanel)'));
assert(css.includes('--accent:var(--ark85-content,#e11d2e)'));
assert(css.includes('--ark57-accent:var(--accent)'));
assert(css.includes('background:var(--raise)!important'));
assert(css.includes('background:var(--ark85-nav-active)!important'));
assert(css.includes('grid-template-columns:repeat(auto-fit,minmax(112px,1fr))'));
assert(css.includes('data-ark83-locked'));
assert(index.includes('ark-user-tabs-v83.css?v=85'));assert(admin.includes('ark-user-tabs-v83.css?v=85'));
for(const page of [index,admin]){assert(!page.includes('normalizeArkUserTabs'));assert(!page.includes('ARK V82 user-mode tab palette'));assert(!page.includes('--ark80-tab-chat:'));assert(!page.includes('.ark-user-tab[data-user-mode='));assert(!page.includes('ark-user-tabs-v83.css?v=83'));}
assert(mobile.includes('!x.allowed||x.b.disabled'));assert(mobile.includes('if(!visible(real,x.key)||real.disabled)return'));assert(!index.includes('arkWorkLaunchV65'));
console.log('PASS V85: 11 tabs, neutral navigation, separate content accents in dark/light, full-width grid and locked policy; V82 cleanup retained.');
