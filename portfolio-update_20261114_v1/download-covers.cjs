const fs=require('node:fs');
(async()=>{
  const data=JSON.parse(fs.readFileSync('xhs-notes.json','utf8'));
  const wanted=['『嫉妒』','『carmen』'];
  for(const n of data.notes){
    if(!wanted.includes(n.title)) continue;
    const name=n.title.replace(/[『』]/g,'').trim();
    const urls=[n.urlMW,n.urlPRV].filter(Boolean);
    for(const [i,u] of urls.entries()){
      try{
        const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36','Referer':'https://www.xiaohongshu.com/'}});
        if(!r.ok){ console.log('HTTP '+r.status+' '+u.slice(0,80)); continue; }
        const buf=Buffer.from(await r.arrayBuffer());
        const ext=u.includes('webp')?'webp':'jpg';
        const out=`xhs-src/${name}${i===0?'':'_prv'}.${ext}`;
        fs.writeFileSync(out,buf);
        console.log(`${out}  ${(buf.length/1024).toFixed(1)} KB  <- ${u.slice(0,110)}`);
      }catch(e){ console.log('ERR '+e.message); }
    }
  }
})();
