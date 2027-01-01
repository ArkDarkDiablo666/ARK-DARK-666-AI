// Xuất nội dung thật của câu trả lời; không chạy mã nguồn hoặc tự mở tab khác.
(() => {
  'use strict';
  const MAX_BYTES = 64 * 1024 * 1024;
  const MAX_TEXT = 8 * 1024 * 1024;
  const enc = new TextEncoder();
  const cache = new WeakMap();
  const activeUrls = new Map();
  const supported = ['zip', 'md', 'txt', 'html', 'docx'];
  const knownFormats = new Set([...supported, 'pdf', 'xlsx', 'pptx', 'csv', 'json', 'yaml', 'yml', 'rtf', 'odt']);
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const xml = value => String(value || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '\ufffd').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const node = (tag, text) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; return el; };
  const cleanAspect = value => typeof value === 'string' && value.length <= 20 && /^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(value) && value.split(':').every(part => Number(part) > 0 && Number.isFinite(Number(part))) ? value : undefined;

  function request(prompt) {
    const text = normalize(prompt).slice(0, 20000);
    const negative = /\b(?:khong|dung|chua can)\s+(?:can\s+)?(?:dong goi|xuat|tao file|nen|tai file)|\b(?:do not|don't)\s+(?:export|package|zip)/.test(text);
    const question = /^(?:cach|huong dan|giai thich|tai sao|vi sao|what is|how to)\b/.test(text);
    const action = /\b(?:dong goi|xuat|export|package|download|gui|tra|tai|luu|tao|viet|nen|generate|create|save|bundle|return|zip)\b/.test(text);
    const archive = /\bdong goi\b|\b(?:zip|archive|bundle)\b|\bnen\s+(?:file|tep|thanh)\b/.test(text) && !/\bgiai nen\b|\bunzip\b/.test(text);
    const formatMatches = [...text.matchAll(/(?:\.|\b)(zip|md|markdown|txt|html|docx|word|pdf|xlsx|excel|pptx|powerpoint|csv|json|yaml|yml|rtf|odt)\b/g)].map(m => ({markdown:'md',word:'docx',excel:'xlsx',powerpoint:'pptx'}[m[1]] || m[1]));
    const file = /\b(?:file|tep|tai lieu)\b/.test(text);
    const exportAction = /\b(?:dong goi|xuat|export|package|download|tai|luu|nen|zip|bundle|save)\b/.test(text);
    const fileCreate = /\b(?:tao|viet|soan|generate|create)\s+(?:(?:mot|cho toi|giup toi|giup|a|an|the)\s+)*(?:file|tep|tai lieu|document)\b/.test(text);
    const explicitFormat = /\b(?:thanh|duoi dang|dinh dang|as)\s+(?:file\s+)?(?:zip|docx|word|md|markdown|txt|html|pdf|xlsx|excel|pptx|powerpoint)\b/.test(text);
    const requested = !negative && !question && action && (archive || (exportAction && (file || formatMatches.length > 0)) || fileCreate || explicitFormat || (/\b(?:gui|tra)\b/.test(text) && file));
    const formats = requested ? [...new Set(formatMatches)] : [];
    if (requested && archive && !formats.includes('zip')) formats.unshift('zip');
    if (requested && !formats.length) formats.push('zip');
    const reference = /\b(?:o tren|vua roi|vua tao|vua viet|vua tra loi|truoc do|da tao|doan tren|bai tren|ket qua tren|above|previous|last response|existing)\b/.test(text)
      || /\b(?:bai viet|noi dung|anh|hinh|code|ma nguon|cau tra loi|du an|file|tep)\s+(?:o\s+)?tren\b/.test(text);
    const exportWords = text.replace(/\b(?:vui long|giup toi|cho toi|dong goi|xuat|export|package|download|tai|gui|luu|nen|zip|bundle|save|hay|file|tep|thanh|ra|ve|dinh dang|duoi|word|docx|md|markdown|txt|html|pdf|xlsx|excel|pptx|powerpoint|bai viet|noi dung|ket qua|anh|hinh anh|va|kem|tat ca|toan bo|no|do|nay|please|it|as|to|a|the|in|all|files|this|response)\b/g, '').replace(/[\s.,!?()"']+/g, '');
    const bareExport = !exportWords && /^(?:(?:hay|vui long|please)\s+)?(?:dong goi|xuat|export|package|download|tai|gui|luu|nen|zip|bundle|save)\b/.test(text);
    const contextOnly = requested && (reference || bareExport)
      && !/\b(?:viet|soan|sua|chinh sua|bo sung|tao them|rewrite|modify|update|write)\b/.test(text.replace(/\b(?:bai viet|vua viet|da viet)\b/g,''));
    return { requested, formats, package: archive, contextOnly };
  }

  function cleanSource(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    if (typeof value.text !== 'string' || enc.encode(value.text).length > MAX_TEXT) return undefined;
    const out = {text:value.text, model:typeof value.model === 'string' ? value.model.slice(0,120) : '', artifacts:window.ARKChatImages?.clean?.(value.artifacts) || []};
    const aspect = cleanAspect(value.imageAspect); if (aspect) out.imageAspect = aspect;
    const layout = window.ARKChatImages?.cleanLayout?.(value.imageLayout, out.text, out.artifacts);
    if (layout) out.imageLayout = layout;
    if (typeof value.sourcePrompt === 'string') out.sourcePrompt = value.sourcePrompt.slice(0, 4000);
    if (value.files !== undefined) {
      if (!Array.isArray(value.files) || value.files.length > 180) return undefined;
      let bytes = 0;
      const seen = new Set();
      const valid = value.files.every(file => {
        if (!file || typeof file.content !== 'string' || !window.ARKFileExportV64.validPath(file.path)) return false;
        const key = file.path.toLowerCase(); if (seen.has(key)) return false; seen.add(key);
        bytes += enc.encode(file.content).length; return bytes <= MAX_TEXT;
      });
      if (!valid) return undefined;
      out.files = value.files.map(({path,content}) => ({path,content}));
    }
    return out;
  }

  function cleanMetadata(message) {
    const meta = {};
    const aspect = cleanAspect(message?.imageAspect); if (aspect) meta.imageAspect = aspect;
    const layout = window.ARKChatImages?.cleanLayout?.(message?.imageLayout, message?.text, message?.artifacts);
    if (layout) meta.imageLayout = layout;
    if (typeof message?.sourcePrompt === 'string') meta.sourcePrompt = message.sourcePrompt.slice(0, 4000);
    const plan = message?.exportRequest;
    if (plan && typeof plan === 'object' && plan.requested === true && Array.isArray(plan.formats)) {
      const formats = [...new Set(plan.formats.filter(format => typeof format === 'string' && knownFormats.has(format)))].slice(0, 8);
      if (formats.length) meta.exportRequest = {requested:true, formats, package:plan.package === true, contextOnly:plan.contextOnly === true};
    }
    const source = cleanSource(message?.packageSource);
    if (source) meta.packageSource = source;
    return meta;
  }

  function sourceForRequest(prompt, history) {
    const plan = request(prompt);
    if (!plan.contextOnly || !Array.isArray(history)) return null;
    const prior = [...history].reverse().find(m => m && m.role === 'assistant' && (m.text || m.artifacts?.length) && !/^Không có trả lời:/.test(m.text || ''));
    if (!prior) return null;
    const source = cleanMetadata(prior).packageSource || prior;
    const result = { text: String(source.text || ''), model: String(source.model || ''), artifacts: Array.isArray(source.artifacts) ? source.artifacts : [] };
    const metadata = cleanMetadata(source);
    if (metadata.imageAspect) result.imageAspect = metadata.imageAspect;
    if (metadata.imageLayout) result.imageLayout = metadata.imageLayout;
    if (metadata.sourcePrompt !== undefined) result.sourcePrompt = metadata.sourcePrompt;
    // Chỉ gom toàn bộ phiên khi người dùng yêu cầu rõ toàn bộ file/mã nguồn.
    if (/\b(?:tat ca|toan bo|all)\b/.test(normalize(prompt)) && /\b(?:file|tep|code|ma nguon|source)\b/.test(normalize(prompt))) {
      const files = new Map();
      for (const message of history) if (message?.role === 'assistant') for (const f of codeFiles(message.text || '')) files.set(f.path, f);
      result.files = [...files.values()];
    } else if (Array.isArray(source.files)) result.files = source.files;
    return result;
  }

  function decorate(message, prompt, history) {
    if (!message || /^Không có trả lời:/.test(message.text || '')) return message;
    const plan = request(prompt);
    if (plan.requested) {
      message.exportRequest = plan;
      const source = sourceForRequest(prompt, history);
      if (source) message.packageSource = source;
    }
    return message;
  }

  function titleOf(text) {
    const heading = String(text || '').match(/^#{1,3}\s+(.+)$/m);
    return (heading ? heading[1] : 'Noi_dung_ARK_AI').replace(/[<>"\r\n]/g, '').slice(0, 100);
  }

  function stemOf(text) {
    const stem = normalize(titleOf(text)).replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'noi_dung_ark_ai';
    return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem) ? 'ark_' + stem : stem;
  }

  function codeFiles(text) {
    const result = [], names = new Set();
    const extension = {javascript:'js',typescript:'ts',python:'py',bash:'sh',shell:'sh',csharp:'cs',rust:'rs',markdown:'md',plaintext:'txt',text:'txt',yml:'yml'};
    for (const match of String(text || '').matchAll(/^```([\w+#.-]*)[ \t]*([^\n`]*)\n([\s\S]*?)^```\s*$/gm)) {
      let lang = match[1].toLowerCase(), label = match[2].trim().replace(/^["'`]+|["'`]+$/g, '');
      if (!label && /\.[a-z0-9]+$/i.test(lang)) { label = match[1]; lang = label.split('.').pop(); }
      const fallback = 'snippet_' + (result.length + 1) + '.' + (extension[lang] || (/^[a-z0-9]{1,10}$/.test(lang) ? lang : 'txt'));
      const path = label || fallback;
      if (!window.ARKFileExportV64.validPath(path)) throw new Error('Đường dẫn file không an toàn: ' + path);
      if (names.has(path.toLowerCase())) throw new Error('Có nhiều khối cùng tên ' + path + '. Hãy yêu cầu AI trả một bản hoàn chỉnh cho mỗi file.');
      names.add(path.toLowerCase()); result.push({path, content:match[3]});
      if (result.length > 180) throw new Error('Tối đa 180 file mã nguồn trong một gói.');
    }
    return result;
  }

  async function collect(message, includeImages = true, includeCode = true) {
    const source = cleanMetadata(message).packageSource || message;
    const text = String(source.text || '');
    if (enc.encode(text).length > MAX_TEXT) throw new Error('Nội dung văn bản vượt 8 MiB.');
    const code = includeCode ? (Array.isArray(source.files) ? source.files : codeFiles(text)) : [];
    const images = [];
    let total = enc.encode(text).length;
    for (const file of code) {
      if (!file || typeof file.content !== 'string' || !window.ARKFileExportV64.validPath(file.path)) throw new Error('Danh sách file không hợp lệ.');
      total += enc.encode(file.content).length;
    }
    const artifacts = window.ARKChatImages?.clean?.(source.artifacts) || (Array.isArray(source.artifacts) ? source.artifacts : []);
    if (includeImages) for (const [index, artifact] of artifacts.entries()) {
      if (artifact?.kind !== 'image') continue;
      if (!window.ARKChatImages?.readBlob) throw new Error('Chưa tải bộ đọc ảnh của Chat. Thử tải lại trang.');
      const blob = await window.ARKChatImages.readBlob(artifact);
      if (!(blob instanceof Blob) || !blob.size) throw new Error('Ảnh ' + (artifact.name || '') + ' không còn dữ liệu. Hãy tạo lại hoặc tải ảnh về trước.');
      const types = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/svg+xml':'svg'};
      const ext = types[blob.type.split(';')[0]];
      if (!ext) throw new Error('Ảnh có định dạng không được hỗ trợ: ' + blob.type);
      total += blob.size;
      if (total > MAX_BYTES) throw new Error('Tổng nội dung vượt 64 MiB. Tải riêng từng ảnh.');
      images.push({ index, id:artifact.id, path:'images/anh_' + String(images.length + 1).padStart(2, '0') + '.' + ext, blob, model:String(artifact.model || '') });
    }
    if (total > MAX_BYTES) throw new Error('Tổng nội dung vượt 64 MiB.');
    const imageLayout = window.ARKChatImages?.cleanLayout?.(source.imageLayout, text, artifacts);
    const parts = window.ARKChatImages?.articleParts?.({text, artifacts, imageLayout}) || [
      {type:'text',text}, ...artifacts.map((artifact,index) => ({type:'image',index,artifact,caption:'Ảnh minh họa '+(index+1),inline:false}))
    ];
    return {text, code, images, parts, imageLayout, title:titleOf(text), stem:stemOf(text), model:String(source.model || '')};
  }

  const markdownLabel = value => String(value || 'Ảnh minh họa').replace(/[\r\n]+/g, ' ').replace(/[\\\[\]<>`*_]/g, '\\$&');
  async function articleMarkdown(content, embedded = false) {
    const output = []; let gallery = false;
    for (const part of content.parts) {
      if (part.type === 'text') { output.push(part.text); continue; }
      const im = content.images.find(image => image.index === part.index); if (!im) continue;
      if (!part.inline && !gallery) { output.push('\n\n## Hình ảnh'); gallery = true; }
      output.push('\n\n![' + markdownLabel(part.caption) + '](' + (embedded ? await dataURL(im.blob) : im.path) + ')\n\n');
    }
    return output.join('') + '\n';
  }

  function articleText(content) {
    if (!content.imageLayout) return content.text + '\n';
    return content.parts.map(part => part.type === 'text' ? part.text : '\n\n[Ảnh minh họa: ' + String(part.caption || '').replace(/[\r\n]+/g, ' ') + ']\n\n').join('') + '\n';
  }

  async function dataURL(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return 'data:' + blob.type + ';base64,' + btoa(binary);
  }

  async function articleHTML(content, embedded = false) {
    const parts = [];
    for (const part of content.parts) {
      if (part.type === 'text') { parts.push('<pre>' + xml(part.text) + '</pre>'); continue; }
      const im = content.images.find(image => image.index === part.index); if (!im) continue;
      parts.push('<figure><img alt="' + xml(part.caption || 'Ảnh minh họa') + '" src="' + xml(embedded ? await dataURL(im.blob) : im.path) + '"><figcaption>' + xml(part.caption) + '</figcaption></figure>');
    }
    // Markdown giữ nguyên ký tự; không nhúng HTML/script do model trả về vào file xem ngoại tuyến.
    return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: file:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>' + xml(content.title) + '</title><style>body{font:16px/1.65 system-ui,sans-serif;margin:32px auto;padding:0 24px;max-width:960px;color:#172033}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}img{max-width:100%;height:auto}figure{margin:24px 0}figcaption{font-size:14px}@media print{body{margin:0;max-width:none}}</style></head><body><main>' + parts.join('') + '</main></body></html>';
  }

  async function wordImage(input) {
    const MAX_PIXELS = 16 * 1024 * 1024;
    let blob = input;
    if (blob.type === 'image/svg+xml') {
      const doc = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml');
      const svg = doc.documentElement;
      if (doc.querySelector('parsererror') || svg.localName !== 'svg') throw new Error('Ảnh SVG không hợp lệ.');
      const viewBox = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      const width = viewBox[2] || parseFloat(svg.getAttribute('width')) || 1024;
      const height = viewBox[3] || parseFloat(svg.getAttribute('height')) || 1024;
      if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw new Error('Kích thước SVG không hợp lệ.');
      const scale = Math.min(1, 2048 / Math.max(width,height));
      svg.setAttribute('width',String(Math.max(1,Math.round(width*scale))));
      svg.setAttribute('height',String(Math.max(1,Math.round(height*scale))));
      blob = new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});
    }
    let picture;
    if (blob.type === 'image/svg+xml') {
      const url = URL.createObjectURL(blob);
      try {
        picture = await new Promise((resolve,reject) => {
          const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('Không đọc được SVG để xuất Word.')); image.src = url;
        });
      } finally { URL.revokeObjectURL(url); }
    } else {
      picture = await createImageBitmap(blob);
    }
    try {
      const width = picture.naturalWidth || picture.width, height = picture.naturalHeight || picture.height;
      if (!(width > 0 && height > 0) || width * height > MAX_PIXELS) throw new Error('Ảnh quá lớn để nhúng Word (tối đa 16 triệu pixel). Tải ảnh riêng hoặc dùng ZIP.');
      if (!/^image\/(png|jpeg)$/.test(blob.type)) {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d'); if (!context) throw new Error('Canvas không khả dụng.');
        context.drawImage(picture,0,0);
        blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
        if (!blob) throw new Error('Không chuyển được ảnh sang PNG cho Word.');
      }
      return {blob,width,height};
    } finally { picture.close?.(); }
  }

  async function docx(content) {
    const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const relationships = [], media = [], defaults = new Map();
    const paragraphs = [], textParagraphs = text => text.split(/\r?\n/).map(line => {
      const h = line.match(/^(#{1,3})\s+(.*)$/);
      const body = h ? h[2] : line;
      const props = h ? '<w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>' : '';
      const runs = body.split(/(\*\*[^*]+\*\*)/g).map(part => {
        const bold = /^\*\*.*\*\*$/.test(part);
        return '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>' + (bold || h ? '<w:b/>' : '') + (h ? '<w:sz w:val="' + (36 - h[1].length * 4) + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + xml(bold ? part.slice(2, -2) : part) + '</w:t></w:r>';
      }).join('');
      return '<w:p>' + props + runs + '</w:p>';
    });
    for (const part of content.parts) {
      if (part.type === 'text') { paragraphs.push(...textParagraphs(part.text)); continue; }
      const im = content.images.find(image => image.index === part.index); if (!im) continue;
      const i = part.index;
      const {blob,width,height} = await wordImage(im.blob);
      const scale = Math.min(5486400 / width, 8000000 / height);
      const cx = Math.max(1,Math.round(width*scale)), cy = Math.max(1,Math.round(height*scale));
      const ext = blob.type === 'image/jpeg' ? 'jpg' : 'png', name = 'image' + (i + 1) + '.' + ext, id = 'rId' + (i + 1);
      defaults.set(ext, blob.type);
      media.push(['word/media/' + name, new Uint8Array(await blob.arrayBuffer())]);
      relationships.push('<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + name + '"/>');
      paragraphs.push('<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + (i + 1) + '" name="Ảnh ' + (i + 1) + '"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="' + name + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');
      if (part.caption) paragraphs.push(...textParagraphs(part.caption));
    }
    const documentXml = decl + '<w:document xmlns:w="' + W + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>' + paragraphs.join('') + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>';
    const types = decl + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + [...defaults].map(([e, t]) => '<Default Extension="' + e + '" ContentType="' + t + '"/>').join('') + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
    return window.ARKFileExportV64.zipEntries([
      ['[Content_Types].xml', types],
      ['_rels/.rels', decl + '<Relationships xmlns="' + relNs + '"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml', documentXml],
      ['word/_rels/document.xml.rels', decl + '<Relationships xmlns="' + relNs + '">' + relationships.join('') + '</Relationships>'], ...media
    ], {maxBytes:MAX_BYTES}).slice(0, undefined, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  async function build(message, format) {
    if (!supported.includes(format)) throw new Error('Chat chưa xuất trực tiếp .' + format + '. Có thể tải ZIP/Markdown hoặc dùng tab Tài liệu (nếu Admin đã bật).');
    const c = await collect(message, format !== 'txt', format === 'zip');
    let blob;
    if (format === 'txt' || format === 'md') blob = new Blob([format === 'md' ? await articleMarkdown(c, true) : articleText(c)], {type:(format === 'md' ? 'text/markdown' : 'text/plain') + ';charset=utf-8'});
    if (format === 'html') blob = new Blob([await articleHTML(c, true)], {type:'text/html;charset=utf-8'});
    if (format === 'docx') blob = await docx(c);
    if (format === 'zip') {
      const entries = [['noi_dung.md', await articleMarkdown(c)], ['noi_dung.html', await articleHTML(c)]];
      for (const file of c.code) entries.push(['files/' + file.path, file.content]);
      for (const im of c.images) entries.push([im.path, new Uint8Array(await im.blob.arrayBuffer())]);
      const layout = c.imageLayout ? {version:1,placements:c.imageLayout.placements.map(item => ({path:c.images.find(image => image.id === item.id)?.path,offset:item.offset,caption:item.caption}))} : undefined;
      entries.push(['manifest.json', JSON.stringify({version:1, model:c.model, files:entries.map(([name, raw]) => ({name, bytes:raw instanceof Uint8Array ? raw.length : enc.encode(raw).length})), images:c.images.map(({path,model}) => ({path,model})), ...(layout ? {imageLayout:layout} : {})}, null, 2)]);
      entries.push(['README.txt', 'GÓI NỘI DUNG ARK AI\n\nnoi_dung.md: câu trả lời và đường dẫn ảnh.\nnoi_dung.html: bản xem ngoại tuyến, giữ văn bản Markdown và ảnh.\nfiles/: các file từ khối mã có tên (nếu có).\nimages/: dữ liệu ảnh đã tạo thật (nếu có).\nmanifest.json: danh sách file và model trả về.\n\nGói chỉ chứa nội dung của câu trả lời đã chọn; không chứa cookie, API key hay toàn bộ lịch sử hội thoại. Mã nguồn trong gói chưa được thực thi hoặc kiểm thử tự động.\n']);
      blob = window.ARKFileExportV64.zipEntries(entries, {maxBytes:MAX_BYTES});
    }
    return {blob, name:c.stem + '.' + format};
  }

  function memoBuild(message, format) {
    const stamp = [message.text, message.artifacts, message.imageLayout, message.packageSource];
    let cached = cache.get(message);
    if (!cached || stamp.some((value, index) => value !== cached.stamp[index])) { cached = {stamp, formats:new Map()}; cache.set(message, cached); }
    const byFormat = cached.formats;
    if (!byFormat.has(format)) {
      const pending = build(message, format).catch(error => { byFormat.delete(format); throw error; });
      byFormat.set(format, pending);
    }
    return byFormat.get(format);
  }

  function releaseDetachedUrls() {
    for (const [anchor, url] of activeUrls) if (!anchor.isConnected) { URL.revokeObjectURL(url); activeUrls.delete(anchor); }
  }

  function render(container, message) {
    if (!message || message.role !== 'assistant' || /^Không có trả lời:/.test(message.text || '')) return;
    const card = node('section'); card.className = 'chat-artifacts'; card.setAttribute('aria-label', 'Tải nội dung trả lời');
    const plan = cleanMetadata(message).exportRequest;
    const auto = !!plan?.requested;
    card.append(node('strong', auto ? 'File theo yêu cầu' : 'Tải câu trả lời'));
    const row = node('div'); row.className = 'chat-artifact-actions'; card.append(row);
    const status = node('p'); status.className = 'chat-artifact-status'; status.setAttribute('role','status'); card.append(status);
    const formats = auto ? [...new Set([...(plan.formats || []), 'md', 'zip'])] : ['md','zip'];
    const unsupported = [], states = new Map();
    const refreshStatus = () => {
      const errors = [...states].filter(([,state]) => state.error).map(([format,state]) => '.' + format + ': ' + state.error);
      const pending = [...states].filter(([,state]) => state.pending).map(([format]) => '.' + format);
      const ready = [...states].filter(([,state]) => state.ready).map(([format]) => '.' + format);
      const parts = [];
      if (errors.length) parts.push('Chưa tạo được ' + errors.join('; ') + '.');
      if (unsupported.length) parts.push('Chat chưa xuất trực tiếp ' + unsupported.join(', ') + '. Dùng định dạng hỗ trợ hoặc tab Tài liệu (nếu Admin đã bật).');
      if (pending.length) parts.push('Đang tạo ' + pending.join(', ') + '…');
      if (ready.length) parts.push('Đã sẵn sàng ' + ready.join(', ') + '. Bấm tên file để tải.');
      if (ready.includes('md') && (message.packageSource?.artifacts || message.artifacts)?.length) parts.push('Markdown nhúng ảnh dạng data-URI; nếu trình đọc không hiện ảnh, dùng HTML, Word hoặc ZIP.');
      status.textContent = parts.join(' ');
    };
    for (const format of formats) {
      if (!supported.includes(format)) { unsupported.push('.' + format); continue; }
      const btn = node('button', 'Tạo .' + format); btn.type = 'button'; btn.className = 'chat-artifact-button'; row.append(btn);
      let prepared = false;
      const prepare = async () => {
        if (prepared || btn.disabled) return;
        btn.disabled = true; btn.textContent = 'Đang tạo .' + format + '…';
        states.set(format,{pending:true}); refreshStatus();
        const progress=window.ARKUIV71?.notify('Đang tạo .'+format+'…','run',0);
        try {
          const result = await memoBuild(message, format);
          if (!card.isConnected) {progress?.close();return;}
          const link = node('a', 'Tải ' + result.name); link.className = 'chat-artifact-download'; link.download = result.name;
          link.href = URL.createObjectURL(result.blob); activeUrls.set(link, link.href);
          btn.replaceWith(link); prepared = true;
          if (window.ARKUserTabPolicyV2?.tabs?.library && window.ARKUserSuiteV80?.saveLocal) {
            const save = node('button','Lưu thư viện .' + format); save.type='button';save.className='chat-artifact-button';
            const owner = window.ARKUserSuiteV80?.account?.() ?? window.ARKMemoryIdentity?.current?.();
            save.addEventListener('click',async()=>{if(save.disabled)return;save.disabled=true;const progress=window.ARKUIV71.notify('Đang lưu vào thư viện…','run',0);try{if(owner!==(window.ARKUserSuiteV80?.account?.()??window.ARKMemoryIdentity?.current?.()))throw Error('Tài khoản đã thay đổi.');const msg=await window.ARKUserSuiteV80.saveLocal(result.name,result.blob);progress.finish(msg,'ok');}catch(e){progress.finish(String(e.message||e),'err');}finally{save.disabled=false;}});row.append(save);
          }
          states.set(format,{ready:true}); refreshStatus();progress?.finish('Đã tạo '+result.name,'ok');
        } catch (error) {
          btn.textContent = 'Thử lại .' + format;
          states.set(format,{error:String(error?.message || error)}); refreshStatus();progress?.finish(String(error?.message||error),'err');
        } finally { btn.disabled = false; }
      };
      btn.addEventListener('click', () => { void prepare(); });
      if (auto && (plan.formats || []).includes(format)) queueMicrotask(() => { void prepare(); });
    }
    refreshStatus();
    container.append(card);
    requestAnimationFrame(releaseDetachedUrls);
  }

  window.addEventListener('pagehide', () => { for (const url of activeUrls.values()) URL.revokeObjectURL(url); activeUrls.clear(); });
  window.ARKChatArtifacts = Object.freeze({request, sourceForRequest, decorate, cleanMetadata, render, build, codeFiles});
})();
