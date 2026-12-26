const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const res=await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'}); const target=await res.json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res2,rej)=>{ws.addEventListener('open',res2,{once:true});ws.addEventListener('error',rej,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate',{url:URL_}); await sleep(6500);
  await cdp.eval(`(()=>{document.querySelectorAll('.login-container,.reds-mask,.mask,[class*="login"]').forEach(el=>{if(el&&el.parentNode)el.parentNode.removeChild(el);});document.body.style.overflow='auto';return true;})()`);
  await sleep(1000);
  const collect=`(()=>{
    const seen=new Map();
    const walk=(o,depth)=>{ if(!o||typeof o!=='object'||depth>8) return;
      if(Array.isArray(o)){ o.forEach(v=>walk(v,depth+1)); return; }
      if(o.noteCard){ const c=o.noteCard; const cov=(c.cover&&c.cover.infoList)||[]; const pick=s=>{const f=cov.find(x=>x.imageScene===s);return f?f.url:'';};
        const key=(c.displayTitle||'')+'|'+(c.time||0);
        if(!seen.has(key)) seen.set(key,{ title:(c.displayTitle||'').trim(), type:c.type, time:c.time, date:c.time?new Date(c.time).toISOString().slice(0,10):'',
          coverW:c.cover&&c.cover.width, coverH:c.cover&&c.cover.height, urlMW:pick('WB_DFT'), urlPRV:pick('WB_PRV'), likes:c.interactInfo&&c.interactInfo.likedCount });
      }
      for(const k of Object.keys(o)) walk(o[k],depth+1);
    };
    walk(window.__INITIAL_STATE__,0);
    return [...seen.values()];
  })()`;
  let all=new Map();
  for(let i=0;i<6;i++){
    const batch=await cdp.eval(collect);
    batch.forEach(n=>all.set(n.title+'|'+n.time,n));
    if(i<5){ await cdp.eval('window.scrollBy(0, Math.round(window.innerHeight*1.6)); true'); await sleep(1800); }
  }
  const notes=[...all.values()].sort((a,b)=>(b.time||0)-(a.time||0));
  fs.writeFileSync('xhs-notes.json',JSON.stringify({fetchedAt:new Date().toISOString(),count:notes.length,notes},null,2),'utf8');
  console.log('count='+notes.length);
  notes.forEach((n,i)=>console.log(`${String(i+1).padStart(2)} ${n.date} ${String(n.likes).padStart(4)}  ${n.title}  [${n.coverW}x${n.coverH}]`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
