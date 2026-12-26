const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const res=await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'}); const target=await res.json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate',{url:URL_}); await sleep(8000);
  await cdp.eval(`(()=>{document.querySelectorAll('[class*="login"],[class*="Login"],[class*="mask"],[id*="login"]').forEach(el=>{if(el&&el.parentNode&&el.id!=='root')el.parentNode.removeChild(el);});document.body.style.overflow='auto';return true;})()`);
  await sleep(1500);
  for(let i=0;i<4;i++){ await cdp.eval('window.scrollBy(0, Math.round(window.innerHeight*1.3)); true'); await sleep(1500); }
  const out=await cdp.eval(`(()=>{
    const items=[];
    document.querySelectorAll('li[data-e2e="scroll-list-item"], ul[data-e2e="scroll-list"] li').forEach(li=>{
      const a=li.querySelector('a[href*="/video/"], a[href*="/note/"]');
      const img=li.querySelector('img');
      const desc=li.querySelector('[data-e2e="video-desc"], p, span');
      items.push({ url:a?a.href:'', title:(desc?desc.textContent:'').trim().slice(0,80), img:img?(img.currentSrc||img.src):'' });
    });
    let routerKeys=null, awemeCount=null, sample=null;
    try{
      const rd=window._ROUTER_DATA;
      routerKeys=rd?Object.keys(rd):null;
      const s=JSON.stringify(rd||{});
      awemeCount=(s.match(/"aweme_id"/g)||[]).length;
      const m=s.indexOf('"aweme_list"');
      if(m>0) sample=s.slice(m, m+900);
    }catch(e){}
    return { title:document.title, finalUrl:location.href, domItems:items.length, items:items.slice(0,30), routerKeys, awemeCount, sample,
      bodyHead:(document.body.innerText||'').replace(/\\s+/g,' ').slice(0,300) };
  })()`);
  fs.writeFileSync('dy-probe2.json',JSON.stringify(out,null,2),'utf8');
  console.log(`title=${out.title}`);
  console.log(`finalUrl=${out.finalUrl}`);
  console.log(`domItems=${out.domItems} awemeCount=${out.awemeCount} routerKeys=${out.routerKeys}`);
  console.log('bodyHead: '+out.bodyHead);
  out.items.slice(0,15).forEach((it,i)=>console.log(`${i+1}. ${it.title} | ${it.url.slice(0,60)} | img=${it.img.slice(0,80)}`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
