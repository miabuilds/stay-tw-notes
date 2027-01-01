// 測驗頁版面檢查(2027-01-01):6 尺寸 × 4 字級 × 日英越,量超出畫面/字被切/單字被拆行/按鈕太小。
// 用法:python3 -m http.server 8791(在 repo 根目錄)→ node scripts/layout-check-quiz.mjs http://localhost:8791 /tmp/stw-lc
// 注意:大字體是 main.wrap 的 zoom,getBoundingClientRect 會被騙,所以另外比 scrollWidth/clientWidth。
import path from 'node:path'; import os from 'node:os'; import { createRequire } from 'node:module';
const require = createRequire(path.join(os.homedir(), 'stayjp-autopilot/node_modules/'));
const { webkit } = require('playwright-core');
const B = process.argv[2] || 'http://localhost:8791', OUT = process.argv[3] || '/tmp/stw-lc'; (await import('node:fs')).mkdirSync(OUT, { recursive: true });
const SIZES = [[375,603],[360,700],[393,759],[430,839],[768,954],[1180,750]];
const FS = ['normal','large','xlarge','xxlarge'];
const LANGS = ['ja','en','vi'];
const browser = await webkit.launch(); let bad = 0, n = 0;
const MEASURE = () => { const vw = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > vw + 1) out.push('頁面橫向超出 ' + document.documentElement.scrollWidth + '>' + vw);
  document.querySelectorAll('#panel-quiz button, #panel-quiz .qseg, #panel-quiz .qz-modes, #panel-quiz .qzw-cell').forEach(e => { if (!e.offsetWidth) return; const r = e.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) out.push('超出畫面: ' + (e.textContent||e.className).trim().slice(0,20) + ' ' + Math.round(r.left) + '~' + Math.round(r.right));
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 2) out.push('字被切: ' + e.textContent.trim().slice(0,20));
    if (e.tagName === 'BUTTON' && r.height < 36 && !e.closest('.qz-py')) out.push('按鈕太小(' + Math.round(r.height) + 'px): ' + e.textContent.trim().slice(0,16)); });
  document.querySelectorAll('.qz-mode span, .qseg .pos-btn').forEach(e => { if (!e.offsetWidth) return; const t = e.textContent.trim(); const words = t.split(/\s+/); const lh = parseFloat(getComputedStyle(e).lineHeight) || 20; const lines = Math.round(e.getBoundingClientRect().height / (lh * (parseFloat(getComputedStyle(document.querySelector('main.wrap')).zoom)||1)));
    if (lines > words.length) out.push('單字被拆行: ' + t.slice(0,20)); });
  const mw = document.querySelector('main.wrap'); if (mw && mw.scrollWidth > mw.clientWidth + 1) out.push('內容橫向超出 ' + mw.scrollWidth + '>' + mw.clientWidth);
  document.querySelectorAll('.qz-modes, .qseg, .qz-mode, .qzw-grid, .qzw-ans, .qzw-tools, .qzw-self').forEach(e => { if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) out.push('容器被撐破: ' + e.className + ' ' + e.scrollWidth + '>' + e.clientWidth); });
  { const pq = document.getElementById('panel-quiz'); if (pq) { const pr = pq.getBoundingClientRect(); document.querySelectorAll('#panel-quiz .qz-mode, #panel-quiz .qseg, #panel-quiz .qz-go, #panel-quiz .qzw-cell').forEach(e => { if (!e.offsetWidth) return; const r = e.getBoundingClientRect(); if (r.right > pr.right + 1) out.push('超出面板: ' + (e.textContent||e.className).trim().slice(0,16)); }); } }
  // 模式卡片彼此不重疊
  const cs = [...document.querySelectorAll('.qz-mode')].map(e => e.getBoundingClientRect());
  for (let i=0;i<cs.length;i++) for (let j=i+1;j<cs.length;j++){ const a=cs[i],b=cs[j]; if (a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1) out.push('卡片重疊'); }
  return out; };
for (const [w,h] of SIZES) for (const fs of FS) for (const L of LANGS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 1000 });
  await ctx.addInitScript(([l, fs]) => { localStorage.setItem('stw-lang', l); localStorage.setItem('stw_news_seen', '2026-12-29'); localStorage.setItem('stw_persona','travel'); localStorage.setItem('stw-level','l2'); localStorage.setItem('stw_ph_mode','both'); localStorage.setItem('stw-qzmode','write'); localStorage.setItem('stw-fs', fs); }, [L, fs]);
  const p = await ctx.newPage(); await p.route('**/newyear.js*', r=>r.abort()); await p.route(/^https?:\/\/(?!localhost)/, r=>r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(B + '/?app=1', { waitUntil: 'load' }); await p.waitForTimeout(1800);
  await p.evaluate(() => { try { document.querySelectorAll('#personaBg,#phonBg,.tour-box,.wn2,.obp,.obx').forEach(e=>e.remove()); if (window.TOUR) TOUR.close(); if (window.WhatsNew) WhatsNew.close(); } catch(e){} switchPanel('quiz'); window.scrollTo(0,0); }).catch(()=>{});
  await p.waitForTimeout(700);
  const res = [];
  for (const [name, fn] of [['開始畫面', null], ['手寫題目', () => qzStart()], ['手寫對答案', () => { qzwInk = true; qzWriteCheck(); }], ['回開始畫面', () => { qzReset(); setQzMode('tone'); }]]) {
    if (fn) { await p.evaluate(fn).catch(e => res.push(name + ' 開不起來 ' + e.message.slice(0,60))); await p.waitForTimeout(500); }
    const r = await p.evaluate(MEASURE); n++;
    if (r.length) res.push(name + ': ' + [...new Set(r)].slice(0,4).join(' | '));
    if (w === 375 && (fs === 'xxlarge' || fs === 'normal') && L !== 'vi') await p.screenshot({ path: `${OUT}/${w}-${fs}-${L}-${name}.png`, fullPage: true });
  }
  if (errs.length) res.push('JS 錯誤: ' + errs[0].slice(0,80));
  if (res.length) { bad++; console.log('✗', w+'x'+h, fs, L, '\n   ' + res.join('\n   ')); }
  await ctx.close();
}
console.log(bad ? `✗ ${bad} 組有問題` : `✓ 全部通過(${SIZES.length} 尺寸 × ${FS.length} 字級 × ${LANGS.length} 語言,${n} 個畫面)`);
await browser.close();
