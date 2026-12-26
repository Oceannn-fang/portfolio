const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  let t=list.find(x=>x.type==='page'&&x.url.includes('douyin.com/user'));
  let ws, cdp;
  if(!t){ console.log('no dy target'); process.exit(1); }
  ws=new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  cdp=new Cdp(ws); await cdp.send('Runtime.enable');
  const out=await cdp.eval(`(()=>{
    const lis=[...document.querySelectorAll('li[data-e2e="scroll-list-item"], ul[data-e2e="scroll-list"] li')];
    return lis.map((li,i)=>{
      const a=li.querySelector('a[href*="/video/"], a[href*="/note/"]');
      const img=li.querySelector('img');
      const desc=li.querySelector('[data-e2e="video-desc"], [class*="video-desc"]');
      const txt=(li.innerText||'').replace(/\\s+/g,' ').trim();
      return { i, href:a?a.getAttribute('href'):'', title: desc?desc.textContent.trim(): (a?a.getAttribute('aria-label')||a.getAttribute('title')||'').trim(), text:txt.slice(0,120),
        src: img?(img.currentSrc||img.src):'', nw: img?img.naturalWidth:0, nh: img?img.naturalHeight:0, alt: img?img.getAttribute('alt'):'' };
    });
  })()`);
  fs.writeFileSync('dy-items.json',JSON.stringify(out,null,2),'utf8');
  out.forEach(o=>console.log(`${String(o.i+1).padStart(2)} [${o.nw}x${o.nh}] ${o.href.slice(0,44)} | alt=${(o.alt||'').slice(0,40)} | text=${o.text.slice(0,60)}`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
