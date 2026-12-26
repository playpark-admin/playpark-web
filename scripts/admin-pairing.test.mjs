import test from 'node:test';
import assert from 'node:assert/strict';
import {pairing} from '../src/js/admin-pairing.mjs';

function harness(overrides={}) {
  let now=0;
  const calls=[], screens=[], logins=[], timers=new Map();
  const api={start:()=>({code:'012345',requestToken:'r'.repeat(43),ttl:180}),
    poll:()=>({status:'pending'}),cancel:()=>({}),logout:()=>({}),...overrides};
  const ctrl=pairing({
    call:async(k,a)=>{calls.push(k);return api[k](a);},
    ui:(state,args)=>screens.push({state,...args}),
    session:(info)=>logins.push(info),
    clock:()=>now,
    schedule:(fn,ms)=>{timers.set(fn,ms);return fn;},
    stop:(fn)=>timers.delete(fn)
  });
  return {ctrl, calls, screens, logins, timers,
    run(ms,advance=ms) {
      const task=[...timers].find(([,delay])=>delay===ms)?.[0];
      assert.ok(task,'missing task '+ms);timers.delete(task);now+=advance;
      return task();
    }
  };
}
const approved={status:'approved',token:'s'.repeat(43),ttl:1800};
test('keep leading zero and finish only after exchange',async()=>{
  let checks=0;
  const h=harness({poll:({requestToken})=>{
    assert.equal(requestToken,'r'.repeat(43));return ++checks===1?{status:'pending'}:approved;
  }});
  await h.ctrl.start();
  assert.deepEqual(h.screens.at(-1),{state:'waiting',code:'012345',left:180,pending:undefined});
  await h.run(3000);assert.equal(h.logins.length,0);
  await h.run(3000);assert.deepEqual(h.logins,[approved]);assert.equal(h.timers.size,0);
});
test('expiration clears timers and cancels pending request',async()=>{
  const h=harness();await h.ctrl.start();await h.run(500,180000);
  assert.deepEqual(h.calls,['start','cancel']);assert.equal(h.timers.size,0);
  assert.match(h.screens.at(-1).message,/지났습니다/);
});
test('cancellation while the approved response is in transit revokes the session',async()=>{
  let resolve;const h=harness({poll:()=>new Promise(r=>{resolve=r;})});await h.ctrl.start();
  const arriving=h.run(3000);await h.ctrl.reset();resolve(approved);await arriving;
  assert.deepEqual(h.calls,['start','poll','cancel','logout']);assert.equal(h.logins.length,0);
});
test('reissue ignores an earlier response and cancels its request', async()=>{
  let resolve;let count=0;
  const h=harness({start:()=>++count===1?new Promise(r=>{resolve=r;}):{code:'000002',requestToken:'b'.repeat(43),ttl:180}});
  const first=h.ctrl.start();await Promise.resolve();
  await h.ctrl.start();resolve({code:'000001',requestToken:'a'.repeat(43),ttl:180});await first;
  assert.deepEqual(h.calls,['start','start','cancel']);assert.equal(h.screens.at(-1).code,'000002');
});
test('invalid codes, excessive lifetime and denial never establish sessions',async()=>{
  for (const extra of [{code:'12345'},{code:'1234567'},{code:'12345678'},{ttl:181},{requestToken:'wrong'}]) {
    const h=harness({start:()=>({code:'012345',requestToken:'m'.repeat(43),ttl:180,...extra})});
    await h.ctrl.start();assert.equal(h.screens.at(-1).state,'idle');assert.equal(h.timers.size,0);
  }
  const h=harness({poll:()=>{throw Error('denied');}});
  await h.ctrl.start();await h.run(3000);
  assert.equal(h.logins.length,0);assert.equal(h.timers.size,0);assert.match(h.screens.at(-1).message,/권한/);
});
test('temporary connection failure schedules retry without issuing a second code',async()=>{
  let attempts=0;const h=harness({poll:()=>{if(!attempts++)throw Error('offline');return approved;}});
  await h.ctrl.start();await h.run(3000);await h.run(500);
  assert.ok(h.screens.at(-1).pending);await h.run(5500);
  assert.deepEqual(h.calls,['start','poll','poll']);assert.equal(h.logins.length,1);
});
