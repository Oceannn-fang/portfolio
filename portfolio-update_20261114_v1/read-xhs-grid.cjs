/**
 * 小红书主页只读抓取（v2）：先移除登录弹层（纯 DOM 移除，不登录），再滚动加载并导出笔记网格。
 * 用法: node read-xhs-grid.cjs <profileUrl> <outJson> [screenshot.png] [maxScroll]
 */
const fs = require('node:fs');

const PORT = 9333;
const URL_ = process.argv[2];
const OUT = process.argv[3] || 'xhs-grid.json';
const SHOT = process.argv[4] || '';
const MAX_SCROLL = Number(process.argv[5] || 5);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id == null) return;
      const p = this.pending.get(m.id); if (!p) return;
      this.pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
  }
  send(method, params = {}, timeoutMs = 30000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP 超时: ${method}`)); }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  }
}

const KILL_MODAL = `(() => {
  const sels = ['.login-container', '.reds-mask', '.mask', '.login-modal', '[class*="login"]'];
  let removed = 0;
  for (const s of sels) {
    document.querySelectorAll(s).forEach((el) => {
      if (el && el.parentNode && el.id !== 'app') { el.parentNode.removeChild(el); removed++; }
    });
  }
  document.body.style.overflow = 'auto';
  return removed;
})()`;

const EXTRACT = `(() => {
  const items = [];
  const nodes = document.querySelectorAll('section.note-item, div.note-item, [data-v-a264b01a]');
  const grid = document.querySelectorAll('.feeds-page .note-item, #userPostedFeeds .note-item, .notes-container .note-item');
  const use = grid.length ? grid : nodes;
  use.forEach((el, i) => {
    const a = el.querySelector('a[href*="/explore/"], a[href*="/discovery/item/"]');
    const img = el.querySelector('img');
    const titleEl = el.querySelector('.footer .title, .footer .title span, .title span, span.title');
    items.push({
      i,
      title: (titleEl ? titleEl.textContent : '').trim(),
      url: a ? a.href : '',
      cover: img ? (img.currentSrc || img.src) : '',
      cls: el.className,
    });
  });
  const profile = (() => {
    const name = document.querySelector('.user-name, .user-nickname, .info .name');
    const handle = document.querySelector('.user-redId, .info .user-redId');
    return { name: name ? name.textContent.trim() : '', handle: handle ? handle.textContent.trim() : '' };
  })();
  return { profile, count: items.length, items, finalUrl: location.href };
})()`;

(async () => {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res2, rej) => { ws.addEventListener('open', res2, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: URL_ });
  await sleep(6000);
  const removed = await cdp.eval(KILL_MODAL);
  await sleep(800);

  const seen = new Map();
  for (let i = 0; i <= MAX_SCROLL; i++) {
    const snapshot = await cdp.eval(EXTRACT);
    for (const it of snapshot.items) if (it.title || it.url) seen.set(it.url || `${it.title}#${it.i}`, it);
    if (i < MAX_SCROLL) {
      await cdp.eval('window.scrollBy(0, Math.round(window.innerHeight * 1.5)); true');
      await sleep(1800);
    }
  }
  const snapshot = await cdp.eval(EXTRACT);
  for (const it of snapshot.items) if (it.title || it.url) seen.set(it.url || `${it.title}#${it.i}`, it);

  const data = { profile: snapshot.profile, removedModalNodes: removed, finalUrl: snapshot.finalUrl, count: seen.size, items: [...seen.values()] };
  fs.writeFileSync(OUT, JSON.stringify(data, null, 2), 'utf8');
  console.log(`profile=${data.profile.name} ${data.profile.handle}`);
  console.log(`modal removed nodes=${removed} notes=${data.count}`);
  for (const it of data.items) console.log(`- [${it.i}] ${it.title}`);

  if (SHOT) {
    await cdp.eval('window.scrollTo(0, 0); true');
    await sleep(600);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64'));
    console.log('screenshot -> ' + SHOT);
  }
  ws.close();
  process.exit(0);
})().catch((e) => { console.error('ERR ' + e.message); process.exit(1); });
