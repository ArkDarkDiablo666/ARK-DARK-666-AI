/* ARK_DOCUMENT_UI_V44 */
(()=>{
  'use strict';

  if(window.ARKDocumentV44)return;
  window.ARKDocumentV44=true;

  const $=id=>document.getElementById(id);
  const base='http://127.0.0.1:8765';

  const notify=(msg,kind='info')=>{
    if(window.ARKToastSyncV33?.notify)
      return window.ARKToastSyncV33.notify(msg,kind);

    if(typeof window.ARKAdminToast==='function')
      return window.ARKAdminToast(msg,kind,4200);
  };

  const b64=f=>new Promise((ok,fail)=>{
    const r=new FileReader();

    r.onload=()=>ok(
      String(r.result).split(',')[1]
    );

    r.onerror=()=>fail(
      Error('Không đọc được file mẫu')
    );

    r.readAsDataURL(f);
  });

  async function send(path,body,key){
    const r=await fetch(base+path,{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'X-ARK-REA-Key':key
      },
      body:JSON.stringify(body),
      cache:'no-store'
    });

    const d=await r.json().catch(()=>({}));

    if(!r.ok)
      throw Error(d.error||'HTTP '+r.status);

    return d;
  }

  const button=$('arkDocCreateV44');

  button?.addEventListener('click',async()=>{
    const state=$('arkDocStateV44');

    button.disabled=true;

    const job='ark-v44-document';

    window.ARKToastSyncV33?.begin?.(
      job,'Đang tạo tài liệu…'
    );

    try{
      const key=$('arkStLocalKey')?.value.trim();

      if(!key)
        throw Error(
          'Chạy companion và nhập mã kết nối local ở phía trên'
        );

      const gid=sessionStorage.getItem('adm_gid')||'';

      const auth=await fetch(
        '/api/admin/ark-studio',
        {
          headers:{'x-google-id':gid},
          cache:'no-store'
        }
      );

      if(!auth.ok)
        throw Error(
          'Cần đăng nhập tài khoản Admin'
        );

      const data=JSON.parse(
        $('arkDocDataV44').value
      );

      const f=$('arkDocTemplateV44').files[0];

      if(f && f.size>10_000_000)
        throw Error(
          'File mẫu không được quá 10 MB'
        );

      const format=$('arkDocFormatV44').value;

      if(
        f &&
        !f.name.toLowerCase().endsWith('.'+format)
      ){
        throw Error(
          'File mẫu phải trùng định dạng đầu ra'
        );
      }

      const result=await send(
        '/document',
        {
          authorized:true,
          format,
          data,
          template_base64:f?await b64(f):''
        },
        key
      );

      const response=await fetch(
        base+'/download/'+
        encodeURIComponent(result.job_id),
        {
          headers:{
            'X-ARK-REA-Key':key
          }
        }
      );

      if(!response.ok)
        throw Error(
          'Không tải được ZIP tài liệu'
        );

      const blob=await response.blob();

      if(!blob.size)
        throw Error(
          'File trả về trống'
        );

      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');

      a.href=url;
      a.download='ark_document_'+format+'.zip';

      document.body.appendChild(a);
      a.click();
      a.remove();

      setTimeout(
        ()=>URL.revokeObjectURL(url),
        15000
      );

      state.textContent=
        'Đã xuất ZIP chứa '+result.source;

      if(
        !window.ARKToastSyncV33?.settle?.(
          job,
          'Đã tạo '+result.source,
          'ok'
        )
      ){
        notify(
          'Đã tạo '+result.source,'ok'
        );
      }

    }catch(e){
      state.textContent=String(e.message||e);

      if(
        !window.ARKToastSyncV33?.settle?.(
          job,
          state.textContent,
          'err'
        )
      ){
        notify(state.textContent,'err');
      }

    }finally{
      button.disabled=false;
    }
  });
})();