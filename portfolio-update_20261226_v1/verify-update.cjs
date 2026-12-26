/**
 * 验证本轮新增两件作品（水妖 / Self Control）在三处显示：
 * 行列表置顶 → 总览 DriftWall tile → 单图 viewer → TiltedCard 浮层
 * 复用已开的临时 Chrome（CDP 9333），不另起浏览器实例。
 * 用法: node verify-update.cjs [baseUrl] [outDir]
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

const DISPATCH_HOVER = `(el) => {
  const r = el.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  el.dispatchEvent(new MouseEvent('mouseover', opts));
  el.dispatchEvent(new MouseEvent('mouseenter', opts));
  el.dispatchEvent(new MouseEvent('mousemove', opts));
}`;

const HOVER_WORKS = `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  if (!row) return 'row-not-found';
  row.scrollIntoView({ block: 'center' });
  const h2 = row.querySelector('h2');
  (${DISPATCH_HOVER})(h2);
  return 'ok';
})()`;

const hoverLi = (index) => `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  if (!row) return 'row-not-found';
  const lis = row.querySelectorAll('.work-wrapper li');
  const li = lis[${index}];
  if (!li) return 'li-not-found';
  li.scrollIntoView({ block: 'nearest' });
  (${DISPATCH_HOVER})(li);
  return li.textContent.trim();
})()`;

const clickLi = (index) => `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  const li = row ? row.querySelectorAll('.work-wrapper li')[${index}] : null;
  if (!li) return 'li-not-found';
  (${DISPATCH_HOVER})(li);
  li.click();
  return 'clicked';
})()`;

const STATE = `(() => {
  const panel = document.querySelector('#portfolioViewer');
  const tiles = [...document.querySelectorAll('#portfolioViewer .drift-wall__tile')];
  const tileImgs = [...document.querySelectorAll('#portfolioViewer .drift-wall__tile img')];
  const single = document.querySelector('#portfolioViewer .pom-single-img');
  const overlay = document.querySelector('.pom-overlay');
  const overlayImg = overlay ? overlay.querySelector('img') : null;
  const worksRow = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  const listTitles = worksRow ? [...worksRow.querySelectorAll('.work-wrapper li')].map(l => l.textContent.trim()).filter(Boolean) : [];
  const findThumb = (name) => {
    const img = tileImgs.find(i => (i.currentSrc || i.src || '').includes(name));
    return img ? { found: true, loaded: img.complete && img.naturalWidth > 0, w: img.naturalWidth, h: img.naturalHeight, src: img.currentSrc || img.src } : { found: false };
  };
  return {
    panel: !!panel,
    tiles: tiles.length,
    thumbsLoaded: tileImgs.filter(i => i.complete && i.naturalWidth > 0).length,
    thumbsBroken: tileImgs.filter(i => i.complete && i.naturalWidth === 0).length,
    waterThumb: findThumb('water-sprite.webp'),
    selfThumb: findThumb('self-control.webp'),
    single: single ? { src: single.currentSrc || single.src, loaded: single.complete && single.naturalWidth > 0, w: single.naturalWidth, h: single.naturalHeight } : null,
    overlay: overlay ? { present: true, img: overlayImg ? { src: overlayImg.currentSrc || overlayImg.src, loaded: overlayImg.complete && overlayImg.naturalWidth > 0, w: overlayImg.naturalWidth, h: overlayImg.naturalHeight } : null } : { present: false },
    listTitles,
  };
})()`;

(async () => {
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(3500);
  await cdp.eval(`localStorage.setItem('gk3-visited','1'); true`);
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(4500);
  for (let i = 0; i < 40; i++) {
    const still = await cdp.eval(`!!document.querySelector('.ls-root')`);
    if (!still) break;
    await sleep(1000);
  }
  await sleep(800);

  // 1) 列表置顶
  // 只取 works 这一行的条目（页面其他行也用了 .work-wrapper 类名）
  const titles = await cdp.eval(`(() => { const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works'); return row ? [...row.querySelectorAll('.work-wrapper li')].map(l => l.textContent.trim()).filter(Boolean) : []; })()`);
  check('作品行首条是「水妖」', titles[0] === '水妖', JSON.stringify(titles.slice(0, 4)));
  check('作品行第二条是「Self Control」', titles[1] === 'Self Control', titles[1] || '');
  check('作品行第三条是「嫉妒」', titles[2] === '嫉妒', titles[2] || '');

  // 2) 总览漂移墙
  await cdp.eval(HOVER_WORKS);
  await sleep(3500);
  const overview = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-desktop-overview.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('viewer 打开（总览）', overview.panel === true, `tiles=${overview.tiles}`);
  check('tile = 42 × 整数（循环复制）', overview.tiles % 42 === 0 && overview.tiles >= 126, String(overview.tiles));
  check('总览缩略图无 404', overview.thumbsBroken === 0, `loaded=${overview.thumbsLoaded} broken=${overview.thumbsBroken}`);
  check('「水妖」缩略图在漂移墙中加载成功', overview.waterThumb.found && overview.waterThumb.loaded, JSON.stringify(overview.waterThumb));
  check('「Self Control」缩略图在漂移墙中加载成功', overview.selfThumb.found && overview.selfThumb.loaded, JSON.stringify(overview.selfThumb));

  // 3) 单图模式：水妖（首条）
  const liTitle = await cdp.eval(hoverLi(0));
  await sleep(2500);
  const singleWater = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-desktop-single-water-sprite.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('单图模式加载 water-sprite.webp', !!singleWater.single && singleWater.single.src.includes('water-sprite.webp') && singleWater.single.loaded, JSON.stringify(singleWater.single));
  check('水妖单图尺寸 1080×1920', !!singleWater.single && singleWater.single.w === 1080 && singleWater.single.h === 1920, singleWater.single ? `${singleWater.single.w}x${singleWater.single.h}` : 'null');

  // 4) TiltedCard 浮层：水妖
  await cdp.eval(clickLi(0));
  await sleep(2000);
  const overlayWater = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-desktop-overlay-water-sprite.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('TiltedCard 浮层打开且加载 water-sprite.webp', overlayWater.overlay.present && !!overlayWater.overlay.img && overlayWater.overlay.img.src.includes('water-sprite.webp') && overlayWater.overlay.img.loaded, JSON.stringify(overlayWater.overlay));
  await cdp.eval(`document.querySelector('.pom-overlay-close')?.click(); true`);
  await sleep(800);

  // 5) 单图 + 浮层：Self Control（第二条）
  await cdp.eval(hoverLi(1));
  await sleep(2500);
  const singleSelf = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-desktop-single-self-control.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('单图模式加载 self-control.webp', !!singleSelf.single && singleSelf.single.src.includes('self-control.webp') && singleSelf.single.loaded, JSON.stringify(singleSelf.single));
  check('Self Control 单图尺寸 1080×1920', !!singleSelf.single && singleSelf.single.w === 1080 && singleSelf.single.h === 1920, singleSelf.single ? `${singleSelf.single.w}x${singleSelf.single.h}` : 'null');
  await cdp.eval(clickLi(1));
  await sleep(2000);
  const overlaySelf = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-desktop-overlay-self-control.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('TiltedCard 浮层加载 self-control.webp', overlaySelf.overlay.present && !!overlaySelf.overlay.img && overlaySelf.overlay.img.src.includes('self-control.webp') && overlaySelf.overlay.img.loaded, JSON.stringify(overlaySelf.overlay));
  await cdp.eval(`document.querySelector('.pom-overlay-close')?.click(); true`);
  await sleep(800);

  // 6) 窄屏 900×1000
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  await cdp.eval(HOVER_WORKS);
  await sleep(2800);
  const narrowOverview = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-narrow-overview.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('窄屏总览 tile = 42 × 整数', narrowOverview.tiles % 42 === 0 && narrowOverview.tiles >= 126, String(narrowOverview.tiles));
  check('窄屏两件新作缩略图加载', narrowOverview.waterThumb.found && narrowOverview.waterThumb.loaded && narrowOverview.selfThumb.found && narrowOverview.selfThumb.loaded, `water=${narrowOverview.waterThumb.loaded} self=${narrowOverview.selfThumb.loaded}`);
  await cdp.eval(hoverLi(0));
  await sleep(2500);
  const narrowSingle = await cdp.eval(STATE);
  fs.writeFileSync(path.join(OUT, 'verify-narrow-single-water-sprite.png'), Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  check('窄屏单图加载 water-sprite.webp', !!narrowSingle.single && narrowSingle.single.src.includes('water-sprite.webp') && narrowSingle.single.loaded, JSON.stringify(narrowSingle.single));
  const frameGeo = await cdp.eval(`(() => {
    const panel = document.querySelector('#portfolioViewer');
    const frame = document.querySelector('#videoFrame');
    const rect = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { t: Math.round(r.top), l: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) }; };
    return { panel: rect(panel), frame: rect(frame), after: frame ? getComputedStyle(frame, '::after').backgroundImage.slice(0, 70) : '' };
  })()`);

  check('控制台无 error', cdp.errors.length === 0, cdp.errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(OUT, 'verify-update.json'), JSON.stringify({ base: BASE, completedAt: new Date().toISOString(), results, overview, singleWater, overlayWater, singleSelf, overlaySelf, narrowOverview, narrowSingle, frameGeo }, null, 2), 'utf8');
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} PASS`);
  ws.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error('ERR ' + e.message); process.exit(1); });
