// Dùng chung cho router máy chủ và Chat: sản phẩm được yêu cầu quyết định tác vụ.
// Lịch sử chỉ cung cấp ngữ cảnh; lệnh hiện tại và các phủ định luôn được xét trước.
// Giữ khác biệt dùng/đừng trước khi bỏ dấu; hai từ không được có cùng ý nghĩa phủ định.
const normalize = value => String(value || '').normalize('NFC').replace(/sử dụng|dùng/gi, 'su_dung').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const IMAGE_NOUN = '(?:hinh anh|hinh minh hoa|anh(?: minh hoa)?|hinh|images?|pictures?|photos?|illustrations?|poster|banner|logo|icon|infographic|avatar|sticker|svg)';
const COUNT = '(?:(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|one|two|three|four|five|six|seven|eight|nine|ten|a|an|the|\\d+)\\s+)?';
const FILL = '(?:(?:cho toi|giup toi|giup|them|moi|lai|ngay|luon|truc tiep|cac|nhung|vai|some)\\s+){0,5}';
const IMAGE_ACTION = new RegExp('\\b(?:tao|sinh|ve|thiet ke|gen|generate|create|design|draw|render|regenerate)\\s+' + FILL + COUNT + '(?:buc |tam |bo |set of )?' + IMAGE_NOUN + '\\b', 'g');
const INSERT_ACTION = new RegExp('\\b(?:chen|them|bo sung|dua|gan|long ghep|tich hop|insert|add|embed|include|attach|place)\\s+' + FILL + COUNT + '(?:buc |tam )?' + IMAGE_NOUN + '\\b|\\b(?:chen|them|bo sung|dua|gan|insert|add|embed)\\s+(?:vao|cho|trong|into|to)\\s+(?:bai(?: viet)?|noi dung|article|post)(?:\\s+(?:nay|tren|do|o tren|vua roi|this|above))?\\s+' + COUNT + '(?:buc |tam )?' + IMAGE_NOUN + '\\b', 'g');
const BARE_IMAGE_FOLLOWUP = new RegExp('^(?:(?:hay|vui long|please)\\s+)?(?:tao them|them|bo sung|chen|add|insert)\\s+' + COUNT + '(?:anh(?: minh hoa)?|hinh(?: anh| minh hoa)?|images?|illustrations?)(?:\\s+(?:nua|luon|nhe|di|more|please))*[.!?]*$');
const ARTICLE_NOUN = '(?:bai viet|bai (?:marketing|quang cao|seo|ve|dang|gioi thieu|chuan seo|pr|blog|truyen thong|tin tuc|bao)|noi dung|caption|content|article|post|blog post|marketing (?:article|post|copy))';
const TEXT_ACTION = new RegExp('\\b(?:viet(?: lai)?|soan|tao|gen|lam|chinh sua|sua(?: lai)?|hoan thien|cap nhat|toi (?:muon|can)|minh (?:muon|can)|write|rewrite|draft|create|generate|i (?:want|need))\\s+(?:(?:cho toi|giup toi|giup|them|mot|moi|toan bo|day du|a|an|the|one|\\d+)\\s+){0,5}' + ARTICLE_NOUN + '\\b', 'g');
const CODE_ACTION = /\b(?:viet|tao|xay dung|lap trinh|code|build|create|develop|write|implement|thiet ke)\s+(?:(?:cho toi|giup toi|giup|mot|moi|the|a|an)\s+){0,5}(?:website|trang web|landing page|web app|ung dung|app|api|script|chuong trinh|code|ma nguon|ham|function|file\s+\S+\.(?:js|jsx|ts|tsx|py|rs|go|java|cs|cpp|c|php|html|css))\b/g;
const UI_ACTION = /\b(?:thiet ke|ve|tao|design|draw|create)\s+(?:(?:cho toi|giup toi|giup|mot|moi|a|an|the)\s+){0,5}(?:giao dien|dashboard|ui(?:\/ux)?|ux|wireframe|mockup|figma)\b/g;
const IMAGE_ATTACHMENT = new RegExp('\\b(?:kem|co|voi|them|va|bao gom|with|include|including|and|plus)\\s+(?:theo\\s+)?(?:(?:cac|nhung|vai|some)\\s+)?' + COUNT + '(?:buc |tam )?' + IMAGE_NOUN + '\\b', 'g');
const NO_IMAGE = /\b(?:khong|dung|ko|chua|without|no|do not|don't)\s+(?:(?:can|muon|tao|ve|gen|chen|them|dua|gan|su_dung|su dung|generate|create|draw|include|insert|add|kem|co)\s+){0,5}(?:hinh anh|anh|minh hoa|images?|pictures?|photos?|illustrations?)\b/g;
const ADVICE = /^(?:(?:hay|vui long|please)\s+)?(?:cach|lam (?:sao|the nao)|tai sao|vi sao|giai thich|huong dan|so sanh|phan tich|danh gia|nhan xet|liet ke|goi y|de xuat|what|how (?:to|do|does)|why|explain|compare|analyze|analyse|suggest)\b/;
const PROMPT_ACTION = /\b(?:viet|soan|goi y|tao|dua|cho|gui|write|draft|suggest|create|give|provide)\s+(?:(?:cho toi|giup toi|toi|mot|a|the|cac|nhung|only|just|chi)\s+){0,4}(?:prompt|prompts)\b|\b(?:chi can|chi muon|only need|just want)\s+(?:mot\s+|a\s+)?prompt\b/g;
const ARTICLE_REF = /\b(?:vao|cho|trong|kem|gan voi|into|for|to|in)\s+(?:tung phan (?:cua )?)?(?:(?:bai(?: viet| marketing| quang cao| seo| dang| gioi thieu)?|noi dung|article|post)(?:\b))|\b(?:bai(?: viet| marketing| quang cao| seo| dang| gioi thieu)?|noi dung|article|post)\s+(?:nay|tren|do|o tren|vua roi|vua viet|hien tai|above|previous|this)\b/;
const EXISTING_IMAGE = /\b(?:anh|hinh anh|hinh minh hoa|hinh|images?|pictures?|photos?|illustrations?)\s+(?:nay|do|tren|o tren|vua (?:tao|gui)|da (?:tao|gui|tai)|co san|dinh kem|toi (?:gui|tai)|attached|above|already|existing)\b|\b(?:these|this|existing|attached|previous)\s+(?:images?|pictures?|photos?|illustrations?)\b/;
const EXPORT_ACTION = /\b(?:dong goi|xuat|tai|luu|export|download|package|save)\b[^.\n]{0,75}\b(?:file|tep|zip|docx|pdf|markdown|md|txt|html|xlsx|pptx|word|excel|powerpoint)\b|\b(?:thanh|as)\s+(?:mot\s+|a\s+)?(?:file\s+)?(?:zip|docx|pdf|markdown|txt|xlsx|pptx)\b/;
const DOCUMENT_FILE = /\b(?:tao|create|generate)\s+(?:(?:mot|a|the)\s+)?(?:file|tep|tai lieu|document)\s+(?:zip|docx|pdf|markdown|txt|xlsx|pptx|word|excel|powerpoint)\b/;

function action(pattern, text) {
  pattern.lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const before = text.slice(Math.max(0, match.index - 100), match.index);
    // Không nhầm "cách tạo ảnh", "prompt: tạo ảnh" hoặc "đừng chỉ viết prompt" thành lệnh độc lập.
    if (/^ve\s/.test(match[0]) && /\b(?:bai(?: viet)?|noi dung|chu de)\s*$/.test(before)) continue;
    if (/\b(?:bai(?: viet)? ve|noi dung ve|chu de(?: ve)?|article about|post about)\s*$/.test(before)) continue;
    if (/\b(?:cach|huong dan|quy trinh|ve viec|how to|guide to|prompt(?:s)?(?: de| for| to)?)\s*[:：-]?\s*$/.test(before)) continue;
    if (/\b(?:khong|dung|ko|do not|don't|without)\s+(?:(?:chi|can|muon|nen|phai|just|only|merely)\s+){0,4}$/.test(before)) continue;
    return match;
  }
  return null;
}

function deniesImages(text, existing) {
  NO_IMAGE.lastIndex = 0;
  for (const match of text.matchAll(NO_IMAGE)) {
    const after = text.slice(match.index + match[0].length);
    // "Không tạo ảnh mới, chèn ảnh đã có" vẫn cho phép dùng ảnh đã có; không gọi gen mới.
    if (existing && /\b(?:tao|ve|gen|generate|create|draw)\b/.test(match[0])) continue;
    if (/^\s+(?:svg|gia|bang (?:html|svg|code)|stock)\b/.test(after)) continue;
    return true;
  }
  return false;
}

function imageCount(text) {
  const match = text.match(new RegExp('\\b(\\d+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|one|two|three|four|five|six|seven|eight|nine|ten|a|an)\\s+(?:buc |tam )?' + IMAGE_NOUN + '\\b'));
  if (!match) return { count: 1, countSpecified: false };
  const words = { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 };
  return { count: words[match[1]] || Math.max(1, Number(match[1])), countSpecified: true };
}

function svgRequested(text) {
  const denied = /\b(?:khong|dung|ko|without|no|not|don't|do not)\b[^,.;!?\n]{0,65}\bsvg\b/.test(text);
  if (denied) return false;
  return !!action(/\b(?:anh|hinh(?: anh)?|logo|icon|poster|banner|minh hoa)\s+(?:(?:dang|dinh dang|bang|file)\s+)?svg\b|\b(?:tao|ve|gen|dung|su_dung|su dung|dinh dang|xuat|generate|create|draw|as|in|using)\s+(?:file\s+)?svg\b/g, text);
}

function hasArticleHistory(history) {
  const rows = (Array.isArray(history) ? history : []).slice(-16);
  let hasAnswer = false;
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index], value = normalize(row?.text || row?.content || '').replace(/```[\s\S]*?```/g, ' ').trim();
    if (row?.role === 'assistant') { if (value.length > 40) hasAnswer = true; continue; }
    if (row?.role !== 'user') continue;
    if (action(TEXT_ACTION, value)) return hasAnswer;
    // Theo mạch bổ sung ảnh, nhưng không lấy bài cũ sau một chủ đề hội thoại khác.
    if (BARE_IMAGE_FOLLOWUP.test(value) || ARTICLE_REF.test(value) && (action(IMAGE_ACTION, value) || action(INSERT_ACTION, value))) continue;
    return false;
  }
  return false;
}

export function classifyDeliverable(input, context = {}) {
  const text = normalize(input).replace(/```[\s\S]*?```/g, ' ').trim();
  const empty = { intent: '', image: false, imageOnly: false, ui: false, svg: false, count: 1, countSpecified: false, aspect: '1:1', contextualImage: false, insertIntoArticle: false, articleRequested: false, reuseExistingImage: false };
  if (!text) return empty;
  const article = action(TEXT_ACTION, text) || action(/\b(?:viet|soan|tao|gen|lam|write|draft|create)\s+(?:(?:cho toi|giup toi|giup|mot|moi|day du|a|an|the|\d+)\s+){0,5}(?:bai|blog|caption|content)(?=\s+(?:ve|chuan|quang|marketing|seo|pr|gioi thieu|cho|kem|with|about)\b)/g, text) || action(/\b(?:viet lai|chinh sua|sua lai|cap nhat|hoan thien|rewrite|revise|edit)\s+(?:bai(?: viet)?)(?:\s+(?:nay|tren|vua roi|da viet))?(?=\s+(?:va|voi|kem|cho|de)\b|[,.!?;]|$)/g, text), generated = action(IMAGE_ACTION, text), inserted = action(INSERT_ACTION, text);
  const code = action(CODE_ACTION, text), ui = action(UI_ACTION, text), attached = action(IMAGE_ATTACHMENT, text);
  const existingRef = EXISTING_IMAGE.test(text), articleRef = ARTICLE_REF.test(text);
  const used = existingRef && action(/\b(?:dung|su_dung|su dung|lay|use|reuse)\s+(?:(?:cac|nhung|the|these|this)\s+)?(?:anh|hinh anh|hinh|images?|pictures?|photos?)\b/g, text);
  const promptOnly = !!action(PROMPT_ACTION, text) && !generated && !inserted && !used;
  const advice = ADVICE.test(text);
  const reuseExistingImage = !!(existingRef && (inserted || used || article && attached) && !generated);
  const blocked = deniesImages(text, reuseExistingImage);
  const ratio = text.match(/\b(\d+(?:\.\d+)?)\s*[:x×]\s*(\d+(?:\.\d+)?)\b/);
  const aspect = ratio && Number(ratio[1]) > 0 && Number(ratio[2]) > 0 ? ratio[1] + ':' + ratio[2] : '1:1';
  const distributed = /\b(?:moi|tung)\s+(?:muc|phan|doan)\b[^.\n]{0,40}\b(?:mot|1)\s+(?:anh|hinh)\b/.test(text);
  const details = { ...empty, aspect, svg: svgRequested(text), ...imageCount(text), ...(distributed ? { count:3, countSpecified:false } : {}), articleRequested: !!article };
  const promptArtifact = /\b(?:chi|chi can|chi muon|hay|vui long|can)\s+(?:(?:viet|soan|tao|liet ke|goi y)\s+)?(?:cac\s+)?(?:prompt|prompts|mo ta anh|mo ta hinh anh)\b/.test(text) && !generated && !inserted;
  if (advice || promptOnly || promptArtifact) return { ...details, intent: 'chat', imageSuppressed: true };

  const imageAction = generated || inserted || used;
  // Chèn ảnh bằng HTML hoặc vào mã web là sửa code; dashboard ở trong brief ảnh không thuộc trường hợp này.
  const imageCodeEdit = inserted && (/\b(?:vao|trong|into|to)\s+(?:(?:the|file)\s+)?(?:website|trang web|landing page|web app|component|html|[\w./-]+\.(?:html|jsx|tsx))\b/.test(text) || !article && !articleRef && /\b(?:bang|using|with)\s+(?:html|react|vue|svelte|javascript|css)\b/.test(text));
  if (imageCodeEdit || code && (!imageAction || code.index < imageAction.index) && (!article || code.index < article.index)) return { ...details, intent: 'code' };

  const bareFollowup = BARE_IMAGE_FOLLOWUP.test(text);
  const previousArticle = bareFollowup && hasArticleHistory(Array.isArray(context) ? context : context.history);
  const imageRequiredInArticle = articleRef && action(new RegExp('\\b(?:phai co|can co|can them|needs?|must include)\\s+' + COUNT + IMAGE_NOUN + '\\b', 'g'), text);
  // Explicit image requirements can be in a separate bullet or sentence, not next to "kèm".
  const articleImageSpec = article && /(?:^|[,.!?;:\n]\s*|\b(?:yeu cau|moi muc|moi phan|tung muc|tung phan)\s*[:,-]?\s*)(?:[-*]\s*)?(?:(?:can|phai|nen|co|bao gom)\s+)?(?:hinh anh|hinh minh hoa|anh minh hoa|anh that|anh(?=\s*:)|images?|illustrations?)\b(?:[^.\n]{0,140})/i.test(text) && /\b(?:minh hoa|truc tiep|thuc te|anh that|ti le|ty le|moi muc|moi phan|tung phan|tung muc|inline|illustration|actual images)\b/.test(text);
  const lastAnswer = (Array.isArray(context.history) ? context.history : Array.isArray(context) ? context : []).slice(-12).reverse().find(row => row?.role === 'assistant');
  const hasImageDraft = /(?:^|\n)[ \t]{0,3}(?:!\[[^\]\n]{0,250}\]\(\s*IMAGE\s*:|\[\[ARK_IMAGE_[1-8]\]\])/im.test(String(lastAnswer?.text || lastAnswer?.content || ''));
  const retryDraft = !article && hasImageDraft && /\b(?:van|chua|khong|thieu|mat)\b[^.\n]{0,50}\b(?:anh|hinh anh|hinh minh hoa)\b|\b(?:anh|hinh anh)\b[^.\n]{0,50}\b(?:chua|khong)\s+(?:duoc|hien|tao|co)\b/.test(text) && !/\b(?:khong can|khong muon|dung|khong tao|khong chen)\b/.test(text);
  if (retryDraft && !blocked) return { ...details, intent:'chat', image:true, imageOnly:true, contextualImage:true, insertIntoArticle:true, retryImageDraft:true };
  // "chưa có ảnh được tạo" reports failure, not a request to opt out.
  if (retryDraft && /\b(?:van chua co|chua co|van khong co|khong thay|chua thay)\s+(?:anh|hinh anh)\b/.test(text)) return { ...details, intent:'chat', image:true, imageOnly:true, contextualImage:true, insertIntoArticle:true, retryImageDraft:true };
  const wantsImage = !blocked && !!(imageAction || article && attached || imageRequiredInArticle || articleImageSpec);
  const insertIntoArticle = wantsImage && !!(article || articleRef || previousArticle);
  const contextualImage = wantsImage && !article && !!(insertIntoArticle || existingRef || previousArticle || bareFollowup);
  const media = { imageSuppressed: blocked, image: wantsImage, insertIntoArticle, contextualImage, reuseExistingImage: wantsImage && reuseExistingImage };
  if (article) return { ...details, ...media, intent: 'chat' };
  if (wantsImage) return { ...details, ...media, intent: insertIntoArticle ? 'chat' : 'image', imageOnly: true };
  if (ui && /\b(?:bang|using|with)\s+(?:react|html|vue|svelte|angular)|\b(?:code|ma nguon)\b/.test(text)) return { ...details, intent: 'code' };
  if (ui && !blocked) return { ...details, intent: 'image', ui: true };
  if (blocked || EXPORT_ACTION.test(text) || DOCUMENT_FILE.test(text)) return { ...details, intent: 'chat' };
  return details;
}
