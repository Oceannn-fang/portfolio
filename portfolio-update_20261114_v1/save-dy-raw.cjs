const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.resps=[];ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.method==='Network.responseReceived'){this.resps.push({url:m.params.response.url,requestId:m.params.requestId});}if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=40000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const res=await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'}); const target=await res.json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('Page.navigate',{url:URL_}); await sleep(9000);
  const t=cdp.resps.find(r=>/aweme\/v1\/web\/aweme\/post/.test(r.url));
  if(!t){ console.log('no aweme/post response'); process.exit(1); }
  const r=await cdp.send('Network.getResponseBody',{requestId:t.requestId});
  const body=r.base64Encoded?Buffer.from(r.body,'base64').toString('utf8'):r.body;
  fs.writeFileSync('dy-raw-post.json',body,'utf8');
  console.log('saved len='+body.length+' has嫉妒='+body.includes('嫉妒'));
  const j=JSON.parse(body);
  console.log('has_more='+j.has_more+' max_cursor='+j.max_cursor);
  console.log('top flags: '+j.aweme_list.filter(a=>a.is_top).length);
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
