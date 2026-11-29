
/* ARK_ADMIN_CONSISTENCY_V33 */

(()=>{
  'use strict';

  if(window.ARKAdminConsistencyV33)return;

  function cleanup(){
    const root=document.getElementById('v-users');
    if(!root)return;

    for(const node of root.querySelectorAll(
      '#arkAccountPanel,#arkAccountLockPanel'
    )){
      node.remove();
    }
  }

  function boot(){
    cleanup();

    const users=document.getElementById('v-users');

    if(users){
      const observer=new MutationObserver(records=>{
        if(records.some(r=>
          [...r.addedNodes].some(n=>
            n.nodeType===1 &&
            (
              n.id==='arkAccountPanel' ||
              n.id==='arkAccountLockPanel' ||
              n.querySelector?.(
                '#arkAccountPanel,#arkAccountLockPanel'
              )
            )
          )
        )){
          cleanup();
        }
      });

      observer.observe(users,{
        childList:true,
        subtree:true
      });
    }

    document.getElementById('tabs')
      ?.addEventListener('click',cleanup);

    window.addEventListener('pageshow',cleanup);
  }

  window.ARKAdminConsistencyV33=Object.freeze({
    version:'33',
    refresh:cleanup,
    inspect:()=>({
      duplicate:document.querySelectorAll(
        '#v-users #arkAccountPanel,#v-users #arkAccountLockPanel'
      ).length,
      unified:!!document.getElementById('arkUsersUnifiedPanel')
    })
  });

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',boot,{once:true});
  }else{
    boot();
  }
})();
