// ARK_DIRECT_5IN1_20261115
export const emailOf = x => {
 const v=String(x||'').trim().toLowerCase();
 if(v.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
   throw Error('Email không hợp lệ');
 return v;
};
export async function isAccountLocked(env,email){
 if(!env?.DB)throw Error('Thiếu D1 DB');
 const r=await env.DB.prepare(
  'SELECT locked FROM ark_account_locks WHERE email=?'
 ).bind(emailOf(email)).first();
 return !!r?.locked;
}
