// Explicitly started on the operator's PC. Never bind to LAN or accept arbitrary
// ADB commands, physical devices, URLs, text injection or package names.
import {createServer} from 'node:http';
import {appState,hints,isDedicatedName,monitor,systemDevice} from './admin-device.mjs';
export {isDedicatedName};
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const address='127.0.0.1:19468';
const allowed=new Set(['https://playpark.app','http://127.0.0.1:19467']);
const sessionLength=30*60*1000;
function requireOk(ok){ if(!ok) throw Error('연결할 수 없습니다.'); }

export function touch(event,width,height) {
  if(event.type==='back')return ['keyevent','4'];
  const coordinate=(v,span)=>{
    requireOk(Number.isFinite(v)&&v>=0&&v<=1&&span>0);
    return String(Math.floor(v*(span-1)));
  };
  const start=[coordinate(event.x,width),coordinate(event.y,height)];
  if(event.type==='tap')return ['tap',...start];
  requireOk(event.type==='swipe');
  return ['swipe',...start,coordinate(event.toX,width),coordinate(event.toY,height),'340'];
}
export function android(adb) {
  let width=0,height=0;
  async function focus(){
    requireOk(appState(await adb('shell','dumpsys','window'))==='ready');
  }
  return async event=>{
    await focus();
    if(event.type==='frame'){
      const bytes=await adb('exec-out','screencap','-p');
      await focus();
      requireOk(bytes.length>=24&&bytes.readUInt32BE(0)===0x89504e47);
      width=bytes.readUInt32BE(16);
      height=bytes.readUInt32BE(20);
      return bytes;
    }
    requireOk(width>0&&height>0);
    const args=touch(event,width,height);
    await adb('shell','input',...args);
    return {ok:true};
  };
}
async function verify(proof,challenge) {
  const {id,expires,signature}=proof;
  const response=await fetch('https://asia-northeast3-playpark-fd02d.cloudfunctions.net/appAdminLogin',{
    method:'POST', headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
    body:JSON.stringify({data:{action:'emulatorCheck',challenge,id,expires,signature}})
  });
  return response.ok&&(await response.json()).result?.ok===true;
}
export function handler(run,approve,clock=Date.now,status=()=> 'ready') {
  const deadline=clock()+sessionLength;
  const challenge=randomBytes(24).toString('hex');
  let ticket='', client='', validTo=0, busy=false;
  return async (req,res)=>{
    const origin=req.headers.origin;
    if(req.headers.host!==address||!allowed.has(origin)||req.url!=='/playpark'){
      res.writeHead(403).end();return;
    }
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Vary','Origin');
    if(req.method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Methods','POST');
      res.setHeader('Access-Control-Allow-Headers','Content-Type');
      res.setHeader('Access-Control-Allow-Private-Network','true');
      res.writeHead(204).end();return;
    }
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||busy){
      res.writeHead(409).end();return;
    }
    busy=true;
    try{
      let body='';
      for await(const part of req){body+=part;requireOk(body.length<=1600);}
      const event=JSON.parse(body);
      let value;
      requireOk(clock()<deadline);
      if(event.type==='challenge'){
        const owned=!ticket||clock()>=validTo||(origin===client&&event.ticket===ticket);
        value={challenge,state:owned?status():'busy'};
      }else if(event.type==='connect'){
        requireOk(!ticket||validTo<=clock()||(origin===client&&event.ticket===ticket));
        requireOk(status()==='ready'&&await approve(event.proof,challenge));
        requireOk(clock()<deadline&&status()==='ready');
        if(!ticket||validTo<=clock())ticket=randomBytes(24).toString('hex');
        client=origin;
        validTo=Math.min(deadline,clock()+45000);
        value={ticket};
      }else{
        requireOk(ticket&&event.ticket===ticket&&origin===client&&clock()<validTo);
        if(event.type==='stop'){
          ticket='';validTo=0;value={ok:true};
        }else{
          requireOk(status()==='ready');
          value=await run(event);
          requireOk(clock()<validTo);
        }
      }
      const png=Buffer.isBuffer(value);
      res.setHeader('Content-Type',png?'image/png':'application/json');
      res.end(png?value:JSON.stringify(value));
    }catch{res.writeHead(403).end();}
    finally{busy=false;}
  };
}
function main(){
  const deadline=Date.now()+sessionLength;
  const alive=()=>Date.now()<deadline;
  const device=systemDevice();
  const target=monitor(device,Date.now,alive);
  let previous,serial,serve,lastFrame=0;
  const listener=handler(async event=>{
    const current=target.serial;
    requireOk(current&&alive());
    const adb=(...args)=>{
      requireOk(current===target.serial&&alive());
      return device.adb('-s',current,...args);
    };
    // Revalidate immediately before each input or frame, even after a
    // transport reconnect. A fresh device always needs a fresh image first.
    requireOk(isDedicatedName(await adb('emu','avd','name')));
    if(serial!==current){serial=current;serve=android(adb);}
    const value=await serve(event);
    if(event.type==='frame')lastFrame=Date.now();
    return value;
  },verify,Date.now,()=>target.state);
  const server=createServer({requestTimeout:5000},listener);
  server.once('error',err=>{
    console.error(err.code==='EADDRINUSE'?'연결 도구가 이미 실행 중이거나 포트가 사용 중입니다. 기존에 연 창을 확인해 주세요.':'이 PC에서 연결 도구를 열지 못했습니다.');
    process.exitCode=1;
  });
  async function poll(){
    if(!alive()||!server.listening)return;
    // Successful live frames already check the AVD identity and foreground.
    if(Date.now()-lastFrame>3000){
      const state=await target.check();
      if(!alive())return;
      if(state!=='ready')serial=undefined;
      if(previous!==state)console.log(hints[state]);
      previous=state;
    }
    setTimeout(poll,2200).unref();
  }
  // Bind before starting any emulator to avoid duplicate launches when the
  // operator accidentally opens the helper twice.
  server.listen(19468,'127.0.0.1',()=>{
    console.log('플레이파크 PC 연결 도구가 30분 동안 작동합니다. 지금 끝내려면 Ctrl+C를 누르세요.');
    console.log('https://playpark.app/pages/app-admin.html#emulator');
    console.log(hints.checking);
    poll();
    setTimeout(()=>{
      console.log('30분이 지나 PC 연결 도구를 종료합니다. 다시 연결하려면 도구를 새로 실행하세요.');
      server.close();server.closeAllConnections();
    },Math.max(1,deadline-Date.now())).unref();
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
