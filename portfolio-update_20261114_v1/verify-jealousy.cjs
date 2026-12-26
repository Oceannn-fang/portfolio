/**
 * 验证新增作品「嫉妒」在三处显示：总览漂移墙 tile / 单图 viewer / 作品行列表置顶。
 * 复用已开的临时 Chrome（CDP 9333），不另起浏览器实例。
 * 用法: node verify-jealousy.cjs [baseUrl] [outDir]
 */
const fs = require('node:fs');
const path = require('node:path');

const PORT = 9333;
const BASE = process.argv[2] || 'http://127.0.0.1:3100';
const OUT = process.argv[3] || __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push((m.params.args || []).map((a) => a.value || a.description || a.type).join(' '));
      }
      if (m.id == null) return;
      const p = this.pending.get(m.id); if (!p) return;
      this.pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
  }
  send(method, params = {}, timeoutMs = 30000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error('timeout ' + method)); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  }
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
};

const HOVER_WORKS = `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  if (!row) return 'row-not-found';
  row.scrollIntoView({ block: 'center' });
  const h2 = row.querySelector('h2');
  const r = h2.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  h2.dispatchEvent(new MouseEvent('mouseover', opts));
  h2.dispatchEvent(new MouseEvent('mouseenter', opts));
  h2.dispatchEvent(new MouseEvent('mousemove', opts));
  return 'ok';
})()`;

const HOVER_FIRST_LI = `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  if (!row) return 'row-not-found';
  const li = row.querySelector('.work-wrapper li');
  if (!li) return 'li-not-found';
  const r = li.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  li.dispatchEvent(new MouseEvent('mouseover', opts));
  li.dispatchEvent(new MouseEvent('mouseenter', opts));
  li.dispatchEvent(new MouseEvent('mousemove', opts));
  return li.textContent.trim();
})()`;

const STATE = `(() => {
  const panel = document.querySelector('#portfolioViewer');
  const tiles = [...document.querySelectorAll('#portfolioViewer .drift-wall__tile')];
  const tileImgs = [...document.querySelectorAll('#portfolioViewer .drift-wall__tile img')];
  const single = document.querySelector('#portfolioViewer .pom-single-img');
  const overlay = document.querySelector('#portfolioViewer .pom-overlay');
  const listTitles = [...document.querySelectorAll('#main .work-wrapper li, #main .row .work-wrapper > li')].map(l => l.textContent.trim()).filter(Boolean);
  return {
    panel: !!panel,
    tiles: tiles.length,
    thumbsLoaded: tileImgs.filter(i => i.complete && i.naturalWidth > 0).length,
    thumbsBroken: tileImgs.filter(i => i.complete && i.naturalWidth === 0).length,
    jealousyThumb: (() => {
      const img = tileImgs.find(i => (i.currentSrc || i.src || '').includes('jealousy.webp'));
      return img ? { found: true, loaded: img.complete && img.naturalWidth > 0, w: img.naturalWidth, h: img.naturalHeight, src: img.currentSrc || img.src } : { found: false };
    })(),
    single: single ? { src: single.currentSrc || single.src, loaded: single.complete && single.naturalWidth > 0, w: single.naturalWidth, h: single.naturalHeight } : null,
    overlayImg: (() => { const i = document.querySelector('#portfolioViewer .pom-overlay img, .tilted-card img'); return i ? { src: i.currentSrc || i.src, w: i.naturalWidth } : null; })(),
    firstListTitle: listTitles[0] || '',
    listCount: listTitles.length,
  };
})()`;

(async () => {
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(3500);
  await cdp.eval(`localStorage.setItem('gk3-visited','1'); true`);
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(4000);
  for (let i = 0; i < 30; i++) {
    const still = await cdp.eval(`!!document.querySelector('.ls-root')`);
    if (!still) break;
    await sleep(1000);
  }
  await sleep(800);

  // 1) 列表置顶
  const firstTitle = await cdp.eval(`(() => {
    const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
    const li = row ? row.querySelector('.work-wrapper li') : null;
    return li ? li.textContent.trim() : '';
  })()`);
  check('作品行首条是「嫉妒」', firstTitle.includes('嫉妒'), JSON.stringify(firstTitle));

  // 2) 总览漂移墙
  await cdp.eval(HOVER_WORKS);
  await sleep(3000);
  const overview = await cdp.eval(STATE);
  const shot1 = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'verify-desktop-overview.png'), Buffer.from(shot1.data, 'base64'));
  check('viewer 打开（总览）', overview.panel === true, `tiles=${overview.tiles}`);
  // DriftWall 为无缝循环按列复制 3 份 → 40 作品 × 3 = 120 个 tile
  check('tile = 作品数×3（120）', overview.tiles === 120, String(overview.tiles));
  check('缩略图无 404（broken=0）', overview.thumbsBroken === 0, `loaded=${overview.thumbsLoaded} broken=${overview.thumbsBroken}`);
  check('嫉妒缩略图在漂移墙中加载成功', overview.jealousyThumb.found && overview.jealousyThumb.loaded, JSON.stringify(overview.jealousyThumb));

  // 3) 单图模式
  const liTitle = await cdp.eval(HOVER_FIRST_LI);
  await sleep(2500);
  const singleState = await cdp.eval(STATE);
  const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'verify-desktop-single.png'), Buffer.from(shot2.data, 'base64'));
  check('单图模式加载 嫉妒.webp', !!singleState.single && singleState.single.src.includes('jealousy.webp') && singleState.single.loaded,
    JSON.stringify(singleState.single));
  check('单图尺寸 1080x1920', !!singleState.single && singleState.single.w === 1080 && singleState.single.h === 1920,
    singleState.single ? `${singleState.single.w}x${singleState.single.h}` : 'null');

  // 4) 窄屏
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  await cdp.eval(HOVER_WORKS);
  await sleep(2500);
  const narrow = await cdp.eval(STATE);
  const shot3 = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'verify-narrow-overview.png'), Buffer.from(shot3.data, 'base64'));
  check('窄屏总览 tile = 120', narrow.tiles === 120, String(narrow.tiles));
  check('窄屏嫉妒缩略图加载', narrow.jealousyThumb.found && narrow.jealousyThumb.loaded, JSON.stringify(narrow.jealousyThumb));

  check('控制台无 error', cdp.errors.length === 0, cdp.errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(OUT, 'verify-jealousy.json'), JSON.stringify({ base: BASE, results, overview, singleState, narrow }, null, 2), 'utf8');
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} PASS`);
  ws.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error('ERR ' + e.message); process.exit(1); });
