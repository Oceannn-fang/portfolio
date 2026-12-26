const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const target=await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('http://127.0.0.1:3100')}`,{method:'PUT'})).json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await cdp.send('Page.navigate',{url:'http://127.0.0.1:3100'}); await sleep(3500);
  await cdp.eval("localStorage.setItem('gk3-visited','1'); true");
  await cdp.send('Page.navigate',{url:'http://127.0.0.1:3100'}); await sleep(4000);
  for(let i=0;i<30;i++){ const still=await cdp.eval("!!document.querySelector('.ls-root')"); if(!still) break; await sleep(1000); }
  await cdp.eval(`(()=>{const row=[...document.querySelectorAll('#main .row')].find(r=>r.querySelector('h2')&&r.querySelector('h2').textContent.trim()==='works');row.scrollIntoView({block:'center'});const h2=row.querySelector('h2');const r=h2.getBoundingClientRect();const o={bubbles:true,cancelable:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2};h2.dispatchEvent(new MouseEvent('mouseover',o));h2.dispatchEvent(new MouseEvent('mouseenter',o));h2.dispatchEvent(new MouseEvent('mousemove',o));return true;})()`);
  await sleep(3000);
  const out=await cdp.eval(`(()=>{
    const rect=el=>{ if(!el) return null; const r=el.getBoundingClientRect(); return {t:Math.round(r.top),l:Math.round(r.left),w:Math.round(r.width),h:Math.round(r.height)}; };
    const v=document.querySelector('#viewer'); const f=document.querySelector('#videoFrame'); const p=document.querySelector('#portfolioViewer'); const w=document.querySelector('#portfolioViewer .drift-wall');
    const cs=el=>el?getComputedStyle(el):null;
    return { scrollY:Math.round(window.scrollY), inner:[innerWidth,innerHeight], viewerCls:v?v.className:'',
      viewer:rect(v), frame:rect(f), panel:rect(p), wall:rect(w),
      panelCss:p?{inset:cs(p).inset,bg:cs(p).backgroundColor,r:cs(p).borderRadius}:null,
      viewerCss:v?{pos:cs(v).position,w:cs(v).width,h:cs(v).height,top:cs(v).top,maxH:cs(v).maxHeight}:null,
      tile:rect(document.querySelector('#portfolioViewer .drift-wall__tile')) };
  })()`);
  fs.writeFileSync('measure-overview.json',JSON.stringify(out,null,2),'utf8');
  console.log(JSON.stringify(out,null,2));
  ws.close(); await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
