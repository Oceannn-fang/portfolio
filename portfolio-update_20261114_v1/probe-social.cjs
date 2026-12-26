/**
 * 只读探查：用已开的临时 Chrome（CDP 9333）打开社交主页，导出最终 URL 与可见笔记列表。
 * 用法: node probe-social.cjs <url> <outJson> [screenshot.png]
 * 不做登录、不点任何按钮；遇到登录墙如实记录。
 */
const fs = require('node:fs');

const PORT = 9333;
const URL_ = process.argv[2];
const OUT = process.argv[3] || 'probe-social.json';
const SHOT = process.argv[4] || '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newTarget() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
  return res.json();
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id == null) return;
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    });
  }
  send(method, params = {}, timeoutMs = 30000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP 超时: ${method}`));
      }, timeoutMs);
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

const EXTRACT = `(() => {
  const notes = [];
  const push = (o) => { if (o && o.url && !notes.some(n => n.url === o.url)) notes.push(o); };

  // 小红书：section.note-item / a[href*="/explore/"]
  document.querySelectorAll('section.note-item, a[href*="/explore/"], a[href*="/discovery/item/"]').forEach((el) => {
    const a = el.matches('a') ? el : el.querySelector('a[href*="/explore/"], a[href*="/discovery/item/"]');
    if (!a) return;
    const img = el.querySelector('img');
    const titleEl = el.querySelector('.title span, .title, span.title, .footer .title');
    push({
      url: a.href,
      title: (titleEl ? titleEl.textContent : (img ? img.alt : '')).trim(),
      cover: img ? img.currentSrc || img.src : '',
    });
  });

  const state = window.__INITIAL_STATE__;
  const stateKeys = state ? Object.keys(state) : [];
  let stateNoteCount = null;
  try {
    const u = state && state.user;
    if (u && u.notes) {
      const flat = Array.isArray(u.notes) ? u.notes.flat() : [];
      stateNoteCount = flat.length;
      for (const group of (Array.isArray(u.notes) ? u.notes : [])) {
        const arr = Array.isArray(group) ? group : [group];
        for (const n of arr) {
          if (!n || !n.noteCard) continue;
          const c = n.noteCard;
          push({
            url: 'https://www.xiaohongshu.com/explore/' + (c.noteId || n.id),
            title: (c.displayTitle || c.title || '').trim(),
            cover: c.cover && (c.cover.urlDefault || c.cover.urlPre || ''),
            type: c.type,
          });
        }
      }
    }
  } catch (e) { /* ignore */ }

  // 抖音：li[data-e2e="scroll-list-item"]
  document.querySelectorAll('li[data-e2e="scroll-list-item"] a[href*="/video/"], li[data-e2e="scroll-list-item"] a[href*="/note/"]').forEach((a) => {
    push({ url: a.href, title: (a.getAttribute('title') || a.textContent || '').trim().slice(0, 80) });
  });

  const bodyText = (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 600);
  const loginWall = /扫码登录|登录后查看|手机号登录|立即登录|请先登录/.test(document.body.innerText || '');

  return {
    title: document.title,
    finalUrl: location.href,
    noteCount: notes.length,
    stateNoteCount,
    stateKeys,
    loginWall,
    bodyText,
    notes: notes.slice(0, 80),
  };
})()`;

(async () => {
  const target = await newTarget();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Page.navigate', { url: URL_ });
  await sleep(7000);

  // 懒加载：小步滚动两屏，把首屏下方的笔记拉进来
  for (let i = 0; i < 3; i++) {
    await cdp.eval('window.scrollBy(0, Math.round(window.innerHeight * 1.2)); true');
    await sleep(1500);
  }
  await cdp.eval('window.scrollTo(0, 0); true');
  await sleep(800);

  const data = await cdp.eval(EXTRACT);
  fs.writeFileSync(OUT, JSON.stringify(data, null, 2), 'utf8');
  console.log(`title=${data.title}`);
  console.log(`finalUrl=${data.finalUrl}`);
  console.log(`loginWall=${data.loginWall} notes=${data.noteCount} stateNotes=${data.stateNoteCount}`);
  console.log('bodyText: ' + data.bodyText.slice(0, 300));

  if (SHOT) {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64'));
    console.log('screenshot -> ' + SHOT);
  }
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error('ERR ' + e.message);
  process.exit(1);
});
