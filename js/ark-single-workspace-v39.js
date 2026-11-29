/* ARK_SINGLE_WORKSPACE_V39: preserve Notebook editor, position results and tools below. */
(() => {
  'use strict';
  if (window.ARKSingleWorkspaceV39) return;
  const $ = id => document.getElementById(id);
  function boot() {
    const root=$('arkNotebookV2'), panel=$('v-quick-code');
    if (!root || !panel || !root.classList.contains('ark20-ide')) return false;
    // The Notebook is the only visible editor. The Browser runtime uses a hidden iframe.
    root.classList.remove('ark-v14-compiler-open','ark38-output-only');
    const host=$('arkInlineHostV14');if(host)host.hidden=true;
    root.dataset.ark20Layout='stack';
    try {sessionStorage.setItem('ark20_notebook_layout','stack');} catch (_) {}
    const modes=$('ark20Modes');
    if (modes) {
      modes.querySelectorAll('button[data-layout]').forEach(b=>{
        const active=b.dataset.layout==='stack';b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
      });
    }
    const work=root.querySelector('.nb-workbench');
    if(!work)return false;
    let extra=$('ark39Advanced');
    if(!extra){
      extra=document.createElement('details');extra.id='ark39Advanced';
      const summary=document.createElement('summary');summary.textContent='Runtime và công cụ nâng cao';
      const tools=document.createElement('div');tools.className='ark39-controls';
      extra.append(summary,tools);
      work.append(extra);
    }
    const tools=extra.querySelector('.ark39-controls');
    const run=$('arkLocalCompilerBtn'),status=$('arkLocalCompilerStatus');
    if(run){run.textContent='▶ Chạy bằng Browser WASM';run.title='Thực thi file đang chọn trong runtime ẩn; kết quả trả ngay dưới khung code';tools.append(run);}
    if(status)tools.append(status);
    const langInfo=$('arkLangCapabilitiesV37');if(langInfo)extra.append(langInfo);
    const refresh=$('ark20RefreshPreview');if(refresh)tools.append(refresh);
    // Older standalone-popup button must never open another tab from this workspace.
    $('arkBrowserV9Button')?.remove();$('arkBrowserV9Use')?.closest('label')?.remove();
    const panes=root.querySelector('.ark20-panes'),splitter=panes?.querySelector('.ark35-splitter');
    if(splitter && splitter.dataset.ark39!=='1'){
      splitter.dataset.ark39='1';
      const defaultHeight=()=>Math.max(420,Math.round(Math.min(1050,Math.max(570,innerHeight-170))));
      const saved=(()=>{try{return Number(sessionStorage.getItem('ark39_code_height'));}catch(_){return 0;}})();
      if(saved>=360 && saved<=2600)root.style.setProperty('--ark39-editor-px',saved+'px');
      else root.style.setProperty('--ark39-editor-px',defaultHeight()+'px');
      // Capture ahead of the old V35 handler to avoid two competing drag calculations.
      window.addEventListener('pointerdown',e=>{
        if(e.target!==splitter && !splitter.contains(e.target))return;
        if(e.button!==0)return;
        e.preventDefault();e.stopImmediatePropagation();
        const startY=e.clientY,editor=panes.querySelector(':scope>.nb-editor-host');
        const startHeight=editor?.getBoundingClientRect().height||defaultHeight();
        const move=event=>{
          const height=Math.max(320,Math.min(2600,Math.round(startHeight+event.clientY-startY)));
          root.style.setProperty('--ark39-editor-px',height+'px');
          try{sessionStorage.setItem('ark39_code_height',String(height));}catch(_){}
          const cm=root.querySelector('.CodeMirror')?.CodeMirror;
          if(cm?.refresh)cm.refresh();
        };
        const end=()=>{window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',end,true);window.removeEventListener('pointercancel',end,true);};
        window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',end,true);
      },true);
    }
    // Old V38 output-only mode can be restored by session code; keep the editor visible.
    const obs=new MutationObserver(()=>{
      if(root.classList.contains('ark38-output-only'))root.classList.remove('ark38-output-only');
      if(root.classList.contains('ark-v14-compiler-open'))root.classList.remove('ark-v14-compiler-open');
      if(root.dataset.ark20Layout!=='stack')root.dataset.ark20Layout='stack';
      if(host&&!host.hidden)host.hidden=true;
    });
    obs.observe(root,{attributes:true,attributeFilter:['class','data-ark20-layout']});
    if(host)obs.observe(host,{attributes:true,attributeFilter:['hidden']});
    window.ARKSingleWorkspaceV39=Object.freeze({version:'V39'});
    requestAnimationFrame(()=>root.querySelector('.CodeMirror')?.CodeMirror?.refresh?.());
    return true;
  }
  let attempts=0;
  function init(){if(!boot()&&++attempts<60)setTimeout(init,150);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
