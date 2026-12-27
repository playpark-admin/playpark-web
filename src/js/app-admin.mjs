import {pairing} from './admin-pairing.mjs?v=6g';
import {emulator} from './admin-android.mjs?v=setup-2';
import {resourcePanel} from './admin-resources.mjs?v=books1';
let unplug;
const labels={"home": "홈", "menu": "전체 서비스", "alarm": "알림", "notice": "공지사항", "news": "뉴스·영상", "poster": "포스터 링크", "banner": "광고 배너 링크", "parks": "골프장 찾기", "park": "골프장 상세", "reviews": "리뷰 작성", "booking": "예약·예약 지도", "screen": "스크린 매장·예약", "register": "골프장 등록·수정", "parkAnalysis": "골프장 분석", "games": "경기 목록", "general": "일반 경기", "prepare": "경기 준비·초대", "play": "스코어 기록", "score": "스코어카드", "paper": "종이카드 등록·검증", "result": "결과·순위", "history": "경기 기록", "report": "AI 분석 리포트", "diary": "파크일지", "writeDiary": "일지 작성 화면", "clubs": "동호회 찾기·가입", "clubHome": "동호회 홈", "clubNews": "소식·게시판", "clubRank": "순위·챌린지", "members": "회원·초대", "clubInfo": "동호회 정보·설정", "meetings": "모임 목록", "clubGame": "라운딩 모임", "monthly": "월례회", "social": "친목 모임", "groups": "참가자·조 편성", "community": "커뮤니티 홈", "reviewFeed": "골프장 리뷰", "magazine": "플레이파크 매거진", "showcase": "뽐내기 목록", "artwork": "뽐내기 작품 보기", "studio": "작품 만들기", "market": "장터", "talk": "파크수다·게시글", "tournaments": "대회 소식", "league": "리그매니저·대회 정보", "entry": "대회 접수", "guide": "입문 안내·용어 사전", "quiz": "퀴즈·파크골프 마스터", "mini": "미니 게임", "chat": "AI 챗봇", "profile": "내 정보", "friends": "친구", "settings": "설정·프로필 수정", "contact": "문의"};
const endpoint='https://asia-northeast3-playpark-fd02d.cloudfunctions.net/appAdminLogin';
const byId=id=>document.getElementById(id);
const integer=value=>Number(value).toLocaleString('ko-KR');
const access=byId('access'), panel=byId('panel');
let token, ends, timer, checking=false, days=[], period=7, epoch=0;
function line(tag,txt) {
  const node=document.createElement(tag);
  node.textContent=txt;
  return node;
}
async function request(action,fields={}) {
  const res=await fetch(endpoint,{method:'POST',keepalive:action==='logout'||action==='cancel',cache:'no-store',credentials:'omit',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),
    body:JSON.stringify({data:{action,...fields}})});
  if(res.status===429)throw new Error('rate');
  if(res.status===400||res.status===412)throw new Error('expired');
  if([401,403].includes(res.status)) throw new Error('denied');
  if(!res.ok) throw new Error('unavailable');
  const json=await res.json();
  if(!json.result || json.error) throw new Error('unavailable');
  return json.result;
}
function renderPeriod() {
  const start=period===1?0:1;
  const windowDays=days.slice(start,start+period);
  const sums=new Map();
  for(const day of windowDays) for(const [k,count] of Object.entries(day.counts)){
    if(Number.isSafeInteger(count)&&count>0) sums.set(k,(sums.get(k)||0)+count);
  }
  const body=byId('activity');
  body.replaceChildren();
  if(windowDays.length) body.append(line('p',windowDays.at(-1).date+' – '+windowDays[0].date+' · 한국 시간'));
  if(!sums.size) body.append(line('p','해당 기간에 집계된 이용 기록이 없습니다.'));
  for(const [key,count] of [...sums].sort((a,b)=>b[1]-a[1])){
    const row=document.createElement('div');
    row.append(line('span',Object.hasOwn(labels,key)?labels[key]:key),line('strong',integer(count)+'회'));
    body.append(row);
  }
  for(const btn of byId('period').children) btn.setAttribute('aria-pressed',Number(btn.dataset.days)===period);
}
function overview({admins,waiting,reported,advert,poster,credits}) {
  const stats=byId('stats');
  stats.replaceChildren();
  for(const [label,value] of [['관리자',integer(admins)+'명'],['골프장 심사 대기',integer(waiting)+'건'],['신고 작품',integer(reported)+'건'],['노출 중인 광고',integer(advert)+'개'],['첫 화면 포스터',poster?'게시 중':'중지']]){
    const card=document.createElement('article');
    card.append(line('p',label),line('strong',value));
    stats.append(card);
  }
  const {limit,used,month}=credits;
  byId('used').textContent=integer(used)+(limit==null?' 크레딧':' / '+integer(limit));
  const bar=byId('usage');
  bar.hidden=!(limit>0);
  bar.max=limit||1;
  bar.value=used;
  byId('credits').textContent=month+' · '+(limit>0?(used*100/limit).toFixed(1)+'% 사용':limit===0?'한도 0':'월 한도 미설정');
}

// Only enable services whose deployed bridge and existing access checks are verified.
const serviceOrigins = new Map([
  ['https://league.playpark.app','league'],
  ['https://ppscreen.playpark.app','store'],
].filter(([,service])=>document.documentElement.dataset[service+'Center']==='enabled'));
const serviceWindows = new Map();
function clearServices(){
  for(const [child,record] of serviceWindows){
    clearTimeout(record.wait);
    if(!child.closed)child.postMessage({type:'pp-center-logout'},record.origin);
  }
  serviceWindows.clear();
}
function openService(e){
  const anchor=e.target.closest('a[href]');
  if(!token||!anchor||e.defaultPrevented||e.button!==0||anchor.pathname!=='/'||
      !(anchor.closest('.center-menu')||anchor.closest('[data-site-submenu="admin"]')))return;
  const origin=anchor.origin,service=serviceOrigins.get(origin);
  if(!service)return;
  e.preventDefault();
  if(ends<=Date.now())return tick();
  for(const [child,record] of serviceWindows)if(child.closed){
    clearTimeout(record.wait);serviceWindows.delete(child);
  }
  const child=window.open(origin+'/center.html','_blank');
  if(!child)return noticeService('브라우저에서 새 창을 허용한 뒤 다시 선택해 주세요.');
  const record={origin,service,pending:true,active:token};
  serviceWindows.set(child,record);
  record.wait=setTimeout(()=>{
    if(serviceWindows.get(child)!==record||!record.pending)return;
    record.pending=false;
    if(!child.closed)noticeService('관리 서비스가 응답하지 않습니다. 새 창을 닫고 다시 선택해 주세요.');
  },32000);
}
document.addEventListener('click',openService);
window.addEventListener('message',async event=>{
  const child=event.source;
  const record=serviceWindows.get(child);
  if(!record?.pending||event.origin!==record.origin||event.data?.type!=='pp-admin-ready'||
     event.data.service!==record.service)return;
  record.pending=false;clearTimeout(record.wait);
  const valid=()=>serviceWindows.get(child)===record&&!child.closed&&token===record.active&&ends>Date.now();
  if(!valid())return;
  try{
    const {ticket}=await request('serviceTicket',{token,service:record.service});
    if(typeof ticket!=='string'||!/^[\w-]{43}$/.test(ticket))throw Error('invalid');
    if(valid())child.postMessage({type:'pp-admin-ticket',service:record.service,ticket},record.origin);
  }catch{
    if(valid())noticeService('관리 권한을 확인하지 못했습니다. 서비스 창을 닫고 다시 선택해 주세요.');
  }
});

let magazine=null, pendingMagazine=false;
const noticeService=msg=>{byId('service-state').textContent=msg;};
function endMagazine(){
  if(magazine&&!magazine.closed)magazine.postMessage({type:'pp-center-logout'},location.origin);
  magazine=null;
  pendingMagazine=false;
  noticeService('');
}
function choose(view){
  const sections={overview:'overview-view',emulator:'emulator-slot',resources:'resource-view'};
  if(!Object.hasOwn(sections,view))view='overview';
  if(view!=='emulator')unplug?.();
  for(const [id,section] of Object.entries(sections))byId(section).hidden=id!==view;
  if(view==='emulator')unplug?.open();
  for(const button of panel.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',button.dataset.view===view?'true':'false');
}
function serviceCheck(active){
  if(!active)return;
  request('services',{token:active}).then(({magazine:allowed})=>{
    if(token!==active)return;
    noticeService(allowed?'':'매거진 관리자는 처음 한 번 기존 계정을 확인하면 다음부터 바로 열립니다.');
  }).catch(()=>{if(token===active)noticeService('매거진 관리자를 열 때 권한을 다시 확인합니다.');});
}
function showCenter(){
  choose(location.hash.slice(1));
  if(location.hash==='#magazine')byId('open-magazine').focus({preventScroll:true});
  window.scrollTo(0,0);
}
for(const btn of panel.querySelectorAll('[data-view]')){
  btn.onclick=()=>{
    choose(btn.dataset.view);
    history.replaceState(null,'',location.pathname+location.search+'#'+btn.dataset.view);
  };
}
window.addEventListener('hashchange',()=>{if(token)showCenter();});
byId('app-operation').onclick=()=>panel.querySelector('[data-view=overview]').click();
byId('open-magazine').onclick=()=>{
  if(!token||ends<=Date.now())return tick();
  if(magazine&&!magazine.closed){
    try{if(magazine.location.origin===location.origin&&magazine.location.pathname==='/magazine/admin.html'){magazine.focus();return;}}catch{}
  }
  pendingMagazine=true;
  magazine=window.open('/magazine/admin.html#center','_blank');
  if(!magazine){pendingMagazine=false;noticeService('브라우저에서 이 사이트의 새 창을 허용한 뒤 다시 선택해 주세요.');}
};
window.addEventListener('message',async event=>{
  if(!pendingMagazine||!magazine||event.origin!==location.origin||event.source!==magazine||event.data?.type!=='pp-magazine-ready')return;
  pendingMagazine=false;
  const active=token,child=magazine;
  if(!active||ends<=Date.now())return;
  const valid=()=>{
    try{return token===active&&ends>Date.now()&&magazine===child&&!child.closed&&child.location.origin===location.origin&&child.location.pathname==='/magazine/admin.html';}catch{return false;}
  };
  if(!valid())return;
  try{
    let ticket,connect=false;
    try{({ticket}=await request('magazineTicket',{token:active}));}
    catch(e){
      if(e.message!=='denied'||!valid())throw e;
      ({ticket}=await request('magazineConnect',{token:active}));
      connect=true;
    }
    if(typeof ticket!=='string'||!/^[\w-]{43}$/.test(ticket))throw new Error('invalid');
    if(valid())child.postMessage({type:'pp-magazine-ticket',ticket,...(connect?{connect:true}:{})},location.origin);
  }catch{
    if(valid())child.postMessage({type:'pp-magazine-denied'},location.origin);
  }
});

function close(message='',revoke=true) {
  const current=token;
  clearServices();
  endMagazine();
  epoch++;
  unplug?.();unplug=null;
  clearInterval(timer);
  token=null;
  days=[];
  checking=false;
  resourcePanel(byId('resources'),[]);
  panel.hidden=true;
  access.hidden=false;
  for(const id of ['stats','used','credits','clock','activity','result','emulator-slot'])byId(id).replaceChildren();
  byId('usage').removeAttribute('value');
  link.reset();
  byId('notice').textContent=message;
  if(current&&revoke) request('logout',{token:current}).catch(()=>{});
}
async function refresh() {
  const active=token;
  if(!active) return;
  serviceCheck(active);
  byId('refresh').disabled=true;
  byId('result').textContent='운영 정보를 불러오는 중입니다.';
  try {
    const [totals,usage]=await Promise.all(['overview','featureUsage'].map(action=>request(action,{token:active})));
    if(active!==token) return;
    days=usage.days;
    overview(totals);
    resourcePanel(byId('resources'),totals.resources);
    byId('no-resources').hidden=!byId('resources').hidden;
    renderPeriod();
    byId('result').textContent='최근 조회 '+new Date().toLocaleTimeString('ko-KR')+' · 앱에서 관리 설정을 변경할 수 있습니다.';
  } catch(e) {
    if(token===active){
      if(['denied','expired'].includes(e.message))close('세션이 만료되었거나 관리자 권한이 없습니다.');
      else byId('result').textContent='운영 정보를 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    }
  } finally {byId('refresh').disabled=false;}
}
function tick(){
  const left=Math.ceil((ends-Date.now())/1000);
  if(left<=0) return close('연결 시간이 만료됐습니다. 다시 로그인해 주세요.');
  byId('clock').textContent='남은 시간 '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
}
async function check() {
  if(!token||checking) return;
  checking=true;
  const active=token;
  try{
    const result=await request('check',{token:active});
    if(active===token) {
      ends=Math.min(ends,Date.now()+result.ttl*1000);
      tick();
    }
  }catch{if(active===token) close('관리자 연결을 확인할 수 없습니다. 다시 로그인해 주세요.');}
  finally{checking=false;}
}
function enter(session) {
  const attempt=++epoch;
  token=session.token;
  ends=Date.now()+session.ttl*1000;
  access.hidden=true;
  panel.hidden=false;
  tick();
  let last=Date.now();
  timer=setInterval(()=>{tick();if(Date.now()-last>60000){last=Date.now();check();}},1000);
  const granted=token;
  try {
    unplug=emulator(byId('emulator-slot'),challenge=>request('emulatorProof',{token:granted,challenge}));
    showCenter();
    refresh();
  }catch{
    if(attempt===epoch)close('앱 에뮬레이터를 열 수 없습니다. 다시 시도해 주세요.');
  }
}
const start=byId('start-code'),cancel=byId('cancel-code');
const link=pairing({
  call:request,session:enter,ui(state,{code,left,message,pending}){
    const waiting=state==='waiting';
    start.disabled=state==='loading';
    start.hidden=waiting;
    cancel.hidden=!waiting;
    byId('code').textContent=waiting?code.slice(0,3)+' '+code.slice(3):'––– –––';
    byId('code').setAttribute('aria-label',waiting?'인증 코드 '+code.split('').join(' '):'인증 코드 발급 전');
    const help=byId('help');
    help.textContent=waiting?(pending?'연결 재시도 중':'앱 승인 대기 중')+' · 남은 시간 '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'휴대폰에 입력할 6자리 코드입니다. 유효 시간은 3분입니다.';
    const alert=byId('notice');
    if(alert.textContent!==(message||''))alert.textContent=message||'';
    start.textContent=state==='loading'?'발급 중…':message?'다시 받기':'인증 코드 받기';
  }
});
start.onclick=()=>{if(!token&&!start.disabled&&!start.hidden)link.start();};
cancel.onclick=()=>{link.reset('인증을 취소했습니다.');start.focus();};
byId('logout').onclick=()=>close();
byId('refresh').onclick=refresh;
byId('period').onclick=e=>{if(e.target.dataset.days){period=Number(e.target.dataset.days);renderPeriod();}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
window.addEventListener('pagehide',()=>close('',true));

function useServiceLink(e){
  if(!token||e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
  const a=e.target.closest('a[href]');
  if(!a||a.origin!==location.origin||a.pathname!==location.pathname||a.target==='_blank')return;
  if(!['','#emulator','#magazine'].includes(a.hash))return;
  e.preventDefault();
  history.replaceState(null,'',location.pathname+location.search+a.hash);
  if(a.hash==='#magazine'){
    byId('open-magazine').click();
  }else showCenter();
}
document.addEventListener('click',useServiceLink);
