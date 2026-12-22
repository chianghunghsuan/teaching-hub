// 水合：（1）離子的第一層水合殼，立體、可旋轉；（2）五水合硫酸銅加熱失水與加水復原。
// 配位數、離子—氧距離（Å）與水合焓（kJ/mol）取常用實驗值；同一離子不同方法會差 ±1 個水分子。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, view = { yaw: .5, pitch: .35 }, RAD = Math.PI / 180;
  const ION = { Li: [1, 4, 1.96, 76, -520, '鋰'], Na: [1, 6, 2.4, 102, -406, '鈉'], K: [1, 7, 2.8, 138, -322, '鉀'], Mg: [2, 6, 2.1, 72, -1921, '鎂'], Ca: [2, 8, 2.46, 100, -1577, '鈣'], Al: [3, 6, 1.88, 54, -4665, '鋁'], F: [-1, 6, 2.63, 133, -506, '氟'], Cl: [-1, 6, 3.19, 181, -364, '氯'] };
  const lab = k => `${k}^${Math.abs(ION[k][0]) > 1 ? Math.abs(ION[k][0]) : ''}${ION[k][0] > 0 ? '+' : '-'}`, uni = k => `${k}${{ 1: '⁺', 2: '²⁺', 3: '³⁺', '-1': '⁻' }[ION[k][0]]}`;
  const s3 = 1 / Math.sqrt(3), pent = (n, y, o = 0) => Array.from({ length: n }, (_, i) => { const a = (i * 360 / n + o) * RAD, q = Math.sqrt(1 - y * y); return [q * Math.cos(a), y, q * Math.sin(a)]; });
  const DIR = { 4: [[s3, s3, s3], [s3, -s3, -s3], [-s3, s3, -s3], [-s3, -s3, s3]], 6: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 7: [[0, 1, 0], [0, -1, 0], ...pent(5, 0)], 8: [...pent(4, .51), ...pent(4, -.51, 45)] };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v); return v.map(q => q / l); };
  // CuSO4·5H2O：約 63、109、200 °C 各失去 2、2、1 個水（升溫速率不同會有差異）
  const LOSS = [[63, 2], [109, 2], [200, 1]], MW = 18.015, M0 = 159.61, mass = n => M0 + n * MW;
  const target = T => 5 - LOSS.reduce((s, [t, n]) => s + n * Math.max(0, Math.min(1, (T - t + 10) / 20)), 0);

  K.define('hydration', {
    title: '水合：水合離子與結晶水', speed: 1, height: 550, phoneHeight: 970,
    copy: '離子在水中不是光溜溜的，外面固定抓著一層水分子，叫做<b>水合離子</b>。有些鹽結晶時會把水分子一起帶進晶體，叫做<b>結晶水</b>；加熱可以趕走它，加水又會回來。',
    legend: [['#7c4ddb', '正離子：抓住水的氧端'], ['#1f9d55', '負離子：抓住水的氫端'], ['#dc2f2f', '氧'], ['#94a3b8', '氫']],
    controls: [
      { id: 'mode', label: '看哪一種', options: [['ion', '水合離子（立體）'], ['salt', '結晶水：硫酸銅']] },
      { id: 'ion', label: '離子', options: Object.keys(ION).map(k => [k, `${ION[k][5]}離子 ${uni(k)}`]), show: P => P.mode === 'ion' },
      { id: 'T', label: '加熱溫度', min: 20, max: 260, step: 5, value: 25, fmt: v => `${v} °C`, live: true, show: P => P.mode === 'salt' },
      { id: 'wet', label: '滴水', options: [['no', '不加水'], ['yes', '冷卻後加水']], show: P => P.mode === 'salt' }
    ],
    presets: [['鈉離子 Na<sup>+</sup>', { mode: 'ion', ion: 'Na' }], ['氯離子 Cl<sup>−</sup>', { mode: 'ion', ion: 'Cl' }], ['鎂離子 Mg<sup>2+</sup>', { mode: 'ion', ion: 'Mg' }], ['藍色硫酸銅晶體', { mode: 'salt', T: 25, wet: 'no' }], ['加熱變白', { mode: 'salt', T: 230, wet: 'no' }], ['滴水變回藍色', { mode: 'salt', T: 25, wet: 'yes' }]],
    checks: [['auto', '自動旋轉', true], ['second', '顯示外圍的水', true]],
    note: `<p><strong>講法：</strong>連續按「鈉離子」與「氯離子」，請學生描述水分子的方向有什麼不同。再換成鎂：電荷是 2 倍、離子又比較小，水被抓得更近更緊，水合放出的能量大很多。</p>
<p><strong>硫酸銅：</strong>藍色其實來自 Cu<sup>2+</sup> 周圍的水分子。把水趕走就變成白色粉末，滴水立刻變回藍色並且發熱，可以用來檢驗有沒有水。</p>
<p><strong>五個水不完全一樣：</strong>其中 4 個直接接在 Cu<sup>2+</sup> 上，第 5 個以氫鍵和硫酸根相連，最難趕走，所以質量是分段下降的。</p>
<p><strong>算算看：</strong>249.7 g 的五水合硫酸銅完全失水，剩下 159.6 g，減少 90.1 g，正好是 5 mol 的水。</p>
<p><strong>簡化：</strong>水合殼的水分子在水中會不停地與外面交換，數目是平均值；失水溫度會隨加熱快慢而變。</p>`,
    start: P => ({ n: P.mode === 'salt' ? (P.wet === 'yes' ? 0 : 5) : 5, steam: [], Tn: 20, heat: 0 }),
    step(S, P, dt, now) {
      if (P.auto) H.turn(view, dt, .35); if (P.mode !== 'salt') return;
      S.Tn += Math.max(-60 * dt, Math.min(26 * dt, P.T - S.Tn)); const goal = P.wet === 'yes' ? (now > 1.5 ? 5 : 0) : Math.min(S.n, target(S.Tn)), rate = P.wet === 'yes' ? 1.6 : 9, was = S.n; S.n += Math.sign(goal - S.n) * Math.min(Math.abs(goal - S.n), rate * dt);
      if (S.n < was - 1e-6 && Math.random() < dt * 9) S.steam.push({ x: Math.random(), y: 0, a: Math.random() * 6, v: .28 + Math.random() * .2 }); S.heat += ((P.wet === 'yes' && S.n > was ? 1 : 0) - S.heat) * Math.min(1, dt * 2);
      for (const p of S.steam) { p.y += p.v * dt; p.a += dt; p.x += Math.sin(p.a * 2) * dt * .05; } S.steam = S.steam.filter(p => p.y < 1);
    },
    drag: H.spin(view, (x, y, S) => S.A && x > S.A.x && x < S.A.x + S.A.w && y < S.A.y + S.A.h),
    badges(S, P) {
      if (P.mode === 'ion') { const [q, n, d, r, h, nm] = ION[P.ion]; return [[`${nm}離子 ${H.html(lab(P.ion))}`, `離子半徑 ${r} pm，電荷 ${q > 0 ? '+' : '−'}${Math.abs(q)}`], [`第一層約 ${n} 個水`, '實際數目會在平均值附近變動'], [q > 0 ? '水的氧端朝內' : '水的氫端朝內', q > 0 ? '氧帶 δ−，被正離子吸引' : '氫帶 δ+，被負離子吸引'], [`水合焓 ${num(h, 0)} kJ/mol`, '負號代表放熱；電荷大、離子小就放得多']]; }
      const n = S.n; return [[`${H.html('CuSO4')}·${num(n, 1)} ${H.html('H2O')}`, n > 4.95 ? '五水合硫酸銅：藍色晶體' : n < .05 ? '無水硫酸銅：白色粉末' : '部分失水，顏色變淡'], [`剩餘質量 ${num(mass(n), 1)} g`, `由 1 mol（${num(mass(5), 1)} g）開始`], [`失去水 ${num((5 - n) * MW, 1)} g`, `占原質量的 ${num((5 - n) * MW / mass(5) * 100, 1)}%`], P.wet === 'yes' ? ['加水：放熱', '水合放出能量，試管會變燙'] : ['加熱：吸熱', '要供應能量才能把水拉走']];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 400, 270, .58, .56); S.A = P.mode === 'ion' ? A : null;
      if (P.mode === 'ion') {
        const [q, n, d, r, h, nm] = ION[P.ion]; K.panel(ctx, A, `${nm}離子與第一層水合殼（可拖曳旋轉）`, '#eef7fc'); K.stage(ctx, A);
        const M = { a: [[P.ion, 0, 0, 0]], b: [] }, cx = A.x + A.w / 2, cy = A.y + 16 + A.h / 2, s = Math.min(A.w, A.h - 40) / 2 / 5.1;
        const water = (o, dir, tw, inward) => { const u = unit(cross(dir, Math.abs(dir[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), v = cross(dir, u), w = u.map((c, k) => c * Math.cos(tw) + v[k] * Math.sin(tw)), i0 = M.a.length; M.a.push(['O', ...o]); if (inward) { // 一個 O–H 直指負離子
          M.a.push(['H', ...o.map((c, k) => c - dir[k] * .96)]); const a = 104.5 * RAD; M.a.push(['H', ...o.map((c, k) => c - dir[k] * .96 * Math.cos(a) + w[k] * .96 * Math.sin(a))]); } else for (const e of [-1, 1]) M.a.push(['H', ...o.map((c, k) => c + dir[k] * .588 + e * w[k] * .759)]); M.b.push([i0, i0 + 1], [i0, i0 + 2]); };
        DIR[n].forEach((v, i) => { const k = d * (1 + .025 * Math.sin(now * 5 + i * 2.3)), w = unit(v.map((c, j) => c + .06 * Math.sin(now * 2.2 + i * 1.7 + j * 2))); water(w.map(c => c * k), w, i * 1.1 + .25 * Math.sin(now * 1.6 + i), q < 0); });
        const shellEnd = M.a.length; if (P.second) for (let i = 0; i < 14; i++) { const y = 1 - 2 * (i + .5) / 14, a = i * 2.4 + now * .08, w = [Math.sqrt(1 - y * y) * Math.cos(a), y, Math.sqrt(1 - y * y) * Math.sin(a)]; water(w.map(c => c * (d + 2.75 + .15 * Math.sin(now * 1.7 + i))), unit(w.map((c, j) => c + .7 * Math.sin(i * 3 + j + now * .5))), i, false); }
        H.mol3(ctx, M, cx, cy, s, view, { depth: .03, radius: el => el === P.ion ? r / 100 * .95 : el === 'O' ? .62 : .42, alpha: i => i < shellEnd ? 1 : .2, bond: i => i < shellEnd ? 1 : .15, label: i => i ? '' : lab(P.ion), color: i => i ? null : ICOL[P.ion] });
        g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, q > 0 ? '氧端朝向正離子' : '氫端朝向負離子');
        K.bars(ctx, B, '水合時放出的能量（kJ/mol）', Object.keys(ION).map(k => [uni(k), -ION[k][4], k === P.ion ? C.acc : '#94a3b8', String(-ION[k][4])]), 4800);
        K.panel(ctx, D, '電荷越大、離子越小，抓得越緊'); const y = H.para(ctx, `${nm}離子與水的氧相距約 ${num(d * 100, 0)} pm。`, D.x + 14, D.y + 44, D.w - 28, { size: 15 }); H.para(ctx, `${Math.abs(q)} 個電荷 ÷ 半徑 ${r} pm ＝ ${num(Math.abs(q) / r * 100)}（相對值）。這個比值越大，水合放出的能量越多。離子外面還有第二、第三層水，但排列越來越鬆散。`, D.x + 14, y + 4, D.w - 28, { size: 15 }); return;
      }
      const n = S.n, blue = n / 5, col = K.mix('#f3f4f6', '#1d6fd1', Math.min(1, blue * 1.05)); K.panel(ctx, A, P.wet === 'yes' ? '在無水硫酸銅上滴水' : '加熱五水合硫酸銅', C.soft); K.stage(ctx, A);
      // 蒸發皿與粉末
      const cx = A.x + A.w / 2, base = A.y + A.h - 92, w = Math.min(A.w * .6, 330); for (const p of S.steam) { const y = base - 40 - p.y * (base - A.y - 90); H.mol(ctx, 'H2O', cx + (p.x - .5) * w * .8, y, p.a, 9, { alpha: Math.min(1, (1 - p.y) * 2) }); }
      ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = K.mix(typeof col === 'string' && col[0] === '#' ? col : '#94a3b8', '#334155', .3); ctx.beginPath(); ctx.moveTo(cx - w * .4, base); ctx.quadraticCurveTo(cx - w * .12, base - 74, cx, base - 72); ctx.quadraticCurveTo(cx + w * .14, base - 70, cx + w * .4, base); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 46; i++) { const u = (i * .6180339) % 1 * 2 - 1, v = (i * .7548776) % 1, x = cx + u * w * .34, hh = 66 * (1 - u * u * .95) * v; ctx.fillStyle = `rgba(255,255,255,${.14 + .3 * ((i * 7) % 5) / 5})`; const z = 3 + (i % 4) * (1 + blue); ctx.beginPath(); ctx.moveTo(x, base - hh - z); ctx.lineTo(x + z, base - hh); ctx.lineTo(x, base - hh + z * .6); ctx.lineTo(x - z, base - hh); ctx.fill(); }
      ctx.fillStyle = '#e8edf3'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - w / 2, base - 8); ctx.quadraticCurveTo(cx, base + 62, cx + w / 2, base - 8); ctx.lineTo(cx + w * .42, base - 3); ctx.quadraticCurveTo(cx, base + 34, cx - w * .42, base - 3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      if (P.wet !== 'yes' && P.T > 30) for (let i = -2; i <= 2; i++) { const x = cx + i * 24, z = (14 + (P.T - 20) * .12) * (1 + .15 * Math.sin(now * 11 + i * 2)); ctx.save(); ctx.fillStyle = 'rgba(234,88,12,.75)'; ctx.beginPath(); ctx.moveTo(x - 7, A.y + A.h - 14); ctx.quadraticCurveTo(x - 7, A.y + A.h - 14 - z * .6, x, A.y + A.h - 14 - z); ctx.quadraticCurveTo(x + 7, A.y + A.h - 14 - z * .6, x + 7, A.y + A.h - 14); ctx.fill(); ctx.restore(); }
      if (P.wet === 'yes') { for (let i = 0; i < 3; i++) { const y = ((now * .9 + i / 3) % 1); if (now < 7) { ctx.save(); ctx.fillStyle = '#38a3d8'; ctx.beginPath(); ctx.arc(cx, A.y + 70 + y * (base - A.y - 146), 6, 0, K.TAU); ctx.fill(); ctx.restore(); } } if (S.heat > .1) K.text(ctx, '放熱，溫度上升', cx, base - 92, C.W, { bold: true, align: 'center', halo: true, size: 15 }); }
      g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, n > 4.95 ? '藍色晶體，含 5 個結晶水' : n < .05 ? '白色粉末，水全部離開' : P.wet === 'yes' ? '水進入晶體，顏色變回藍色' : '結晶水變成水蒸氣跑掉');
      const p = K.plot(ctx, B, { title: '1 mol 硫酸銅晶體的質量（g）', x: [20, 260], y: [150, 258], xt: '溫度（°C）', left: 48 }); p.fn(T => mass(target(T)), C.a, 2.4); [[40, 5], [86, 3], [160, 1], [238, 0]].forEach(([x, k]) => K.text(ctx, `${k} 個水`, p.X(x), p.Y(mass(k)) - 12, C.muted, { size: 12, bold: true, align: 'center', halo: true })); if (P.wet !== 'yes') { p.dot(S.Tn, mass(n), C.W, 7); K.text(ctx, `${num(S.Tn, 0)} °C`, p.X(S.Tn) + (S.Tn > 200 ? -10 : 10), p.Y(mass(n)) + (S.Tn > 200 ? -26 : 14), C.W, { size: 12, bold: true, halo: true, align: S.Tn > 200 ? 'right' : 'left' }); }
      // 銅離子周圍的水
      K.panel(ctx, D, 'Cu²⁺ 周圍的水分子'); const k = Math.min(D.h / 11.5, D.w / 22), x = D.x + D.w * .32, y = D.y + 16 + D.h / 2; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, on = Math.max(0, Math.min(1, n - 1 - i * 1 + 0)), q = 2.3 + (1 - on) * 2; if (on > .02) H.mol(ctx, 'H2O', x + Math.cos(a) * q * k, y + Math.sin(a) * q * k, a, k, { alpha: on }); }
      H.ion(ctx, x, y, k * 1.15, 'Cu^2+', blue > .3 ? '#2272c9' : '#9aa7b6'); const x2 = D.x + D.w * .72; H.mol(ctx, 'SO4^2-', x2, y - k, 0, k); H.fml(ctx, 'SO4^2-', x2, y - k * 3.9, C.ink, { align: 'center', size: 13 }); if (n > .02) { H.mol(ctx, 'H2O', x2, y + k * 2.6, -Math.PI / 2, k, { alpha: Math.min(1, n) }); K.line(ctx, [[x2 - k * .7, y + k * 1.7], [x2 - k * .9, y + k * .7]], '#0891b2', 2, [4, 3]); K.text(ctx, '第 5 個水', x2 + k * 1.6, y + k * 2.7, C.muted, { size: 12 }); }
    }
  });
  const ICOL = { Li: '#be3a86', Na: '#7c4ddb', K: '#9333c9', Mg: '#4f7d1c', Ca: '#0d8f83', Al: '#7b818c', F: '#5f9f1b', Cl: '#1f9d55' };
})();
