/* ARK_V45_ADMIN_HEALTH */
(()=>{
  'use strict';

  if(window.ARKHealthV45)return;
  window.ARKHealthV45=true;

  const button=document.getElementById(
    'arkV45HealthButton'
  );

  const output=document.getElementById(
    'arkV45HealthOutput'
  );

  if(!button||!output)return;

  button.addEventListener(
    'click',
    async()=>{
      if(button.disabled)return;

      button.disabled=true;
      const id='ark-v45-health';
      const toast=window.ARKToastSyncV33;

      toast?.begin?.(
        id,
        'Đang kiểm tra Agent, Tool, Skill và runner…'
      );

      output.textContent='Đang kiểm tra…';

      try {
        const r=await fetch(
          '/api/admin/workflow-health-v45',
          {
            cache:'no-store',
            credentials:'same-origin'
          }
        );

        const data=await r.json()
          .catch(()=>({}));

        if(!r.ok)
          throw Error(
            data.error||'HTTP '+r.status
          );

        const rows=(data.checks||[]).map(
          x=>
            `${x.ok?'✓':'×'} ${x.name}: ${
              x.ok
                ? x.count+' mục'
                : 'Không đọc được dữ liệu'
            }`
        );

        rows.push(
          'Runner: '+data.runner
        );

        rows.push(
          'GitHub token: '+
          (
            data.githubToken
              ? 'Đã cấu hình'
              : 'Chưa cấu hình'
          )
        );

        output.textContent=rows.join('\n');

        const ok=(data.checks||[])
          .every(x=>x.ok) &&
          data.runner.startsWith(
            'Đã kết nối'
          );

        toast?.settle?.(
          id,
          ok
            ? 'Đã kiểm tra các dịch vụ'
            : 'Có dịch vụ cần kiểm tra',
          ok?'ok':'warn'
        );

      } catch(e) {
        output.textContent=String(
          e.message||e
        );

        toast?.settle?.(
          id,
          'Kiểm tra thất bại: '+
          output.textContent,
          'err'
        );

      } finally {
        button.disabled=false;
      }
    }
  );
})();