import assert from 'node:assert/strict';
import test from 'node:test';
import {android,handler,touch,isDedicatedName} from './admin-emulator.mjs';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');

test('the shared dropdown keeps separate services and removes duplicate center shortcuts',()=>{
  for (const file of ['app',...['about','app-admin','guide','league','leagues','partnership','privacy','store','terms'].map(n=>'pages/'+n)]) {
    const body=read(file+'.html');
    for (const layout of ['desktop','mobile']) {
      const menu=body.split('<ul id="'+layout+'-admin-submenu"')[1]?.split('</ul>')[0];
      assert.ok(menu?.includes('무인매장 관리자'), file);
      assert.ok(menu.includes('대회 운영 관리자')&&menu.includes('PlayPark 업무관리'),file);
      assert.doesNotMatch(menu,/app-admin\.html#|앱관리자|앱 관리자|에뮬레이터|매거진 관리자/,file);
      assert.deepEqual([...menu.matchAll(/<a href="([^"]+)"/g)].map(m=>m[1]),[
        'https://ppscreen.playpark.app/','https://league.playpark.app/','https://playpark-tasks.web.app/'
      ],file);
    }
  }
  const page=read('pages/app-admin.html');
  assert.match(page, /id="panel" hidden/);
  assert.ok(page.indexOf('id="emulator-slot"')>page.indexOf('id="panel"'));
  assert.doesNotMatch(page,/19466|TESTPLAYPARK|<iframe/);
  assert.doesNotMatch(read('src/js/app-admin.mjs'),/localStorage|sessionStorage/);
  assert.ok(JSON.parse(read('firebase.json')).hosting.ignore.includes('scripts/**'));
});
test('controls only allow bounded taps, swipes and back in PlayPark',async()=>{
  assert.deepEqual(touch({type:'tap',x:.5,y:1},101,201),['tap','50','200']);
  assert.throws(()=>touch({type:'swipe',x:0,y:1,toX:2,toY:0},500,900));
  assert.throws(()=>touch({type:'command',x:1,y:1},500,900));
  let inApp=false;
  const sent=[];
  const run=android(async(...args)=>{
    if(args[1]==='dumpsys')return Buffer.from('mCurrentFocus=Window{abcdef u0 '+(inApp?'com.sevendays.playpark':'elsewhere')+'/.MainActivity}');
    if(args[1]==='screencap'){
      const b=Buffer.alloc(24);b.writeUInt32BE(0x89504e47);b.writeUInt32BE(101,16);b.writeUInt32BE(201,20);return b;
    }
    sent.push(args);
  });
  await assert.rejects(run({type:'frame'}));
  inApp=true;
  await run({type:'frame'});
  await run({type:'tap',x:0.5,y:1});
  assert.deepEqual(sent,[['shell','input','tap','50','200']]);
  inApp=false;
  await assert.rejects(run({type:'back'}));
});
test('local helper rejects unapproved origins, missing proof, expiry and cross-origin tickets',async()=>{
  let now=0;
  const listen=handler(async()=>({ok:true}),async proof=>proof==='verified',()=>now);
  const request=async(data,origin='https://playpark.app')=>{
    const req={url:'/playpark',method:'POST',headers:{'content-type':'application/json',host:'127.0.0.1:19468',origin},
      async *[Symbol.asyncIterator](){yield JSON.stringify(data);}};
    const res={code:200,setHeader(){},writeHead(c){this.code=c;return this;},end(s){this.value=s?JSON.parse(s):null;}};
    await listen(req,res);
    return res;
  };
  assert.equal((await request({type:'challenge'},'https://example.test')).code,403);
  assert.equal((await request({type:'connect'})).code,403);
  assert.equal((await request({type:'frame'})).code,403);
  const {ticket}=(await request({type:'connect',proof:'verified'})).value;
  assert.equal((await request({type:'frame',ticket})).code,200);
  assert.equal((await request({type:'frame',ticket},'http://127.0.0.1:19467')).code,403);
  now=45000;
  assert.equal((await request({type:'frame',ticket})).code,403);
});

test('external materials require an authorized response and allow only known HTTPS sources',async()=>{
  const {safeResourceUrl}=await import('../src/js/admin-resources.mjs');
  for (const bad of ['javascript:alert(1)','https://playpark.app.evil.test/','http://playpark.app','https://u:p@playpark.app/','https://docs.google.com/forms/d/1/edit']) assert.equal(safeResourceUrl(bad),null);
  assert.equal(safeResourceUrl('https://docs.google.com/spreadsheets/d/demo/edit#gid=1'),'https://docs.google.com/spreadsheets/d/demo/edit#gid=1');
  const page=read('pages/app-admin.html');
  assert.ok(page.indexOf('id="resources"')>page.indexOf('id="panel"'));
  assert.ok(page.indexOf('id="resources"')>page.indexOf('id="emulator-slot"'));
  for (const text of [page,read('src/js/app-admin.mjs'),read('src/js/admin-resources.mjs')]) assert.doesNotMatch(text,/spreadsheets\/d\/[\w-]{22}/);
});
test('the admin page uses the product site and PC-issued codes',()=>{
 const html=read('pages/app-admin.html');
 for (const item of ['/dist/output.css','site-navigation.css','id="nav"','id="mobileMenu"','assets/images/logo.webp','assets/images/mascot-app.webp','btn-primary','초대 및 인증 코드 입력','6자리','id="cancel-code"']) assert.ok(html.includes(item),item);
 assert.doesNotMatch(html,/mp-header|magazine\/style|홈페이지 연결|12자리|<input/);
 assert.equal(html.split('aria-current="page"').length,3);
 for (const f of ['src/js/app-admin.mjs','scripts/admin-emulator.mjs'])assert.ok(read(f).includes('cloudfunctions.net/appAdminLogin'));
});
test('recognize exact dedicated emulator name with Windows adb CR CR LF',()=>{
  for(const eol of ['\r\r\n','\r\n','\n']) assert.ok(isDedicatedName(Buffer.from('PlayPark_API_36'+eol+'OK'+eol)));
  for(const other of ['PlayPark_API_36_2','device\r\nPlayPark_API_36','PlayPark_API_35','', ' PlayPark_API_36']) assert.equal(isDedicatedName(other),false);
});

test('integrated center isolates magazine session exchange',()=>{
  const html=read('pages/app-admin.html'),src=read('src/js/app-admin.mjs');
  for(const label of ['앱 운영 현황','앱 에뮬레이터','외부 자료','매거진 관리자','무인매장 관리자','대회 운영 관리자','PlayPark 업무관리'])assert.ok(html.split('id="panel"')[1].includes(label),label);
  for(const contract of ['event.origin!==location.origin','event.source!==magazine','magazineTicket','pp-center-logout'])assert.ok(src.includes(contract));
  assert.doesNotMatch(src,/sessionStorage|localStorage|postMessage\(.*["']\*["']|ticket=/);
});

test('emulator bezel follows bitmap dimensions without fixed device padding',()=>{
  const css=read('assets/css/app-admin.css');
  assert.match(css,/\.workbench \.phone canvas\{[^}]*width:auto;height:auto;[^}]*max-width:100%[^}]*box-shadow:[^}]*object-fit:contain/);
  assert.doesNotMatch(css,/\.workbench \.phone\{[^}]*(?:width:393px|height:790px|min-height:530px)/);
});

test('all shared headers include the stylesheet, mobile shortcut and desktop admin menu',async()=>{
 const {pages,header,render}=await import('./sync-navigation.mjs');
 const style=read('assets/css/site-navigation.css');assert.match(style,/center-compact/);
 for(const file of pages){
   const page=read(file);assert.equal(header(page),render(file),file);
   assert.match(page,/href="\/assets\/css\/site-navigation\.css\?v=nav26"/);
   assert.match(header(page),/href="\/pages\/app-admin\.html" class="center-compact"/);
   assert.doesNotMatch(header(page),/xl:flex|iconify-icon/);
 }
});

test('service switcher and secondary app views stay separate',()=>{
 const html=read('pages/app-admin.html').split('id="panel"')[1];
 const services=html.split('class="center-menu"')[1].split('</nav>')[0];
 const secondary=html.split('class="app-sections"')[1].split('</nav>')[0];
 assert.equal((services.match(/<(a|button) /g)||[]).length,5);
 assert.equal((secondary.match(/data-view=/g)||[]).length,3);
 assert.doesNotMatch(services,/data-view=|별도 서비스/);
 assert.match(secondary,/운영 현황[\s\S]*앱 에뮬레이터[\s\S]*외부 자료/);
});

test('public landing and app menus stay on the app while magazine access is paused',async()=>{
  const {pages,header}=await import('./sync-navigation.mjs');
  const start=read('index.html');
  assert.match(start,/window\.location\.replace\('\/app\.html' \+ window\.location\.search \+ window\.location\.hash\)/);
  assert.match(start,/content="0; url=\/app\.html"/);
  assert.doesNotMatch(start,/magazine|매거진/i);
  for(const file of pages){
    const page=read(file);
    assert.doesNotMatch(header(page),/magazine|매거진/i,file);
    assert.doesNotMatch(page,/href="(?:https:\/\/playpark\.app)?\/magazine\/(?!admin\.html)/i,file);
    const footer=page.match(/<footer class="bg-night[\s\S]*?<\/footer>/)?.[0]||'';
    assert.equal((footer.match(/data-year/g)||[]).length,1,file);
    assert.ok(footer.indexOf('data-year')<footer.indexOf('<dl'),file);
    assert.doesNotMatch(footer,/<nav|푸터 링크/,file);
    assert.equal((footer.match(/<dd>/g)||[]).length,6,file);
    assert.ok(footer.includes('tel:')&&footer.includes('mailto:'),file);
  }
});
