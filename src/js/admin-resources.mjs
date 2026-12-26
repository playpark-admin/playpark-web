// Only signed-in responses (or the loopback developer preview) provide link targets.
const hosts=new Set(['docs.google.com','www.blogger.com','playpark-golf.blogspot.com',
  'hockeyto-collab.github.io','www.notion.so','www.youtube.com','playpark.app',
  'league.playpark.app','ppscreen.playpark.app','parkplayer.playpark.app','www.weather.go.kr']);

export function safeResourceUrl(value) {
  try {
    const u=new URL(value);
    if(u.protocol!=='https:' || !hosts.has(u.hostname) || u.port || u.username || u.password) return null;
    if(u.hostname==='docs.google.com'&&!/^\/spreadsheets\/d\/[\w-]+\/edit$/.test(u.pathname))return null;
    if(u.hostname==='hockeyto-collab.github.io'){
      if(!u.pathname.startsWith('/playpark/'))return null;
      u.hostname='playpark.app';u.pathname='/magazine/vol01/'+u.pathname.slice('/playpark/'.length);
    }
    return u.href;
  }catch{return null;}
}

const bookLabels = new Map([
  ['파크골프 퀴즈 DB','OX 퀴즈'],['파크골프 마스터','18홀 퀴즈'],['파크 플레이어 문항','미니게임'],
  ['뉴스 관리 시트','관리 시트'],['뉴스 출처','출처'],['뉴스 선별','기사 선별'],['뉴스 발행 이력','발행 이력']
]);
const summaries = [
  {names:['파크골프 퀴즈 DB','파크골프 마스터','파크 플레이어 문항'],
   text:'앱 배포용 OX 퀴즈와 파크골프 마스터 18홀 퀴즈, 파크 플레이어 미니게임 문항을 관리합니다.'},
  {names:['뉴스 관리 시트','뉴스 출처','뉴스 선별','뉴스 발행 이력'],
   text:'뉴스를 수집할 매체를 관리하고 게시할 기사를 선별한 뒤 발행 결과를 확인합니다.'}
];
// Sheets can put gid/range in the query string or the fragment. Keep the
// original destination but compare equivalent tabs and ranges consistently.
function identity(href){
  const url=new URL(href);
  const sheet=url.hostname==='docs.google.com';
  if(sheet&&/^#(?:gid|range)=/.test(url.hash)){
    const fragment=new URLSearchParams(url.hash.slice(1));
    if([...fragment].every(([name,value])=>!url.searchParams.has(name)||url.searchParams.get(name)===value)){
      for(const [name,value] of fragment)url.searchParams.set(name,value);
      url.hash='';
    }
  }
  url.searchParams.sort();
  return {book:sheet?url.origin+url.pathname:url.href,destination:url.href};
}

export function groupResources(groups){
  const folders=new Map(),byBook=new Map();
  if(!Array.isArray(groups))return [];
  for(const group of groups){
    if(!Array.isArray(group)||!Array.isArray(group[1]))continue;
    const [folder,items]=group;
    if(!folders.has(folder))folders.set(folder,[]);
    for(const item of items){
      if(!Array.isArray(item)||typeof item[0]!=='string'||!item[0].trim())continue;
      const [label,detail,raw]=item,href=safeResourceUrl(raw);
      if(!href)continue;
      const {book,destination}=identity(href);
      let card=byBook.get(book);
      if(!card){
        card={title:label,notes:new Set(),entries:new Map(),labels:new Set()};
        byBook.set(book,card);folders.get(folder).push(card);
      }
      const desc=typeof detail==='string'?detail.trim():'';
      const first=card.entries.get(destination);
      if(!first)card.entries.set(destination,{label,href});
      card.labels.add(label);
      const note=(first&&label!==first.label?label+(desc?' · ':''):'')+desc;
      if(note)card.notes.add(note);
    }
  }
  const output=[];
  for(const [name,cards] of folders){
    if(!cards.length)continue;
    const items=cards.map(card=>{
      const links=[...card.entries.values()];
      const summary=summaries.find(s=>s.names.length===links.length&&card.labels.size===links.length&&
        s.names.every(label=>card.labels.has(label))&&links.every(e=>new URL(e.href).hostname==='docs.google.com'));
      if(summary){
        links.sort((a,b)=>summary.names.indexOf(a.label)-summary.names.indexOf(b.label));
        for(const link of links)link.label=bookLabels.get(link.label);
      }
      return {title:summary?.names[0]||card.title,detail:summary?.text||[...card.notes].join(' · '),links};
    });
    output.push([name,items]);
  }
  return output;
}
export function resourcePanel(root,groups){
  if(!root)return;
  const el=(tag,label='')=>{const n=document.createElement(tag);n.textContent=label;return n;};
  const anchor=(href,title,detail,main=false)=>{
    const a=el('a'),arrow=el('span','↗');
    a.href=href;a.target='_blank';a.rel='noopener noreferrer';
    arrow.setAttribute('aria-hidden','true');
    if(main){
      const text=el('span');text.append(el('strong',title));
      if(detail)text.append(el('small',detail));
      a.append(text,arrow);
    }else a.append(el('span',title),arrow);
    return a;
  };
  const was=root.querySelector('[aria-pressed="true"]')?.textContent;
  root.replaceChildren();root.hidden=true;
  const sections=groupResources(groups);
  if(!sections.length)return;
  const head=el('div'),tabs=el('div'),grid=el('div');
  head.className='resource-head';
  head.append(el('h2','외부 자료 바로가기'),el('p','새 탭에서 열립니다. 편집하려면 해당 서비스 권한이 필요합니다.'));
  tabs.className='resource-tabs';
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','외부 자료 분류');
  for(const [title,items] of sections){
    const btn=el('button',title);btn.type='button';
    btn.onclick=()=>{
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(btn===b));
      grid.replaceChildren();
      grid.className='resource-grid'+(items.some(i=>i.links.length>1)?' with-books':'');
      for(const item of items){
        if(item.links.length===1){
          grid.append(anchor(item.links[0].href,item.title,item.detail,true));continue;
        }
        const card=el('article'),shortcuts=el('div');
        card.className='resource-book';card.setAttribute('aria-label',item.title);
        card.append(el('h3',item.title),el('p',item.detail));
        shortcuts.className='resource-shortcuts';
        for(const link of item.links)shortcuts.append(anchor(link.href,link.label));
        card.append(shortcuts);grid.append(card);
      }
    };
    tabs.append(btn);
  }
  root.append(head,tabs,grid);root.hidden=false;
  ([...tabs.children].find(b=>b.textContent===was)||tabs.firstElementChild).click();
}
