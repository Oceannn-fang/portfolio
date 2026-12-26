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
  const feedHtml=await cdp.eval(`document.querySelector('#userPostedFeeds')?document.querySelector('#userPostedFeeds').outerHTML:'NONE'`);
  fs.writeFileSync('xhs-feed.html', feedHtml, 'utf8');
  const summary=await cdp.eval(`(()=>{
    const st=window.__INITIAL_STATE__;
    const user=st&&st.user;
    const keys=user?Object.keys(user):[];
    let noteSrc=null, sampleNote=null, noteCount=null;
    for(const k of keys){ const v=user[k]; if(v&&typeof v==='object'&&(Array.isArray(v)||Array.isArray(v.value))){ const arr=Array.isArray(v)?v:(Array.isArray(v.value)?v.value:null); if(arr&&arr.length&&JSON.stringify(arr).includes('noteCard')){ noteSrc=k; noteCount=arr.length; sampleNote=JSON.stringify(arr[0]).slice(0,1200); break; } } }
    return {userKeys:keys, noteSrc, noteCount, sampleNote, canvasCount:document.querySelectorAll('canvas').length, feedLen:(document.querySelector('#userPostedFeeds')||{outerHTML:''}).outerHTML.length};
  })()`);
  console.log(JSON.stringify(summary,null,2));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
