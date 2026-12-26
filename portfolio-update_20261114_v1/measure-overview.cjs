const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t=list.find(x=>x.type==='page'&&x.url.includes('3100'));
  if(!t){ console.log('no site tab'); process.exit(1); }
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Runtime.enable');
  const out=await cdp.eval(`(()=>{
    const rect=el=>{ if(!el) return null; const r=el.getBoundingClientRect(); return {t:Math.round(r.top),l:Math.round(r.left),w:Math.round(r.width),h:Math.round(r.height)}; };
    const v=document.querySelector('#viewer');
    const f=document.querySelector('#videoFrame');
    const p=document.querySelector('#portfolioViewer');
    const w=document.querySelector('#portfolioViewer .drift-wall');
    const cs=el=>el?getComputedStyle(el):null;
    return { scrollY:Math.round(window.scrollY), inner:[innerWidth,innerHeight],
      viewer:rect(v), viewerCls:v?v.className:'', viewerCss:v?{pos:cs(v).position,h:cs(v).height,w:cs(v).width,top:cs(v).top,transform:cs(v).transform}:null,
      frame:rect(f), panel:rect(p), wall:rect(w),
      panelCss:p?{inset:cs(p).inset,r:cs(p).borderRadius,bg:cs(p).backgroundColor}:null,
      tileRect:(()=>{const t=document.querySelector('#portfolioViewer .drift-wall__tile');return rect(t);})() };
  })()`);
  console.log(JSON.stringify(out,null,2));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
