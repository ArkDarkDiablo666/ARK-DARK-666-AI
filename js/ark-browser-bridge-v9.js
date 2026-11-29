/* ARK_BROWSER_BRIDGE_V40: no popup, delegate to the hidden inline runtime. */
(()=>{'use strict';if(window.ARKBrowserCompilerBridgeV9)return;
window.ARKBrowserCompilerBridgeV9=Object.freeze({version:'V40-no-popup',launch:(check=false)=>{
 const bridge=window.ARKBrowserLocalV10;
 if(bridge?.launch) return bridge.launch(!!check);
 const output=document.getElementById('nbOutput');if(output)output.textContent='Runtime chưa sẵn sàng.';
}});
})();
