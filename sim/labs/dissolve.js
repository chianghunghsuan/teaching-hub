// 溶解的分子動畫：離子晶體（NaCl）、分子晶體（蔗糖）、互溶液體（乙醇）、不溶的非極性物質（碘）。
// 粒子做布朗運動；水分子受離子吸引並轉向（正離子對氧、負離子對氫）。表面粒子依溫度與攪拌決定的機率離開晶體。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K;
  // e：[拆開溶質, 水合（或混合）放出的能量]，kJ/mol；sol：20 °C 時 100 g 水可溶克數
  const X = {
    NaCl: { n: '食鹽 NaCl', ions: 1, sol: 36, dH: 3.9, e: [787, -783.1], steps: ['晶體', '拆成離子', '水合後'], say: '水分子把離子一個一個包圍、拖走；溶液裡是分開的 Na^+ 和 Cl^-，所以會導電。' },
    sugar: { n: '蔗糖', sol: 204, dH: 5.4, say: '蔗糖分子上有很多 O–H，能和水形成氫鍵。整個分子離開晶體，沒有拆成離子，所以糖水不導電。' },
    C2H5OH: { n: '酒精（乙醇）', sol: Infinity, dH: -10.6, say: '乙醇的 O–H 端和水形成氫鍵，兩者任何比例都能互溶；分子保持完整，不導電。' },
    I2: { n: '碘 I₂（不溶）', sol: .03, dH: null, say: '碘分子沒有極性，水分子寧可彼此以氫鍵相連，不願讓開位置，所以碘幾乎不溶於水。' }
  };
  function build(P) {
    const W = H.world(), s = X[P.sub], u = [], small = W.k < 1;
    if (P.sub === 'NaCl') { const nx = small ? 6 : 8, ny = 4, d = 5.6; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const pos = (i + j) % 2; u.push(H.add(W, { kind: pos ? 'Na' : 'Cl', q: pos ? 1 : -1, r: pos ? 2.1 : 3.2, m: 1.6, x: W.w / 2 + (i - (nx - 1) / 2) * d, y: W.h - 3.4 - j * d, fix: true, row: j, col: i, edge: Math.min(i, nx - 1 - i) })); } }
    else if (P.sub === 'sugar') { const nx = small ? 3 : 5; for (let j = 0; j < 3; j++) for (let i = 0; i < nx; i++) u.push(H.add(W, { kind: 'sugar', r: 5, m: 4, a: 0, x: W.w / 2 + (i - (nx - 1) / 2 + (j % 2 ? .25 : -.25)) * 10.4, y: W.h - 5.2 - j * 8.6, fix: true, row: j, edge: Math.min(i, nx - 1 - i) })); }
    else if (P.sub === 'I2') { const nx = small ? 5 : 7; for (let j = 0; j < 3; j++) for (let i = 0; i < nx; i++) u.push(H.add(W, { kind: 'I2', r: 3.6, m: 4, a: .5, x: W.w / 2 + (i - (nx - 1) / 2 + (j % 2) / 2) * 7.3, y: W.h - 3.8 - j * 6.4, fix: true, row: j, edge: Math.min(i, nx - 1 - i) })); }
    else { const n = small ? 9 : 16; for (let i = 0; i < n; i++) { const c = H.scatter(W, 3.9, [0, 0, W.w * .42, W.h]); u.push(H.add(W, { kind: 'C2H5OH', r: 3.9, m: 2, ...c, liq: true })); } }
    const top = Math.min(...u.map(p => p.y - p.r)), n = Math.round((P.sub === 'C2H5OH' ? 70 : 88) * (small ? .58 : 1));
    for (let i = 0; i < n; i++) { const box = P.sub === 'C2H5OH' ? [W.w * .45, 0, W.w, W.h] : i % 3 ? [0, 0, W.w, top] : [0, 0, W.w, W.h], c = H.scatter(W, 2.5, box); H.add(W, { kind: 'H2O', r: 2.5, m: 1, ...c }); }
    return { W, u, t: 0, next: 1.4, wall: P.sub === 'C2H5OH' };
  }
  const free = S => S.u.filter(p => !p.fix).length;

  K.define('dissolve', {
    title: '溶解：水分子怎麼拆開晶體', speed: 1, height: 560, phoneHeight: 1010,
    copy: '水分子的氧端帶一點負電、氫端帶一點正電。遇到食鹽時，<b>氧端朝向 Na<sup>+</sup>、氫端朝向 Cl<sup>−</sup></b>，許多水分子一起拉，把離子從晶體表面拖進水裡並包圍起來，這就是水合。',
    legend: [['#7c4ddb', 'Na⁺'], ['#1f9d55', 'Cl⁻'], ['#dc2f2f', '水的氧端（δ−）'], ['#94a3b8', '水的氫端（δ+）']],
    controls: [
      { id: 'sub', label: '溶質', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'T', label: '水溫', min: 0, max: 90, step: 5, value: 25, fmt: v => `${v} °C`, live: true },
      { id: 'stir', label: '攪拌', min: 0, max: 1, step: .1, value: 0, fmt: v => v ? `${(v * 100).toFixed(0)}%` : '不攪拌', live: true }
    ],
    presets: [['食鹽溶於水', { sub: 'NaCl', T: 25, stir: 0 }], ['熱水＋攪拌', { sub: 'NaCl', T: 80, stir: .8 }], ['糖：分子保持完整', { sub: 'sugar', T: 40, stir: .3 }], ['酒精與水互溶', { sub: 'C2H5OH', T: 25, stir: 0 }], ['碘：不溶', { sub: 'I2', T: 25, stir: .3 }]],
    checks: [['shell', '標出水合殼', true], ['delta', '標出 δ+、δ−', false]],
    note: `<p><strong>講法：</strong>先暫停畫面，請學生找一個已經離開晶體的 Na<sup>+</sup>，看它周圍的水分子是哪一端朝內，再找一個 Cl<sup>−</sup> 比較。勾選「標出 δ+、δ−」可以對照。</p>
<p><strong>從角落開始：</strong>角落和邊緣的離子鄰居少、受到的吸引較弱，最先被拖走，所以晶體會先變圓。</p>
<p><strong>溶解與解離的差別：</strong>食鹽溶解時拆成離子（解離），糖溶解時分子完整。兩者都是溶解，但只有前者導電。</p>
<p><strong>能量：</strong>拆開食鹽晶體要吸收 787 kJ/mol，水合放出約 783 kJ/mol，幾乎打平，所以食鹽溶於水只有一點點變涼。溶解能發生，還因為離子散開後排列方式變得多很多（亂度增加）。</p>
<p><strong>簡化：</strong>畫面是平面示意，水分子數量比實際少很多；升溫與攪拌加快溶解「速率」，畫面沒有呈現溶解度的上限，請看「溶解度與動態平衡」。</p>`,
    start: build,
    step(S, P, dt, now) {
      const s = X[P.sub], W = S.W, hot = .55 + P.T / 55, left = S.u.filter(p => p.fix);
      if (P.sub !== 'I2' && left.length && now > S.next) {
        const topRow = Math.max(...left.map(p => p.row)), cand = left.filter(p => { const nb = left.filter(q => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < (P.sub === 'NaCl' ? 6 : 11.5)).length; p.nb = nb; return true; }).sort((a, b) => a.nb - b.nb || b.row - a.row || Math.random() - .5);
        const p = cand[0]; p.fix = false; p.vy = -14; p.vx = (p.x - W.w / 2) * .5; S.next = now + (P.sub === 'NaCl' ? .95 : 1.7) / hot / (1 + P.stir * 1.6) * (.7 + Math.random() * .6);
      }
      const cx = W.w / 2, cy = W.h * .42;
      H.step(W, dt, { T: 60 + P.T * 1.3, g: 3.2, range: 3.5, k: 750, pair: (a, b, dx, dy, d) => {
        H.hydrate(a, b, dx, dy, d);
        if (a.q && b.q && !a.fix && !b.fix && a.q * b.q > 0 && d < 14) { const f = 60 / d; a.fx -= f * dx / d; a.fy -= f * dy / d; b.fx += f * dx / d; b.fy += f * dy / d; }
      }, each: p => { if (!p.fix) { if (p.kind !== 'H2O') { const dy = p.y - W.h * .42; p.fy -= dy * (P.sub === 'C2H5OH' ? 0 : 1.6); } if (P.stir) { const x = p.x - cx, y = p.y - cy, k = P.stir * 1.5; p.fx += -y * k * 2.6 - x * k * .3; p.fy += x * k * 1.6; } } } });
    },
    badges(S, P) {
      const s = X[P.sub], n = S.u.length, f = P.sub === 'C2H5OH' ? n : free(S);
      return [[P.sub === 'I2' ? '幾乎不溶解' : P.sub === 'C2H5OH' ? '互相混合中' : f < n ? `已溶解 ${f}／${n} 個` : '全部溶解了', { NaCl: '每個 Na⁺、Cl⁻ 都被水分子包圍', sugar: '離開晶體的是完整的蔗糖分子', C2H5OH: '乙醇和水以任何比例互溶', I2: '碘分子留在晶體裡' }[P.sub]], [s.ions ? '會導電' : '不導電', s.ions ? '水中有可以移動的離子' : P.sub === 'I2' ? '水中幾乎沒有溶質' : '水中只有中性分子'], [s.sol === Infinity ? '任意比例互溶' : `溶解度 ${s.sol} g`, s.sol === Infinity ? '沒有飽和的問題' : '20 °C 時 100 g 水最多可溶'], s.dH === null ? ['沒有明顯熱量變化', '因為幾乎沒有溶解'] : [`溶解熱 ${s.dH > 0 ? '+' : '−'}${num(Math.abs(s.dH), 1)} kJ/mol`, s.dH > 0 ? '吸熱，水溫略降' : '放熱，水溫略升']];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 410, 270, .62, .56), W = S.W, s = X[P.sub];
      K.panel(ctx, A, '放大到分子大小（平面示意）', '#eef7fc'); K.stage(ctx, A); const f = H.fit(W, A);
      const ions = S.u.filter(p => p.q && !p.fix); if (P.shell) for (const p of ions) { ctx.save(); ctx.fillStyle = p.q > 0 ? 'rgba(124,77,219,.1)' : 'rgba(31,157,85,.1)'; ctx.strokeStyle = p.q > 0 ? 'rgba(124,77,219,.4)' : 'rgba(31,157,85,.4)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(f.X(p.x), f.Y(p.y), (p.r + 5.4) * f.s, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
      for (const p of W.p) if (p.kind === 'H2O') H.mol(ctx, 'H2O', f.X(p.x), f.Y(p.y), p.a, f.A);
      for (const p of S.u) { const x = f.X(p.x), y = f.Y(p.y); if (p.q) H.ion(ctx, x, y, p.r * f.s, p.q > 0 ? 'Na^+' : 'Cl^-', H.COLOR[p.kind]); else H.mol(ctx, p.kind, x, y, p.a, f.A * (p.kind === 'sugar' ? .66 : p.kind === 'I2' ? .82 : .86)); }
      if (P.delta) { let n = 0; for (const p of W.p) if (p.kind === 'H2O' && ions.some(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r + p.r + 2.2) && n++ < 26) { const c = Math.cos(p.a), z = Math.sin(p.a), k = f.s * 2.6; K.text(ctx, 'δ−', f.X(p.x) - c * k, f.Y(p.y) - z * k, '#b91c1c', { size: 12, bold: true, align: 'center', halo: true }); K.text(ctx, 'δ+', f.X(p.x) + c * k * 1.25, f.Y(p.y) + z * k * 1.25, '#334155', { size: 12, bold: true, align: 'center', halo: true }); } }

      if (s.e) H.stairs(g, B, '溶解的能量變化（食鹽）', [[s.steps[0], 0, C.axis], [s.steps[1], s.e[0], C.W], [s.steps[2], s.e[0] + s.e[1], C.v]]);
      else {
        K.panel(ctx, B, P.sub === 'I2' ? '「相似者相溶」' : '溶質和水之間的作用'); const cy = B.y + B.h * .5, k = Math.min(16, B.w / 26, B.h / 13), x1 = B.x + B.w * .3, x2 = B.x + B.w * .74;
        if (P.sub === 'I2') { H.mol(ctx, 'I2', x1, cy, 0, k); K.text(ctx, '碘：沒有極性', x1, cy + k * 3, C.ink, { align: 'center' }); H.mol(ctx, 'H2O', x2 - k * 1.7, cy, -.15, k); H.mol(ctx, 'H2O', x2 + k * 1.7, cy + 3, .5, k); K.line(ctx, [[x2 - k * .6, cy - k * .5], [x2 + k * .9, cy]], '#0891b2', 2, [4, 4]); K.text(ctx, '水和水：氫鍵很強', x2, cy + k * 3, C.ink, { align: 'center' }); K.text(ctx, '╳', (x1 + x2) / 2 - 6, cy, C.W, { size: 24, bold: true, align: 'center' }); }
        else { const q = P.sub === 'sugar' ? .62 : 1; H.mol(ctx, P.sub, x1 + k * .4, cy, 0, k * q); H.mol(ctx, 'H2O', x2, cy - k * .4, .3, k); K.line(ctx, [[x1 + k * (P.sub === 'sugar' ? 3.4 : 2.9), cy], [x2 - k * .8, cy - k * .3]], '#0891b2', 2.4, [5, 4]); K.text(ctx, '氫鍵', (x1 + x2) / 2 + k * 1.2, cy - k * 1.4, '#0e7490', { bold: true, align: 'center' }); K.text(ctx, `${P.sub === 'sugar' ? '蔗糖' : '乙醇'}的 O–H 端`, x1, cy + k * 3.4, C.ink, { align: 'center' }); K.text(ctx, '水分子', x2, cy + k * 3.4, C.ink, { align: 'center' }); }
      }
      K.panel(ctx, D, '重點'); H.para(ctx, s.say, D.x + 14, D.y + 44, D.w - 28, { size: 15 });
      // 燈泡：有離子才亮
      const on = s.ions ? Math.min(1, ions.length / S.u.length * 1.6) : 0, bx = D.x + D.w - 46, by = D.y + D.h - 38; ctx.save(); if (on) { const q = ctx.createRadialGradient(bx, by, 4, bx, by, 34); q.addColorStop(0, `rgba(250,204,21,${on * .8})`); q.addColorStop(1, 'rgba(250,204,21,0)'); ctx.fillStyle = q; ctx.beginPath(); ctx.arc(bx, by, 34, 0, K.TAU); ctx.fill(); } ctx.fillStyle = on ? K.mix('#e2e8f0', '#facc15', on) : '#e2e8f0'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(bx, by, 13, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#64748b'; ctx.fillRect(bx - 6, by + 12, 12, 9); ctx.restore();
      K.text(ctx, on ? '通電：燈泡會亮' : '通電：燈泡不亮', bx - 24, by + 2, on ? C.gold : C.muted, { bold: true, align: 'right' });
    }
  });
})();
