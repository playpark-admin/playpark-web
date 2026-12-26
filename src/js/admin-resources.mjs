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

export function resourcePanel(root, groups) {
  if(!root)return;
  const el=(name,label='')=>{const n=document.createElement(name);n.textContent=label;return n;};
  const was=root.querySelector('[aria-pressed="true"]')?.textContent;
  root.replaceChildren();
  root.hidden=true;
  if(!Array.isArray(groups)||!groups.length)return;
  const head=el('div'),tabs=el('div'),links=el('div');
  head.className='resource-head';
  head.append(el('h2','외부 자료 바로가기'),el('p','새 탭에서 열립니다. 편집하려면 해당 서비스 권한이 필요합니다.'));
  tabs.className='resource-tabs';
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','외부 자료 분류');
  links.className='resource-grid';
  for(const [title,items] of groups) {
    const btn=el('button',title);
    btn.type='button';
    btn.onclick=()=>{
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(btn===b));
      links.replaceChildren();
      for(const [label,detail,href] of items) {
        const url=safeResourceUrl(href);
        if(!url)continue;
        const a=el('a'),text=el('span'),arrow=el('span','↗');
        a.href=url;a.target='_blank';a.rel='noopener noreferrer';
        arrow.setAttribute('aria-hidden','true');
        text.append(el('strong',label),el('small',detail));
        a.append(text,arrow);links.append(a);
      }
    };
    tabs.append(btn);
  }
  root.append(head,tabs,links);
  root.hidden=false;
  ([...tabs.children].find(b=>b.textContent===was)||tabs.firstElementChild).click();
}
