// ARK_V45_BACKEND_GUARD
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const text = (x,n) => typeof x === 'string' && x.trim().length > 0 && x.length <= n;
const plain = x => { try { return JSON.stringify(x).length < 150000; } catch { return false; } };

export function validateAgent(x) {
  if (!obj(x) || !plain(x))
    return 'Dữ liệu Agent không hợp lệ hoặc quá lớn';

  if (!text(x.name,120))
    return 'Tên Agent phải có từ 1 đến 120 ký tự';

  if (x.role !== undefined &&
      !['solo','worker','orchestrator'].includes(x.role))
    return 'Vai trò Agent không hợp lệ';

  if (x.maxSteps !== undefined &&
      (!Number.isInteger(x.maxSteps) ||
       x.maxSteps < 0 || x.maxSteps > 100))
    return 'maxSteps phải từ 0 đến 100';

  for (const k of [
    'persona','description','model',
    'tasks','tools','skills','delegates'
  ]) {
    if (x[k] !== undefined &&
        (typeof x[k] !== 'string' ||
         x[k].length > (k === 'persona' ? 80000 : 12000)))
      return 'Trường '+k+' không hợp lệ';
  }

  if (x.params !== undefined && !obj(x.params))
    return 'params phải là object';

  return '';
}

export function validateSkill(x) {
  if (!obj(x) || !plain(x))
    return 'Skill không hợp lệ hoặc quá lớn';

  if (!/^[a-z0-9][a-z0-9_]{1,59}$/.test(x.name || ''))
    return 'Tên Skill phải là slug 2–60 ký tự';

  if (!text(x.instructions,120000))
    return 'Nội dung Skill rỗng hoặc vượt 120.000 ký tự';

  if (x.description !== undefined &&
      (typeof x.description !== 'string' ||
       x.description.length > 10000))
    return 'Mô tả Skill quá dài';

  if (x.tabs !== undefined && typeof x.tabs !== 'string')
    return 'tabs phải là chuỗi';

  return '';
}

export function validateTool(x) {
  if (!obj(x) || !plain(x))
    return 'Tool không hợp lệ hoặc quá lớn';

  if (!/^[a-z][a-z0-9_]{1,29}$/.test(x.name || ''))
    return 'Tên Tool không hợp lệ';

  if (!['GET','POST'].includes(x.method))
    return 'Phương thức phải là GET hoặc POST';

  if (!text(x.description,8000))
    return 'Cần mô tả Tool';

  if (!obj(x.props) || Object.keys(x.props).length > 12)
    return 'props phải là object, tối đa 12 tham số';

  for (const [k,v] of Object.entries(x.props)) {
    if (!/^[a-zA-Z_][\w]{0,63}$/.test(k) ||
        !obj(v) ||
        !['string','number','boolean'].includes(v.type))
      return 'Tham số '+k+' không hợp lệ';
  }

  if (!text(x.url,3000))
    return 'URL Tool không hợp lệ';

  if (/\{[^}]+\}/.test(
    x.url.split('/').slice(0,3).join('/')
  ))
    return 'Không được thay hostname bằng tham số';

  let u;

  try {
    u=new URL(
      x.url.replace(/\{[a-zA-Z_]\w*\}/g,'x')
    );
  } catch {
    return 'URL Tool không hợp lệ';
  }

  if (u.protocol !== 'https:' ||
      u.username || u.password || u.hash)
    return 'Tool chỉ dùng HTTPS, không chứa thông tin đăng nhập trong URL';

  const h=u.hostname.toLowerCase();

  if (
    h==='localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    /^\[.*\]$/.test(h) ||
    /^(?:0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)
  )
    return 'Không dùng host nội bộ';

  for (const match of x.url.matchAll(
    /\{([a-zA-Z_]\w*)\}/g
  )) {
    if (!Object.hasOwn(x.props,match[1]))
      return 'Thiếu props cho '+match[1];
  }

  const required=Array.isArray(x.required)
    ? x.required
    : String(x.required||'')
        .split(',')
        .map(s=>s.trim())
        .filter(Boolean);

  for (const k of required) {
    if (!Object.hasOwn(x.props,k))
      return 'required thiếu props '+k;
  }

  if (x.headers !== undefined && !obj(x.headers))
    return 'headers phải là object';

  for (const [k,v] of Object.entries(x.headers||{})) {
    if (!/^[A-Za-z0-9-]{1,80}$/.test(k) ||
        typeof v!=='string' ||
        v.length>2000 ||
        /[\r\n]/.test(v))
      return 'Header Tool không hợp lệ';
  }

  return '';
}
