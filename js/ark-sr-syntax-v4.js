/* ARK_SR_WORKSPACE_EDITOR_V4: safe syntax highlighting without code execution/CDN. */
(() => {
  'use strict';
  if (window.ARKSRSyntaxV4) return;
  const kw = {
    js: /^(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|yield|interface|type|implements|public|private|readonly|number|string|boolean)$/,
    py: /^(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield|self)$/,
    sql: /^(?:SELECT|FROM|WHERE|UPDATE|INSERT|DELETE|CREATE|TABLE|ALTER|DROP|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AS|AND|OR|NOT|NULL|PRIMARY|KEY|UNIQUE|INDEX|VALUES|INTO|SET|ORDER|BY|GROUP|LIMIT|OFFSET|CHECK|DEFAULT|FOREIGN|REFERENCES|WITH|HAVING|UNION|CASE|WHEN|THEN|END|EXISTS|IF)$/i,
    css: /^(?:@media|@supports|@keyframes|@property|important|var|calc|clamp|min|max|display|position|color|background|border|margin|padding|width|height|overflow|grid|flex|transform|transition)$/
  };
  const patterns = {
    js: /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b[A-Za-z_$][\w$]*\b|\b\d+(?:\.\d+)?\b/g,
    py: /#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b[A-Za-z_][\w]*\b|\b\d+(?:\.\d+)?\b/g,
    sql: /--[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b[A-Za-z_][\w]*\b|\b\d+(?:\.\d+)?\b/g,
    json: /"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|\b-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?\b/g,
    css: /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[a-fA-F\d]{3,8}\b|@[\w-]+|[\w-]+(?=\s*:)|\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%)?\b/g,
    html: /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b/g,
    md: /^(?:#{1,6}\s[^\n]*|>[^\n]*|```[^\n]*|\*\*[^\n]*?\*\*)/gm
  };
  const addText = (frag, s) => { if (s) frag.appendChild(document.createTextNode(s)); };
  const addColor = (frag, s, cls) => {
    if (!cls) return addText(frag, s);
    const el = document.createElement('span'); el.className = 'ark-sr-syn-' + cls;
    el.textContent = s; frag.appendChild(el);
  };
  const modeOf = path => {
    const ext = String(path || '').split('.').pop().toLowerCase();
    if (['js','mjs','cjs','jsx','ts','tsx'].includes(ext)) return 'js';
    if (['py','sql','css','json','html','htm','md'].includes(ext)) return ext === 'htm' ? 'html' : ext;
    return '';
  };
  function classify(s, mode, source, at) {
    if ((mode === 'js' && (s.startsWith('//') || s.startsWith('/*'))) ||
        (mode === 'py' && s.startsWith('#')) ||
        (mode === 'sql' && (s.startsWith('--') || s.startsWith('/*'))) ||
        (mode === 'css' && s.startsWith('/*')) ||
        (mode === 'html' && s.startsWith('<!--'))) return 'comment';
    if (mode === 'html' && s.startsWith('<')) return 'tag';
    if (mode === 'md' && /^#{1,6}\s/.test(s)) return 'keyword';
    if (mode === 'md') return 'comment';
    if (mode === 'css' && s.startsWith('#') && /^#[a-f\d]{3,8}$/i.test(s)) return 'number';
    if (s[0] === '"' || s[0] === "'" || s[0] === '`') {
      if (mode === 'json' && /^\s*:/.test(source.slice(at + s.length))) return 'property';
      return 'string';
    }
    if (/^-?\d/.test(s)) return 'number';
    if (kw[mode]?.test(s) || (mode === 'json' && /^(?:true|false|null)$/.test(s))) return 'keyword';
    if (mode === 'css' && (s.startsWith('@') || /^[-\w]+$/.test(s))) return 'property';
    if (mode === 'js' && /^\s*\(/.test(source.slice(at+s.length))) return 'function';
    if (mode === 'py' && /^\s*\(/.test(source.slice(at+s.length))) return 'function';
    return '';
  }
  function renderDiff(frag, source) {
    const lines = source.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const s=lines[i];
      const cls=s.startsWith('+ ')?'add':s.startsWith('- ')?'remove':s.startsWith('@@')?'hunk':'';
      addColor(frag, s, cls);
      if (i < lines.length-1) addText(frag, '\n');
    }
  }
  function installRail(pre) {
    const scroller=pre.closest('.ark-sr-ws-code-wrap');
    if (!scroller) return;
    if (scroller._arkRailUpdate) { requestAnimationFrame(scroller._arkRailUpdate); return; }
    const stage=document.createElement('div');stage.className='ark-sr-ws-code-stage';
    scroller.parentNode.insertBefore(stage,scroller);stage.appendChild(scroller);
    const rail=document.createElement('div');rail.className='ark-sr-ws-rail';
    rail.setAttribute('role','scrollbar');rail.setAttribute('aria-label','Cuộn mã nguồn');
    rail.setAttribute('aria-controls',pre.id);rail.setAttribute('aria-orientation','vertical');
    rail.setAttribute('aria-valuemin','0');rail.setAttribute('aria-valuemax','100');
    rail.tabIndex=0;
    const thumb=document.createElement('div');thumb.className='ark-sr-ws-thumb';
    rail.appendChild(thumb);stage.appendChild(rail);
    function sync() {
      const max=scroller.scrollHeight-scroller.clientHeight;
      const height=stage.clientHeight;
      rail.hidden=!(max>1&&height>1);
      if (rail.hidden) return;
      const h=Math.min(height,Math.max(34,height*scroller.clientHeight/scroller.scrollHeight));
      thumb.style.height=h+'px';
      thumb.style.transform='translateY('+((scroller.scrollTop/max)*(height-h))+'px)';
      rail.setAttribute('aria-valuenow',String(Math.round(scroller.scrollTop/max*100)));
    }
    function move(e,offset) {
      const max=scroller.scrollHeight-scroller.clientHeight;
      const limit=rail.clientHeight-thumb.offsetHeight;
      if (max>0 && limit>0) {
        const at=e.clientY-rail.getBoundingClientRect().top-offset;
        scroller.scrollTop=Math.max(0,Math.min(1,at/limit))*max;
      }
    }
    let dragging=null,offset=0;
    rail.addEventListener('pointerdown',e=>{
      if (e.button!==0) return;
      offset=e.target===thumb?e.clientY-thumb.getBoundingClientRect().top:thumb.offsetHeight/2;
      dragging=e.pointerId;rail.setPointerCapture(e.pointerId);move(e,offset);e.preventDefault();
    });
    rail.addEventListener('pointermove',e=>{if(dragging===e.pointerId)move(e,offset);});
    const end=e=>{if(dragging===e.pointerId)dragging=null;};
    rail.addEventListener('pointerup',end);rail.addEventListener('pointercancel',end);
    rail.addEventListener('keydown',e=>{
      const steps={ArrowDown:42,ArrowUp:-42,PageDown:scroller.clientHeight*.8,PageUp:-scroller.clientHeight*.8};
      if(e.key in steps){scroller.scrollTop+=steps[e.key];e.preventDefault();}
      else if(e.key==='Home'){scroller.scrollTop=0;e.preventDefault();}
      else if(e.key==='End'){scroller.scrollTop=scroller.scrollHeight;e.preventDefault();}
    });
    scroller.addEventListener('scroll',sync,{passive:true});
    if(typeof ResizeObserver==='function') {
      const ro=new ResizeObserver(sync);ro.observe(scroller);ro.observe(pre);ro.observe(stage);
    }
    scroller._arkRailUpdate=sync;requestAnimationFrame(sync);
  }
  function render(pre, source, filename, tab) {
    if (!pre) return;
    source = String(source ?? '');
    // Preserve full text. Limit DOM token count to avoid freezing on very large files.
    const mode = tab === 'diff' ? 'diff' : tab === 'meta' ? '' : modeOf(filename);
    if (!mode) { pre.textContent = source; installRail(pre); return; }
    const frag = document.createDocumentFragment();
    if (mode === 'diff') renderDiff(frag, source);
    else {
      const regex = patterns[mode];
      if (!regex) { pre.textContent = source; installRail(pre); return; }
      regex.lastIndex = 0;
      let pos = 0, tokens = 0, m;
      while ((m=regex.exec(source)) && tokens < 15000) {
        addText(frag, source.slice(pos, m.index));
        addColor(frag, m[0], classify(m[0],mode,source,m.index));
        pos = m.index+m[0].length;
        tokens++;
      }
      addText(frag, source.slice(pos));
    }
    pre.replaceChildren(frag);
    installRail(pre);
  }
  window.ARKSRSyntaxV4 = Object.freeze({render,modeOf,version:'4.0'});
})();
