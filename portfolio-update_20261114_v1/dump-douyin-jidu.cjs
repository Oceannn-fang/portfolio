const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=40000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const res=await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'}); const target=await res.json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate',{url:URL_}); await sleep(9000);
  await cdp.eval(`(()=>{document.querySelectorAll('[class*="login"],[class*="Login"],[class*="mask"],[id*="login"]').forEach(el=>{try{if(el&&el.parentNode&&el.id!=='root')el.parentNode.removeChild(el);}catch(e){}});document.body.style.overflow='auto';return true;})()`);
  await sleep(1200);
  const expr = "JSON.stringify((() => { const out = []; document.querySelectorAll('img').forEach(img => { const alt = img.getAttribute('alt') || ''; const src = img.getAttribute('src') || ''; if (alt || src.includes('douyinpic')) out.push({ alt: alt.slice(0, 60), src: src.slice(0, 400), nw: img.naturalWidth, nh: img.naturalHeight, parentA: (img.closest('a') || {}).getAttribute ? (img.closest('a').getAttribute('href') || '') : '' }); }); return { count: out.length, imgs: out.filter(o => o.alt.includes('嫉妒') || o.src.includes('douyinpic')).slice(0, 40) }; })())";
  const raw = await cdp.eval(expr);
  fs.writeFileSync('dy-jidu.json', raw, 'utf8');
  const data = JSON.parse(raw);
  console.log('imgs=' + data.count);
  data.imgs.forEach((o,i)=>console.log(`${i+1} [${o.nw}x${o.nh}] a=${o.parentA} alt=${o.alt}\n    ${o.src.slice(0,220)}`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
