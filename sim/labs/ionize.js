// 解離：強電解質、弱電解質、非電解質。25 °C；Ka(CH₃COOH) = Kb(NH₃) = 1.8×10⁻⁵。
// 解離度由 cα²/(1−α) = K 解出；pH 再加上水的解離（Kw = 10⁻¹⁴）。導電度用極限莫耳導電度估算。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, Kw = 1e-14;
  const X = {
    HCl: { n: '鹽酸 HCl', t: '強酸', ac: 1, mol: 'HCl', p: 'H3O^+', m: 'Cl^-', L: 350 + 76.3, eq: 'HCl + H2O → H3O^+ + Cl^-' }, CH3COOH: { n: '醋酸 CH₃COOH', t: '弱酸', ac: 1, Ka: 1.8e-5, mol: 'CH3COOH', p: 'H3O^+', m: 'CH3COO^-', L: 350 + 40.9, eq: 'CH3COOH + H2O ⇌ H3O^+ + CH3COO^-' },
    NaOH: { n: '氫氧化鈉 NaOH', t: '強鹼', ac: -1, p: 'Na^+', m: 'OH^-', L: 50.1 + 198, eq: 'NaOH → Na^+ + OH^-' }, NH3: { n: '氨 NH₃', t: '弱鹼', ac: -1, Ka: 1.8e-5, mol: 'NH3', p: 'NH4^+', m: 'OH^-', L: 73.5 + 198, eq: 'NH3 + H2O ⇌ NH4^+ + OH^-' },
    NaCl: { n: '食鹽 NaCl', t: '鹽類，強電解質', ac: 0, p: 'Na^+', m: 'Cl^-', L: 50.1 + 76.3, eq: 'NaCl → Na^+ + Cl^-' }, sugar: { n: '蔗糖', t: '非電解質', ac: 0, a0: 1, mol: 'sugar', L: 0, eq: '蔗糖(s) → 蔗糖(aq)，沒有離子' }
  };
  const R = { 'H3O^+': 2.5, 'Cl^-': 3.2, 'CH3COO^-': 3.6, 'Na^+': 2.2, 'OH^-': 2.4, 'NH4^+': 2.7, HCl: 3, CH3COOH: 3.7, NH3: 2.6, sugar: 5 }, COLR = { 'Na^+': '#7c4ddb', 'Cl^-': '#1f9d55' };
  const alpha = (s, c) => s.a0 ? 0 : !s.Ka ? 1 : (-s.Ka + Math.sqrt(s.Ka * s.Ka + 4 * s.Ka * c)) / (2 * c);
  function pH(s, c) { if (!s.ac) return 7; const x = c * alpha(s, c), h = (x + Math.sqrt(x * x + 4 * Kw)) / 2; return s.ac > 0 ? -Math.log10(h) : 14 + Math.log10(h); }
  const conc = v => 10 ** v, fc = c => c >= .01 ? `${num(c, c >= .1 ? 2 : 3)} M` : `${num(c / 10 ** Math.floor(Math.log10(c)), 1)}×10${String(Math.floor(Math.log10(c))).replace(/[-\d]/g, d => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶' }[d]))} M`;
  const place = (W, k, q, c) => H.add(W, { kind: k, q, r: R[k], m: k === 'sugar' ? 4 : 1.6, ...(c || H.scatter(W, R[k])) });

  K.define('ionize', {
    title: '解離：強電解質與弱電解質', speed: 1, height: 550, phoneHeight: 980,
    copy: '溶在水裡後變成離子，叫做<b>解離</b>。強電解質幾乎全部解離；弱電解質只有一小部分解離，而且一直在「解離」和「結合」之間來回；非電解質完全沒有離子。離子越多，溶液越會導電。',
    legend: [['#be123c', '正離子'], [C.a, '負離子'], [C.muted, '沒有解離的分子'], [C.gold, '燈泡亮度']],
    controls: [
      { id: 'sub', label: '溶質', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'lc', label: '濃度', min: -5, max: 0, step: .1, value: -1, fmt: v => fc(conc(v)) },
      { id: 'V', label: '電極', options: [['on', '通電'], ['off', '不通電']] }
    ],
    presets: [['鹽酸（強酸）', { sub: 'HCl', lc: -1, V: 'on' }], ['醋酸（弱酸）', { sub: 'CH3COOH', lc: -1, V: 'on' }], ['醋酸稀釋 1000 倍', { sub: 'CH3COOH', lc: -4, V: 'on' }], ['氨水（弱鹼）', { sub: 'NH3', lc: -1, V: 'on' }], ['食鹽水', { sub: 'NaCl', lc: -1, V: 'on' }], ['糖水', { sub: 'sugar', lc: -1, V: 'on' }]],
    checks: [['name', '標出粒子名稱', true]],
    note: `<p><strong>講法：</strong>鹽酸和醋酸都用 0.1 M，先讓學生猜哪一杯比較酸。鹽酸全部解離，pH 是 1；醋酸只有約 1.3% 解離，pH 約 2.9。<b>「強弱」說的是解離的比例，不是濃度的大小。</b></p>
<p><strong>稀釋：</strong>把醋酸稀釋，解離的比例會變大（離子彼此碰面結合的機會變少），但離子的總濃度還是變小，所以導電變差、pH 變大。</p>
<p><strong>弱電解質的來回：</strong>盯著一個醋酸分子，它會解離，一陣子後別處又有兩個離子結合回去，總數大致不變，這就是平衡。</p>
<p><strong>畫面的比例：</strong>解離度很小時，為了看得見至少會畫出 1 對離子，準確的比例請看數據。水分子沒有畫出來。酸解離出的 H<sup>+</sup> 會和水結合成 H<sub>3</sub>O<sup>+</sup>。</p>
<p><strong>簡化：</strong>導電度以稀薄溶液的離子導電度估算，濃溶液的實際值會低一些。</p>`,
    start(P) {
      const s = X[P.sub], c = conc(P.lc), a = alpha(s, c), W = H.world(), N = Math.round((P.sub === 'sugar' ? 14 : 22) * (W.k < 1 ? .6 : 1)), ion = s.a0 ? 0 : s.Ka ? Math.max(1, Math.round(N * a)) : N;
      for (let i = 0; i < N; i++) if (i < ion) { place(W, s.p, 1); place(W, s.m, -1); } else place(W, s.mol, 0); return { W, N, ion, next: 2, flash: [] };
    },
    step(S, P, dt, now) {
      const s = X[P.sub], W = S.W, E = P.V === 'on' ? 1 : 0;
      H.step(W, dt, { T: 130, g: 3, range: 6, k: 600, pair: (a, b, dx, dy, d) => { if (a.q && b.q) { const f = -a.q * b.q * (s.Ka ? 20 : 46) / d; a.fx += f * dx / d; a.fy += f * dy / d; b.fx -= f * dx / d; b.fy -= f * dy / d; } }, each: p => { p.fx += E * p.q * 26; } });
      // 電極旁的離子移到另一側補上，維持溶液均勻（示意電流持續流動）
      if (E) for (const p of W.p) if (p.q && (p.q > 0 ? p.x > W.w - p.r - 5 : p.x < p.r + 5) && Math.random() < dt * .9) { const c = H.scatter(W, p.r, p.q > 0 ? [6, 0, W.w * .5, W.h] : [W.w * .5, 0, W.w - 6, W.h], 40); p.x = c.x; p.y = c.y; p.born = now; }
      if (s.Ka && now > S.next && S.ion < S.N) { // 弱電解質：一個解離、另一對結合，總數不變
        S.next = now + 2.2; const m = W.p.filter(p => !p.q), a = W.p.filter(p => p.q > 0), b = W.p.filter(p => p.q < 0), u = m[Math.floor(Math.random() * m.length)]; let best = null; for (const x of a) for (const y of b) { const d = Math.hypot(x.x - y.x, x.y - y.y); if (!best || d < best[0]) best = [d, x, y]; }
        const [, x, y] = best, at = { x: (x.x + y.x) / 2, y: (x.y + y.y) / 2 }; W.p = W.p.filter(p => p !== x && p !== y && p !== u); place(W, s.mol, 0, at); place(W, s.p, 1, { x: u.x - 1.5, y: u.y, vx: -14 }); place(W, s.m, -1, { x: u.x + 1.5, y: u.y, vx: 14 }); S.flash.push([u.x, u.y, now, '解離', C.f], [at.x, at.y, now, '結合', C.v]);
      }
      S.flash = S.flash.filter(q => now - q[2] < 1.3);
    },
    badges(S, P) {
      const s = X[P.sub], c = conc(P.lc), a = alpha(s, c), p = pH(s, c), kap = c * a * s.L; // mS/cm（c 為 mol/L，Λ 為 S·cm²/mol）
      return [[`${s.t}`, s.Ka ? '只有一部分解離' : s.a0 ? '以完整分子存在' : '幾乎全部解離'], [`解離度 ${a * 100 >= 99.95 ? '100' : num(a * 100, a < .1 ? 2 : 1)}%`, s.Ka ? `每 1000 個分子約有 ${num(a * 1000, a < .01 ? 1 : 0)} 個解離` : s.a0 ? '沒有離子' : '溶液中找不到完整的溶質粒子'], [`pH ${num(p, 2)}`, p < 6.95 ? '酸性' : p > 7.05 ? '鹼性' : '中性'], [`導電度 ${num(kap, kap < 1 ? 3 : 1)} mS/cm`, kap > 5 ? '導電良好，燈泡很亮' : kap > .1 ? '導電較差，燈泡微亮' : '幾乎不導電']];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 420, 280, .6, .56), s = X[P.sub], c = conc(P.lc), a = alpha(s, c), kap = c * a * s.L, W = S.W, lit = Math.max(0, Math.min(1, (Math.log10(kap + 1e-9) + 1.6) / 3.2)), on = P.V === 'on';
      K.panel(ctx, A, '溶液中的溶質粒子（水分子省略）', C.soft); K.stage(ctx, A); const f = H.fit(W, A, 76), x0 = f.ox, x1 = f.ox + W.w * f.s, y0 = f.oy, y1 = f.oy + W.h * f.s; ctx.save(); ctx.fillStyle = '#e8f3fa'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
      // 電極、導線、燈泡
      const bx = (x0 + x1) / 2, by = A.y + 50; K.line(ctx, [[x0 + 8, y0 + 4], [x0 + 8, by], [bx - 14, by]], '#475569', 2); K.line(ctx, [[x1 - 8, y0 + 4], [x1 - 8, by], [bx + 14, by]], '#475569', 2); ctx.save(); ctx.fillStyle = '#475569'; ctx.fillRect(x0 + 4, y0 - 8, 8, (y1 - y0) * .86); ctx.fillRect(x1 - 12, y0 - 8, 8, (y1 - y0) * .86);
      if (on && lit) { const q = ctx.createRadialGradient(bx, by, 5, bx, by, 18 + 26 * lit); q.addColorStop(0, `rgba(250,204,21,${.35 + lit * .6})`); q.addColorStop(1, 'rgba(250,204,21,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(bx, by, 18 + 26 * lit, 0, K.TAU); ctx.fill(); } ctx.fillStyle = on ? K.mix('#e2e8f0', '#fde047', lit) : '#e2e8f0'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(bx, by, 14, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); K.line(ctx, [[bx - 9, by + 5], [bx - 4, by - 5], [bx, by + 4], [bx + 4, by - 5], [bx + 9, by + 5]], '#92400e', 1.4);
      if (on) { K.text(ctx, '正極', x0 + 18, y0 + 11, C.W, { size: 12, bold: true, halo: true }); K.text(ctx, '負極', x1 - 18, y0 + 11, C.a, { size: 12, bold: true, align: 'right', halo: true }); }
      for (const p of W.p) { const X0 = f.X(p.x), Y0 = f.Y(p.y), z = f.A * (p.kind === 'sugar' ? .66 : .84); if (p.q) { ctx.save(); ctx.strokeStyle = p.q > 0 ? 'rgba(190,18,60,.75)' : 'rgba(37,99,235,.75)'; ctx.fillStyle = p.q > 0 ? 'rgba(190,18,60,.1)' : 'rgba(37,99,235,.1)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(X0, Y0, (p.r + .7) * f.s, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
        if (COLR[p.kind]) H.ion(ctx, X0, Y0, p.r * f.s, p.r * f.s > 10 ? p.kind : '', COLR[p.kind]); else H.mol(ctx, p.kind, X0, Y0, p.a, z); }
      if (P.name) { const seen = {}; for (const p of W.p) if (!COLR[p.kind] && (seen[p.kind] = (seen[p.kind] || 0) + 1) <= (p.q ? 2 : 1)) H.fml(ctx, p.kind === 'sugar' ? '蔗糖' : p.kind, f.X(p.x), f.Y(p.y) + (p.r + 2.2) * f.s + 2, p.q > 0 ? C.W : p.q < 0 ? C.a : C.ink, { size: 12, align: 'center', halo: true }); }
      for (const [x, y, t, w, col] of S.flash) { const k = (now - t) / 1.3; ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(f.X(x), f.Y(y), (4 + k * 6) * f.s, 0, K.TAU); ctx.stroke(); K.text(ctx, w, f.X(x), f.Y(y) - 9 * f.s, col, { bold: true, align: 'center', halo: true }); ctx.restore(); }

      const lo = -5, p = K.plot(ctx, B, { title: s.Ka ? '解離度與濃度（%）' : '解離度（%）', x: [lo, 0], y: [0, 108], xstep: 1, ystep: 25, xt: 'M', left: 42, xf: v => v === 0 ? '1' : v === -1 ? '0.1' : v === -2 ? '0.01' : `10${{ 3: '⁻³', 4: '⁻⁴', 5: '⁻⁵' }[-Math.round(v)]}` }); for (const [k, v] of Object.entries(X)) { if (k === 'NH3' || k === 'NaOH' || k === 'NaCl') continue; p.fn(l => alpha(v, conc(l)) * 100, k === P.sub ? C.acc : '#a8b3c2', k === P.sub ? 2.8 : 1.6); }
      if (!s.a0) p.fn(l => alpha(s, conc(l)) * 100, C.acc, 2.8); K.text(ctx, '強電解質', p.X(-3.9), p.Y(100) + 13, C.muted, { size: 12, halo: true }); K.text(ctx, '弱酸、弱鹼', p.X(-3.55), p.Y(42), C.muted, { size: 12, halo: true }); K.text(ctx, '非電解質', p.X(-3.9), p.Y(0) - 11, C.muted, { size: 12, halo: true }); p.dot(P.lc, a * 100, C.W, 7);
      K.panel(ctx, D, '解離方程式與 pH'); const sz = Math.min(17, D.w / 25); H.fml(ctx, s.eq, D.x + D.w / 2, D.y + 50, C.ink, { align: 'center', size: sz }); if (s.Ka) K.text(ctx, '雙箭頭：兩個方向同時進行', D.x + D.w / 2, D.y + 74, C.muted, { size: 12, align: 'center' });
      const v = pH(s, c), px = D.x + 24, pw = D.w - 48, py = D.y + D.h - 62; for (let i = 0; i < 14; i++) { ctx.fillStyle = `hsl(${[0, 12, 24, 38, 50, 66, 95, 130, 165, 195, 215, 232, 250, 268][i]},72%,58%)`; ctx.fillRect(px + pw * i / 14, py, pw / 14 + .5, 14); } for (const q of [0, 7, 14]) K.text(ctx, String(q), px + pw * q / 14, py + 25, C.axis, { size: 12, align: 'center' });
      const mx = px + pw * Math.max(0, Math.min(14, v)) / 14; K.line(ctx, [[mx, py - 5], [mx, py + 19]], C.ink, 3); K.text(ctx, `pH ${num(v, 2)}`, Math.max(px + 26, Math.min(px + pw - 26, mx)), py - 14, C.ink, { bold: true, align: 'center', halo: true }); K.text(ctx, '酸', px, py + 40, C.W, { size: 12, align: 'center' }); K.text(ctx, '鹼', px + pw, py + 40, C.a, { size: 12, align: 'center' });
    }
  });
})();
