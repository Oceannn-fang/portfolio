// 线上验收（2026-12-03）：确认 oceanfolio.vercel.app 已含 Self Control / 嫉妒
// 用法: node verify-deploy-20261203.cjs [baseUrl] [rounds]
// 本机直连 vercel.app 被 DNS 污染，全部请求走 -x 代理；无 npm 依赖。
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE = process.argv[2] || 'https://oceanfolio.vercel.app';
const ROUNDS = Number(process.argv[3] || 12);
const PROXY = process.env.VERIFY_PROXY || 'http://127.0.0.1:7890';
const OUT = __dirname;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-verify-'));
const NEEDLES = ['self-control', 'Self Control', '嫉妒'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function curl(url, file) {
  const args = ['-x', PROXY, '-sS', '-L', '--max-time', '45', '-o', file, '-w', '%{http_code}', url];
  const r = spawnSync('C:/Windows/System32/curl.exe', args, { encoding: 'utf8' });
  return (r.stdout || '').trim() || `ERR:${r.status}`;
}

async function main() {
  const log = [];
  const lines = [];
  log.push(`== 线上验收 ${BASE}  proxy=${PROXY}  ${new Date().toISOString()} ==`);

  let matched = [];
  let rounds = 0;
  for (let i = 1; i <= ROUNDS; i++) {
    rounds = i;
    const home = path.join(WORK, 'home.html');
    const code = curl(`${BASE}/`, home);
    if (code !== '200') {
      log.push(`第${i}轮 首页=${code}`);
      await sleep(15000);
      continue;
    }
    const html = fs.readFileSync(home, 'utf8');
    const chunks = [...new Set((html.match(/\/_next\/static\/chunks\/[^"']+\.js/g) || []))];
    for (const c of chunks) {
      const f = path.join(WORK, `c${Math.abs(hash(c))}.js`);
      if (curl(BASE + c, f) !== '200') continue;
      const text = fs.readFileSync(f, 'utf8');
      const hits = NEEDLES.filter((n) => text.includes(n));
      if (hits.length === NEEDLES.length) matched.push({ chunk: c, hits });
    }
    log.push(`第${i}轮 首页=200 chunks=${chunks.length} 命中chunk=${matched.length}`);
    if (matched.length) break;
    await sleep(15000);
  }

  const assets = [
    ['web/self-control.webp', '/images/portfolio/web/self-control.webp'],
    ['web/嫉妒.webp', '/images/portfolio/web/嫉妒.webp'],
    ['thumbs/self-control.webp', '/images/portfolio-thumbs/self-control.webp'],
    ['thumbs/嫉妒.webp', '/images/portfolio-thumbs/嫉妒.webp'],
  ];
  const codes = {};
  for (const [label, rel] of assets) {
    const f = path.join(WORK, `a${Math.abs(hash(rel))}.webp`);
    codes[label] = curl(BASE + encodeURI(rel), f);
    const bytes = fs.existsSync(f) ? fs.statSync(f).size : 0;
    lines.push(`资源 ${label} -> ${codes[label]} (${bytes} B)`);
  }

  const assetsOk = Object.values(codes).every((c) => c === '200');
  const pass = matched.length > 0 && assetsOk;
  log.push(`命中 chunk: ${matched.map((m) => m.chunk).join(', ') || 'none'}`);
  log.push(...lines);
  log.push(`结论: pass=${pass}（chunk 命中=${matched.length > 0}，4 个资源 200=${assetsOk}，轮次=${rounds}）`);

  const text = log.join('\n') + '\n';
  fs.writeFileSync(path.join(OUT, 'deploy-verify-20261203.txt'), text, 'utf8');
  fs.writeFileSync(path.join(OUT, 'deploy-verify-20261203.json'), JSON.stringify({ base: BASE, proxy: PROXY, pass, rounds, matched, codes }, null, 2), 'utf8');
  process.stdout.write(text);
  fs.rmSync(WORK, { recursive: true, force: true });
  if (!pass) process.exit(1);
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
