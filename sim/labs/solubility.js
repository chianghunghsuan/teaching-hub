// 溶解度與動態平衡：溶解速率 ∝ 晶體表面，結晶速率 ∝ 濃度；兩者相等時就是飽和。
// 溶解度（g／100 g 水）為 0–100 °C 每 10 °C 一筆的手冊數據，中間線性內插。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K;
  const X = {
    KNO3: { n: '硝酸鉀 KNO₃', c: '#be123c', s: [13.3, 20.9, 31.6, 45.8, 63.9, 85.5, 110, 138, 169, 202, 246], a: 'K^+', b: 'NO3^-', ca: '#9333c9' }, KCl: { n: '氯化鉀 KCl', c: '#7c3aed', s: [28, 31.2, 34.2, 37.2, 40.1, 42.6, 45.8, 48.3, 51.3, 54, 56.3], a: 'K^+', b: 'Cl^-', ca: '#9333c9' },
    NH4Cl: { n: '氯化銨 NH₄Cl', c: '#ca8a04', s: [29.4, 33.2, 37.2, 41.4, 45.8, 50.4, 55.3, 60.2, 65.6, 71.2, 77.3], a: 'NH4^+', b: 'Cl^-', ca: '#2f62d9' }, NaCl: { n: '氯化鈉 NaCl', c: '#2563eb', s: [35.7, 35.8, 36, 36.3, 36.6, 37, 37.3, 37.8, 38.4, 39, 39.8], a: 'Na^+', b: 'Cl^-', ca: '#7c4ddb' }
  };
  const sol = (k, T) => { const t = Math.max(0, Math.min(99.999, T)) / 10, i = Math.floor(t); return X[k].s[i] + (X[k].s[i + 1] - X[k].s[i]) * (t - i); };
  const RATE = .55, UNIT = 5;

  K.define('solubility', {
    title: '溶解度：溶解與結晶的動態平衡', speed: 1, height: 550, phoneHeight: 1000,
    copy: '飽和溶液看起來靜止，其實粒子一直在<b>溶解</b>和<b>結晶</b>，只是兩邊一樣快。改變溫度會改變能溶解的量：降溫時多出來的溶質就會結晶出來。',
    legend: [[C.a, '離開晶體（溶解）'], [C.W, '回到晶體（結晶）'], [C.v, '目前的溶液']],
    controls: [
      { id: 'sub', label: '溶質', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'm', label: '加入的溶質', min: 5, max: 200, step: 5, value: 60, fmt: v => `${v} g（100 g 水）`, live: true },
      { id: 'T', label: '溫度', min: 0, max: 100, step: 1, value: 25, fmt: v => `${v} °C`, live: true }
    ],
    presets: [['加太多：飽和', { sub: 'KNO3', m: 80, T: 25 }], ['升溫後全部溶解', { sub: 'KNO3', m: 80, T: 60 }], ['再降溫：結晶', { sub: 'KNO3', m: 80, T: 10, hotStart: true }], ['未飽和', { sub: 'KNO3', m: 20, T: 25 }], ['食鹽幾乎不受溫度影響', { sub: 'NaCl', m: 60, T: 90 }]],
    checks: [['hotStart', '從熱的飽和溶液開始', false]],
    note: `<p><strong>講法：</strong>按「加太多」，等數值穩定後問學生：「溶解停了嗎？」請他們看畫面，藍色和紅色的箭頭都還在，粒子仍然進進出出，只是一樣多，這叫<b>動態平衡</b>。</p>
<p><strong>再結晶純化：</strong>接著把溫度慢慢拉高到全部溶解，再降回來，晶體重新長出來。硝酸鉀的溶解度隨溫度變化很大，食鹽幾乎不變，所以混在一起時可以用降溫的方法把硝酸鉀分離出來。</p>
<p><strong>曲線怎麼看：</strong>綠點在曲線下方是未飽和，在曲線上是飽和；若落在曲線上方，多出來的會析出。</p>
<p><strong>例外：</strong>並非所有固體都是越熱越好溶，例如氫氧化鈣的溶解度隨溫度上升而下降；氣體也是越熱越難溶。</p>
<p><strong>簡化：</strong>沒有畫水分子；粒子數量和加入的克數成正比，只是示意。降溫時若沒有晶種，真實溶液可能暫時過飽和而不結晶。</p>`,
    start(P) { const s = sol(P.sub, P.T), hot = P.hotStart ? Math.min(P.m, sol(P.sub, 75)) : 0; return { d: hot, W: H.world(), ev: [], seen: null }; },
    step(S, P, dt, now) {
      const s = sol(P.sub, P.T); if (S.d > P.m) S.d = P.m; const solid = P.m - S.d, area = solid > .01 ? Math.min(1, .35 + solid / 60) : 0;
      S.out = RATE * s * area; S.in = S.d > s ? RATE * (S.d + (S.d - s) * .4) * Math.max(.35, area) : RATE * S.d * area; S.d = Math.max(0, Math.min(P.m, S.d + (S.out - S.in) * dt)); if (Math.abs(S.d - s) < .02 && P.m > s) S.d = s;
      sync(S, P); const W = S.W, sm = W.solid;
      H.step(W, dt, { T: 70 + P.T * 1.4, g: 3, k: 600 });
      // 平衡時仍然交換：依速率挑一顆溶出、一顆結晶
      S.k = (S.k || 0) + dt * Math.min(S.out, S.in) / 34; if (S.k > 1) { S.k = 0; const f = W.p.filter(p => !p.home), c = W.p.filter(p => p.home); if (f.length && c.length) { const top = c.reduce((a, b) => b.home[2] > a.home[2] ? b : a), same = f.filter(p => p.pos === top.pos), h = top.home; if (same.length) { const near = same.reduce((a, b) => b.y > a.y ? b : a); free(top, W); hold(near, h); } } }
    },
    badges(S, P) {
      const s = sol(P.sub, P.T), full = P.m >= s - .3, left = P.m - S.d, moving = Math.abs(S.d - Math.min(P.m, s)) > .4;
      return [[moving ? (S.d < Math.min(P.m, s) ? '正在溶解' : '正在結晶') : left > .3 ? '飽和，動態平衡' : full ? '剛好飽和' : '未飽和', left > .3 ? '仍有晶體在杯底' : '晶體全部溶解'], [`已溶解 ${num(S.d, 1)} g`, `未溶解 ${num(Math.max(0, left), 1)} g`], [`溶解度 ${num(s, 1)} g`, `${P.T} °C 時每 100 g 水的上限`], [`重量百分濃度 ${num(S.d / (100 + S.d) * 100, 1)}%`, `${num(S.d, 1)} ÷（100 + ${num(S.d, 1)}）`]];
    },
    draw(g, S, P) {
      const { ctx } = g, [A, B, D] = H.areas(g, 390, 320, .54, .64), W = S.W, x = X[P.sub]; sync(S, P);
      K.panel(ctx, A, '燒杯裡的粒子', C.soft); K.stage(ctx, A); const f = H.fit(W, A); ctx.save(); ctx.fillStyle = '#e3f1fa'; ctx.fillRect(f.ox, f.oy + 14, W.w * f.s, W.h * f.s - 14); ctx.restore(); K.line(ctx, [[f.ox, f.oy], [f.ox, f.oy + W.h * f.s], [f.ox + W.w * f.s, f.oy + W.h * f.s], [f.ox + W.w * f.s, f.oy]], '#64748b', 2.5);
      for (const p of W.p) { const X0 = f.X(p.x), Y0 = f.Y(p.y), k = p.pos ? x.a : x.b; if (k === 'NO3^-') H.mol(ctx, k, X0, Y0, p.home ? 0 : p.a, p.r * f.s * .56); else if (k === 'NH4^+') H.mol(ctx, k, X0, Y0, p.home ? 0 : p.a, p.r * f.s * .7); else H.ion(ctx, X0, Y0, p.r * f.s, p.r * f.s > 11 ? k : '', p.pos ? x.ca : H.COLOR.Cl); }
      const mx = Math.max(S.out || 0, S.in || 0, 1), L = v => 14 + 46 * (v || 0) / mx, bx = f.ox + W.w * f.s - 46, by = f.oy + 96; if (P.m - S.d > .3) { g.api.drawArrow(ctx, bx - 20, by, bx - 20, by - L(S.out), C.a, 1.3); g.api.drawArrow(ctx, bx + 16, by - 60, bx + 16, by - 60 + L(S.in), C.W, 1.3); K.text(ctx, '溶解', bx - 20, by + 14, C.a, { size: 12, bold: true, align: 'center', halo: true }); K.text(ctx, '結晶', bx + 16, by + 14, C.W, { size: 12, bold: true, align: 'center', halo: true }); }
      const p = K.plot(ctx, B, { title: '溶解度曲線（g／100 g 水）', x: [0, 100], y: [0, P.sub === 'KNO3' || P.m > 100 ? 220 : 110], xt: '溫度（°C）', left: 44 }); let key = [];
      for (const [k, v] of Object.entries(X)) { p.pts(v.s.map((q, i) => [i * 10, q]), v.c, k === P.sub ? 3 : 1.3); key.push([v.c, v.n.split(' ')[0]]); } K.keys(ctx, p.L + 8, p.T + 6, key.slice(0, 2)); K.keys(ctx, p.L + 8, p.T + 24, key.slice(2));
      const s = sol(P.sub, P.T); K.line(ctx, [[p.X(P.T), p.B], [p.X(P.T), p.Y(Math.min(Math.max(P.m, s), 220))]], C.axis, 1.3, [4, 4]); p.dot(P.T, S.d, C.v, 7); if (P.m > s + .5) { ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.X(P.T), p.Y(Math.min(P.m, 220)), 5, 0, K.TAU); ctx.stroke(); ctx.restore(); }
      K.bars(ctx, D, `加入 ${P.m} g 的去向`, [['已溶解', S.d, C.v], ['杯底晶體', Math.max(0, P.m - S.d), '#64748b'], ['溶解度上限', s, x.c]], Math.max(P.m, s), ' g', 1);
    }
  });
  // 讓畫面上的粒子數跟著計算出的溶解量走：粒子不是在晶格（home）就是在溶液裡
  function sync(S, P) {
    const W = S.W, n = Math.max(2, Math.round(P.m / UNIT * (W.k < 1 ? .8 : 1.5) / 2) * 2), r = 2.75, cols = W.k < 1 ? 9 : 14; while (W.p.length > n) W.p.splice(W.p.findIndex(p => !p.home) >= 0 && W.p.filter(p => !p.home).length > W.p.length / 2 ? W.p.findIndex(p => !p.home) : W.p.length - 1, 1);
    while (W.p.length < n) { const i = W.p.length, first = S.seen === null; H.add(W, { pos: i % 2, r, m: 1.6, ...(first ? {} : { x: W.w / 2, y: 6 }) }); } S.seen = 1;
    const want = Math.round(n * (1 - S.d / P.m)), slots = i => { const row = Math.floor(i / cols), c = i % cols; return [W.w / 2 + (c % 2 ? 1 : -1) * Math.ceil(c / 2) * r * 2.04 , W.h - r - row * r * 2.02, i]; };
    const held = W.p.filter(p => p.home), loose = W.p.filter(p => !p.home); if (held.length > want) held.sort((a, b) => b.home[2] - a.home[2]).slice(0, held.length - want).forEach(p => free(p, W));
    if (held.length < want) { const used = new Set(held.map(p => p.home[2])); loose.sort((a, b) => b.y - a.y); for (let i = 0, k = want - held.length; k > 0 && loose.length; i++) { if (used.has(i)) continue; const c = i % cols, pos = (Math.ceil(c / 2) + Math.floor(i / cols)) % 2, j = Math.max(0, loose.findIndex(p => p.pos === pos)); hold(loose.splice(j, 1)[0], slots(i)); k--; } }
    for (const p of W.p) if (p.home) { p.x += (p.home[0] - p.x) * .16; p.y += (p.home[1] - p.y) * .16; }
  }
  function hold(p, h) { p.home = h; p.fix = true; } function free(p) { p.home = null; p.fix = false; p.vy = -22; p.vx = (Math.random() - .5) * 24; }
})();
