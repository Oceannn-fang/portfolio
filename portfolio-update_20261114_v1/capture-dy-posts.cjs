const fs=require('node:fs'); const PORT=9333; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const URL_=process.argv[2];
class Cdp{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.resps=[];ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data);if(m.method==='Network.responseReceived'){const r=m.params.response;this.resps.push({url:r.url,requestId:m.params.requestId,status:r.status,mime:r.mimeType});}if(m.id==null)return;const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);});}
send(method,params={},timeoutMs=40000){const id=++this.id;return new Promise((resolve,reject)=>{const t=setTimeout(()=>{this.pending.delete(id);reject(new Error('timeout '+method));},timeoutMs);this.pending.set(id,{resolve:(v)=>{clearTimeout(t);resolve(v);},reject:(e)=>{clearTimeout(t);reject(e);}});this.ws.send(JSON.stringify({id,method,params}));});}
async eval(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;}}
(async()=>{
  const res=await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`,{method:'PUT'}); const target=await res.json();
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2,rj)=>{ws.addEventListener('open',r2,{once:true});ws.addEventListener('error',rj,{once:true});});
  const cdp=new Cdp(ws); await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('Page.navigate',{url:URL_}); await sleep(8000);
  const targets=cdp.resps.filter(r=>/aweme\/v1\/web\/aweme\/post/.test(r.url));
  console.log('matched responses: '+targets.length);
  const out=[];
  for(const t of targets){
    try{
      const r=await cdp.send('Network.getResponseBody',{requestId:t.requestId});
      let body=r.base64Encoded?Buffer.from(r.body,'base64').toString('utf8'):r.body;
      const json=JSON.parse(body);
      const keys=Object.keys(json);
      const list=json.aweme_list||[];
      console.log(`url ok len=${body.length} keys=${keys.join(',')} aweme_list=${list.length}`);
      for(const a of list){
        out.push({ id:a.aweme_id, desc:(a.desc||'').slice(0,60), ct:a.create_time, date:a.create_time?new Date(a.create_time*1000).toISOString().slice(0,10):'',
          isImages:!!a.images, imgCount:(a.images||[]).length,
          firstImage:(a.images&&a.images[0])?{w:a.images[0].width,h:a.images[0].height,urls:(a.images[0].url_list||[]).slice(0,2)}:null,
          cover:(a.video&&a.video.origin_cover&&a.video.origin_cover.url_list)?a.video.origin_cover.url_list[0]:'' });
      }
    }catch(e){ console.log('body fail: '+e.message); }
  }
  fs.writeFileSync('douyin-posts.json',JSON.stringify(out,null,2),'utf8');
  console.log('posts='+out.length);
  out.slice(0,12).forEach(p=>console.log(`${p.date} ${p.isImages?'note':'video'} ${p.desc.replace(/\s+/g,' ').slice(0,40)}`));
  ws.close(); process.exit(0);
})().catch(e=>{console.error('ERR '+e.message);process.exit(1);});
