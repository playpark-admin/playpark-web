// The operator starts this helper locally. Neither the web page nor a URL can
// select a target, supply a command, install an app or unlock an Android device.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';

const name='PlayPark_API_36';
const app='com.sevendays.playpark';
const run=promisify(execFile);
const lines=value=>String(value).split(/[\r\n]+/);
const bootLimit=120000;
export const hints={
  checking:'이 PC에서 안드로이드 도구와 전용 가상 기기를 찾고 있습니다.',
  booting:'전용 가상 기기를 켜고 있습니다. 홈 화면이 나올 때까지 기다려 주세요.',
  opening:'가상 기기에서 플레이파크를 열고 있습니다.',
  ready:'준비됐습니다. 관리자센터의 앱 에뮬레이터에서 연결하세요.',
  missingSdk:'Android Studio의 SDK Manager에서 Android SDK Platform-Tools를 설치해 주세요.',
  missingEmulator:'Android Studio의 SDK Manager에서 Android Emulator를 설치해 주세요.',
  missingAvd:'Device Manager에서 PlayPark_API_36 이름으로 Android 16 가상 기기를 만들어 주세요.',
  missingApp:'가상 기기 안에 플레이파크 일반 앱을 설치해 주세요. Play 스토어가 없으면 담당자에게 공식 APK 파일을 요청하세요.',
  locked:'전용 가상 기기의 화면을 켜고 잠금을 풀어 주세요.',
  otherApp:'가상 기기에서 플레이파크를 직접 열어 주세요. 다른 앱의 화면은 연결되지 않습니다.',
  busy:'다른 가상 기기 또는 연결이 사용 중입니다. 사용을 마친 뒤 전용 가상 기기 한 대만 열어 주세요.',
  offline:'가상 기기와 통신할 수 없습니다. 전용 기기가 완전히 켜졌는지 확인해 주세요.',
  error:'가상 기기를 준비하지 못했습니다. Android Studio의 Device Manager에서 직접 실행해 주세요.',
};

// Windows adb can return CR CR LF. Only the first complete name is valid.
export function isDedicatedName(output){return lines(output)[0]===name;}

export function appState(windowInfo){
  const s=String(windowInfo);
  if(/\b(?:mShowingLockscreen|mDreamingLockscreen|mKeyguardShowing|isStatusBarKeyguard|showingAndNotOccluded|isKeyguardShowing)=true\b|\bmAwake=false\b/.test(s))return 'locked';
  const owner=s.match(/\bmCurrentFocus=Window\{[^\r\n{}]*?\bu0 ([\w.]+)\//)?.[1];
  if(owner===app)return 'ready';
  if(['com.google.android.apps.nexuslauncher','com.android.launcher3','com.android.launcher'].includes(owner))return 'home';
  return 'otherApp';
}

export function tools(env=process.env,platform=process.platform,exists=existsSync){
  const windows=platform==='win32';
  const candidates=[env.ANDROID_HOME,env.ANDROID_SDK_ROOT,
    windows&&env.LOCALAPPDATA&&join(env.LOCALAPPDATA,'Android','Sdk'),
    platform==='darwin'&&env.HOME&&join(env.HOME,'Library','Android','sdk'),
    platform==='linux'&&env.HOME&&join(env.HOME,'Android','Sdk')];
  let found;
  for(const root of candidates){
    if(!root||!(windows?/^[a-z]:[\\/]/i.test(root):isAbsolute(root)))continue;
    const adb=join(root,'platform-tools',windows?'adb.exe':'adb');
    const emulator=join(root,'emulator',windows?'emulator.exe':'emulator');
    if(exists(adb)){
      found={adb,emulator:exists(emulator)?emulator:null};
      if(found.emulator)return found;
    }
  }
  return found;
}

export function systemDevice(){
  const localEnv={...process.env};
  // A shell configured for a remote ADB server must not redirect this helper.
  for(const key of Object.keys(localEnv)){
    if(/^(?:ADB_SERVER_SOCKET|ANDROID_ADB_SERVER_(?:ADDRESS|PORT)|ANDROID_SERIAL)$/i.test(key))delete localEnv[key];
  }
  const command=async (path,args)=>(await run(path,args,{env:localEnv,encoding:'buffer',maxBuffer:16000000,timeout:7000,windowsHide:true})).stdout;
  let sdk;
  return {
    detect(){sdk=tools();return sdk;},
    adb:(...args)=>command(sdk.adb,args),
    list:()=>command(sdk.emulator,['-list-avds']),
    launch:()=>new Promise((resolve,reject)=>{
      const child=spawn(sdk.emulator,['-avd',name],{env:localEnv,detached:true,stdio:'ignore',windowsHide:true});
      child.once('error',reject);
      child.once('spawn',()=>{child.unref();resolve();});
    })
  };
}

// A launch attempt is made at most once per explicit local start. When the
// operator leaves the app or closes the emulator it must never be taken over.
export function monitor(device,clock=Date.now,alive=()=>true){
  let state='checking',active='',bootedAt=null,openedAt=null,seen=false,poll;
  async function inspect(){
    if(!alive())return 'offline';
    const sdk=device.detect();
    if(!sdk?.adb)return 'missingSdk';
    const devices=lines(await device.adb('devices')).map(line=>line.match(/^(emulator-\d+)\s+(\S+)\s*$/)).filter(Boolean);
    if(devices.length>1)return 'busy';
    const starting=bootedAt!==null&&clock()-bootedAt<bootLimit;
    if(!devices.length){
      if(seen||bootedAt!==null)return starting&&openedAt===null?'booting':'offline';
      if(!sdk.emulator)return 'missingEmulator';
      if(!lines(await device.list()).includes(name))return 'missingAvd';
      if(!alive())return 'offline';
      bootedAt=clock();
      try{await device.launch();}catch{bootedAt=clock()-bootLimit;return 'error';}
      return 'booting';
    }
    if(devices[0][2]!=='device')return starting&&openedAt===null?'booting':'offline';
    const serial=devices[0][1];
    const adb=(...args)=>device.adb('-s',serial,...args);
    if(!isDedicatedName(await adb('emu','avd','name')))return 'busy';
    seen=true;
    if(String(await adb('shell','getprop','sys.boot_completed')).trim()!=='1'){
      bootedAt??=clock();
      return clock()-bootedAt<bootLimit?'booting':'offline';
    }
    const packages=lines(await adb('shell','pm','list','packages','--user','0',app));
    if(!packages.includes('package:'+app))return 'missingApp';
    const focus=async()=>appState(await adb('shell','dumpsys','window'));
    const current=await focus();
    if(current==='ready'){active=serial;openedAt??=clock();return current;}
    if(current!=='home')return current;
    if(openedAt!==null)return clock()-openedAt<12000?'opening':'otherApp';
    // A launcher can be replaced by a personal app during boot. Recheck just
    // before opening the single permitted Android activity.
    if(!isDedicatedName(await adb('emu','avd','name')))return 'busy';
    if(await focus()!=='home'||!alive())return 'otherApp';
    openedAt=clock();
    const result=await adb('shell','am','start','--user','0','-a','android.intent.action.MAIN','-c','android.intent.category.LAUNCHER','-n',app+'/.MainActivity');
    return /Error|Exception/.test(String(result))?'error':'opening';
  }
  return {
    get state(){return state;},
    get serial(){return state==='ready'?active:'';},
    check(){
      if(!poll)poll=inspect().catch(()=>'offline').then(s=>state=s).finally(()=>{poll=null;});
      return poll;
    }
  };
}
