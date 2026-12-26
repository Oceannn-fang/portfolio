const fs=require('node:fs');
const id='1040g3k8327gnbbk378005n2isplmkvqbf5ei96o';
const base=`https://sns-webpic-qc.xhscdn.com/202611141715/b645d86ff0c94092895d75ab2b4c4536/notes_pre_post/${id}`;
const variants=['','!nc_n_webp_mw_1','!nc_n_webp_prv_1','!nd_dft_wlteh_webp_3','!nd_prv_wlteh_webp_3','!nd_dft_wgth_webp_3'];
(async()=>{
  for(const v of variants){
    const u=base+v;
    try{
      const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36','Referer':'https://www.xiaohongshu.com/'}});
      const buf=r.ok?Buffer.from(await r.arrayBuffer()):null;
      const name=`xhs-src/test_${(v||'base').replace(/[^a-z0-9]/gi,'_')}.bin`;
      if(buf) fs.writeFileSync(name,buf);
      console.log(`${v||'(base)'} -> HTTP ${r.status} ${r.headers.get('content-type')} ${buf?(buf.length/1024).toFixed(1)+' KB':'0'} ${name}`);
    }catch(e){ console.log(`${v||'(base)'} ERR ${e.message}`); }
  }
})();
