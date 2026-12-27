// The website session never goes to localhost. Only the short-lived proof
// issued by the administrator API may be exchanged for a bridge ticket.
const guide = `<section class="workbench device-setup" aria-labelledby="device-title">
  <aside>
    <h2 id="device-title">에뮬레이터 연결 설정</h2>
    <p>이 PC에 만든 가상 휴대폰에서 플레이파크 앱을 열어 사용합니다.</p>
    <dl class="device-steps">
      <div><dt>관리자 로그인</dt><dd data-ready="true">완료</dd></div>
      <div><dt>PC 연결 도구</dt><dd id="bridge-state">확인 전</dd></div>
      <div><dt>가상 휴대폰</dt><dd id="android-state">대기</dd></div>
      <div><dt>플레이파크 앱</dt><dd id="frame-state">대기</dd></div>
    </dl>
    <p id="device-status" role="status" aria-live="polite">연결을 준비하고 있습니다.</p>
    <div class="device-buttons">
      <button type="button" id="connect-device">다시 점검하고 연결</button>
      <button type="button" id="device-back" class="light" hidden>뒤로가기</button>
      <button type="button" id="disconnect" class="light" hidden>연결 종료</button>
    </div>
    <p class="device-safety">수정한 내용은 앱에 로그인한 실제 계정에 저장됩니다. 다른 탭으로 이동하면 화면 연결만 종료됩니다. 공용 PC에서는 사용 후 가상 휴대폰에서 로그아웃하세요.</p>
  </aside>
  <div class="device-guide">
    <h3>이 PC에서 처음 연결하시나요?</h3>
    <p>Windows PC에서 아래 순서로 한 번만 설치하세요. 이미 설치했다면 4단계부터 시작하세요.</p>
    <details id="setup-sdk">
      <summary>1. PC에 필요한 프로그램 설치</summary>
      <p><a href="https://nodejs.org/ko/download" target="_blank" rel="noopener noreferrer">Node.js 다운로드</a>에서 Windows 설치 파일(.msi)을 받아 기본 설정으로 설치하세요. LTS 22 이상이 필요합니다.</p>
      <p><a href="https://developer.android.com/studio?hl=ko" target="_blank" rel="noopener noreferrer">Android Studio 다운로드</a>에서 Windows 설치 파일을 받아 실행하세요. 설치 항목에서 Android Virtual Device를 선택하고, 처음 실행하면 Standard(기본 설치)를 선택해 다운로드가 끝날 때까지 기다리세요.</p>
      <p>기기 도구가 빠졌다면 Android Studio 시작 화면의 More Actions → SDK Manager → SDK Tools에서 Android Emulator와 Android SDK Platform-Tools를 선택한 뒤 Apply를 누르세요.</p>
    </details>
    <details id="setup-avd">
      <summary>2. PC에 전용 가상 휴대폰 만들기</summary>
      <p>Android Studio 시작 화면에서 More Actions → Device Manager(기기 관리자)를 열고, + → Create Virtual Device를 누르세요. 프로젝트가 열려 있다면 View → Tool Windows → Device Manager로 들어가세요.</p>
      <p>Phone 목록에서 Play 스토어 표시가 있는 기기를 선택하고, Android 16(API 36) Google Play 이미지를 선택해 내려받으세요.</p>
      <p>기기 이름(Name)을 아래와 같이 입력하고 Finish를 누르세요. 같은 이름의 기기가 있으면 새로 만들 필요가 없습니다.</p>
      <div class="device-name"><code>PlayPark_API_36</code><button type="button" id="device-copy" class="light">이름 복사</button></div>
      <a href="https://developer.android.com/studio/run/managing-avds?hl=ko" target="_blank" rel="noopener noreferrer">기기 만드는 화면 보기</a>
    </details>
    <details id="setup-app">
      <summary>3. 가상 휴대폰에 플레이파크 설치</summary>
      <p>기기 관리자에서 <bdi>PlayPark_API_36</bdi> 옆 ▶ 실행을 누르고 휴대폰 화면이 뜰 때까지 기다리세요. 다른 가상 기기는 작업을 저장하고 종료해 주세요.</p>
      <p>가상 휴대폰 안에서 Play 스토어에 로그인하고 ‘플레이파크’를 검색해 설치하세요. 열기를 누른 후 플레이파크에 본인 계정으로 로그인하세요.</p>
      <p>Play 스토어가 없는 기존 기기는 담당자에게 받은 공식 설치 파일(.apk)을 가상 휴대폰 화면 안에 끌어 놓으세요. 설치 후 앱 목록에서 플레이파크를 여세요.</p>
    </details>
    <details id="setup-bridge" open>
      <summary>4. PC 연결 도구 실행</summary>
      <p>처음 한 번만 아래 파일을 다운로드한 뒤 마우스 오른쪽 버튼을 눌러 ‘모두 압축 풀기’를 선택하세요.</p>
      <a class="device-download" href="/assets/downloads/PlayPark-Emulator-Windows.zip" download>연결 도구 받기 (ZIP)</a>
      <p>압축을 푼 폴더에서 <bdi>PlayPark-Emulator-30min.cmd</bdi>를 두 번 클릭하세요. 다음부터는 이 파일만 실행하면 됩니다. 실행 창은 닫지 마세요. 연결 도구는 30분 후 종료됩니다.</p>
      <p>이 탭으로 돌아오면 자동으로 점검합니다. 브라우저에서 로컬 네트워크 접근을 요청하면 플레이파크 홈페이지인지 확인한 후 허용하세요. 연결되지 않으면 ‘다시 점검하고 연결’을 누르세요.</p>
    </details>
    <p>관리자 로그인이 만료되면 휴대폰의 플레이파크 앱에서 전체 서비스 → 초대 및 인증 코드 입력을 열고, PC에 표시된 6자리 코드를 입력해 승인하세요.</p>
  </div>
  <div class="phone" hidden><canvas aria-label="연결된 플레이파크 앱 화면"></canvas></div>
</section>`;

// State information is intentionally coarse. Never render server-provided
// text, local paths, screenshots or device identifiers in a diagnostic.
const instructions = {
  missingSdk: ['설치 필요','대기','sdk','1단계에서 Android Studio와 기기 도구를 설치한 뒤 PC 연결 도구를 다시 실행하세요.'],
  missingEmulator: ['설치 필요','대기','sdk','1단계의 SDK Tools에서 Android Emulator를 설치하고 PC 연결 도구를 다시 실행하세요.'],
  missingAvd: ['생성 필요','대기','avd','2단계에서 PlayPark_API_36을 만든 다음 3단계에서 앱을 설치하세요.'],
  missingApp: ['실행 중','설치 필요','app','가상 휴대폰에 플레이파크가 없습니다. 3단계에서 앱을 설치한 뒤 열어 주세요.'],
  locked: ['잠김','대기','app','가상 휴대폰에서 직접 잠금을 풀고 플레이파크를 열어 주세요.'],
  otherApp: ['실행 중','앱 열기 필요','app','가상 휴대폰에서 플레이파크를 직접 열어 주세요. 다른 앱 화면은 표시하지 않습니다.'],
  offline: ['연결 끊김','대기','app','기기 관리자에서 PlayPark_API_36이 실행 중인지 확인한 뒤 연결 도구를 다시 실행하세요.'],
  busy: ['사용 중','대기','app','다른 탭에서 연결 중이면 먼저 연결을 종료하세요. 다른 가상 휴대폰은 작업을 저장한 뒤 닫아 주세요.'],
  timeout: ['확인 필요','대기','app','자동 점검을 시작한 지 2분이 지나 중지했습니다. 가상 휴대폰 상태를 확인하고 다시 점검하세요.'],
  error: ['확인 필요','대기','bridge','연결 도구 창의 안내를 확인하고 다시 실행하세요.'],
};
const preparing = {
  checking: ['확인 중','대기','가상 휴대폰을 확인하고 있습니다.'],
  booting: ['시작 중','대기','가상 휴대폰을 시작하고 있습니다. 잠시 기다려 주세요.'],
  opening: ['실행 중','여는 중','플레이파크를 여는 중입니다.'],
};
const waiting = 'PC 연결 도구를 찾지 못했습니다. 처음이면 1단계부터, 설치했다면 4단계에서 도구를 실행하세요. 브라우저의 로컬 네트워크 권한도 확인해 주세요.';

export function emulator(slot,prove) {
  slot.innerHTML=guide;
  const one=s=>slot.querySelector(s);
  const connect=one('#connect-device'),back=one('#device-back'),stop=one('#disconnect');
  const status=one('#device-status'),canvas=one('canvas'),phone=one('.phone');
  const help=one('.device-guide'),copy=one('#device-copy');
  const bridge=one('#bridge-state'),android=one('#android-state'),frame=one('#frame-state');
  const ctx=canvas.getContext('2d');
  let ticket,timer,gen=0,press,last=0,actions=[],active=false,working=false,retryOnReturn=false;
  const mark=(el,message,ok=false)=>{el.textContent=message;el.dataset.ready=String(ok);};
  function report(message,error=false){
    if(status.textContent!==message)status.textContent=message;
    status.dataset.error=String(error);
  }
  copy.onclick=async()=>{
    const name=one('.device-name code');
    try{await navigator.clipboard.writeText(name.textContent);copy.textContent='복사됨';}
    catch{
      const range=document.createRange();range.selectNodeContents(name);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      report('선택한 기기 이름을 복사해 Name 칸에 붙여 넣으세요.');
    }
  };
  async function local(data,session=ticket) {
    const response=await fetch('http://127.0.0.1:19468/playpark',{
      method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
      body:JSON.stringify({...data,ticket:session})
    });
    if(!response.ok)throw Object.assign(new Error('not connected'),{status:response.status});
    return data.type==='frame'?createImageBitmap(await response.blob()):response.json();
  }
  const valid=seq=>active&&seq===gen&&!slot.hidden&&!document.hidden;
  function clear(){
    gen++;
    clearTimeout(timer);
    if(ticket)local({type:'stop'}).catch(()=>{});
    ticket=null;
    actions=[];
    press=null;
    working=retryOnReturn=false;
    canvas.width=0;
    phone.hidden=back.hidden=stop.hidden=true;
    connect.hidden=help.hidden=false;
    connect.textContent='다시 점검하고 연결';
  }
  function exit(){
    active=false;
    clear();
    mark(bridge,'확인 전');mark(android,'대기');mark(frame,'대기');
    report('연결을 중지했습니다. 실행 중인 가상 휴대폰은 그대로 유지됩니다.');
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('focus',resume);
  }
  function unavailable(state){
    const [device,app,step,message]=instructions[state];
    clear();
    mark(bridge,'실행 중',true);
    mark(android,device,device==='실행 중');
    mark(frame,app);
    report(message,true);
    one('#setup-'+step).open=true;
    retryOnReturn=true;
  }
  function resume(){
    if(active&&retryOnReturn&&!slot.hidden&&!document.hidden&&!working&&!ticket)start();
  }
  function visibility(){
    if(!document.hidden)return resume();
    if(ticket)return exit();
    if(working){
      clear();
      retryOnReturn=true;
    }
  }
  async function next(seq,until,manual=false){
    if(!valid(seq))return;
    let stage='bridge';
    try{
      if(!ticket || Date.now()-last>30000){
        if(!ticket&&Date.now()>=until)return unavailable('timeout');
        const result=await local({type:'challenge'});
        if(!valid(seq))return;
        if(typeof result?.challenge!=='string'||!result.challenge)throw Error('invalid response');
        mark(bridge,'실행 중',true);
        const state=result.state;
        if(state!==undefined&&typeof state!=='string')return unavailable('error');
        if(state===undefined){
          // Existing tools only send a challenge. Do not initiate a new
          // authenticated session for these without a deliberate click.
          if(!manual&&!ticket){
            clear();
            mark(android,'직접 확인');mark(frame,'대기');
            connect.textContent='기존 도구로 연결';
            report('구버전 연결 도구입니다. 가상 휴대폰에서 플레이파크를 열고 연결하세요. 4단계의 새 도구를 사용하면 자동으로 점검합니다.');
            return;
          }
        }else if(Object.hasOwn(preparing,state)&&!ticket){
          const [device,app,message]=preparing[state];
          mark(android,device,state==='opening');mark(frame,app);
          report(message+' 최대 2분 동안 자동으로 확인합니다.');
          timer=setTimeout(()=>next(seq,until),2000);
          return;
        }else if(state!=='ready'){
          return unavailable(Object.hasOwn(instructions,state)?state:'error');
        }
        mark(android,'실행 중',true);
        if(!ticket)mark(frame,'연결 중');
        stage='auth';
        const proof=await prove(result.challenge);
        if(!valid(seq))return;
        stage='pair';
        const paired=await local({type:'connect',proof});
        if(typeof paired?.ticket!=='string'||!paired.ticket)throw Error('no ticket');
        if(!valid(seq)){
          local({type:'stop'},paired.ticket).catch(()=>{});
          return;
        }
        ticket=paired.ticket;
        last=Date.now();
      }
      stage='frame';
      if(actions.length)await local(actions.shift());
      if(!valid(seq))return;
      const image=await local({type:'frame'});
      if(!valid(seq)){image.close();return;}
      canvas.width=image.width;canvas.height=image.height;
      ctx.drawImage(image,0,0);image.close();
      phone.hidden=back.hidden=stop.hidden=false;
      connect.hidden=help.hidden=true;
      stop.textContent='연결 종료';
      if(frame.dataset.ready!=='true')mark(frame,'연결됨',true);
      report('앱 화면을 누르거나 드래그하세요. 로그인과 권한 승인, 키보드 입력은 가상 휴대폰에서 직접 진행하세요.');
      timer=setTimeout(()=>next(seq,until),actions.length?0:260);
    }catch(error){
      if(!valid(seq))return;
      const offline=stage==='bridge'||(stage!=='auth'&&error.name==='TypeError');
      if(offline&&error.status===409)return unavailable('busy');
      clear();
      mark(bridge,offline?'연결 안 됨':'실행 중',!offline);
      mark(android,offline?'대기':'확인 필요');
      mark(frame,offline?'대기':'연결 안 됨');
      report(offline?waiting:stage==='auth'
        ?'관리자 권한을 확인하지 못했습니다. 인터넷 연결과 관리자 로그인 남은 시간을 확인하세요.'
        :stage==='pair'?'다른 탭의 연결을 종료하고 다시 시도하세요. 연결 도구가 만료되면 다시 실행하세요.'
        :'가상 휴대폰의 잠금을 풀고 플레이파크를 맨 앞에 여세요. 로그인과 권한 승인은 가상 휴대폰에서 직접 진행하세요.',!offline);
      retryOnReturn=offline||stage==='frame';
    }
  }
  function start(manual=false){
    if(slot.hidden||working||ticket)return;
    active=true;
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('focus',resume);
    if(document.hidden){retryOnReturn=true;return;}
    working=true;
    retryOnReturn=false;
    connect.hidden=true;
    stop.hidden=false;
    stop.textContent='자동 연결 중지';
    mark(bridge,'확인 중');mark(android,'대기');mark(frame,'대기');
    report('이 PC의 연결 도구를 확인하고 있습니다. 브라우저에서 요청하면 로컬 네트워크 접근을 허용하세요.');
    next(++gen,Date.now()+120000,manual);
  }
  connect.onclick=()=>start(true);
  stop.onclick=exit;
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
  // Mounting the overall administrator panel must not contact this PC.
  // An approved administrator starts the check by opening this tab.
  exit.open = () => start();
  return exit;
}
