const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t=list.find(x=>x.type==='page'&&x.url.includes('xiaohongshu'));
  if(!t){console.log('no xhs target');process.exit(1);}
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Runtime.enable');
  const out=await cdp.eval(`(()=>{
    const leaf=[...document.querySelectorAll('*')].filter(el=>el.children.length===0 && /^『.*』$/.test((el.textContent||'').trim()));
    const sample=leaf.slice(0,3).map(el=>{let cur=el,chain=[];for(let i=0;i<6&&cur;i++){chain.push(cur.tagName+(cur.className?'.'+String(cur.className).split(/\\s+/).join('.'):''));cur=cur.parentElement;}return {text:el.textContent.trim(),chain};});
    const feed=document.querySelector('.feeds-container, .note-list, #userPostedFeeds, .feeds-page');
    const html=feed?feed.outerHTML.slice(0,1500):'(no feed container)';
    return {leafCount:leaf.length, sample, feedTag:feed?feed.tagName+'.'+feed.className:'', html};
  })()`);
  console.log(JSON.stringify(out,null,2));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
