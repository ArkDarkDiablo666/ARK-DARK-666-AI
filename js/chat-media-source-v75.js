// Chọn lại nội dung đã viết khi người dùng yêu cầu chèn ảnh; không gọi model hay sửa lịch sử.
(() => {
  'use strict';
  const MAX_HISTORY = 400, MAX_TEXT = 8 * 1024 * 1024, MAX_PROMPT = 4000;
  const enc = new TextEncoder();
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const boundedText = value => typeof value === 'string' && value.length <= MAX_TEXT && enc.encode(value).length <= MAX_TEXT ? value : '';

  // Khối Markdown/văn bản có thể chính là bài viết; khối chương trình/HTML không phải bài.
  function proseOf(text) {
    let fence = '', keep = false;
    const output = [];
    for (const line of text.split(/\r?\n/)) {
      const marker = line.match(/^\s{0,3}(`{3,}|~{3,})([^\n]*)$/);
      if (marker) {
        if (!fence) {
          fence = marker[1][0];
          keep = /^(?:md|markdown|text|txt|plaintext)\s*$/i.test(marker[2].trim());
        } else if (marker[1][0] === fence && !marker[2].trim()) { fence = ''; keep = false; }
        continue;
      }
      if (!fence || keep) output.push(line);
    }
    return output.join('\n').trim();
  }

  function offTaskParts(text) {
    const plain = normalize(proseOf(text.slice(0, 64000))).replace(/[*_`]/g, '');
    const paragraphs = plain.split(/\n\s*\n/).map(value => value.trim()).filter(Boolean);
    const intro = paragraphs.slice(0, 2).join('\n').slice(0, 1600);
    const promptHeadings = plain.split('\n').filter(line => /^(?:#{1,6}\s*|\d+[.)]\s*)?prompt(?:\s+(?:anh|hinh|image|tao|\d+)\b|\s*[:—–(])/.test(line.trim())).length;
    const alternativeHeading = /^(?:#{1,6}\s*|\d+[.)]\s*)?(?:prompt(?:\s+(?:anh|hinh|image|tao|\d+)\b|\s*[:—–(])|(?:phuong an|lua chon)\s*\d*\s*[:—–-]?\s*(?:html|svg)\b|(?:ma|code)\s+html\b)/m;
    const alternative = plain.search(alternativeHeading);
    const beforeAlternative = alternative >= 0 ? plain.slice(0, alternative) : plain;
    const lead = /^(?:#{1,6}\s*)?(?:xin loi|rat tiec|minh|toi|hien tai|trong (?:khung|phien|cuoc|giao dien)|luu y|duoi day|ban co the|de tao|neu ban|thay vi|vi vay|do do|however|sorry|i\b|in this|here are|you can)/;
    const offer = /^(?:viet|tao|thiet ke|su dung|sao chep|copy|generate|create|write)\b[^\n.!?]{0,100}\b(?:prompt|trang html|html|svg|css)\b/;
    const body = beforeAlternative.split(/\n\s*\n/).map(value => value.trim().replace(/^(?:[-+]\s+|\d+[.)]\s*)/, '')).filter(value => value.length >= 100 && !lead.test(value) && !offer.test(value) && !/^#{1,6}\s+[^\n]+$/.test(value));
    // Một bài thật có thể có lời lưu ý hoặc brief ngắn ở cuối. Không bỏ cả bài đó.
    const hasBody = body.join('\n').length >= 220 || /(?:^|\n)#{1,6}\s*(?:bai viet(?:\s+hoan chinh)?|noi dung bai(?:\s+viet)?|caption|article)\s*[:\n]/.test(plain) && plain.length > 350;
    return { plain, intro, promptHeadings, hasBody };
  }

  function isOffTaskArticle(value) {
    if (typeof value !== 'string' || !value.trim()) return false;
    const { plain, intro, promptHeadings, hasBody } = offTaskParts(value);
    if (hasBody) return false;
    const limitation = /\b(?:khong the|chua the|khong co|chua co|khong ho tro|chua ho tro|cannot|can't|unable to|do not have|don't have)\b[^.!?\n]{0,180}\b(?:tao|gen|sinh|xuat|chen|gui|dinh kem|create|generate|attach|render)\b[^.!?\n]{0,75}\b(?:anh|hinh|image|images|picture|pictures)\b/.test(intro)
      || /\b(?:khong co|chua co|do not have|don't have)\b[^.!?\n]{0,80}\b(?:cong cu|tool|tools)\b[^.!?\n]{0,100}\b(?:anh|hinh|image|images)\b/.test(intro);
    const firstPerson = /\b(?:minh|toi|tro ly|chatgpt|trong (?:khung|phien|cuoc|giao dien)|i|this chat|here)\b/.test(intro);
    const alternatives = /\b(?:prompt|html|svg|midjourney|dall-e|stable diffusion|lenh tao anh|mo ta anh|image prompt)\b/.test(plain);
    if (limitation && firstPerson && (alternatives || plain.length < 900)) return true;
    const promptIntro = /^(?:#{1,6}\s*)?(?:(?:duoi day|day la|minh gui|toi gui|ban co the dung|here are)[^\n.!?]{0,160}\b(?:prompt|prompts|lenh tao anh)\b)/.test(intro);
    const externalPrompts = /\b(?:midjourney|dall[·.-]?e|gemini|cong cu khac|cac prompt sau)\b/.test(plain);
    return promptIntro && promptHeadings > 0 || promptHeadings >= 2 && externalPrompts
      || /^(?:#{1,6}\s*)?prompt(?:\s+(?:tao\s+)?(?:anh|hinh anh|image))?\s*(?:\d+|[:—–(])/.test(intro) && plain.length < 18000;
  }

  function isAcknowledgement(text) {
    const plain = normalize(proseOf(text)).replace(/[*_`#]/g, '').trim();
    if (/^(?:khong co tra loi|chua tao duoc anh|loi khi|model khong tra ve)/.test(plain)) return true;
    if (/^da tao\s+\d+\s+anh\s*(?:theo yeu cau\s*)?[.!\n]|^da chuan bi noi dung de xuat file\b/.test(plain)) return true;
    if (plain.length > 300) return false;
    return /^(?:(?:toi|minh)\s+)?da\s+(?:chuan bi|tao|xuat|dong goi|chen|them|luu|tai|gui|hoan tat)\b/.test(plain)
      || /^(?:ok|okay|vang|duoc|dong y|san sang|cam on)[.!\s]*$/.test(plain);
  }

  function cleanImages(value) {
    try { return window.ARKChatImages?.clean?.(value) || []; } catch { return []; }
  }

  function sourceOf(message) {
    if (!record(message) || message.role !== 'assistant') return null;
    let metadata = {};
    try { metadata = window.ARKChatArtifacts?.cleanMetadata?.(message) || {}; } catch {}
    // Không tự tin packageSource nhập từ JSON nếu bộ kiểm tra chưa được nạp.
    const source = record(metadata.packageSource) ? metadata.packageSource : message;
    const imageAspect = source === message ? metadata.imageAspect : source.imageAspect;
    const text = boundedText(source.text), artifacts = cleanImages(source.artifacts);
    let imageLayout;
    try { imageLayout = window.ARKChatImages?.cleanLayout?.(source.imageLayout, text, artifacts); } catch {}
    return { text, model:typeof source.model === 'string' ? source.model.slice(0,120) : '', artifacts,
      ...(imageLayout ? {imageLayout} : {}), ...(imageAspect ? {imageAspect} : {}), sourcePrompt:typeof source.sourcePrompt === 'string' ? source.sourcePrompt.slice(0,MAX_PROMPT) : '', packaged:source !== message };
  }

  function userBefore(history, index) {
    for (let i = index - 1; i >= 0; i--) {
      const message = history[i];
      if (record(message) && message.role === 'user' && typeof message.text === 'string') return message.text.slice(0,MAX_PROMPT);
    }
    return '';
  }

  function originalPrompt(history, index, source) {
    if (source.sourcePrompt) return source.sourcePrompt;
    if (source.packaged) {
      for (let i = index - 1; i >= 0; i--) {
        const prior = history[i];
        if (record(prior) && prior.role === 'assistant' && prior.text === source.text) {
          return typeof prior.sourcePrompt === 'string' && prior.sourcePrompt ? prior.sourcePrompt.slice(0,MAX_PROMPT) : userBefore(history, i);
        }
      }
      // Khi chỉ nhập thông báo xuất file, không lấy câu "Xuất ZIP" làm brief thương hiệu.
      const prompt = userBefore(history, index);
      if (window.ARKChatArtifacts?.request?.(prompt)?.contextOnly) return '';
      return prompt;
    }
    return userBefore(history, index);
  }

  function findArticle(values) {
    if (!Array.isArray(values)) return null;
    const history = values.slice(-MAX_HISTORY);
    for (let i = history.length - 1; i >= 0; i--) {
      const source = sourceOf(history[i]);
      if (!source?.text || isAcknowledgement(source.text) || isOffTaskArticle(source.text)) continue;
      const prose = proseOf(source.text);
      if (/^\s*<(?:!doctype|html|svg)\b/i.test(prose)) continue;
      const sourcePrompt = originalPrompt(history, i, source);
      const caption = /\b(?:viet|soan|tao|write|draft|create)\b[^\n]{0,70}\b(?:caption|khau hieu|slogan|tagline)\b/.test(normalize(sourcePrompt));
      const minimum = caption ? 24 : 100;
      if (prose.replace(/[#*_`\s]/g, '').length < minimum) continue;
      const { packaged, ...result } = source;
      return { ...result, sourcePrompt };
    }
    return null;
  }

  function findExistingImages(values) {
    if (!Array.isArray(values)) return [];
    const history = values.slice(-MAX_HISTORY);
    for (let i = history.length - 1; i >= 0; i--) {
      const source = sourceOf(history[i]);
      if (source?.artifacts.length) return source.artifacts;
    }
    return [];
  }

  window.ARKChatMediaSource = Object.freeze({ findArticle, findExistingImages, isOffTaskArticle });
})();
