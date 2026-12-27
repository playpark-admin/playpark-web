// Run from the web root. Set PLAYWRIGHT_MODULE to a local playwright/index.mjs
// if needed. All admin, bridge and page requests are mocked or local files.
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE
  ?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const root=path.resolve(import.meta.dirname,'..');
const out=process.env.DEVICE_VERIFY_OUTPUT;
if(out)await mkdir(out,{recursive:true});
const base='https://playpark.app';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  const p=await ctx.newPage();
  p.setDefaultTimeout(8500);
  const trace=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  let mode='missing',deny=false,frameFail=false,png;
  const fakeToken='b'.repeat(43), challenge='a'.repeat(48);
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    const headers={'Access-Control-Allow-Origin':base,
      'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'content-type',
      'Access-Control-Allow-Private-Network':'true'};
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    if(u.host==='asia-northeast3-playpark-fd02d.cloudfunctions.net'&&u.pathname==='/appAdminLogin'){
      const data=req.postDataJSON().data;
      if(data.action==='emulatorProof'){
        trace.push('proof');
        if(deny||data.challenge!==challenge||data.token!==fakeToken)return r.fulfill({status:403,headers,body:''});
      }
      const responses={
        start:{code:'000000',requestToken:'a'.repeat(43),ttl:180},
        poll:{status:'approved',token:fakeToken,ttl:1800},
        overview:{admins:1,waiting:0,reported:0,advert:0,credits:{month:'2026-12',limit:100,used:0},resources:[]},
        services:{magazine:false},featureUsage:{days:[]},emulatorProof:{signature:'test-only'},check:{ttl:1700}};
      return r.fulfill({headers,json:{result:responses[data.action]||{ok:true}}});
    }
    if(u.href==='http://127.0.0.1:19468/playpark'){
      const data=req.postDataJSON();
      trace.push(data.type);
      if(req.postData().includes(fakeToken)||req.headers().cookie||req.headers().authorization)errors.push('Credential sent to bridge');
      if(mode==='missing')return r.abort();
      if(data.type==='challenge'){
        const state=mode==='legacy'?undefined:mode;
        return r.fulfill({headers,json:{challenge,state}});
      }
      if(data.type==='connect'){
        if(data.proof?.signature!=='test-only')errors.push('Missing proof');
        return r.fulfill({headers,json:{ticket:'local-fake'}});
      }
      if(data.ticket!=='local-fake')errors.push('Missing ticket');
      if(data.type==='frame')return frameFail?r.fulfill({status:403,headers,body:''}):
          r.fulfill({headers,body:png,contentType:'image/png'});
      return r.fulfill({headers,json:{ok:true}});
    }
    // Never fall through to a live page or API.
    if(u.origin!==base||req.method()!=='GET')return r.abort();
    const file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
    if(!file.startsWith(root+path.sep))return r.abort();
    try{
      const contentType={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html',
        '.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.zip':'application/zip'}[path.extname(file)];
      return await r.fulfill({body:await readFile(file),contentType});
    }catch{return r.abort();}
  });
  await p.goto(base+'/pages/app-admin.html');
  assert.deepEqual(trace,[]);
  await p.click('#start-code');
  await p.locator('#panel').waitFor();
  assert.deepEqual(trace,[],'no check on login or dashboard');
  png=Buffer.from(await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=786;c.height=1704;
    const g=c.getContext('2d');g.fillStyle='#eef4ee';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#174835';g.font='bold 44px sans-serif';g.fillText('PlayPark • TEST',70,170);
    return c.toDataURL().split(',')[1];
  }),'base64');
  const open=()=>p.click('[data-view=emulator]');
  const retry=()=>p.click('#connect-device');
  const status=label=>p.waitForFunction(label=>document.querySelector('#device-status')?.textContent.includes(label),label);
  const visible=()=>p.locator('.phone canvas').waitFor({state:'visible'});
  const shot=async label=>{
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+label);
    if(out)await p.locator('.device-setup').screenshot({path:path.join(out,label+'.png')});
  };
  await open();
  await status('찾지 못했습니다');
  assert.deepEqual(trace,['challenge']);
  assert.equal(await p.locator('a.device-download').getAttribute('href'),'/assets/downloads/PlayPark-Emulator-Windows.zip');
  // Browser route interception can cancel navigation downloads. Check the
  // same link and ZIP using a one-file server on an ephemeral loopback port.
  const link=await p.locator('a.device-download').evaluate(a=>a.outerHTML);
  const filename='PlayPark-Emulator-Windows.zip';
  const bytes=await readFile(path.join(root,'assets/downloads',filename));
  const files=createServer((req,res)=>{
    if(req.url==='/')res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(link);
    else if(req.url==='/assets/downloads/'+filename)res.writeHead(200,{'Content-Type':'application/zip'}).end(bytes);
    else res.writeHead(404).end();
  });
  const downloads=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  try{
    files.listen(0,'127.0.0.1');
    await once(files,'listening');
    const preview=await downloads.newPage();
    preview.setDefaultTimeout(8000);
    await preview.goto('http://127.0.0.1:'+files.address().port+'/');
    const [download]=await Promise.all([preview.waitForEvent('download'),preview.locator('a.device-download').click()]);
    assert.equal(download.suggestedFilename(),filename);
    assert.deepEqual(await readFile(await download.path()),bytes);
    console.log('Local ZIP download OK, bytes:',bytes.length);
  }finally{
    await downloads.close();
    files.close();files.closeAllConnections();
  }
  for(const width of [1440,1024,390,320]){
    await p.setViewportSize({width,height:900});
    await shot('steps-'+width);
  }
  for(const step of ['sdk','avd','app'])await p.click('#setup-'+step+' summary');
  await shot('expanded-320');
  await p.setViewportSize({width:1440,height:900});
  await shot('expanded-1440');
  for(const [state,label] of [
    ['missingSdk','기기 도구'],['missingEmulator','SDK Tools'],['missingAvd','2단계에서'],
    ['missingApp','설치한 뒤'],['locked','잠금'],['otherApp','직접 열어'],
    ['offline','기기 관리자'],['busy','다른 탭'],['unexpected','안내를 확인']]){
    mode=state;await retry();await status(label);
    assert.equal(await p.locator('.phone canvas').isVisible(),false,state);
  }
  assert.ok(trace.every(k=>k==='challenge'),'non-ready state requested authorization');
  mode='booting';await retry();await status('시작하고 있습니다');
  await p.click('[data-view=overview]');
  const stopped=trace.length;
  await p.waitForTimeout(2100);
  assert.equal(trace.length,stopped,'left tab still polling');
  // A boot that never completes must stop polling without a proof.
  mode='booting';await open();await status('시작하고 있습니다');
  await p.evaluate(()=>{const original=Date.now;Date.now=()=>original()+121000;});
  await status('2분이 지나');
  assert.ok(!trace.includes('proof'));
  mode='checking';await retry();await status('가상 휴대폰을 확인');
  mode='opening';await status('여는 중');
  mode='ready';await visible();
  const paired=trace.indexOf('proof');
  assert.deepEqual(trace.slice(paired-1,paired+3),['challenge','proof','connect','frame']);
  await shot('connected');
  await p.locator('.phone canvas').click();
  await p.waitForTimeout(650);
  assert.ok(trace.includes('tap'));
  await p.click('#disconnect');
  await status('중지');
  assert.equal(await p.locator('.phone canvas').isVisible(),false);
  await p.waitForTimeout(100);
  assert.equal(trace.at(-1),'stop');
  mode='legacy';await open();await status('구버전');
  assert.equal(trace.at(-1),'challenge');
  frameFail=true;await retry();await status('잠금');
  assert.equal(await p.locator('.phone canvas').isVisible(),false);
  frameFail=false;mode='ready';deny=true;await retry();await status('권한을 확인하지');
  assert.equal(trace.at(-1),'proof');
  deny=false;mode='missing';await retry();await status('찾지 못했습니다');
  mode='ready';await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await visible();
  await p.click('#logout');
  await p.locator('#access').waitFor();
  await p.waitForTimeout(300);
  assert.equal(trace.at(-1),'stop');
  const after=trace.length;
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await p.waitForTimeout(500);
  assert.equal(trace.length,after,'activity after logout');
  assert.deepEqual(errors,[]);
  console.log('PASS: ZIP filename and response bytes, polling deadline, authenticated tab only, 9 blocked states, startup and focus, legacy, denial, input, shutdown, layout 320–1440');
}finally{
  await browser.close();
}
