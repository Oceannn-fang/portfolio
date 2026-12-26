const fs=require('node:fs');
const imgs=JSON.parse(fs.readFileSync('dy-imgs.json','utf8'));
const cand=imgs.find(o=>o.nw===1080&&o.nh===1920&&!o.alt&&o.src.includes('noop'));
if(!cand){ console.log('candidate not found'); process.exit(1); }
(async()=>{
  const url=cand.src.startsWith('//')?'https:'+cand.src:cand.src;
  const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36','Referer':'https://www.douyin.com/'}});
  console.log('HTTP '+r.status+' '+(r.headers.get('content-type')));
  if(!r.ok) process.exit(1);
  const buf=Buffer.from(await r.arrayBuffer());
  fs.writeFileSync('xhs-src/dy-newest-1080.jpg',buf);
  console.log('saved '+(buf.length/1024).toFixed(1)+' KB');
})();
