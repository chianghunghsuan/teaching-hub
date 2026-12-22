// 沉澱反應：兩種可溶鹽混合，互相交換離子；若其中一對離子的吸引力大到水拉不開，就聚集沉到杯底。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K;
  // 每種：兩瓶溶液的正負離子與比例、沉澱、顏色、淨離子方程式；A／B 每「份」放出的離子數
  const X = {
    AgCl: { n: '硝酸銀＋氯化鈉', A: ['AgNO3', 'Ag^+', 1, 'NO3^-', 1], B: ['NaCl', 'Na^+', 1, 'Cl^-', 1], p: ['Ag^+', 1, 'Cl^-', 1], f: 'AgCl', nm: '氯化銀', col: '#f1f5f9', cn: '白色', net: 'Ag^+ + Cl^- → AgCl(s)', use: '檢驗氯離子的方法。氯化銀照光會慢慢變灰，底片就是利用這類性質。' },
    BaSO4: { n: '氯化鋇＋硫酸鈉', A: ['BaCl2', 'Ba^2+', 1, 'Cl^-', 2], B: ['Na2SO4', 'Na^+', 2, 'SO4^2-', 1], p: ['Ba^2+', 1, 'SO4^2-', 1], f: 'BaSO4', nm: '硫酸鋇', col: '#f8fafc', cn: '白色', net: 'Ba^2+ + SO4^2- → BaSO4(s)', use: '硫酸鋇幾乎不溶於水也不溶於酸，所以能當腸胃 X 光攝影的「鋇劑」。' },
    PbI2: { n: '硝酸鉛＋碘化鉀', A: ['Pb(NO3)2', 'Pb^2+', 1, 'NO3^-', 2], B: ['KI', 'K^+', 1, 'I^-', 1], p: ['Pb^2+', 1, 'I^-', 2], f: 'PbI2', nm: '碘化鉛', col: '#facc15', cn: '鮮黃色', net: 'Pb^2+ + 2I^- → PbI2(s)', use: '有名的「黃金雨」實驗。鉛鹽有毒，廢液必須回收。' },
    CaCO3: { n: '氯化鈣＋碳酸鈉', A: ['CaCl2', 'Ca^2+', 1, 'Cl^-', 2], B: ['Na2CO3', 'Na^+', 2, 'CO3^2-', 1], p: ['Ca^2+', 1, 'CO3^2-', 1], f: 'CaCO3', nm: '碳酸鈣', col: '#f1f5f9', cn: '白色', net: 'Ca^2+ + CO3^2- → CaCO3(s)', use: '熱水瓶的水垢、鐘乳石和貝殼的主要成分都是碳酸鈣。' },
    CuOH: { n: '硫酸銅＋氫氧化鈉', A: ['CuSO4', 'Cu^2+', 1, 'SO4^2-', 1], B: ['NaOH', 'Na^+', 1, 'OH^-', 1], p: ['Cu^2+', 1, 'OH^-', 2], f: 'Cu(OH)2', nm: '氫氧化銅', col: '#38a3d8', cn: '藍色', net: 'Cu^2+ + 2OH^- → Cu(OH)2(s)', use: '許多金屬離子遇到鹼會產生氫氧化物沉澱，廢水處理常用這個方法除去重金屬。' },
    none: { n: '氯化鈉＋硝酸鉀（無沉澱）', A: ['NaCl', 'Na^+', 1, 'Cl^-', 1], B: ['KNO3', 'K^+', 1, 'NO3^-', 1], p: null, f: '', net: '沒有反應發生', use: '四種離子互相搭配都是可溶的鹽，所以只是混合在一起，沒有化學反應。' }
  };
  const R = { 'Ag^+': 2.7, 'NO3^-': 3.1, 'Na^+': 2.3, 'Cl^-': 3.2, 'Ba^2+': 2.9, 'SO4^2-': 3.6, 'Pb^2+': 2.8, 'I^-': 3.7, 'K^+': 2.7, 'Ca^2+': 2.5, 'CO3^2-': 3.1, 'Cu^2+': 2.4, 'OH^-': 2.5 };
  const COL = { 'Ag^+': '#8d99a8', 'Na^+': '#7c4ddb', 'Cl^-': '#1f9d55', 'Ba^2+': '#0b7a57', 'Pb^2+': '#55606f', 'I^-': '#7e22ce', 'K^+': '#a03bd0', 'Ca^2+': '#0d8f83', 'Cu^2+': '#1d6fd1' }, q = k => { const m = k.match(/\^(\d?)([+-])/); return (m[1] ? +m[1] : 1) * (m[2] === '+' ? 1 : -1); };
  const U = k => k.replace(/\^(\d?)([+-])/, (_, d, s) => ({ '': '', 2: '²' }[d]) + (s === '+' ? '⁺' : '⁻')).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);

  K.define('precipitate', {
    title: '沉澱反應：離子交換夥伴', speed: 1, height: 560, phoneHeight: 1010,
    copy: '兩杯透明的鹽水混合，為什麼會變混濁？溶液裡的鹽早就拆成離子了，混合後若有一對離子<b>吸引力特別強，水分子拉不開它們</b>，就會抱在一起長成固體沉下去。其他離子只是旁觀。',
    legend: [[C.W, '會結合的正離子'], [C.a, '會結合的負離子'], [C.muted, '旁觀離子']],
    controls: [
      { id: 'rx', label: '混合哪兩種溶液', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'a', label: '左邊溶液的份數', min: 1, max: 10, step: 1, value: 6, fmt: (v, P) => `${v} 份 ${U(X[P.rx].A[0])}` },
      { id: 'b', label: '右邊溶液的份數', min: 1, max: 10, step: 1, value: 6, fmt: (v, P) => `${v} 份 ${U(X[P.rx].B[0])}` }
    ],
    presets: [['氯化銀：白色', { rx: 'AgCl', a: 7, b: 7 }], ['碘化鉛：黃金雨', { rx: 'PbI2', a: 5, b: 10 }], ['氫氧化銅：藍色', { rx: 'CuOH', a: 4, b: 8 }], ['碳酸鈣：水垢', { rx: 'CaCO3', a: 5, b: 5 }], ['其中一種過量', { rx: 'AgCl', a: 9, b: 4 }], ['沒有沉澱', { rx: 'none', a: 7, b: 7 }]],
    checks: [['dim', '把旁觀離子變淡', true]],
    note: `<p><strong>講法：</strong>前兩秒兩種溶液還隔開，請學生寫出兩邊各有哪些離子。隔板拿掉後，找出是哪一對抱在一起，剩下的就是旁觀離子。把旁觀離子從方程式兩邊刪掉，得到的就是<b>淨離子方程式</b>。</p>
<p><strong>同一個道理：</strong>不管用硝酸銀配氯化鈉、氯化鉀或鹽酸，只要有 Ag<sup>+</sup> 和 Cl<sup>−</sup>，淨離子方程式都一樣。</p>
<p><strong>過量：</strong>按「其中一種過量」，沉澱的量由較少的那一方決定，多出來的離子留在溶液裡。</p>
<p><strong>常用的溶解規則：</strong>鈉、鉀、銨的鹽和硝酸鹽都可溶；氯化物多半可溶，但氯化銀、氯化鉛例外；硫酸鹽多半可溶，但硫酸鋇、硫酸鉛例外；碳酸鹽和氫氧化物多半難溶。</p>
<p><strong>簡化：</strong>沒有畫出水分子。難溶不等於完全不溶，溶液裡仍有極少量的離子。</p>`,
    start(P) {
      const W = H.world(), x = X[P.rx], k = 1, na = Math.max(1, Math.round(P.a * k)), nb = Math.max(1, Math.round(P.b * k)); [[x.A, na, [0, 0, W.w / 2 - 1, W.h]], [x.B, nb, [W.w / 2 + 1, 0, W.w, W.h]]].forEach(([s, n, box]) => { for (let i = 0; i < n; i++) for (const [ion, c] of [[s[1], s[2]], [s[3], s[4]]]) for (let j = 0; j < c; j++) H.add(W, { kind: ion, q: q(ion), r: R[ion], m: 1.6, ...H.scatter(W, R[ion], box, 60) }); });
      const y = x.p ? Math.min(Math.floor(W.p.filter(p => p.kind === x.p[0]).length / x.p[1]), Math.floor(W.p.filter(p => p.kind === x.p[2]).length / x.p[3])) : 0; return { W, x, max: y, made: 0, next: 3.1, grid: [], n0: W.p.map(p => p.kind) };
    },
    step(S, P, dt, now) {
      const W = S.W, x = S.x, open = now > 2.2, mid = W.w / 2; S.open = open;
      H.step(W, dt, { T: 230, g: 1.7, k: 600, range: 5, box: open ? p => !p.home && S.top && Math.abs(p.x - mid) < S.half + 4 ? [0, 0, W.w, W.h - S.top] : null : p => p.home0 ??= p.x < mid ? [0, 0, mid - 1, W.h] : [mid + 1, 0, W.w, W.h], pair: (a, b, dx, dy, d) => { if (a.q * b.q > 0 && !a.home && !b.home) { const f = 50 / d; a.fx -= f * dx / d; a.fy -= f * dy / d; b.fx += f * dx / d; b.fy += f * dy / d; } } });
      if (open) for (const p of W.p) p.home0 = null;
      if (open && x.p && S.made < S.max && now > S.next) { // 依比例挑出最近的一組離子，放到杯底的晶格
        S.next = now + .75; const M = W.p.filter(p => p.kind === x.p[0] && !p.home), N = W.p.filter(p => p.kind === x.p[2] && !p.home); let best = null; for (const m of M) { const l = [...N].sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y)).slice(0, x.p[3]), d = l.reduce((s, p) => s + Math.hypot(p.x - m.x, p.y - m.y), 0); if (l.length === x.p[3] && (!best || d < best.d)) best = { d, g: [m, ...l] }; }
        const size = x.p[3] + 1, a = (R[x.p[0]] + R[x.p[2]]) * .98, per = Math.max(2, Math.floor(W.w * .62 / (a * size))), row = Math.floor(S.made / per), c = S.made % per, X0 = mid + ((c % 2 ? 1 : -1) * Math.ceil(c / 2)) * a * size; best.g.forEach((p, i) => { const s = size === 2 ? (row % 2 ? 1 - i : i) - .5 : [0, -1, 1][i]; p.home = [X0 + s * a + (size === 3 && row % 2 ? a : 0), W.h - R[x.p[2]] - row * a * .97]; p.fix = true; p.t0 = now; p.from = [p.x, p.y]; }); S.made++; S.top = (row + 1) * a * .97 + 1; S.half = Math.max(S.half || 0, (Math.ceil(c / 2) + .5) * a * size);
      }
      for (const p of W.p) if (p.home) { const t = H.ease((now - p.t0) / 1.5); p.x = p.from[0] + (p.home[0] - p.from[0]) * Math.min(1, t * 1.6); p.y = p.from[1] + (p.home[1] - p.from[1]) * t; p.a *= .94; }
    },
    badges(S, P) {
      const x = S.x, fin = S.made >= S.max; if (!x.p) return [['沒有沉澱', '四種離子都留在溶液中'], ['沒有化學反應', '只是混合'], ['旁觀離子：全部', 'Na⁺、Cl⁻、K⁺、NO₃⁻'], ['溶液仍然透明', '仍然能導電']];
      const left = k => S.W.p.filter(p => p.kind === k && !p.home).length, sp = [x.A[1], x.A[3], x.B[1], x.B[3]].filter(k => k !== x.p[0] && k !== x.p[2]), l0 = left(x.p[0]), l1 = left(x.p[2]);
      return [[`${x.nm} ${H.html(x.f)}`, `${x.cn}沉澱`], [`已沉澱 ${S.made}／${S.max} 份`, S.open ? fin ? '反應完成' : '正在沉澱' : '兩種溶液尚未混合'], [`旁觀離子 ${sp.map(H.html).join('、')}`, '前後沒有變化'], [fin ? l0 ? `${H.html(x.p[0])} 過量，剩 ${l0} 個` : l1 ? `${H.html(x.p[2])} 過量，剩 ${l1} 個` : '兩種離子剛好用完' : '等待反應完成', '沉澱量由較少的一方決定']];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 400, 300, .58, .56), x = S.x, W = S.W; K.panel(ctx, A, S.open ? '混合後的離子' : '混合前：中間有隔板', C.soft); K.stage(ctx, A); const f = H.fit(W, A), ox = f.ox, oy = f.oy, w = W.w * f.s, h = W.h * f.s;
      ctx.save(); ctx.fillStyle = '#eaf4fb'; ctx.fillRect(ox, oy, w, h); if (x.p && S.made) { ctx.globalAlpha = .55 * Math.min(1, S.made / 6); const gr = ctx.createLinearGradient(0, oy + h * .4, 0, oy + h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, x.col === '#f1f5f9' || x.col === '#f8fafc' ? '#ffffff' : x.col); ctx.fillStyle = gr; ctx.fillRect(ox, oy, w, h); } ctx.restore();
      if (!S.open) { K.line(ctx, [[ox + w / 2, oy], [ox + w / 2, oy + h]], '#475569', 5); H.fml(ctx, `${x.A[0]}(aq)`, ox + w * .25, oy + 16, C.ink, { align: 'center', size: 15, halo: true }); H.fml(ctx, `${x.B[0]}(aq)`, ox + w * .75, oy + 16, C.ink, { align: 'center', size: 15, halo: true }); }
      for (const p of W.p) { const on = !x.p || p.kind === x.p[0] || p.kind === x.p[2], al = on || !P.dim ? 1 : .38, X0 = f.X(p.x), Y0 = f.Y(p.y), r = p.r * f.s; if (COL[p.kind]) H.ion(ctx, X0, Y0, r, r > 10 ? p.kind : '', COL[p.kind], al); else { H.mol(ctx, p.kind, X0, Y0, p.a, f.A * (p.kind === 'OH^-' ? 1 : .9), { alpha: al }); if (r > 12) { ctx.save(); ctx.globalAlpha = al; H.fml(ctx, p.kind, X0, Y0, '#fff', { size: 12, align: 'center', halo: '#1f2933', free: true }); ctx.restore(); } } }
      if (S.open) g.api.drawSceneLabel(ctx, A.x + 10, oy + 4, !x.p ? '離子只是混在一起，沒有結合' : S.made >= S.max ? `${x.cn}的${x.nm}沉在杯底` : '離子互相結合');
      K.panel(ctx, B, '離子方程式'); const cx = B.x + B.w / 2, z = Math.min(17, B.w / 24), gap = (B.h - 60) / 3; const y = i => B.y + 46 + gap * i; K.text(ctx, '混合前溶液中的離子', cx, y(0), C.muted, { size: 13, align: 'center' });
      const all = [x.A[1], x.A[3], x.B[1], x.B[3]]; all.forEach((k, i) => { const X0 = B.x + B.w * (i + .5) / 4, on = x.p && (k === x.p[0] || k === x.p[2]); H.fml(ctx, k, X0, y(0) + gap * .5, on ? q(k) > 0 ? C.W : C.a : '#94a3b8', { size: 18, align: 'center' }); if (!on && x.p) { ctx.save(); ctx.globalAlpha = .8; K.line(ctx, [[X0 - 22, y(0) + gap * .5 + 9], [X0 + 22, y(0) + gap * .5 - 9]], '#94a3b8', 1.6); ctx.restore(); } });
      K.text(ctx, x.p ? '刪掉旁觀離子，剩下淨離子方程式' : '互相搭配都可溶', cx, y(1) + gap * .35, C.muted, { size: 13, align: 'center' }); H.fml(ctx, x.net, cx, y(2) + gap * .02, C.ink, { size: z, align: 'center' });
      K.panel(ctx, D, x.p ? `${x.nm}與生活` : '為什麼沒有反應'); H.para(ctx, x.use, D.x + 14, D.y + 44, D.w - 28, { size: 15 });
      if (x.p) { const n = Math.max(1, S.max), bx = D.x + 14, bw = D.w - 28, by = D.y + D.h - 34; K.text(ctx, '沉澱進度', bx, by - 12, C.muted, { size: 12 }); ctx.fillStyle = '#eef2f6'; ctx.fillRect(bx, by, bw, 14); ctx.fillStyle = x.col; ctx.strokeStyle = '#94a3b8'; ctx.fillRect(bx, by, bw * S.made / n, 14); ctx.strokeRect(bx, by, bw * S.made / n, 14); }
    }
  });
})();
