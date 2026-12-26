// The optional local process accepts only a challenge-specific proof.
// The website session token never leaves the admin API.
export function emulator(slot,prove) {
  slot.innerHTML=`<section class="workbench">
    <aside><h2>Android 에뮬레이터</h2>
    <p>이 PC의 PlayPark_API_36에서 플레이파크 앱을 열고 전용 연결 도구를 실행하세요.</p>
    <p>연결하면 앱 화면이 이 브라우저에 표시됩니다. 클릭과 드래그는 에뮬레이터에 전달되며 실제 계정의 변경 사항은 저장됩니다.</p>
    <button id="connect-device">에뮬레이터 연결</button>
    <button id="device-back" class="light" hidden>뒤로가기</button>
    <button id="disconnect" class="light" hidden>연결 종료</button>
    <p id="device-status" role="status"></p></aside>
    <div class="phone" hidden><canvas aria-label="연결된 플레이파크 앱 화면"></canvas></div>
  </section>`;
  const one=s=>slot.querySelector(s);
  const connect=one('#connect-device'), back=one('#device-back'),stop=one('#disconnect');
  const status=one('#device-status'),canvas=one('canvas'),phone=one('.phone');
  const ctx=canvas.getContext('2d');
  let ticket,timeout,gen=0,press,last=0,actions=[];
  async function local(data){
    const res=await fetch('http://127.0.0.1:19468/playpark',{
      method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
      body:JSON.stringify({...data,ticket})
    });
    if(!res.ok)throw new Error('not connected');
    return data.type==='frame'?createImageBitmap(await res.blob()):res.json();
  }
  function exit(text='연결을 종료했습니다.'){
    gen++;
    if(ticket)local({type:'stop'}).catch(()=>{});
    clearTimeout(timeout);
    ticket=null;
    actions=[];
    press=null;
    canvas.width=0;
    phone.hidden=back.hidden=stop.hidden=true;
    connect.hidden=connect.disabled=false;
    status.textContent=text;
    document.removeEventListener('visibilitychange',hide);
  }
  function hide(){if(document.hidden)exit();}
  async function next(seq){
    try{
      if(seq!==gen)return;
      if(!ticket||Date.now()-last>30000){
        const {challenge}=await local({type:'challenge'});
        if(seq!==gen)return;
        const proof=await prove(challenge);
        if(seq!==gen)return;
        const result=await local({type:'connect',proof});
        if(seq!==gen)return;
        ticket=result.ticket;
        last=Date.now();
      }
      if(actions.length)await local(actions.shift());
      if(seq!==gen)return;
      const image=await local({type:'frame'});
      if(seq!==gen){image.close();return;}
      canvas.width=image.width;canvas.height=image.height;
      ctx.drawImage(image,0,0);image.close();
      phone.hidden=back.hidden=stop.hidden=false;
      connect.hidden=true;
      status.textContent='연결됨 · 화면을 탭하거나 드래그하세요. 키보드 입력은 에뮬레이터에서 할 수 있습니다.';
      timeout=setTimeout(()=>next(seq),actions.length?0:260);
    }catch{if(seq===gen)exit('연결할 수 없습니다. 이 PC의 전용 연결 도구와 앱이 열려 있는지 확인하세요.');}
  }
  connect.onclick=()=>{
    connect.disabled=true;
    status.textContent='연결 확인 중…';
    document.addEventListener('visibilitychange',hide);
    next(++gen);
  };
  stop.onclick=()=>exit();
  back.onclick=()=>{if(ticket&&actions.length<2)actions.push({type:'back'});};
  function point(e){
    const rect=canvas.getBoundingClientRect();
    const scale=Math.min(rect.width/canvas.width,rect.height/canvas.height);
    const x=(e.clientX-rect.left-rect.width/2)/(canvas.width*scale)+0.5;
    const y=(e.clientY-rect.top-rect.height/2)/(canvas.height*scale)+0.5;
    return x>=0&&x<=1&&y>=0&&y<=1?{x,y}:null;
  }
  canvas.onpointerdown=e=>{
    if(e.isPrimary&&e.button===0){press=point(e);canvas.setPointerCapture(e.pointerId);}
  };
  canvas.onpointercancel=()=>{press=null;};
  canvas.onpointerup=e=>{
    const from=press,to=point(e);press=null;
    if(!ticket||!from||!to||!e.isPrimary||actions.length>=2)return;
    const swipe=Math.hypot(from.x-to.x,from.y-to.y)>0.02;
    actions.push(swipe?{type:'swipe',...from,toX:to.x,toY:to.y}:{type:'tap',...from});
  };
  return ()=>exit();
}
