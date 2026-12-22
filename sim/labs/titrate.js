// 酸鹼滴定：25.0 mL 酸，用 NaOH 滴定。pH 由電荷平衡 [H⁺]+[Na⁺] = [OH⁻]+[A⁻] 數值解出（25 °C，Kw = 10⁻¹⁴）。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, V0 = 25;
  const IND = { pp: ['酚酞', 8.2, 10, [255, 255, 255, .06], [219, 39, 119, .55]], btb: ['溴瑞香草藍', 6, 7.6, [234, 179, 8, .5], [37, 99, 235, .5]], mo: ['甲基橙', 3.1, 4.4, [220, 38, 38, .5], [250, 190, 30, .5]] };
  const ACID = { HCl: ['鹽酸（強酸）', 0, 'Cl^-'], HAc: ['醋酸（弱酸）', 1.8e-5, 'CH3COO^-'] };
  function pH(P, v) { const Ca = P.ca * V0 / (V0 + v), Cb = P.cb * v / (V0 + v), Ka = ACID[P.acid][1]; let lo = -1, hi = 15; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, h = 10 ** -m, f = h + Cb - 1e-14 / h - (Ka ? Ca * Ka / (Ka + h) : Ca); if (f > 0) lo = m; else hi = m; } return (lo + hi) / 2; }
  const veq = P => P.ca * V0 / P.cb;
  const tint = (P, p) => { const [, a, b, x, y] = IND[P.ind], t = Math.max(0, Math.min(1, (p - a) / (b - a))); return `rgba(${x.map((q, i) => i < 3 ? Math.round(q + (y[i] - q) * t) : (q + (y[i] - q) * t).toFixed(3)).join(',')})`; };

  K.define('titrate', {
    title: '酸鹼中和與滴定曲線', speed: 1, height: 560, phoneHeight: 1010,
    copy: '中和反應的本質只有一件事：<b>H<sup>+</sup> 和 OH<sup>−</sup> 結合成水</b>。Na<sup>+</sup> 和 Cl<sup>−</sup> 從頭到尾都在旁邊。鹼一滴一滴加入，到達當量點附近時，pH 會突然跳升。',
    legend: [['#be123c', 'H⁺（H₃O⁺）'], [C.a, 'OH⁻'], [C.v, '當量點'], [C.muted, '旁觀的離子']],
    controls: [
      { id: 'acid', label: '錐形瓶裡的酸（25 mL）', options: Object.entries(ACID).map(([k, v]) => [k, v[0]]) },
      { id: 'ca', label: '酸的濃度', min: .02, max: .2, step: .01, value: .1, fmt: v => `${v.toFixed(2)} M` },
      { id: 'cb', label: 'NaOH 濃度', min: .05, max: .2, step: .01, value: .1, fmt: v => `${v.toFixed(2)} M` },
      { id: 'v', label: '已加入 NaOH', min: 0, max: 50, step: .1, value: 0, fmt: v => `${v.toFixed(1)} mL`, live: true },
      { id: 'ind', label: '指示劑', options: Object.entries(IND).map(([k, v]) => [k, `${v[0]}（pH ${v[1]}–${v[2]}）`]) }
    ],
    presets: [['強酸＋強鹼：開始', { acid: 'HCl', ca: .1, cb: .1, v: 0, ind: 'pp', drip: true }], ['差一點點', { acid: 'HCl', ca: .1, cb: .1, v: 24.8, ind: 'pp', drip: false }], ['剛好中和', { acid: 'HCl', ca: .1, cb: .1, v: 25, ind: 'btb', drip: false }], ['弱酸：緩衝區', { acid: 'HAc', ca: .1, cb: .1, v: 12.5, ind: 'pp', drip: false }], ['弱酸當量點偏鹼', { acid: 'HAc', ca: .1, cb: .1, v: 25, ind: 'pp', drip: false }], ['選錯指示劑', { acid: 'HAc', ca: .1, cb: .1, v: 18, ind: 'mo', drip: false }]],
    checks: [['drip', '自動滴定', false], ['both', '同時畫出另一種酸的曲線', true]],
    note: `<p><strong>講法：</strong>勾「自動滴定」，請學生先看左邊粒子：每個滴下的 OH<sup>−</sup> 碰到一個 H<sup>+</sup> 就變成水。前 24 mL pH 只慢慢上升，最後不到 1 mL 卻從 3 多跳到 10 以上，因為瓶裡剩下的 H<sup>+</sup> 已經很少。</p>
<p><strong>強酸與弱酸：</strong>濃度相同時，兩者需要的 NaOH 體積完全一樣，因為弱酸沒解離的部分會繼續補上。差別在當量點：強酸是 pH 7；醋酸約 8.7，因為醋酸根會和水反應產生一點 OH<sup>−</sup>。</p>
<p><strong>選指示劑：</strong>變色範圍要落在曲線最陡的那一段。醋酸用甲基橙，還沒滴到一半就變色了，結果會差很多。</p>
<p><strong>緩衝區：</strong>醋酸滴到一半時，pH 等於 pK<sub>a</sub> = 4.74，這附近加酸或加鹼 pH 都變化不大。</p>
<p><strong>簡化：</strong>左圖每顆粒子代表許多離子，只畫出多餘的 H<sup>+</sup> 或 OH<sup>−</sup>；水分子只畫剛生成的。</p>`,
    start(P) { const W = H.world({ k: 1 }), u = P.ca * V0 / 12, S = { W, unit: u, v: P.v, auto: 0, drop: null, water: [] }; fill(S, P, true); return S; },
    step(S, P, dt, now) {
      S.now = now; if (P.drip) { const el = document.getElementById('titrate-v'), ve = veq(P); S.auto = Math.min(50, Math.max(S.auto, P.v) + dt * (Math.abs(P.v - ve) < 1.2 ? .55 : 2.4)); el.value = String(Math.round(S.auto * 10) / 10); P.v = Number(el.value); if (P.v >= Math.min(50, ve * 1.6)) document.getElementById('titrate-drip').checked = false; } else S.auto = P.v;
      if (Math.abs(P.v - S.v) > 5) { S.v = P.v; fill(S, P, true); } else { S.v = P.v; fill(S, P, false); }
      const W = S.W; H.step(W, dt, { T: 150, g: 3, range: 90, k: 500, pair: (a, b, dx, dy, d) => { if ((a.kind === 'H3O^+' && b.kind === 'OH^-') || (a.kind === 'OH^-' && b.kind === 'H3O^+')) { const f = 260 / d; a.fx += f * dx; a.fy += f * dy; b.fx -= f * dx; b.fy -= f * dy; if (d < a.r + b.r + .6) a.hit = b; } } });
      for (const a of W.p) if (a.hit && W.p.includes(a.hit)) { const b = a.hit; W.p = W.p.filter(p => p !== a && p !== b); S.water.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: now, a: Math.random() * 6 }); break; } for (const a of W.p) a.hit = null; S.water = S.water.filter(q => now - q.t < 2.4);
    },
    badges(S, P) {
      const p = pH(P, P.v), ve = veq(P), ma = P.ca * V0, mb = P.cb * P.v, left = ma - mb;
      return [[`pH ${num(p, 2)}`, Math.abs(P.v - ve) < .051 ? '剛好到當量點' : P.v < ve ? '酸還有剩' : '鹼已過量'], [`NaOH ${num(P.v, 1)} mL`, `當量點在 ${num(ve, 1)} mL`], [Math.abs(left) < 1e-6 ? '剛好完全中和' : left > 0 ? `剩下的酸 ${num(left, 2)} mmol` : `多出的鹼 ${num(-left, 2)} mmol`, `酸 ${num(ma, 2)} mmol，已加鹼 ${num(mb, 2)} mmol`], [`${IND[P.ind][0]}`, `變色範圍 pH ${IND[P.ind][1]}–${IND[P.ind][2]}，目前${p < IND[P.ind][1] ? '為酸性色' : p > IND[P.ind][2] ? '為鹼性色' : '正在變色'}`]];
    },
    draw(g, S, P) {
      const { ctx, now, compact } = g, [A, B, D] = H.areas(g, 400, 330, .5, .68), W = S.W, p = pH(P, P.v), ve = veq(P);
      K.panel(ctx, A, '錐形瓶裡的粒子（水分子省略）', C.soft); K.stage(ctx, A); const f = H.fit(W, A, 74); ctx.save(); ctx.fillStyle = '#f3f9fd'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(f.ox, f.oy, W.w * f.s, W.h * f.s, 8); ctx.fill(); ctx.fillStyle = tint(P, p); ctx.fill(); ctx.stroke(); ctx.restore();
      const bx = A.x + A.w / 2; ctx.save(); ctx.fillStyle = '#dbeafe'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.6; ctx.fillRect(bx - 7, A.y + 28, 14, 22); ctx.strokeRect(bx - 7, A.y + 28, 14, 22); ctx.beginPath(); ctx.moveTo(bx - 4, A.y + 50); ctx.lineTo(bx, A.y + 62); ctx.lineTo(bx + 4, A.y + 50); ctx.stroke(); ctx.restore(); if (P.drip) { const y = (now * 2.2) % 1; H.ball(ctx, bx, A.y + 62 + y * 16, 4, C.a); } H.fml(ctx, 'NaOH', bx + 14, A.y + 42, C.a, { size: 13 });
      for (const q of W.p) { const x = f.X(q.x), y = f.Y(q.y), hot = q.kind === 'H3O^+' || q.kind === 'OH^-'; if (hot) { ctx.save(); ctx.fillStyle = q.kind === 'OH^-' ? 'rgba(37,99,235,.18)' : 'rgba(190,18,60,.16)'; ctx.strokeStyle = q.kind === 'OH^-' ? C.a : C.W; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y, (q.r + 1) * f.s, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); } if (q.kind === 'Na^+' || q.kind === 'Cl^-') H.ion(ctx, x, y, q.r * f.s, q.r * f.s > 10 ? q.kind : '', q.kind === 'Na^+' ? '#7c4ddb' : '#1f9d55', .72); else H.mol(ctx, q.kind, x, y, q.a, f.A * .86, { alpha: hot || q.kind === 'CH3COOH' ? 1 : .75 }); }
      for (const q of S.water) { const k = (now - q.t) / 2.4; ctx.save(); ctx.globalAlpha = 1 - k * k; H.mol(ctx, 'H2O', f.X(q.x), f.Y(q.y - k * 3), q.a, f.A); H.fml(ctx, 'H2O', f.X(q.x), f.Y(q.y - k * 3) - 4.5 * f.s, '#0e7490', { size: 13, align: 'center', halo: true }); ctx.restore(); }
      H.fml(ctx, P.acid === 'HCl' ? 'H^+ + OH^- → H2O' : 'CH3COOH + OH^- → CH3COO^- + H2O', A.x + A.w / 2, f.oy + W.h * f.s - 15, C.ink, { size: compact ? 12 : 15, align: 'center', halo: true });

      const q = K.plot(ctx, B, { title: '滴定曲線：pH 與加入的 NaOH', x: [0, 50], y: [0, 14], ystep: 2, xstep: 10, xt: 'mL', left: 36 }), I = IND[P.ind]; ctx.save(); ctx.fillStyle = tint(P, (I[1] + I[2]) / 2).replace(/[\d.]+\)$/, '.28)'); ctx.fillRect(q.L, q.Y(I[2]), q.R - q.L, q.Y(I[1]) - q.Y(I[2])); ctx.restore(); K.text(ctx, `${I[0]}變色範圍`, q.R - 4, (q.Y(I[1]) + q.Y(I[2])) / 2, C.ink, { size: 12, align: 'right', halo: true });
      const line = (A0, col, w, dash) => { const l = []; for (let i = 0; i <= 260; i++) { const v = i * 50 / 260; l.push([v, pH({ ...P, acid: A0 }, v)]); } for (const e of [-.3, -.1, -.03, 0, .03, .1, .3]) l.push([ve + e, pH({ ...P, acid: A0 }, ve + e)]); q.pts(l.filter(z => z[0] >= 0 && z[0] <= 50).sort((a, b) => a[0] - b[0]), col, w, dash); }; if (P.both) line(P.acid === 'HCl' ? 'HAc' : 'HCl', '#a8b3c2', 1.8, [5, 4]); line(P.acid, C.acc, 2.8);
      if (ve <= 50) { q.v(ve, C.v, [4, 4]); K.text(ctx, `當量點 ${num(ve, 1)} mL`, q.X(ve) + (ve > 30 ? -6 : 6), q.B - 14, C.v, { size: 12, bold: true, halo: true, align: ve > 30 ? 'right' : 'left' }); } q.dot(P.v, p, C.W, 7);
      const h = 10 ** -p, c0 = V0 / (V0 + P.v); K.panel(ctx, D, '現在瓶子裡有什麼'); const rows = [['H^+', h, C.W], ['OH^-', 1e-14 / h, C.a], ['Na^+', P.cb * P.v / (V0 + P.v), '#7c4ddb'], [ACID[P.acid][2], P.acid === 'HCl' ? P.ca * c0 : P.ca * c0 * 1.8e-5 / (1.8e-5 + h), '#1f9d55']], rh = (D.h - 40) / 4, lead = P.acid === 'HCl' ? 58 : 96;
      rows.forEach(([t, v, c], i) => { const y = D.y + 32 + rh * (i + .5), w = D.w - lead - 92, u = Math.max(0, Math.min(1, (Math.log10(v + 1e-15) + 14) / 14)); H.fml(ctx, t, D.x + lead - 8, y, c, { size: 13, align: 'right' }); ctx.fillStyle = '#eef2f6'; ctx.fillRect(D.x + lead, y - 6, w, 12); ctx.fillStyle = c; ctx.fillRect(D.x + lead, y - 6, w * u, 12); const e = Math.floor(Math.log10(v + 1e-30)); H.fml(ctx, v < 1e-14 ? '0 M' : v >= .001 ? `${num(v, 3)} M` : `${num(v / 10 ** e, 1)}×10^${e} M`, D.x + lead + w + 6, y, C.ink, { size: 12, bold: false }); });
    }
  });
  // 依加入量決定瓶裡該有的粒子數；差額一顆一顆補上（OH⁻ 從上方滴入，由碰撞消去 H⁺）
  function fill(S, P, reset) {
    const W = S.W, N = 12, na = Math.round(P.cb * P.v / S.unit), left = Math.max(0, N - na), over = Math.max(0, na - N), weak = P.acid === 'HAc', top = { y: 3 };
    const cnt = k => W.p.filter(p => p.kind === k).length, put = (k, c) => H.add(W, { kind: k, r: { 'Na^+': 2.2, 'Cl^-': 3.1, 'H3O^+': 2.6, 'OH^-': 2.4, CH3COOH: 3.7, 'CH3COO^-': 3.6 }[k], m: 1.6, ...(c || H.scatter(W, 3)) });
    const want = { 'Na^+': na, 'Cl^-': weak ? 0 : N, 'CH3COO^-': weak ? Math.min(N, na) : 0, CH3COOH: weak ? left : 0 };
    if (reset) { W.p = []; for (const [k, n] of Object.entries(want)) for (let i = 0; i < n; i++) put(k); for (let i = 0; i < (weak ? 0 : left); i++) put('H3O^+'); for (let i = 0; i < over; i++) put('OH^-'); S.na = na; return; }
    while (S.na < na) { S.na++; const x = W.w / 2 + (Math.random() - .5) * 8; put('Na^+', { x: x - 2, ...top, vy: 20 }); if (weak && S.na <= N) { const a = W.p.find(p => p.kind === 'CH3COOH'); if (a) { a.kind = 'CH3COO^-'; S.water.push({ x: a.x, y: a.y - 4, t: S.now || 0, a: 0 }); } } else put('OH^-', { x: x + 3, ...top, vy: 20 }); }
    if (S.na > na) { S.v = P.v; fill(S, P, true); }
  }
})();
