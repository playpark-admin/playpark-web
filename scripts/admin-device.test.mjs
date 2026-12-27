import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appState,monitor,tools,hints} from './admin-device.mjs';
import {android,handler} from './admin-emulator.mjs';

const pkg='com.sevendays.playpark';
const snapshot=(name)=>'mCurrentFocus=Window{abc u0 '+name+'/.Activity}';
const home=snapshot('com.google.android.apps.nexuslauncher');
const emulator='emulator-5554';
function fixture(overrides={}){
  const data={sdk:{adb:'adb',emulator:'emulator'},names:'PlayPark_API_36\r\n',
    avd:'PlayPark_API_36\r\r\nOK\r\n',devices:emulator+'\tdevice\r\n',
    screen:home,boot:'1',packages:'package:'+pkg+'\r\n',
    now:0,alive:true,...overrides};
  const commands=[],starts=[];
  const monitorDevice={
    detect:()=>data.sdk,
    list:async()=>data.names,
    launch:async()=>{starts.push('emulator');if(data.badLaunch)throw Error();},
    async adb(...args){
      commands.push(args);
      if(args[0]==='devices')return 'List of devices attached\r\n'+data.devices;
      assert.deepEqual(args.slice(0,2),['-s',emulator]);
      const cmd=args.slice(2).join(' ');
      if(cmd==='emu avd name')return data.avd;
      if(cmd==='shell getprop sys.boot_completed')return data.boot;
      if(cmd==='shell pm list packages --user 0 '+pkg)return data.packages;
      if(cmd==='shell dumpsys window')return typeof data.screen==='function'?data.screen():data.screen;
      if(cmd==='shell am start --user 0 -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n '+pkg+'/.MainActivity'){
        starts.push('app');return 'Starting';
      }
      throw Error('unexpected command');
    }
  };
  const device=monitor(monitorDevice,()=>data.now,()=>data.alive);
  return {device,commands,starts,data};
}

test('only complete local SDK paths are selected and a complete standard path wins',()=>{
  const sdk=tools({ANDROID_HOME:'Z:/partial',LOCALAPPDATA:'C:/local'},'win32',p=>!p.startsWith('Z:')||p.endsWith('adb.exe'));
  assert.match(sdk.adb,/^C:.*platform-tools.*adb.exe/);
  assert.match(sdk.emulator,/^C:.*emulator.exe/);
  assert.equal(tools({ANDROID_HOME:'relative',ANDROID_SDK_ROOT:'\\\\remote\\Sdk'},'win32',()=>true),undefined);
  assert.equal(tools({ANDROID_HOME:'/opt/sdk'},'linux',()=>false),undefined);
});

test('a single operator action starts just the named device then opens the production app from Home',async()=>{
  const {device,starts,data,commands}=fixture({devices:'physical\tdevice\r\n'});
  assert.equal(device.state,'checking');
  assert.deepEqual(await Promise.all([device.check(),device.check()]),['booting','booting']);
  assert.equal(await device.check(),'booting');
  data.devices+=emulator+'\toffline\n';
  assert.equal(await device.check(),'booting');
  data.devices=emulator+'\tdevice\nphysical\tdevice\n';
  data.boot='0';
  assert.equal(await device.check(),'booting');
  data.boot='1';
  assert.equal(await device.check(),'opening');
  assert.equal(await device.check(),'opening');
  data.screen=snapshot(pkg);
  assert.equal(await device.check(),'ready');
  assert.equal(device.serial,emulator);
  data.now=20000;data.screen=home;
  assert.equal(await device.check(),'otherApp');
  data.devices='';
  assert.equal(await device.check(),'offline');
  data.now=130000;
  assert.equal(await device.check(),'offline');
  data.devices=emulator+'\tdevice\n';data.screen=snapshot(pkg);
  assert.equal(await device.check(),'ready');
  assert.deepEqual(starts,['emulator','app']);
  assert.ok(commands.every(a=>!a.includes('physical')&&!a.includes('install')));
});

test('setup explains each missing prerequisite without starting unapproved activities',async()=>{
  for(const [setup,state] of [
    [{sdk:null},'missingSdk'],
    [{devices:'',sdk:{adb:'adb'}},'missingEmulator'],
    [{devices:'',names:'PlayPark_API_36_2\n'},'missingAvd'],
    [{devices:'',badLaunch:true},'error'],
    [{devices:emulator+'\toffline\n'},'offline'],
    [{avd:'Other\nOK'},'busy'],
    [{devices:emulator+' device\nemulator-5556 device\n'},'busy'],
    [{packages:'package:'+pkg+'.qa230\n'},'missingApp'],
    [{screen:snapshot(pkg)+'\n  mShowingLockscreen=true'},'locked'],
    [{screen:snapshot('other')},'otherApp'],
    [{screen:snapshot(pkg)+'.extra',alive:false},'offline']
  ]){
    const {device,starts}=fixture(setup);
    assert.equal(await device.check(),state,state);
    assert.equal(device.serial,'');
    assert.ok(hints[state].length>0);
    assert.ok(!starts.includes('app'));
    if(!setup.badLaunch)assert.deepEqual(starts,[]);
  }
});
test('manual installation and unlocked screens recover without restarting the bridge',async()=>{
  const {device,starts,data}=fixture({packages:''});
  assert.equal(await device.check(),'missingApp');
  data.packages='package:'+pkg;
  data.screen=snapshot('installer');
  assert.equal(await device.check(),'otherApp');
  data.screen=home+'\nmKeyguardShowing=true';
  assert.equal(await device.check(),'locked');
  data.screen=snapshot(pkg);
  assert.equal(await device.check(),'ready');
  data.screen=home;data.now=13000;
  assert.equal(await device.check(),'otherApp');
  assert.deepEqual(starts,[]);
});
test('a focus change or expiry during preparation prevents the app from starting',async()=>{
  for(const race of ['focus','expiry']){
    let index=0;
    const {device,starts,data}=fixture({screen:()=>{
      if(index++===0)return home;
      if(race==='focus')return snapshot('other');
      data.alive=false;return home;
    }});
    assert.equal(await device.check(),'otherApp');
    assert.deepEqual(starts,[]);
  }
  const f=fixture({devices:''});
  await f.device.check();f.data.now=121000;
  assert.equal(await f.device.check(),'offline');
  assert.deepEqual(f.starts,['emulator']);
});

test('screen capture and input are blocked while locked or outside the exact package',async()=>{
  for(const info of [snapshot(pkg+'.qa230'),snapshot(pkg)+'\nisStatusBarKeyguard=true',
    snapshot(pkg).replace('u0','u10'),home]){
    assert.notEqual(appState(info),'ready');
    const log=[];
    const run=android(async(...args)=>{log.push(args);return info;});
    await assert.rejects(run({type:'frame'}));
    await assert.rejects(run({type:'back'}));
    assert.ok(log.every(a=>a.join(' ')==='shell dumpsys window'));
  }
});

test('challenge exposes only a status and cannot launch, capture or replace an active ticket',async()=>{
  let now=0,state='booting',proofs=0,captures=0;
  const handle=handler(async()=>{captures++;return {ok:true};},
    async p=>{proofs++;return p==='confirmed';},()=>now,()=>state);
  const request=async event=>{
    const req={url:'/playpark',method:'POST',headers:{'content-type':'application/json',host:'127.0.0.1:19468',origin:'https://playpark.app'},
      async *[Symbol.asyncIterator](){yield JSON.stringify(event);}};
    const res={status:200,setHeader(){},writeHead(status){this.status=status;return this;},end(v){this.value=v?JSON.parse(v):null;}};
    await handle(req,res);return res;
  };
  const challenge=(await request({type:'challenge'})).value;
  assert.deepEqual(Object.keys(challenge).sort(),['challenge','state']);
  assert.equal(challenge.state,'booting');
  const connect={type:'connect',proof:'confirmed'};
  assert.equal((await request(connect)).status,403);
  assert.equal(proofs,0);
  assert.equal(captures,0);
  state='ready';
  assert.equal((await request({type:'connect'})).status,403);
  const {ticket}=(await request(connect)).value;
  assert.equal((await request({type:'challenge'})).value.state,'busy');
  assert.equal((await request({type:'challenge',ticket})).value.state,'ready');
  assert.equal((await request(connect)).status,403);
  assert.equal((await request({type:'frame',ticket})).status,200);
  state='locked';
  assert.equal((await request({type:'frame',ticket})).status,403);
  assert.equal((await request({type:'stop',ticket})).status,200);
  state='ready';now=30*60000-1;
  const renewed=(await request(connect)).value.ticket;
  now++;
  assert.equal((await request({type:'frame',ticket:renewed})).status,403);
  assert.equal((await request({type:'challenge'})).status,403);
  assert.equal(captures,1);
});
test('portable launcher runs the bundled script without a shell download, elevation or installation',()=>{
  const launch=readFileSync(new URL('PlayPark-Emulator-30min.cmd',import.meta.url),'utf8');
  assert.match(launch,/%~dp0scripts\\admin-emulator\.mjs/);
  assert.match(launch,/nodejs\.org\/ko\/download/);
  assert.doesNotMatch(launch,/curl|powershell|runas|msiexec|npm install/i);
});
