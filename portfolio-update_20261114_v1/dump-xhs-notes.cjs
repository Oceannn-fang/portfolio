const fs=require('node:fs'); const PORT=9333;
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t=list.find(x=>x.type==='page'&&x.url.includes('xiaohongshu'));
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Runtime.enable');
  const notes=await cdp.eval(`(()=>{
    const arr=window.__INITIAL_STATE__.user.notes;
    const flat=Array.isArray(arr)?arr.flat(3):[];
    return flat.filter(n=>n&&n.noteCard).map(n=>{const c=n.noteCard;const cov=(c.cover&&c.cover.infoList)||[];const pick=(scene)=>{const f=cov.find(x=>x.imageScene===scene);return f?f.url:'';};
      return {index:n.index, title:(c.displayTitle||'').trim(), type:c.type, time:c.time,
        date:new Date(c.time).toISOString(),
        coverW:c.cover&&c.cover.width, coverH:c.cover&&c.cover.height,
        urlMW:pick('WB_DFT'), urlPRV:pick('WB_PRV'), likes:c.interactInfo&&c.interactInfo.likedCount};
    });
  })()`);
  fs.writeFileSync('xhs-notes.json', JSON.stringify(notes,null,2),'utf8');
  console.log('count='+notes.length);
  notes.forEach(n=>console.log(`${String(n.index).padStart(2)} ${n.date.slice(0,10)} ${String(n.likes).padStart(4)} ${n.title}`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
