const PORT=9333;
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t=list.find(x=>x.type==='page'&&x.url.includes('xiaohongshu'));
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Runtime.enable');
  const out=await cdp.eval(`(()=>{
    const bgs=[...document.querySelectorAll('*')].map(el=>({el,bg:getComputedStyle(el).backgroundImage})).filter(x=>x.bg&&x.bg.includes('xhscdn'));
    const shadow=[...document.querySelectorAll('section.note-item')].map(s=>({idx:s.dataset.index,kids:[...s.querySelectorAll('*')].map(e=>e.tagName+'.'+String(e.className)).slice(0,12)}));
    return {
      bgCount: bgs.length,
      bgSamples: bgs.slice(0,6).map(x=>({cls:String(x.el.className),tag:x.el.tagName,bg:x.bg.slice(0,240)})),
      tile1: shadow.slice(0,2),
      stateKeys: window.__INITIAL_STATE__?Object.keys(window.__INITIAL_STATE__):null,
      imgCount: document.querySelectorAll('img').length,
      imgs: [...document.querySelectorAll('img')].map(i=>i.currentSrc||i.src).filter(u=>u&&u.includes('xhscdn')).slice(0,10),
    };
  })()`);
  console.log(JSON.stringify(out,null,2));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
