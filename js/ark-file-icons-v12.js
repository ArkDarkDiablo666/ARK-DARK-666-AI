/* ARK AI - File Format Icons V12 (upload + AI-generated + attachment menu) */
(() => {
  'use strict';
  if (window.ARKFileIconsV12?.installed) return;

  // Distinct format badge + unified outline icon. No emoji, no external icon dependency.
  // More extensions can be supported by adding them to the groups below.
  const groups = {
    pdf: 'pdf',
    notebook: 'ipynb',
    markdown: 'md markdown mdx rst asciidoc adoc',
    document: 'doc docx docm odt rtf txt text pages tex latex bib',
    sheet: 'xls xlsx xlsm xlsb ods csv tsv numbers',
    slides: 'ppt pptx pptm odp key',
    image: 'png jpg jpeg jpe jfif webp gif bmp svg svgz tif tiff ico icns avif heic heif apng exr hdr dds tga ppm pgm pbm raw cr2 nef arw dng',
    audio: 'mp3 wav flac aac ogg oga opus m4a aif aiff amr midi mid wma caf',
    video: 'mp4 mkv mov avi webm mpg mpeg m4v 3gp flv wmv ts mts m2ts vob ogv',
    archive: 'zip rar 7z tar gz gzip bz2 xz zst tgz tbz txz cab lz lz4 jar war ear',
    python: 'py pyw pyi pyd',
    web: 'html htm css scss sass less js mjs cjs jsx ts tsx vue svelte astro wasm',
    code: 'java class kotlin kt kts c h hpp hh cpp cc cxx cs fs vb go rs rb php swift scala dart lua pl pm r rmd jl m mm sh bash zsh fish ps1 bat cmd sql ex exs erl hrl hs elm clj cljs groovy gradle nim zig asm s',
    config: 'json json5 jsonc yaml yml toml ini env conf config properties xml xsd xsl xslt lock log diff patch gitignore gitattributes editorconfig dockerfile tf tfvars hcl proto graphql gql',
    database: 'db sqlite sqlite3 mdb accdb parquet arrow feather avro orc ndjson jsonl bson',
    ai: 'pt pth onnx ckpt safetensors h5 hdf5 keras tflite pb pkl pickle joblib npy npz bin gguf ggml model weights',
    design: 'fig sketch psd ai eps indd idml xd afdesign blend obj fbx glb gltf stl dae usdz 3ds step stp dwg dxf',
    app: 'exe msi msix apk aab ipa dmg pkg deb rpm appimage iso img dll so dylib',
    ebook: 'epub mobi azw azw3 cbz cbr djvu'
  };
  const extMap = Object.create(null);
  Object.entries(groups).forEach(([group, extensions]) => {
    extensions.split(/\s+/).forEach(ext => extMap[ext] = group);
  });
  const abbr = {
    pdf:'PDF',ipynb:'NB',markdown:'MD',md:'MD',mdx:'MD',
    doc:'DOC',docx:'DOC',docm:'DOC',txt:'TXT',rtf:'RTF',odt:'ODT',
    xlsx:'XLS',xls:'XLS',xlsm:'XLS',csv:'CSV',tsv:'TSV',
    ppt:'PPT',pptx:'PPT',odp:'PPT',
    jpeg:'JPG',jpg:'JPG',svg:'SVG',tiff:'TIF',
    html:'HTML',scss:'SASS',js:'JS',jsx:'JSX',ts:'TS',tsx:'TSX',
    python:'PY',py:'PY',json:'JSON',yaml:'YAML',yml:'YAML',
    sqlite:'DB',sqlite3:'DB',safetensors:'AI',onnx:'ONNX',
    parquet:'DATA',pkl:'AI',pickle:'AI',
    zip:'ZIP',gzip:'GZ',dockerfile:'DOCK',gitignore:'GIT'
  };
  const drawings = {
    file: '<path d="M7 2.5h7l4.5 4.5V21H7z"/><path d="M14 2.5V7h4.5"/>',
    pdf: '<path d="M7 2.5h7l4.5 4.5V21H7z"/><path d="M14 2.5V7h4.5"/><path d="M10 12h6M10 15h5"/>',
    notebook: '<rect x="6" y="3" width="13" height="18" rx="2"/><path d="M9 3v18M4 8h4M4 12h4M4 16h4"/>',
    markdown: '<path d="M4 7h16v11H4z"/><path d="M7 14V10l2 2 2-2v4m3-4v4m-2-2 2 2 2-2"/>',
    document: '<path d="M7 2.5h7l4.5 4.5V21H7z"/><path d="M14 2.5V7h4.5M10 11h6m-6 3h6m-6 3h4"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M4 13h16M4 17h16M10 8v13"/>',
    slides: '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M12 16v4m-5 0h10M7 8h10m-10 3h7"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m5.5 17 4.5-5 3 3 2-2 3.5 4"/>',
    audio: '<path d="M10 5v12a3 3 0 1 1-2-2.8V7l10-2v10a3 3 0 1 1-2-2.8V4z"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3zM3 8h18M3 16h18"/>',
    archive: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 4v10M10 6h4m-4 3h4m-4 3h4m-3 4h2v2h-2z"/>',
    python: '<path d="M12 3h4a3 3 0 0 1 3 3v5h-7a3 3 0 0 0-3 3v7H6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3h6V3Z"/><circle cx="14.5" cy="6.5" r=".6"/><circle cx="9" cy="17.5" r=".6"/>',
    web: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5M14 5l-4 14"/>',
    code: '<path d="m9 7-5 5 5 5m6-10 5 5-5 5"/>',
    config: '<circle cx="12" cy="12" r="3"/><path d="M10 3h4l1 2 2 1 2-1 2 4-2 2v2l2 2-2 4-2-1-2 1-1 2h-4l-1-2-2-1-2 1-2-4 2-2v-2L3 9l2-4 2 1 2-1z"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
    ai: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 1v4m6-4v4M9 19v4m6-4v4M1 9h4m-4 6h4m14-6h4m-4 6h4M9 12h6m-3-3v6"/>',
    design: '<path d="M12 3c-6 0-9 4-9 9a9 9 0 0 0 9 9h1.5a2.5 2.5 0 0 0 0-5h-1a2 2 0 0 1 0-4h3.5a5 5 0 0 0 0-9z"/><circle cx="7" cy="9" r="1"/><circle cx="11" cy="6.5" r="1"/>',
    app: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9h16m-12 5h3m2 0h3"/>',
    ebook: '<path d="M12 5C9 3 6 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1ZM12 5v15"/>'
  };

  function getExtension(value) {
    const base = String(value || '').replaceAll('\\','/').split('/').pop().split('?')[0].split('#')[0];
    const low = base.toLowerCase();
    if (low === 'dockerfile' || low.startsWith('dockerfile.')) return 'dockerfile';
    if (low === '.gitignore' || low === '.gitattributes') return low.slice(1);
    if (low === '.env' || low.startsWith('.env.')) return 'env';
    const dot = low.lastIndexOf('.');
    return dot >= 0 ? low.slice(dot + 1) : '';
  }
  function makeIcon(name, kind) {
    const ext = getExtension(name);
    const group = extMap[ext] || ({image:'image',pdf:'pdf'}[kind] || 'file');
    const badge = (abbr[ext] || ext.toUpperCase().slice(0,4) || {image:'IMG',pdf:'PDF',text:'TXT'}[kind] || 'FILE');
    const span = document.createElement('span');
    span.className = 'ark-file-icon-v12';
    span.dataset.group = group;
    span.title = ext ? `Định dạng .${ext}` : 'Tệp';
    span.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[group] || drawings.file}</svg>`;
    const label = document.createElement('span');
    label.className = 'ark-file-ext-v12';
    label.textContent = badge;
    span.appendChild(label);
    return span;
  }

  const legacyPrefix = /^\s*(?:(?:🖼️?|📄|📕|📘|📗|📙|📝|📓|📁|🗂️?)\s*)+/u;
  const categoryPrefix = /^(?:Ảnh|Tệp|File)\s*[·:]\s*/i;
  function stripPrefix(label) {
    return String(label || '').replace(legacyPrefix, '').replace(categoryPrefix, '').trimStart();
  }
  function decorate(node, fileName, kind) {
    if (!node || node.dataset.arkIconsV12 === '1') return;
    const raw = fileName || node.getAttribute('title') || node.textContent || '';
    const clean = stripPrefix(raw).replace(/\s*[✕×]\s*$/, '').trim();
    if (!clean) return;
    // Only modify a text node, not event listeners or existing action buttons.
    for (const textNode of node.childNodes) {
      if (textNode.nodeType !== Node.TEXT_NODE) continue;
      const changed = stripPrefix(textNode.nodeValue);
      if (changed !== textNode.nodeValue) textNode.nodeValue = changed;
      break;
    }
    node.classList.add('ark-file-name-v12');
    node.prepend(makeIcon(clean, kind));
    node.dataset.arkIconsV12 = '1';
  }

  function update() {
    // 1. File đang chờ gửi (bản V6 cũ / bản V8 mới)
    document.querySelectorAll('#attList > button.chip').forEach(el => {
      const label = stripPrefix(el.textContent || '').replace(/\s*[✕×]\s*$/, '').trim();
      decorate(el, label);
    });
    document.querySelectorAll('#attList .ark-att-file > span').forEach(el => {
      decorate(el, el.title || el.textContent);
    });
    // 2. File đã upload vào thư viện, vẫn dùng nút Xem/Xóa gốc
    document.querySelectorAll('#libList .chip > button:first-child').forEach(el => {
      decorate(el, el.textContent);
    });
    // 3. File do AI tạo (có nút Xem/Tải/Xóa riêng)
    document.querySelectorAll('#arkGeneratedCodeFilesV1 .ark-generated-items > div > button:first-child').forEach(el => {
      decorate(el, el.textContent);
    });
    // 4. Menu chọn nhiều file: KHÔNG thay icon trong các liên kết URL.
    document.querySelectorAll('#arkApFilesV6 .ap-item .ap-name').forEach(el => {
      decorate(el, el.title || el.textContent);
    });
  }
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; update(); });
  }
  function start() {
    if (!document.body) return;
    schedule();
    new MutationObserver(schedule).observe(document.body, {childList:true, subtree:true});
    document.addEventListener('ark:attachments-changed', schedule);
  }
  window.ARKFileIconsV12 = {installed:true, makeIcon, getExtension, refresh:schedule, supportedExtensions:Object.keys(extMap).length};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
