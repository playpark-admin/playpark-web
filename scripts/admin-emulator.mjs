// Explicitly started on the operator's PC. Never bind to LAN or accept arbitrary
// ADB commands, physical devices, URLs, text injection or package names.
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const address='127.0.0.1:19468';
const allowed=new Set(['https://playpark.app','http://127.0.0.1:19467']);
const name='PlayPark_API_36';
const foreground=/mCurrentFocus=Window\{[^\r\n]*\bu0 com\.sevendays\.playpark\//;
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
    requireOk(foreground.test(String(await adb('shell','dumpsys','window'))));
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
export function handler(run,approve,clock=Date.now) {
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
      if(event.type==='challenge'){
        value={challenge};
      }else if(event.type==='connect'){
        requireOk(!ticket||validTo<=clock()||(origin===client&&event.ticket===ticket));
        requireOk(await approve(event.proof,challenge));
        if(!ticket||validTo<=clock())ticket=randomBytes(24).toString('hex');
        client=origin;
        validTo=clock()+45000;
        value={ticket};
      }else{
        requireOk(ticket&&event.ticket===ticket&&origin===client&&clock()<validTo);
        if(event.type==='stop'){
          ticket='';validTo=0;value={ok:true};
        }else value=await run(event);
      }
      const png=Buffer.isBuffer(value);
      res.setHeader('Content-Type',png?'image/png':'application/json');
      res.end(png?value:JSON.stringify(value));
    }catch{res.writeHead(403).end();}
    finally{busy=false;}
  };
}
// Windows adb may end the AVD line with CR CR LF. Compare only the first
// complete name, without relaxing the dedicated-device allowlist.
export function isDedicatedName(output) {
  return String(output).split(/[\r\n]+/,1)[0]===name;
}
async function main(){
  const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||join(process.env.LOCALAPPDATA,'Android','Sdk');
  const adb=join(sdk,'platform-tools',process.platform==='win32'?'adb.exe':'adb');
  const exec=async(...args)=>(await promisify(execFile)(adb,args,{encoding:'buffer',maxBuffer:16000000,timeout:6000,windowsHide:true})).stdout;
  const devices=String(await exec('devices')).split(/[\r\n]+/).filter(s=>/^emulator-\d+\s+device$/.test(s));
  requireOk(devices.length===1);
  const serial=devices[0].split(/\s/)[0];
  const run=(...args)=>exec('-s',serial,...args);
  const isDedicated=async()=>isDedicatedName(await run('emu','avd','name'));
  requireOk(await isDedicated());
  const serve=android(run);
  const listener=handler(async event=>{
    requireOk(await isDedicated());
    return serve(event);
  },verify);
  const server=createServer({requestTimeout:5000},listener);
  server.listen(19468,'127.0.0.1',()=>console.log('전용 에뮬레이터 연결 대기 중입니다. 홈페이지의 앱관리자에서 연결하세요. 30분 후 종료됩니다. Ctrl+C로 즉시 중지할 수 있습니다.'));
  setTimeout(()=>{server.close();server.closeAllConnections();},sessionLength).unref();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(()=>{console.error('PlayPark_API_36 에뮬레이터 한 대에서 플레이파크 앱을 먼저 열어 주세요.');process.exitCode=1;});
}
