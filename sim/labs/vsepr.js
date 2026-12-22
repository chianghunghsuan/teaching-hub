// 分子的立體形狀（VSEPR，價殼層電子對互斥）。鍵長（Å）與鍵角取實驗值；座標由鍵角算出，不是手調。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, RAD = Math.PI / 180, view = { yaw: .55, pitch: .22 };
  const len = v => Math.hypot(...v), unit = v => v.map(q => q / len(v)), mul = (v, k) => v.map(q => q * k);
  const pol = (b, a) => [Math.sin(b * RAD) * Math.cos(a * RAD), Math.cos(b * RAD), Math.sin(b * RAD) * Math.sin(a * RAD)]; // 與 +y 的夾角 b、方位角 a
  const star = (el, list, lp = []) => ({ a: [[el, 0, 0, 0], ...list.map(([e, d, r]) => [e, ...mul(unit(d), r)])], b: list.map((q, i) => [0, i + 1, q[3] || 1]), lp: lp.map(d => [0, unit(d)]) });
  // 三個相同配位、彼此夾角 θ、對稱軸為 +y（孤對或另一原子在上方）
  const three = (el, r, th) => { const b = 180 - Math.asin(2 / Math.sqrt(3) * Math.sin(th / 2 * RAD)) / RAD; return [0, 120, 240].map(a => [el, pol(b, a), r]); };
  const two = (el, r, th, n = 1) => [-1, 1].map(s => [el, [s * Math.sin(th / 2 * RAD), -Math.cos(th / 2 * RAD), 0], r, n]);
  const eq = [0, 120, 240].map(a => pol(90, a)), UP = [0, 1, 0], DN = [0, -1, 0];
  const ring = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 60 * RAD), 0, Math.sin(i * 60 * RAD)]);
  const T = {
    CO2: { n: '二氧化碳', M: star('C', [['O', [1, 0, 0], 1.16, 2], ['O', [-1, 0, 0], 1.16, 2]]), d: [2, 0], shape: '直線形', ang: 180, ideal: 180, mu: 0, why: '兩個 C=O 都有極性，但方向相反、完全抵消，所以整個分子沒有極性。' },
    BF3: { n: '三氟化硼', M: star('B', eq.map(d => ['F', d, 1.31])), d: [3, 0], shape: '平面三角形', ang: 120, ideal: 120, mu: 0, why: '三個 B–F 互成 120°，向量和為零。硼外層只有 6 個電子，是八隅體的例外。' },
    CH4: { n: '甲烷', M: star('C', [['H', UP, 1.09], ...three('H', 1.09, 109.47)]), d: [4, 0], shape: '正四面體', ang: 109.5, ideal: 109.5, mu: 0, why: '四對電子在立體空間裡離得最遠的排法是四面體，不是平面的十字形。' },
    NH3: { n: '氨', M: star('N', three('H', 1.01, 107), [UP]), d: [3, 1], shape: '三角錐形', ang: 107, ideal: 109.5, mu: 1.47, dir: UP, why: '有 1 對孤對電子。孤對比較胖，把三個 N–H 往下壓，鍵角由 109.5° 縮小成 107°。' },
    H2O: { n: '水', M: star('O', two('H', .96, 104.5), [[0, .6, .82], [0, .6, -.82]]), d: [2, 2], shape: '彎曲形（角形）', ang: 104.5, ideal: 109.5, mu: 1.85, dir: UP, why: '有 2 對孤對電子，鍵角壓得更小。兩個 O–H 沒有抵消，所以水是極性分子，能溶解食鹽。' },
    SO2: { n: '二氧化硫', M: star('S', two('O', 1.43, 119.5, 2), [UP]), d: [2, 1], shape: '彎曲形（角形）', ang: 119.5, ideal: 120, mu: 1.63, dir: DN, why: '和 CO2 一樣是一個中心配兩個氧，但硫多了 1 對孤對電子，所以是彎的，有極性。' },
    CH3Cl: { n: '氯甲烷', M: star('C', [['Cl', UP, 1.78], ...three('H', 1.09, 110.5)]), d: [4, 0], shape: '四面體（不對稱）', ang: 110.5, ideal: 109.5, mu: 1.9, dir: UP, why: '把甲烷的一個氫換成氯，四個方向不再相同，極性無法抵消。' },
    'NH4^+': { n: '銨離子', M: star('N', [['H', UP, 1.03], ...three('H', 1.03, 109.47)]), d: [4, 0], shape: '正四面體', ang: 109.5, ideal: 109.5, mu: 0, why: '氨的孤對電子接上一個 H^+ 就變成銨離子，鍵角回到 109.5°。' },
    PCl5: { n: '五氯化磷', M: star('P', [...eq.map(d => ['Cl', d, 2.02]), ['Cl', UP, 2.14], ['Cl', DN, 2.14]]), d: [5, 0], shape: '雙三角錐', ang: 120, ideal: 120, angT: '120°、90°', mu: 0, why: '五對電子：中間三個互成 120°，上下兩個和它們成 90°，上下的鍵比較長。' },
    SF4: { n: '四氟化硫', M: star('S', [['F', [Math.sin(50.8 * RAD), 0, -Math.cos(50.8 * RAD)], 1.55], ['F', [-Math.sin(50.8 * RAD), 0, -Math.cos(50.8 * RAD)], 1.55], ['F', [0, Math.sin(86.5 * RAD), -Math.cos(86.5 * RAD)], 1.65], ['F', [0, -Math.sin(86.5 * RAD), -Math.cos(86.5 * RAD)], 1.65]], [[0, 0, 1]]), d: [4, 1], shape: '翹翹板形', ang: 101.6, ideal: 120, angT: '101.6°、173°', mu: .63, dir: [0, 0, -1], why: '五對電子中有 1 對孤對，孤對占在比較寬敞的中間位置，把其他的鍵推彎。' },
    ClF3: { n: '三氟化氯', M: star('Cl', [['F', [0, 0, -1], 1.6], ['F', [Math.sin(87.5 * RAD), 0, -Math.cos(87.5 * RAD)], 1.7], ['F', [-Math.sin(87.5 * RAD), 0, -Math.cos(87.5 * RAD)], 1.7]], [[0, .87, .5], [0, -.87, .5]]), d: [3, 2], shape: 'T 形', ang: 87.5, ideal: 90, mu: .6, dir: [0, 0, -1], why: '五對電子中有 2 對孤對，只剩 T 字形的三個鍵。' },
    XeF2: { n: '二氟化氙', M: star('Xe', [['F', UP, 1.98], ['F', DN, 1.98]], eq), d: [2, 3], shape: '直線形', ang: 180, ideal: 180, mu: 0, why: '三對孤對電子圍在中間成一圈，兩個氟在上下，所以是直線形。' },
    SF6: { n: '六氟化硫', M: star('S', [UP, DN, [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map(d => ['F', d, 1.56])), d: [6, 0], shape: '正八面體', ang: 90, ideal: 90, mu: 0, why: '六對電子互成 90°，六個方向完全對稱。' },
    XeF4: { n: '四氟化氙', M: star('Xe', [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map(d => ['F', d, 1.95]), [UP, DN]), d: [4, 2], shape: '平面正方形', ang: 90, ideal: 90, mu: 0, why: '六對電子中有 2 對孤對，它們排在上下兩側離得最遠，四個氟就在同一平面。' },
    C2H4: { n: '乙烯', M: { a: [['C', -.67, 0, 0], ['C', .67, 0, 0], ...[[-1, 1], [-1, -1], [1, 1], [1, -1]].map(([s, t]) => ['H', s * (.67 + 1.09 * Math.cos(58.7 * RAD)), 0, t * 1.09 * Math.sin(58.7 * RAD)])], b: [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]], lp: [] }, d: [3, 0], shape: '每個碳：平面三角形', ang: 121.3, ideal: 120, angAt: [0, 1, 2], mu: 0, why: '雙鍵不能自由旋轉，六個原子都在同一平面。雙鍵的電子較多，把 H–C–H 擠小一點。' },
    C2H2: { n: '乙炔', M: { a: [['C', -.6, 0, 0], ['C', .6, 0, 0], ['H', -1.66, 0, 0], ['H', 1.66, 0, 0]], b: [[0, 1, 3], [0, 2], [1, 3]], lp: [] }, d: [2, 0], shape: '直線形', ang: 180, ideal: 180, angAt: [0, 1, 2], mu: 0, why: '參鍵算一組電子，每個碳只有 2 組電子，四個原子排成一直線。' },
    C6H6: { n: '苯', M: { a: [...ring.map(v => ['C', ...mul(v, 1.4)]), ...ring.map(v => ['H', ...mul(v, 2.49)])], b: [...ring.map((_, i) => [i, (i + 1) % 6, 1.5]), ...ring.map((_, i) => [i, i + 6])], lp: [] }, d: [3, 0], shape: '每個碳：平面三角形', ang: 120, ideal: 120, angAt: [0, 1, 5], mu: 0, why: '六個碳–碳鍵都一樣長（140 pm），介於單鍵與雙鍵之間，電子由整個環共用。' }
  };
  const sel = k => `${T[k].n} ${k.replace('^', '').replace('+', '⁺').replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d])}`;

  K.define('vsepr', {
    title: '分子的立體形狀：電子對互斥', speed: 1, height: 540, phoneHeight: 1000,
    copy: '中心原子周圍的電子對都帶負電，會盡量<b>離得越遠越好</b>，這就決定了分子的形狀。孤對電子也占位置，而且比成鍵的電子更胖。<b>拖曳分子可以旋轉</b>。',
    legend: [['#7c3aed', '孤對電子'], [C.f, '鍵角'], [C.v, '整個分子的極性（指向負端）']],
    controls: [
      { id: 'mol', label: '分子', options: Object.keys(T).map(k => [k, sel(k)]) },
      { id: 'style', label: '模型', options: [['stick', '球棍模型（看鍵角）'], ['fill', '空間填充（看實際大小）']] },
      { id: 'zoom', label: '大小', min: .6, max: 1.4, step: .05, value: 1, fmt: v => `${(v * 100).toFixed(0)}%`, live: true }
    ],
    presets: [['水 H<sub>2</sub>O', { mol: 'H2O', style: 'stick' }], ['氨 NH<sub>3</sub>', { mol: 'NH3', style: 'stick' }], ['甲烷 CH<sub>4</sub>', { mol: 'CH4', style: 'stick' }], ['二氧化碳 CO<sub>2</sub>', { mol: 'CO2', style: 'stick' }], ['六氟化硫 SF<sub>6</sub>', { mol: 'SF6', style: 'stick' }], ['苯 C<sub>6</sub>H<sub>6</sub>', { mol: 'C6H6', style: 'stick' }]],
    checks: [['lp', '顯示孤對電子', true], ['ang', '顯示鍵角', true], ['mu', '顯示極性方向', true], ['auto', '自動旋轉', true]],
    note: `<p><strong>講法：</strong>依序按甲烷、氨、水。三者中心原子都有 4 對電子，差別只在孤對：0、1、2 對。鍵角由 109.5°、107° 降到 104.5°，因為孤對電子比較胖，會把鍵往旁邊擠。</p>
<p><strong>比較 CO<sub>2</sub> 和 SO<sub>2</sub>：</strong>化學式很像，形狀卻不同。CO<sub>2</sub> 是直線，極性抵消；SO<sub>2</sub> 有孤對電子，是彎的，所以有極性。<b>有極性鍵不代表分子有極性</b>，要看形狀能不能抵消。</p>
<p><strong>數電子對：</strong>雙鍵、參鍵都只算「一組」，因為那些電子擠在同一個方向。</p>
<p><strong>畫法：</strong>綠色箭頭指向帶負電的一端（化學常用的畫法），物理課本的電偶極方向則相反。孤對電子的形狀是示意，不是實際的邊界。</p>`,
    start: () => ({}),
    step: (S, P, dt) => { if (P.auto) H.turn(view, dt, .5); },
    drag: H.spin(view, (x, y, S) => S.A && x > S.A.x && x < S.A.x + S.A.w && y < S.A.y + S.A.h),
    badges(S, P) {
      const t = T[P.mol];
      return [[`${t.n} ${H.html(P.mol)}`, `形狀：${t.shape}`], [`鍵角 ${t.angT || `${t.ang}°`}`, t.ang === t.ideal ? '和理想角度相同' : `理想角度 ${t.ideal}°`], [`${t.d[0] + t.d[1]} 組電子`, `成鍵 ${t.d[0]} 組，孤對 ${t.d[1]} 組`], P.mol === 'NH4^+' ? ['帶 +1 電荷的離子', '形狀對稱，偶極互相抵消'] : [t.mu ? `極性分子，${t.mu} D` : '非極性分子', t.mu ? '電荷分布不平均，能互相吸引得更強' : '對稱，極性互相抵消']];
    },
    draw(g, S, P) {
      const { ctx } = g, [A, B, D] = H.areas(g, 410, 240, .58, .5), t = T[P.mol], M = t.M; S.A = A;
      K.panel(ctx, A, `${t.n}的立體結構（可拖曳旋轉）`, C.soft); K.stage(ctx, A);
      const ext = Math.max(...M.a.map(a => len(a.slice(1)))) + (P.style === 'fill' ? 1.5 : .75), s = Math.min(A.w, A.h - 40) / 2 / Math.max(ext, 1.9) * P.zoom * .93, cx = A.x + A.w / 2, cy = A.y + 16 + A.h / 2;
      const [i0, i1, i2] = t.angAt || [0, 1, 2], u = unit(M.a[i1].slice(1).map((q, k) => q - M.a[i0][k + 1])), v = unit(M.a[i2].slice(1).map((q, k) => q - M.a[i0][k + 1])), o = M.a[i0].slice(1), rr = .62;
      const extra = p => {
        const out = [];
        if (P.ang && P.style === 'stick') {
          const th = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))), line = th > 3.1, w = line ? unit(Math.abs(u[1]) > .9 ? [0, 0, 1] : [u[1], -u[0], 0].map((q, k) => k === 1 && Math.abs(u[0]) > .9 ? -1 : q)) : v, pts = [];
          for (let k = 0; k <= 24; k++) { const a = th * k / 24, q = line ? u.map((c, m) => c * Math.cos(a) + w[m] * Math.sin(a)) : u.map((c, m) => (c * Math.sin(th - a) + v[m] * Math.sin(a)) / Math.sin(th)); pts.push(p(q.map((c, m) => o[m] + c * rr))); }
          const m = p((line ? w : unit(u.map((c, k) => c + v[k]))).map((c, k) => o[k] + c * rr * 1.5)); out.push([9, () => { K.line(ctx, pts, C.f, 2.6); K.text(ctx, `${t.ang}°`, m[0], m[1], C.f, { bold: true, size: 16, align: 'center', halo: true }); }]);
        }
        if (P.mu && t.mu) { const d = t.dir, a = p(d.map(q => -q * 1.1)), b = p(d.map(q => q * (1.1 + t.mu * .35))); out.push([10, () => { const off = [A.x + A.w - 60 - cx, A.y + A.h - 92 - cy], dx = b[0] - a[0], dy = b[1] - a[1], k = 74 / (s * 2.9), X = cx + off[0], Y = cy + off[1]; g.api.drawArrow(ctx, X - dx * k / 2, Y - dy * k / 2, X + dx * k / 2, Y + dy * k / 2, C.v, 1.2); K.text(ctx, '極性方向', X, A.y + A.h - 18, C.v, { size: 12, bold: true, align: 'center', halo: true }); }]); }
        return out;
      };
      H.mol3(ctx, M, cx, cy, s, view, { style: P.style, lone: P.lp && P.style === 'stick', label: (i, el) => el, extra });
      K.text(ctx, '100 pm', A.x + 16, A.y + A.h - 29, C.ink, { size: 12 }); K.line(ctx, [[A.x + 16, A.y + A.h - 15], [A.x + 16 + s, A.y + A.h - 15]], C.ink, 2.2);

      K.panel(ctx, B, '鍵角：理想與實際'); const bx = B.x + B.w * .3, by = B.y + B.h * (t.ang > 150 ? .62 : .78), L = Math.min(B.h * .5, B.w * .24);
      const fan = (a, c, w, dash) => [-1, 1].map(q => { const z = q * a / 2 * RAD, e = [bx + L * Math.sin(z), by - L * Math.cos(z)]; K.line(ctx, [[bx, by], e], c, w, dash); return e; }); fan(t.ideal, '#94a3b8', 2, [5, 4]); for (const e of fan(t.ang, C.f, 3)) H.ball(ctx, e[0], e[1], 9, H.COLOR[M.a[i1][0]]); H.ball(ctx, bx, by, 13, H.COLOR[M.a[i0][0]]);
      const tx = B.x + B.w * .6; K.text(ctx, `實際 ${t.ang}°`, tx, B.y + B.h * .32, C.f, { bold: true, size: 15 }); K.text(ctx, `理想 ${t.ideal}°`, tx, B.y + B.h * .32 + 24, C.muted, { bold: true, size: 15 }); K.text(ctx, `成鍵 ${t.d[0]} 組`, tx, B.y + B.h * .32 + 54, C.ink, {}); K.text(ctx, `孤對 ${t.d[1]} 組`, tx, B.y + B.h * .32 + 76, '#6d28d9', { bold: true });
      K.panel(ctx, D, '為什麼是這個形狀'); let y = H.para(ctx, t.why, D.x + 14, D.y + 44, D.w - 28, { size: 15 });
      const c0 = H.bySym[M.a[i0][0]], c1 = H.bySym[M.a[1][0] === M.a[0][0] ? M.a[2][0] : M.a[1][0]]; if (c0?.en && c1?.en) K.text(ctx, `電負度：${c0.sym} ${c0.en.toFixed(2)}，${c1.sym} ${c1.en.toFixed(2)}`, D.x + 14, D.y + D.h - 18, C.muted, { size: 12 });
    }
  });
})();
