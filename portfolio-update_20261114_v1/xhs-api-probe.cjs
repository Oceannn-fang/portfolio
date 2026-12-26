const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.resps=[];ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.method==='Network.responseReceived'){const r=m.params.response;if(/user_posted/.test(r.url))this.resps.push({url:r.url,status:r.status});}if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+JSON.stringify(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||''));return r.result.value;}}
(async()=>{
  const res=await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'}); const target=await res.json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('Page.navigate',{url:URL_}); await sleep(7000);
  const out=await cdp.eval(`(async()=>{
    const u='/api/sns/web/v1/user_posted?num=30&cursor=&user_id=5c52e66b000000001a027f4b&image_formats=jpg,webp,avif';
    try{
      const r=await fetch(u,{credentials:'include',headers:{'Accept':'application/json'}});
      const t=await r.text();
      return {status:r.status, len:t.length, head:t.slice(0,800)};
    }catch(e){ return {err:String(e)}; }
  })()`);
  console.log(JSON.stringify(out,null,2).slice(0,3000));
  console.log('network user_posted responses: '+JSON.stringify(cdp.resps.slice(0,3)));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
