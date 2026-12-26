const fs=require('node:fs'); const PORT=9333;
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=30000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+' '+JSON.stringify(r.exceptionDetails));return r.result.value;}}
(async()=>{
  const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t=list.find(x=>x.type==='page'&&x.url.includes('douyin.com/user'));
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Runtime.enable');
  const expr = "JSON.stringify((() => { try { const lis = Array.prototype.slice.call(document.querySelectorAll('li')).filter(li => li.querySelector('a[href*=\"/video/\"], a[href*=\"/note/\"]')); return lis.map((li, i) => { const a = li.querySelector('a[href*=\"/video/\"], a[href*=\"/note/\"]'); const img = li.getElementsByTagName('img')[0]; return { i: i, href: a ? a.getAttribute('href') : '', title: a ? (a.getAttribute('title') || '') : '', alt: img ? (img.getAttribute('alt') || '') : '', src: img ? (img.currentSrc || img.src) : '', nw: img ? img.naturalWidth : 0, nh: img ? img.naturalHeight : 0, text: (li.innerText || '').replace(/\\s+/g, ' ').slice(0, 120) }; }); } catch (e) { return [{ error: String(e) }]; } })())";
  const raw = await cdp.eval(expr);
  const out = JSON.parse(raw);
  fs.writeFileSync('dy-items.json', JSON.stringify(out,null,2), 'utf8');
  out.forEach(o=>console.log(`${String((o.i||0)+1).padStart(2)} [${o.nw}x${o.nh}] ${String(o.href).slice(0,44)} | alt=${(o.alt||'').slice(0,36)} | t=${(o.text||'').slice(0,55)}`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
