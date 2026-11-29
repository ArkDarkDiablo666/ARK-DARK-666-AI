// ARK_V45_READONLY_HEALTH
import {userFromAdminCookie} from '../../../lib/admin-session.js';
import {isAdmin} from '../../../lib/auth.js';
import {
  listAll,
  listCustomTools,
  listSkills
} from '../../../lib/gen/agents.js';

const J=(v,s=200)=>new Response(
  JSON.stringify(v),
  {
    status:s,
    headers:{
      'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'no-store'
    }
  }
);

export async function onRequestGet({request,env}) {
  const u=await userFromAdminCookie(
    request,env
  ).catch(()=>null);

  if (!u || !isAdmin(u,env))
    return J({error:'Chỉ Admin'},403);

  const checks=await Promise.allSettled([
    listAll(env),
    listCustomTools(env),
    listSkills(env)
  ]);

  const rows=checks.map((x,i)=>({
    name:['Agent','Tool','Skill'][i],
    ok:x.status==='fulfilled' &&
       Array.isArray(x.value),
    count:x.status==='fulfilled' &&
          Array.isArray(x.value)
      ? x.value.length
      : null
  }));

  const configured=!!String(
    env.ARK_CODE_RUNNER_URL||''
  ).trim();

  let runner='Chưa cấu hình';

  if (configured) {
    const url=String(
      env.ARK_CODE_RUNNER_URL
    ).trim();

    try {
      const u=new URL(url);

      if (
        u.protocol!=='https:' ||
        u.username ||
        u.password ||
        u.pathname!=='/' ||
        u.search ||
        u.hash ||
        /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(u.hostname)
      )
        throw Error('origin không hợp lệ');

      const ctrl=new AbortController();
      const t=setTimeout(
        ()=>ctrl.abort(),
        4500
      );

      try {
        const headers=env.ARK_CODE_RUNNER_TOKEN
          ? {
              Authorization:
                'Bearer '+env.ARK_CODE_RUNNER_TOKEN
            }
          : {};

        const r=await fetch(
          u.origin+'/api/v2/runtimes',
          {
            headers,
            signal:ctrl.signal,
            redirect:'error'
          }
        );

        runner=r.ok
          ? 'Đã kết nối, chưa chạy code'
          : 'HTTP '+r.status;

      } finally {
        clearTimeout(t);
      }

    } catch {
      runner='Không kết nối được runner';
    }
  }

  return J({
    checks:rows,
    runner,
    githubToken:!!env.GITHUB_TOKEN,
    reviewAI:'Kết quả chưa xác minh AI sẽ có cảnh báo'
  });
}
