/* ARK_ACTION_COLORS_V23 — pure helpers for deterministic colors + validation. */
export const KNOWN_HUES = Object.freeze({
  'chat':177,'ai.chat':177,'code':35,'ai.code':35,'review':94,'ai.review':94,
  'summarize':326,'ai.summarize':326,'route':194,'ai.route':194,
  'image':274,'ai.image':274,'video':315,'ai.video':315,'film':347,'site-plan':54,
  'model.call':232,'admin_view':266,'admin_login':248,'admin_logout':250,
  'agent_create':155,'agent_update':48,'agent_delete':356,
  'connector_toggle':188,'connector_disconnect':5,'connector_connect':161,
  'connector_visibility':292,'admin.connector.toggle':188,'ui.upload_menu_open':203,
  'file_upload':190,'file_delete':5,'login':145,'logout':16,'signup':150
});

export function normalizeName(value) {
  const n = String(value ?? '').normalize('NFC').trim().toLowerCase();
  if (!n || n.length > 120 || /[\x00-\x1f\x7f<>]/.test(n)) return '';
  return n;
}
export function isKnownAction(name) {
  return Object.prototype.hasOwnProperty.call(KNOWN_HUES, normalizeName(name));
}
export function hslHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2;
  const [r,g,b] = h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return '#'+[r,g,b].map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('').toUpperCase();
}
export const KNOWN_COLORS = Object.freeze([...new Set(Object.values(KNOWN_HUES))].map(h=>hslHex(h,.78,.55)));
export function hexOk(s) { return typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s); }
export function oklab(hex) {
  if (!hexOk(hex)) throw new Error('Mã màu HEX không hợp lệ');
  const linear = [1,3,5].map(i=>{
    const v=parseInt(hex.slice(i,i+2),16)/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  });
  const [r,g,b]=linear;
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,
          1.9779984951*l-2.428592205*m+.4505937099*s,
          .0259040371*l+.7827717662*m-.808675766*s];
}
const LAB_CACHE=new Map();
function lab(hex) {
  const key=String(hex).toUpperCase();
  if(LAB_CACHE.has(key))return LAB_CACHE.get(key);
  const result=oklab(key);
  if(LAB_CACHE.size>6000)LAB_CACHE.clear();
  LAB_CACHE.set(key,result);
  return result;
}
export function colorDistance(a,b) {
  const aa=lab(a), bb=lab(b);
  return Math.hypot(aa[0]-bb[0],aa[1]-bb[1],aa[2]-bb[2]);
}
export function nearestDistance(hex, used=[]) {
  return used.length ? Math.min(...used.map(c=>colorDistance(hex,c))) : 1;
}
export function uniqueExact(hex, used=[]) {
  return hexOk(hex) && !used.some(c=>String(c).toUpperCase()===hex.toUpperCase());
}
function fnv(s){ let h=2166136261;for(const c of s){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;}
export function paletteCandidates(name='') {
  const h0=fnv(name)%360;
  const colors=new Set();
  for(let step=0;step<72;step++)for(const saturation of [.64,.79,.93])for(const light of [.38,.49,.60,.70]){
    const hue=(h0+step*137.507764)%360;
    colors.add(hslHex(hue,saturation,light));
  }
  return [...colors];
}
export function selectColor(name,used=[]) {
  const usedColors=[...new Set([...KNOWN_COLORS,...used].filter(hexOk).map(x=>x.toUpperCase()))];
  const usedSet=new Set(usedColors), usedLabs=usedColors.map(lab);
  let best='', bestSquared=-1;
  for(const hex of paletteCandidates(name)){
    if(usedSet.has(hex))continue;
    const [l,a,b]=lab(hex);let minSquared=Infinity;
    for(const [ll,aa,bb] of usedLabs){
      const ds=(l-ll)**2+(a-aa)**2+(b-bb)**2;
      if(ds<minSquared)minSquared=ds;
    }
    if(minSquared>bestSquared){best=hex;bestSquared=minSquared;}
  }
  if(!best)throw new Error('Không còn mã màu HEX khác nhau trong tập ứng viên');
  return {color:best,distance:Math.sqrt(bestSquared)};
}
export function acceptableAI(hex,used=[],minDistance=.075) {
  if(!hexOk(hex))return false;
  const reserved=[...KNOWN_COLORS,...used];
  return uniqueExact(hex,reserved) && nearestDistance(hex,reserved)>=minDistance;
}
