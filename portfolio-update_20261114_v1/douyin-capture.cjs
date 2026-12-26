/**
 * 抖音用户主页：拦截 XHR/fetch 响应体，直接取结构化作品列表（含 note id、发布时间、原图 URL）。
 * 用法: node douyin-capture.cjs <profileUrl> <outJson> [scrollSteps]
 */
const fs = require('node:fs');

const PORT = 9333;
const URL_ = process.argv[2];
const OUT = process.argv[3] || 'douyin-capture.json';
const STEPS = Number(process.argv[4] || 6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.bodies = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Network.responseReceived') {
        const { url, requestId } = m.params.response;
        if (/aweme\/post|aweme\/v1\/web\/post|note|post\?/i.test(url) && !/\.(js|css|png|jpg|webp)/i.test(url)) {
          this.bodies.push({ url, requestId });
        }
      }
      if (m.id == null) return;
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
  }
  send(method, params = {}, timeoutMs = 40000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error('timeout ' + method)); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }
}

(async () => {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r2, rj) => { ws.addEventListener('open', r2, { once: true }); ws.addEventListener('error', rj, { once: true }); });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Page.navigate', { url: URL_ });
  await sleep(9000);
  await cdp.eval(`(()=>{document.querySelectorAll('[class*="login"],[class*="Login"],[class*="mask"],[id*="login"]').forEach(el=>{try{if(el&&el.parentNode&&el.id!=='root')el.parentNode.removeChild(el);}catch(e){}});document.body.style.overflow='auto';return true;})()`);

  for (let i = 0; i < STEPS; i++) {
    await cdp.eval('window.scrollBy(0, Math.round(window.innerHeight*1.4)); true');
    await sleep(2200);
  }

  const awemes = new Map();
  for (const b of cdp.bodies) {
    let bodyText;
    try {
      const r = await cdp.send('Network.getResponseBody', { requestId: b.requestId });
      bodyText = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body;
    } catch { continue; }
    let json;
    try { json = JSON.parse(bodyText); } catch { continue; }
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 8) return;
      if (Array.isArray(o)) { o.forEach((v) => walk(v, depth + 1)); return; }
      if (o.aweme_id && (o.desc !== undefined || o.images)) {
        if (!awemes.has(o.aweme_id)) {
          const imgs = (o.images || []).map((im) => ({
            w: im.width, h: im.height,
            urls: (im.url_list || []).slice(0, 3),
          }));
          awemes.set(o.aweme_id, {
            id: o.aweme_id,
            desc: (o.desc || '').trim(),
            createTime: o.create_time,
            date: o.create_time ? new Date(o.create_time * 1000).toISOString().slice(0, 10) : '',
            awemeType: o.aweme_type,
            isImages: !!o.images,
            imgCount: imgs.length,
            images: imgs,
            cover: o.video && o.video.origin_cover && o.video.origin_cover.url_list ? o.video.origin_cover.url_list[0] : '',
            duration: o.video && o.video.duration,
            stats: o.statistics ? { digg: o.statistics.digg_count } : null,
          });
        }
      }
      for (const k of Object.keys(o)) walk(o[k], depth + 1);
    };
    walk(json, 0);
  }

  const list = [...awemes.values()].sort((a, b2) => (b2.createTime || 0) - (a.createTime || 0));
  fs.writeFileSync(OUT, JSON.stringify({ fetchedAt: new Date().toISOString(), count: list.length, list }, null, 2), 'utf8');
  console.log(`captured ${cdp.bodies.length} candidate responses, ${list.length} awemes`);
  for (const a of list) {
    console.log(`${a.date} ${a.isImages ? 'note ' + a.imgCount + 'img' : 'video'}  ${a.desc.replace(/\s+/g, ' ').slice(0, 46)}`);
  }
  ws.close();
  process.exit(0);
})().catch((e) => { console.error('ERR ' + e.message); process.exit(1); });
