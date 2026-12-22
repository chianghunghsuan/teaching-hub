// 化合、分解與燃燒：原子不會增加也不會消失，只是換夥伴。
// 能量用平均鍵能估算（kJ/mol）：拆鍵吸熱、成鍵放熱。粒子數量嚴格依照係數比消耗。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K;
  // re／pr：[分子, 係數]；bre／bfo：[鍵, 數目, 鍵能]
  const X = {
    water: { n: '氫＋氧 → 水（化合）', re: [['H2', 2], ['O2', 1]], pr: [['H2O', 2]], bre: [['H–H', 2, 436], ['O=O', 1, 498]], bfo: [['O–H', 4, 463]], dH: -484, note: '氫氣燃燒只生成水。實驗值為 −484 kJ（生成水蒸氣）。' },
    hcl: { n: '氫＋氯 → 氯化氫（化合）', re: [['H2', 1], ['Cl2', 1]], pr: [['HCl', 2]], bre: [['H–H', 1, 436], ['Cl–Cl', 1, 243]], bfo: [['H–Cl', 2, 431]], dH: -185, note: '照光就會劇烈反應，溶在水裡就是鹽酸。實驗值為 −185 kJ。' },
    nh3: { n: '氮＋氫 → 氨（化合）', re: [['N2', 1], ['H2', 3]], pr: [['NH3', 2]], bre: [['N≡N', 1, 945], ['H–H', 3, 436]], bfo: [['N–H', 6, 391]], dH: -92, note: '哈柏法製氨。N≡N 很強，需要高溫、高壓與催化劑，而且實際上不會完全反應。' },
    ch4: { n: '甲烷燃燒', re: [['CH4', 1], ['O2', 2]], pr: [['CO2', 1], ['H2O', 2]], bre: [['C–H', 4, 413], ['O=O', 2, 498]], bfo: [['C=O', 2, 799], ['O–H', 4, 463]], dH: -802, note: '天然氣的主要反應。氧氣不足時會產生有毒的一氧化碳，這裡沒有畫出來。' },
    h2o2: { n: '雙氧水 → 水＋氧（分解）', re: [['H2O2', 2]], pr: [['H2O', 2], ['O2', 1]], bre: [['O–O', 2, 146]], bfo: [['O=O', 1, 498]], dH: -211, note: '一種物質變成兩種以上，叫做分解。O–O 鍵很弱，加入二氧化錳就會快速分解。' }
  };
  const ZOOM = 1.32, RAD = { H2: 2.6, O2: 3.5, N2: 3.3, Cl2: 5.1, HCl: 4.2, H2O: 3.4, NH3: 3.7, CH4: 4, CO2: 4.5, H2O2: 4.2 }, sum = l => l.reduce((s, [, n, e]) => s + n * e, 0);
  const el = m => H.MOL[m].map(q => q[0]), count = list => { const o = {}; for (const [m, n] of list) for (const e of el(m)) o[e] = (o[e] || 0) + n; return o; };
  const side = l => l.map(([m, n]) => `${n > 1 ? n : ''}${m}`).join(' + ');
  const put = (W, m, c) => H.add(W, { kind: m, r: RAD[m], m: 1 + RAD[m] / 4, ...(c || H.scatter(W, RAD[m])) });

  K.define('synthesis', {
    title: '化合與分解：原子重新排列', speed: 1, height: 560, phoneHeight: 1030,
    copy: '化學反應時，<b>舊的鍵斷開，新的鍵形成</b>，原子的種類與數目完全不變，所以總質量也不變。反應物的比例不對時，總有一種先用完，叫做<b>限量試劑</b>，另一種會剩下。',
    legend: [['#94a3b8', '氫 H'], ['#dc2f2f', '氧 O'], ['#2f62d9', '氮 N'], ['#3f4a5a', '碳 C'], ['#1f9d55', '氯 Cl']],
    controls: [
      { id: 'rx', label: '反應', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'a', label: '第一種反應物', min: 0, max: 12, step: 1, value: 8, fmt: (v, P) => `${v} 個 ${X[P.rx].re[0][0].replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d])}` },
      { id: 'b', label: '第二種反應物', min: 0, max: 12, step: 1, value: 4, fmt: (v, P) => `${v} 個 ${(X[P.rx].re[1]?.[0] || '').replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d])}`, show: P => X[P.rx].re.length > 1 }
    ],
    presets: [['氫與氧剛好', { rx: 'water', a: 8, b: 4 }], ['氧不夠：氫剩下', { rx: 'water', a: 8, b: 2 }], ['製造氨 1：3', { rx: 'nh3', a: 3, b: 9 }], ['甲烷燃燒', { rx: 'ch4', a: 4, b: 8 }], ['雙氧水分解', { rx: 'h2o2', a: 8, b: 0 }], ['氫與氯', { rx: 'hcl', a: 5, b: 5 }]],
    checks: [['slow', '反應時用慢動作', true]],
    note: `<p><strong>講法：</strong>按「氫與氧剛好」，請學生盯著一次反應：兩個 H<sub>2</sub> 和一個 O<sub>2</sub> 靠近，先全部拆成原子，再組成兩個 H<sub>2</sub>O。右上的原子計數從頭到尾都沒有變，這就是質量守恆，也是方程式要平衡的原因。</p>
<p><strong>限量試劑：</strong>按「氧不夠」，先讓學生預測會剩下什麼、剩幾個，再播放驗證。</p>
<p><strong>能量：</strong>拆鍵一定要吸收能量，成鍵一定放出能量。放出的比吸收的多，整個反應就放熱。所以「斷鍵放出能量」是錯誤的說法。</p>
<p><strong>化合與分解：</strong>兩種以上變成一種是化合；一種變成兩種以上是分解。</p>
<p><strong>簡化：</strong>真實反應會經過好幾個步驟與中間產物，不會真的先全部拆成單獨的原子；這裡依「拆鍵再成鍵」計算能量是為了方便。</p>`,
    start(P) { const W = H.world(), x = X[P.rx], n = [P.a, P.b]; x.re.forEach(([m], i) => { for (let k = 0; k < n[i]; k++) put(W, m); }); return { W, x, ev: null, wait: 1.2, n0: n.slice(0, x.re.length), done: 0 }; },
    step(S, P, dt) {
      const W = S.W, x = S.x; H.step(W, dt, { T: 190, g: 1.6, k: 600 });
      if (S.ev) { S.ev.t += dt / (P.slow ? 2.8 : 1.1); if (S.ev.t >= 1) { S.ev.out.forEach(q => put(W, q.m, { x: q.x, y: q.y, a: q.a, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30 })); W.p = W.p.filter(p => p !== S.ev.g); S.ev = null; S.done++; S.wait = P.slow ? .5 : .2; } return; }
      if ((S.wait -= dt) > 0) return; const need = x.re.map(([m, n]) => [W.p.filter(p => p.kind === m), n]); if (need.some(([l, n]) => l.length < n)) return;
      const cx = W.w / 2, cy = W.h / 2, R = 13; let best = null; for (const s of need[0][0]) { const g = need.flatMap(([l, n]) => [...l].sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)).slice(0, n)), d = g.reduce((q, p) => q + Math.hypot(p.x - s.x, p.y - s.y), 0); if (!best || d < best.d) best = { d, g }; }
      const g = best.g, ox = Math.max(R + 1, Math.min(W.w - R - 1, g.reduce((s, p) => s + p.x, 0) / g.length)), oy = Math.max(R + 1, Math.min(W.h - R - 1, g.reduce((s, p) => s + p.y, 0) / g.length)), scale = 1.9 * ZOOM;
      const from = g.flatMap(p => H.MOL[p.kind].map(([e, u, v]) => ({ e, x: p.x + (u * Math.cos(p.a) - v * Math.sin(p.a)) * scale, y: p.y + (u * Math.sin(p.a) + v * Math.cos(p.a)) * scale })));
      const prods = x.pr.flatMap(([m, n]) => Array(n).fill(m)), out = prods.map((m, i) => { const a = prods.length === 1 ? 0 : i / prods.length * K.TAU + .4, q = prods.length === 1 ? 0 : 6.6; return { m, x: ox + q * Math.cos(a), y: oy + q * Math.sin(a), a: Math.random() * K.TAU }; }), to = out.flatMap(q => H.MOL[q.m].map(([e, u, v]) => ({ e, x: q.x + (u * Math.cos(q.a) - v * Math.sin(q.a)) * scale, y: q.y + (u * Math.sin(q.a) + v * Math.cos(q.a)) * scale })));
      const atoms = from.map((f, i) => { const j = to.findIndex(t => t.e === f.e && !t.u); to[j].u = 1; const a = i / from.length * K.TAU; return { e: f.e, f, t: to[j], m: { x: ox + 9.5 * Math.cos(a), y: oy + 9.5 * Math.sin(a) } }; });
      W.p = W.p.filter(p => !g.includes(p)); const ghost = H.add(W, { kind: 'zone', x: ox, y: oy, r: R, fix: true }); S.ev = { t: 0, atoms, out, ox, oy, R, g: ghost };
    },
    badges(S, P) {
      const x = S.x, W = S.W, left = x.re.map(([m]) => W.p.filter(p => p.kind === m).length), max = Math.min(...x.re.map(([, n], i) => Math.floor(S.n0[i] / n))), lim = x.re.length > 1 ? S.n0[0] / x.re[0][1] - S.n0[1] / x.re[1][1] : 0, fin = !S.ev && left.some((l, i) => l < x.re[i][1]), dH = sum(x.bre) - sum(x.bfo);
      return [[fin ? '反應結束' : `已反應 ${S.done}／${max} 次`, `每次消耗 ${x.re.map(([m, n]) => `${n} 個 ${H.html(m)}`).join('、')}`], [x.re.length < 2 ? '只有一種反應物' : Math.abs(lim) < 1e-9 ? '比例剛好' : `${H.html(x.re[lim > 0 ? 1 : 0][0])} 是限量試劑`, x.re.length < 2 ? '分解反應' : Math.abs(lim) < 1e-9 ? '兩種同時用完' : `${H.html(x.re[lim > 0 ? 0 : 1][0])} 會剩下`], [`產物 ${x.pr.map(([m]) => `${W.p.filter(p => p.kind === m).length} 個 ${H.html(m)}`).join('、')}`, `還剩 ${x.re.map(([m], i) => `${left[i]} 個 ${H.html(m)}`).join('、')}`], [`ΔH ≈ ${num(dH, 0)} kJ`, `依方程式的係數計算，${dH < 0 ? '放熱' : '吸熱'}反應`]];
    },
    draw(g, S, P) {
      const { ctx } = g, [A, B, D] = H.areas(g, 400, 230, .58, .4), x = S.x, W = S.W; K.panel(ctx, A, '', C.soft); H.fml(ctx, `${side(x.re)}  →  ${side(x.pr)}`, A.x + 12, A.y + 17, C.ink, { size: 16 }); K.stage(ctx, A); const f = H.fit(W, A);
      for (const p of W.p) if (p.kind !== 'zone') H.mol(ctx, p.kind, f.X(p.x), f.Y(p.y), p.a, f.A * ZOOM);
      if (S.ev) {
        const e = S.ev, t = e.t, a = H.ease(t / .42), b = H.ease((t - .55) / .4), glow = Math.sin(Math.min(1, t) * Math.PI); ctx.save(); const q = ctx.createRadialGradient(f.X(e.ox), f.Y(e.oy), 2, f.X(e.ox), f.Y(e.oy), (e.R + 2) * f.s); q.addColorStop(0, `rgba(251,191,36,${.42 * glow})`); q.addColorStop(1, 'rgba(251,191,36,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(f.X(e.ox), f.Y(e.oy), (e.R + 2) * f.s, 0, K.TAU); ctx.fill(); ctx.restore();
        const P0 = e.atoms.map(u => [u.f.x + (u.m.x - u.f.x) * a + (u.t.x - u.m.x) * b, u.f.y + (u.m.y - u.f.y) * a + (u.t.y - u.m.y) * b, u.e]); for (const [X0, Y0, el0] of P0) H.ball(ctx, f.X(X0), f.Y(Y0), H.BALL[el0] * f.A * ZOOM, H.COLOR[el0]);
        K.text(ctx, t < .45 ? '舊的鍵斷開' : t < .6 ? '原子重新分組' : '新的鍵形成', f.X(e.ox), f.Y(e.oy - e.R - (e.oy > 18 ? 1.5 : -2 * e.R - 3)), C.f, { bold: true, size: 15, align: 'center', halo: true });
      }
      // 原子盤點
      const L = count(x.re.map(([m], i) => [m, S.n0[i]])), els = Object.keys(L); K.panel(ctx, B, '原子盤點：反應前後完全相同'); const cw = B.w / els.length; const cnt = {}; for (const p of W.p) if (p.kind !== 'zone') for (const e of el(p.kind)) cnt[e] = (cnt[e] || 0) + 1; if (S.ev) for (const u of S.ev.atoms) cnt[u.e] = (cnt[u.e] || 0) + 1;
      els.forEach((e, i) => { const X0 = B.x + cw * (i + .5), y = B.y + 34 + (B.h - 78) / 2, r = Math.min(24, (B.h - 90) / 2.2); H.ball(ctx, X0 - 34, y, r, H.COLOR[e]); K.text(ctx, e, X0 - 34, y, e === 'H' ? '#1f2933' : '#fff', { bold: true, align: 'center', size: 15 }); K.text(ctx, `${cnt[e] || 0} 個`, X0 + 2, y, C.ink, { bold: true, size: 17 }); K.text(ctx, `反應前 ${L[e]} 個`, X0, B.y + B.h - 20, C.muted, { size: 12, align: 'center' }); });
      const br = sum(x.bre), fo = sum(x.bfo); H.stairs(g, D, '能量帳：先拆鍵，再成鍵', [[side(x.re), 0, C.axis], ['拆開的原子', br, C.W], [side(x.pr), br - fo, C.v]], ' kJ');
    }
  });
})();
