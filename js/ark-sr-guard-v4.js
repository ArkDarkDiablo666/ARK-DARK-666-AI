/* ARK_SR_VERIFICATION_V4 - no eval, no source execution. */
(() => {
  'use strict';
  if (window.ARKSRGuardV4) return;
  const risky = /(^|\/)(?:db|migrations)(\/|$)|\.sql$|(^|\/)_(?:middleware|routes)\.(?:js|json)$|(^|\/)(?:auth|admin-session)(?:\.js)$|oauth|csrf|session|account-lock/i;
  const category = s => /^(security|functional|compatibility|accessibility|quality|performance|configuration)$/.test(String(s||'').toLowerCase()) ? String(s).toLowerCase() : 'unclassified';
  function validFinding(source, issue) {
    if (typeof source !== 'string' || !issue || typeof issue.evidence !== 'string') return false;
    const e = issue.evidence;
    if (e.length < 8 || e.length > 5000) return false;
    const first = source.indexOf(e);
    return first >= 0 && first === source.lastIndexOf(e);
  }
  function needsManual(path) { return risky.test(String(path||'')); }
  function findingId(path, issue) {
    const key=String(path||'')+'\u001f'+String(issue?.line||'')+'\u001f'+String(issue?.evidence||'');
    let h=2166136261;
    for(let i=0;i<key.length;i++){h^=key.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
    return 'ark-sr-'+h.toString(16).padStart(8,'0');
  }
  function applyEdits(source, edits, issue, path) {
    if (needsManual(path)) throw new Error('File nhạy cảm: chỉ đề xuất để duyệt thủ công, không tự ghép gói áp dụng.');
    if (!validFinding(source, issue)) throw new Error('Bằng chứng không tồn tại duy nhất trong file hiện tại.');
    if (!Array.isArray(edits) || !edits.length || edits.length > 3) throw new Error('Phải có 1-3 chỉnh sửa.');
    const center = source.indexOf(issue.evidence);
    let result = source;
    let touched = false;
    for (const edit of edits) {
      if (!edit || typeof edit.old !== 'string' || !edit.old || edit.old.length > 5000 ||
          typeof edit.new !== 'string' || edit.new.length > 10000 || edit.old === edit.new)
        throw new Error('Cặp old/new không hợp lệ hoặc không tạo thay đổi.');
      const at = result.indexOf(edit.old);
      if (at < 0 || result.lastIndexOf(edit.old) !== at) throw new Error('old không khớp duy nhất.');
      // Prevent an AI-proposed edit from silently rewriting an unrelated location.
      if (Math.abs(at - center) > 5000) throw new Error('Chỉnh sửa nằm quá xa bằng chứng, cần duyệt thủ công.');
      result = result.slice(0, at) + edit.new + result.slice(at + edit.old.length);
      touched = true;
    }
    if (!touched || result === source) throw new Error('Bản vá không thay đổi file.');
    if (Math.max(source.length, result.length) > 2000000) throw new Error('File quá lớn để ghép an toàn trong trình duyệt.');
    if (String(path).endsWith('.json')) {
      try { JSON.parse(result); } catch { throw new Error('Bản vá JSON có lỗi cú pháp.'); }
    }
    return result;
  }
  window.ARKSRGuardV4 = Object.freeze({version:'ARK_SR_VERIFICATION_V4',validFinding,needsManual,applyEdits,category,findingId});
})();
