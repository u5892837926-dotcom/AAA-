import {el,type Settings} from './controls';

async function derive(code:string,salt:string) {
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(code),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({
    name:'PBKDF2',salt:encoder.encode(salt),iterations:600000,hash:'SHA-256',
  },key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export function pinForm(s:Settings, complete:()=>void, unlock=false) {
  const form=el('form','dq-pin');
  const input=el('input');
  input.type='password';
  input.inputMode='numeric';
  input.maxLength=4;
  input.autocomplete='off';
  const repeat=input.cloneNode() as HTMLInputElement;
  repeat.placeholder='再次输入';
  const submit=el('button','dq-cta');
  const message=el('p');
  message.setAttribute('aria-live','polite');
  function refresh(){
    input.value=repeat.value='';
    input.placeholder=s.phoneLock?'输入四位密码':'设置四位数字';
    repeat.hidden=!!s.phoneLock;
    submit.textContent=unlock?'解锁':s.phoneLock?'关闭锁屏密码':'开启锁屏密码';
  }
  refresh();
  form.append(input,repeat,submit,message);
  form.onkeydown=e=>{ if(e.key!=='Escape') e.stopPropagation(); };
  form.onsubmit=async e=>{
    e.preventDefault();
    const code=input.value;
    if(submit.disabled) return;
    if(!/^\d{4}$/.test(code)) {message.textContent='请输入四位数字';return;}
    if(!s.phoneLock && code!==repeat.value){message.textContent='两次输入不一致';return;}
    submit.disabled=true;
    try {
      const salt=s.phoneLock.split(':')[0] || crypto.randomUUID();
      const hash=salt+':'+await derive(code,salt);
      if(!form.isConnected)return;
      if(s.phoneLock && hash!==s.phoneLock) {
        message.textContent='密码不对，请重试';
        input.value='';
        return;
      }
      if(!unlock){
        s.phoneLock=s.phoneLock?'':hash;
        refresh();
        message.textContent=s.phoneLock?'下次打开手机时生效':'已关闭密码';
      }
      complete();
    } catch {message.textContent='当前环境无法验证密码';}
    finally {submit.disabled=false;}
  };
  return form;
}
