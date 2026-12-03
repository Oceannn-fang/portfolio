// 验证 #更新142：新作品 Self Control / 嫉妒 是否接入作品集三处展示
// 用法: node verify-new-works.cjs [baseUrl] ; 默认 http://127.0.0.1:3000
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:3000';
// 线上验收时传 suffix（如 live）避免覆盖本地截图；VERIFY_PROXY 用于 vercel.app 直连受限的情况
const SUFFIX = process.argv[3] ? `_${process.argv[3]}` : '';
const PROXY = process.env.VERIFY_PROXY || '';
const OUT = __dirname;
const profile = path.join(os.tmpdir(), `pom-new-${Date.now()}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.consoleErrors = [];
    this.badResponses = [];
    this.ws.addEventListener('message', (event) => {
      const m = JSON.parse(String(event.data));
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) reject(new Error(m.error.message));
        else resolve(m.result);
        return;
      }
      if (!m.method) return;
      for (const h of this.listeners.get(m.method) || []) h(m.params);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        this.consoleErrors.push(d.exception?.description || d.text || 'Runtime exception');
      }
      if (m.method === 'Network.responseReceived') {
        const { response } = m.params;
        if (response.status >= 400) this.badResponses.push({ status: response.status, url: response.url });
      }
    });
  }
  open() {
    return new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  once(method, fn) {
    const h = (p) => { this.off(method, h); fn(p); };
    this.on(method, h);
  }
  on(method, fn) {
    const arr = this.listeners.get(method) || [];
    arr.push(fn);
    this.listeners.set(method, arr);
  }
  off(method, fn) {
    this.listeners.set(method, (this.listeners.get(method) || []).filter((h) => h !== fn));
  }
  close() { this.ws.close(); }
}

function waitForDebugUrl(chrome) {
  return new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('CDP 启动超时')), 20000);
    chrome.stderr.setEncoding('utf8');
    chrome.stderr.on('data', (chunk) => {
      const m = chunk.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); res(m[1]); }
    });
    chrome.once('exit', (code) => { clearTimeout(timer); rej(new Error(`Chrome 退出 ${code}`)); });
  });
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'evaluate 失败');
  return r.result.value;
}

async function shot(cdp, name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUT, name);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}

// 在匹配文本的 li 上派发鼠标事件（React 合成事件走冒泡）
const liEventsExpr = (title, kinds) => `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  if (!row) return 'no-works-row';
  const li = [...row.querySelectorAll('.work-wrapper li')].find(el => el.textContent.trim() === ${JSON.stringify(title)});
  if (!li) return 'no-li';
  const r = li.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  ${kinds.map((k) => `li.dispatchEvent(new MouseEvent('${k}', opts));`).join('\n  ')}
  return 'ok';
})()`;

const hoverWorksH2Expr = `(() => {
  const row = [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works');
  if (!row) return false;
  row.scrollIntoView({ block: 'center' });
  const h2 = row.querySelector('h2');
  const r = h2.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  h2.dispatchEvent(new MouseEvent('mouseover', opts));
  h2.dispatchEvent(new MouseEvent('mouseenter', opts));
  h2.dispatchEvent(new MouseEvent('mousemove', opts));
  return true;
})()`;

const stateExpr = `(() => {
  const panel = document.querySelector('#portfolioViewer');
  const frame = document.querySelector('#videoFrame');
  const tiles = [...document.querySelectorAll('#portfolioViewer .drift-wall__tile img')];
  const single = document.querySelector('#portfolioViewer .pom-single-img');
  const overlayImg = document.querySelector('.pom-overlay .tilted-card-img');
  const rect = (el) => el ? (({ top, left, right, bottom, width, height }) => ({ top: Math.round(top), left: Math.round(left), right: Math.round(right), bottom: Math.round(bottom), width: Math.round(width), height: Math.round(height) }))(el.getBoundingClientRect()) : null;
  return {
    panel: !!panel,
    wall: !!document.querySelector('#portfolioViewer .drift-wall'),
    tileCount: tiles.length,
    tileSrcs: tiles.map(i => i.getAttribute('src')),
    brokenTiles: tiles.filter(i => i.complete && i.naturalWidth === 0).length,
    single: single ? { src: single.getAttribute('src'), loaded: single.complete && single.naturalWidth > 0, naturalWidth: single.naturalWidth } : null,
    overlay: overlayImg ? { src: overlayImg.getAttribute('src'), loaded: overlayImg.complete && overlayImg.naturalWidth > 0, naturalWidth: overlayImg.naturalWidth } : null,
    panelRect: rect(panel),
    frameRect: rect(frame),
    frameAfter: frame ? getComputedStyle(frame, '::after').backgroundImage.slice(0, 60) : '',
    titles: [...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works')
      ? [...[...document.querySelectorAll('#main .row')].find(r => r.querySelector('h2') && r.querySelector('h2').textContent.trim() === 'works').querySelectorAll('.work-wrapper li')].map(el => el.textContent.trim())
      : [],
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  };
})()`;

async function goto(cdp, url) {
  const load = new Promise((res) => cdp.once('Page.loadEventFired', res));
  await cdp.send('Page.navigate', { url });
  await Promise.race([load, sleep(15000)]);
  await sleep(1500);
}

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    ...(PROXY ? [`--proxy-server=${PROXY}`] : []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const browserWs = await waitForDebugUrl(chrome);
  const port = new URL(browserWs).port;
  const target = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(BASE)}`, { method: 'PUT' }).then((r) => r.json());
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  await goto(cdp, BASE);
  // 首次访问的加载动画：标记已访问后重载
  if (await evaluate(cdp, `!!document.querySelector('.ls-root')`)) {
    await evaluate(cdp, `localStorage.setItem('gk3-visited','1')`);
    await goto(cdp, BASE);
  }
  for (let i = 0; i < 30; i++) {
    if (!(await evaluate(cdp, `!!document.querySelector('.ls-root')`))) break;
    await sleep(1000);
  }
  await sleep(800);

  const out = {};

  // 1) 侧栏 works 行条目（最新 10 条）+ 总览漂移墙
  await evaluate(cdp, hoverWorksH2Expr);
  await sleep(2600);
  out.desktopOverview = await evaluate(cdp, stateExpr);
  out.desktopOverviewShot = await shot(cdp, `verify_20261203_overview_desktop${SUFFIX}.png`);

  // 2) 单图：Self Control
  out.hoverSelfControl = await evaluate(cdp, liEventsExpr('Self Control', ['mouseover', 'mouseenter', 'mousemove']));
  await sleep(2200);
  out.desktopSingle = await evaluate(cdp, stateExpr);
  out.desktopSingleShot = await shot(cdp, `verify_20261203_single_selfcontrol_desktop${SUFFIX}.png`);

  // 3) 大图浮层：嫉妒
  out.clickJealousy = await evaluate(cdp, liEventsExpr('嫉妒', ['click']));
  await sleep(2200);
  out.desktopOverlay = await evaluate(cdp, stateExpr);
  out.desktopOverlayShot = await shot(cdp, `verify_20261203_overlay_jealousy_desktop${SUFFIX}.png`);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(600);
  out.overlayClosed = await evaluate(cdp, `!document.querySelector('.pom-overlay')`);

  // 4) 窄屏 900x1000
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  await evaluate(cdp, hoverWorksH2Expr);
  await sleep(2600);
  out.narrowOverview = await evaluate(cdp, stateExpr);
  out.narrowOverviewShot = await shot(cdp, `verify_20261203_overview_narrow${SUFFIX}.png`);
  out.hoverSelfControlNarrow = await evaluate(cdp, liEventsExpr('Self Control', ['mouseover', 'mouseenter', 'mousemove']));
  await sleep(2200);
  out.narrowSingle = await evaluate(cdp, stateExpr);
  out.narrowSingleShot = await shot(cdp, `verify_20261203_single_narrow${SUFFIX}.png`);

  const n = out.narrowOverview;
  const fits = n.panelRect && n.frameRect &&
    n.panelRect.left >= n.frameRect.left - 1 && n.panelRect.right <= n.frameRect.right + 1 &&
    n.panelRect.top >= n.frameRect.top - 1 && n.panelRect.bottom <= n.frameRect.bottom + 1;

  const d = out.desktopOverview;
  const hasBoth = d.titles.includes('Self Control') && d.titles.includes('嫉妒');
  const tilesHaveNew = d.tileSrcs.some((s) => s && s.includes('self-control')) && d.tileSrcs.some((s) => s && s.includes('嫉妒'));
  const terms = {
    hasBoth,
    wall: !!d.wall,
    tileCount: !!d.tileCount && d.tileCount > 20,
    brokenTiles: d.brokenTiles === 0,
    tilesHaveNew,
    singleLoaded: !!(out.desktopSingle.single && out.desktopSingle.single.loaded),
    singleWidth: !!(out.desktopSingle.single && out.desktopSingle.single.naturalWidth === 1080),
    overlayLoaded: !!(out.desktopOverlay.overlay && out.desktopOverlay.overlay.loaded),
    overlayClosed: !!out.overlayClosed,
    narrowPanel: !!n.panel,
    narrowWall: !!n.wall,
    fits: !!fits,
    narrowSingle: !!(out.narrowSingle.single && out.narrowSingle.single.loaded),
  };
  const pass = Object.values(terms).every(Boolean);

  const report = {
    pass, hasBoth, tilesHaveNew, fits, terms,
    tiles: d.tileCount, brokenTiles: d.brokenTiles,
    titles: d.titles,
    singleSrc: out.desktopSingle.single && out.desktopSingle.single.src,
    singleWidth: out.desktopSingle.single && out.desktopSingle.single.naturalWidth,
    overlaySrc: out.desktopOverlay.overlay && out.desktopOverlay.overlay.src,
    overlayWidth: out.desktopOverlay.overlay && out.desktopOverlay.overlay.naturalWidth,
    narrowSingleWidth: out.narrowSingle.single && out.narrowSingle.single.naturalWidth,
    frameRatio: n.frameRect ? +(n.frameRect.width / n.frameRect.height).toFixed(4) : null,
    frameAfter: n.frameAfter,
    shots: [out.desktopOverviewShot, out.desktopSingleShot, out.desktopOverlayShot, out.narrowOverviewShot, out.narrowSingleShot].map((p) => path.basename(p)),
    badResponses: cdp.badResponses,
    consoleErrors: cdp.consoleErrors,
    detail: out,
  };
  console.log(JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(OUT, `verify_20261203_report${SUFFIX}.json`), JSON.stringify(report, null, 2));

  cdp.close();
  chrome.kill();
  await new Promise((res) => { if (chrome.exitCode !== null) res(); else chrome.once('exit', res); });
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  if (!pass) process.exit(1);
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
