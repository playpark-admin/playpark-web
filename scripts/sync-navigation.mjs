import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
export const pages=['app.html',...'about app-admin guide league leagues partnership privacy store terms'.split(' ').map(n=>'pages/'+n+'.html')];
const region=/<header class="fixed[\s\S]*?id="mobileMenu"[\s\S]*?<\/nav>\s*<\/div>/;
export const header=html=>html.match(region)?.[0];
export function render(file){
  const current=file==='pages/guide.html'?'/app.html':'/'+file;
  const active=current==='/pages/leagues.html'?'/pages/league.html':current;
  return readFileSync(resolve(root,'scripts/navigation.html'),'utf8').trim().replace(/<a href="([^"]+)"([^>]*)>/g,(tag,url,attrs)=>{
    if(url===active)attrs=attrs.replace(/nav-link"/,'nav-link-active"');
    return '<a href="'+url+'"'+attrs+(url===current&&!attrs.includes('center-compact')?' aria-current="page"':'')+'>';
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  for(const file of pages){
    const dst=resolve(root,file),page=readFileSync(dst,'utf8');
    if(!header(page))throw Error(file);
    const out=page.replace(region,()=>render(file));
    if(page!==out)writeFileSync(dst,out,'utf8');
  }
}