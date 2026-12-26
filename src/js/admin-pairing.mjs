// The short number is for the phone. Only this tab has the exchange token.
export function pairing({call, session, ui, clock=Date.now, schedule=setTimeout, stop=clearTimeout}) {
  let active=null, generation=0, tick, retry;
  function clear() {
    ++generation;
    stop(tick);stop(retry);
    const token=active?.requestToken;
    active=null;
    return token;
  }
  function cancel(token){
    if(!token) return Promise.resolve();
    return call('cancel',{requestToken:token}).catch(()=>{});
  }
  function reset(message='') {
    const token=clear();
    ui('idle',{message});
    return cancel(token);
  }
  function failure(e) {
    if(e.message==='rate')return '요청이 많습니다. 잠시 후 다시 시도해 주세요.';
    if(e.message==='denied')return '권한을 확인할 수 없습니다. 앱 관리자 계정으로 다시 시도해 주세요.';
    if(e.message==='expired')return '만료되었거나 취소된 코드입니다. 새 코드를 받아 주세요.';
    return '인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
  }
  function countdown(id) {
    if(id!==generation||!active)return;
    const left=Math.ceil((active.end-clock())/1000);
    if(left<=0) return reset('인증 시간이 지났습니다. 새 코드를 받아 주세요.');
    ui('waiting',{code:active.code,left,pending:active.retrying});
    tick=schedule(()=>countdown(id),500);
  }
  async function poll(id) {
    if(id!==generation||!active)return;
    if(clock()>=active.end)return reset('인증 시간이 지났습니다. 새 코드를 받아 주세요.');
    try{
      const data=await call('poll',{requestToken:active.requestToken});
      if(id!==generation){
        if(data.status==='approved'&&data.token)await call('logout',{token:data.token}).catch(()=>{});
        return;
      }
      if(data.status==='approved'){
        if(!/^[\w-]{43}$/.test(data.token)||!Number.isSafeInteger(data.ttl)||data.ttl<1||data.ttl>1800)throw new Error('invalid');
        clear();
        ui('idle',{});
        return session(data);
      }
      if(data.status!=='pending')throw new Error('invalid');
      active.retrying=false;
    }catch(e){
      if(id!==generation)return;
      if(['rate','expired','denied','invalid'].includes(e.message))return reset(failure(e));
      active.retrying=true;
    }
    retry=schedule(()=>poll(id),active.retrying?5500:3000);
  }
  async function start() {
    const previous=clear(), id=generation;
    ui('loading',{});
    await cancel(previous);
    if(id!==generation)return;
    const issued=clock();
    try{
      const data=await call('start',{});
      if(id!==generation)return cancel(data.requestToken);
      if(typeof data.code!=='string'||!/^\d{8}$/.test(data.code)||!/^[\w-]{43}$/.test(data.requestToken)||
        !Number.isSafeInteger(data.ttl)||data.ttl<1||data.ttl>180)throw new Error('invalid');
      active={requestToken:data.requestToken,code:data.code,end:issued+data.ttl*1000};
      countdown(id);
      retry=schedule(()=>poll(id),3000);
    }catch(e){
      if(id===generation)return reset(failure(e));
    }
  }
  return {start,reset};
}
