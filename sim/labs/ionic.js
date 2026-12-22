// 離子鍵：電子轉移 → 異性電相吸 → 離子晶體。晶格能與離子半徑為實驗值（Shannon 半徑，六配位）。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num, TAU } = K, view = { yaw: .6, pitch: .35 };
  const SALT = {
    NaCl: { t: '氯化鈉', a: 'Na', b: 'Cl', q: 1, sa: [2, 8, 1], sb: [2, 8, 7], ra: 102, rb: 181, U: 787, mp: 801 },
    LiF: { t: '氟化鋰', a: 'Li', b: 'F', q: 1, sa: [2, 1], sb: [2, 7], ra: 76, rb: 133, U: 1036, mp: 848 },
    KCl: { t: '氯化鉀', a: 'K', b: 'Cl', q: 1, sa: [2, 8, 8, 1], sb: [2, 8, 7], ra: 138, rb: 181, U: 717, mp: 770 },
    MgO: { t: '氧化鎂', a: 'Mg', b: 'O', q: 2, sa: [2, 8, 2], sb: [2, 6], ra: 72, rb: 140, U: 3795, mp: 2852 }
  };
  const sup = (el, q, s) => `${el}^${q > 1 ? q : ''}${s}`;
  // 轉移動畫的時間表：0–2 原子、2–4 電子搬家、4–6 靠近、之後停住
  const LOOP = { form: 10, lattice: Infinity, hit: 8 };

  K.define('ionic', {
    title: '離子鍵：電子轉移與離子晶體', speed: 1, height: 540, phoneHeight: 960,
    copy: '金屬原子把外層電子交給非金屬原子，兩邊都變成<b>電子層填滿的離子</b>，再靠正負電互相吸引。吸引力朝四面八方，所以離子會一個接一個排成晶體，沒有單獨的「一個 NaCl 分子」。',
    legend: [['#7c4ddb', '金屬（失去電子）'], ['#1f9d55', '非金屬（得到電子）'], [C.gold, '搬家的電子'], [C.W, '互相排斥'], [C.a, '互相吸引']],
    controls: [
      { id: 'mode', label: '看哪一步', options: [['form', '1 電子轉移、形成離子'], ['lattice', '2 離子晶體（立體）'], ['hit', '3 敲一下：為什麼會脆裂']] },
      { id: 'salt', label: '化合物', options: Object.entries(SALT).map(([k, v]) => [k, `${v.t} ${k}`]) },
      { id: 'gap', label: '把晶體拉開來看', min: 1, max: 2.2, step: .05, value: 1, fmt: v => v === 1 ? '緊密堆積' : `${v.toFixed(2)} 倍`, show: P => P.mode === 'lattice', live: true }
    ],
    presets: [['鈉與氯：給 1 個電子', { mode: 'form', salt: 'NaCl' }], ['鎂與氧：給 2 個電子', { mode: 'form', salt: 'MgO' }], ['食鹽晶體', { mode: 'lattice', salt: 'NaCl', gap: 1 }], ['拉開看配位', { mode: 'lattice', salt: 'NaCl', gap: 1.8 }], ['敲裂晶體', { mode: 'hit', salt: 'NaCl' }]],
    checks: [['near', '標出中心離子的 6 個鄰居', true]],
    note: `<p><strong>講法：</strong>按「鈉與氯」，請學生數兩邊最外層的電子：鈉 1 個、氯 7 個。搬走 1 個之後，兩邊最外層都是 8 個。接著按「食鹽晶體」，問「哪一個氯是屬於這個鈉的？」答案是每個 Na<sup>+</sup> 周圍有 6 個 Cl<sup>−</sup>，每個 Cl<sup>−</sup> 周圍也有 6 個 Na<sup>+</sup>，所以 NaCl 是<b>最簡式</b>，不是分子式。</p>
<p><strong>大小變化：</strong>鈉失去整層電子，離子變小；氯多了電子互相排斥，離子變大。</p>
<p><strong>為什麼又硬又脆：</strong>敲擊讓一層離子滑動一格，同性電剛好對在一起，互相排斥就裂開。金屬的電子可以流動，滑動後仍然黏得住，所以金屬能敲成薄片。</p>
<p><strong>晶格能：</strong>電荷越大、離子越小，吸引越強。氧化鎂是 +2 與 −2，晶格能約為氯化鈉的 5 倍，熔點也高很多。</p>`,
    start: () => ({}),
    loop: (S, P) => LOOP[P.mode],
    step: (S, P, dt) => H.turn(view, dt, .3),
    drag: H.spin(view, (x, y, S) => S.A && x > S.A.x && x < S.A.x + S.A.w && y < S.A.y + S.A.h),
    badges(S, P) {
      const s = SALT[P.salt], n = s.q;
      return [
        [`${s.t} ${H.html(P.salt)}`, `${H.html(sup(s.a, n, '+'))} 與 ${H.html(sup(s.b, n, '-'))}，數量 1：1`],
        [`轉移 ${n} 個電子`, `${H.bySym[s.a].name}：${s.sa.join('、')} → ${s.sa.slice(0, -1).join('、')}`],
        [`晶格能 ${s.U} kJ/mol`, '把 1 mol 晶體拆成氣態離子所需的能量'],
        [`熔點 ${s.mp} °C`, `離子中心距離約 ${s.ra + s.rb} pm`]
      ];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 400, 260), s = SALT[P.salt], ca = H.COLOR[s.a], cb = H.COLOR[s.b]; S.A = P.mode === 'lattice' ? A : null;
      K.panel(ctx, A, { form: '電子從金屬搬到非金屬', lattice: '離子晶體（可拖曳旋轉）', hit: '晶體受到側向敲擊' }[P.mode], C.soft); K.stage(ctx, A);
      if (P.mode === 'form') {
        const t = now, mv = H.ease((t - 2) / 2), go = H.ease((t - 4.4) / 1.6), cy = A.y + A.h / 2 - 6, u = Math.min(A.w / 100, (A.h - 90) / 60), da = 28 - go * 10.5, xa = A.x + A.w / 2 - da * u, xb = A.x + A.w / 2 + da * u;
        const ion = mv >= 1, shell = (x, sh, el, col, dir) => {
          const n = sh.length, z = sh.reduce((a, b) => a + b, 0); K.disc(ctx, x, cy, 5.2 * u, col); H.fml(ctx, el, x, cy, '#fff', { align: 'center', size: Math.max(12, 3.6 * u), halo: K.mix(col, '#0f172a', .3) });
          sh.forEach((c, i) => {
            const last = i === n - 1, r = (7.4 + i * (n > 3 ? 3.3 : 4.2)) * u, fade = dir < 0 && last ? 1 - mv : 1; ctx.save(); ctx.strokeStyle = last ? C.gold : '#b8c4d3'; ctx.globalAlpha = Math.max(.12, fade); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.stroke(); ctx.restore();
            const cap = i ? 8 : 2, rot = last ? 0 : now * (.5 - i * .15);
            for (let j = 0; j < c; j++) { const a = dir < 0 && last ? (c === 1 ? 0 : (j ? 1 : -1) * .5) : last ? Math.PI + (j - (cap - 1) / 2 + (c < cap ? (cap - c) / 2 : 0)) / cap * TAU + (c < cap ? Math.PI / cap * 0 : 0) : j / c * TAU + rot;
              if (dir < 0 && last) { // 搬家的電子：飛到非金屬最外層的空位
                const m = s.sb.length, rb = (7.4 + (m - 1) * (m > 3 ? 3.3 : 4.2)) * u, gap = 8 - s.sb.at(-1), b = Math.PI + (j - (gap - 1) / 2) / 8 * TAU, x1 = xb + rb * Math.cos(b), y1 = cy + rb * Math.sin(b), x0 = x + r * Math.cos(a), y0 = cy + r * Math.sin(a); H.ball(ctx, x0 + (x1 - x0) * mv, y0 + (y1 - y0) * mv - Math.sin(mv * Math.PI) * 9 * u * (j ? -1 : 1), 1.5 * u, C.gold);
              } else { const gap = 8 - c, b = dir > 0 && last ? Math.PI + (j + gap - (gap - 1) / 2) / 8 * TAU : a; H.ball(ctx, x + r * Math.cos(b), cy + r * Math.sin(b), 1.35 * u, col); } }
          });
          return z;
        };
        shell(xb, s.sb, s.b, cb, 1); shell(xa, s.sa, s.a, ca, -1);
        const y1 = A.y + A.h - 58, qa = ion ? sup(s.a, s.q, '+') : s.a, qb = ion ? sup(s.b, s.q, '-') : s.b; H.fml(ctx, `${qa}  （${(ion ? s.sa.slice(0, -1) : s.sa).join('、')}）`, xa, y1, ca, { align: 'center', size: 15 }); H.fml(ctx, `${qb}  （${(ion ? [...s.sb.slice(0, -1), 8] : s.sb).join('、')}）`, xb, y1, cb, { align: 'center', size: 15 });
        if (ion && go < 1) { const L = 5 * u; K.vec(g, xa + 7 * u, cy - 24 * u, L * 1.6, 0, C.a, '吸引'); K.vec(g, xb - 7 * u, cy - 24 * u, -L * 1.6, 0, C.a); }
        g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, t < 2 ? '兩個中性原子' : t < 4 ? `${H.bySym[s.a].name}交出 ${s.q} 個電子` : t < 6 ? '帶相反電，互相吸引' : '離子鍵形成，兩邊外層都填滿');
      } else if (P.mode === 'lattice') {
        const n = 4, d = (s.ra + s.rb) / 100, ext = 1.5 * d, a = [], sc = Math.min(A.w, A.h - 40) / (ext * 2 + 4) / (1 + (P.gap - 1) * .85) * .9; let mid = -1;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { if (i === 1 && j === 1 && k === 1) mid = a.length; a.push([(i + j + k) % 2 ? s.a : s.b, ...[i, j, k].map(v => (v - 1.5) * d * P.gap)]); }
        const M = { a, b: [] }, c = a[mid], near = a.map((q, i) => Math.abs(Math.hypot(q[1] - c[1], q[2] - c[2], q[3] - c[3]) - d * P.gap) < .01), hot = P.near && P.gap > 1.2; if (P.gap > 1.12) a.forEach((q, i) => a.forEach((r, j) => { if (j > i && Math.abs(Math.hypot(q[1] - r[1], q[2] - r[2], q[3] - r[3]) - d * P.gap) < .01) M.b.push([i, j]); }));
        H.mol3(ctx, M, A.x + A.w / 2, A.y + 14 + A.h / 2, sc, view, { depth: .02, bond: (i, j) => !hot || i === mid || j === mid ? 1 : .16, radius: el => (el === s.a ? s.ra : s.rb) / 100, alpha: i => !hot || i === mid || near[i] ? 1 : .22, label: (i, el) => (P.gap > 1.4 && (!hot || i === mid || near[i])) ? sup(el, s.q, el === s.a ? '+' : '-') : '' });
        g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, P.gap > 1.2 && P.near ? '每個離子周圍有 6 個相反電荷的離子' : '球的大小照離子半徑比例'); if (P.gap <= 1.2 && P.near) K.text(ctx, '把滑桿拉開，看中間的配位', A.x + A.w / 2, A.y + A.h - 15, C.muted, { size: 12, align: 'center' });
      } else {
        const cols = g.compact ? 7 : 9, r = Math.min((A.w - 90) / (cols + 1.5), (A.h - 120) / 7) / 2, sl = H.ease((now - 1.5) / 1), sp = H.ease((now - 3) / 1.6), x0 = A.x + A.w / 2 - cols * r, cy = A.y + 20 + A.h / 2;
        for (let i = 0; i < 6; i++) for (let j = 0; j < cols; j++) { const up = i < 3, pos = (i + j) % 2, x = x0 + r + j * 2 * r + (up ? sl * 2 * r : 0) - (up ? 0 : 0), y = cy + (i - 2.5) * 2 * r + (up ? -1 : 1) * sp * r * 1.5; H.ion(ctx, x, y, r * (pos ? .8 : .98), sup(pos ? s.a : s.b, s.q, pos ? '+' : '-'), pos ? ca : cb); }
        if (now > .4 && now < 2.6) K.vec(g, x0 - 38 - (1 - Math.min(1, (now - .4) / 1)) * 24, cy - 3 * r, 40, 0, C.f, '', { scale: 1.4 }); const y = cy;
        if (sl >= 1 && now < 4.8) for (let j = 1; j < cols; j += 2) { K.vec(g, x0 + r + j * 2 * r, y - 2, 0, -r * 1.1, C.W); K.vec(g, x0 + r + j * 2 * r, y + 2, 0, r * 1.1, C.W); }
        g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, now < 1.5 ? '正負相鄰，互相吸引' : now < 3 ? '上半部滑動了一格' : '同性電對在一起：互相排斥而裂開');
      }
      const L = Object.entries(SALT); K.bars(ctx, B, '晶格能（kJ/mol）：電荷大、離子小就強', L.map(([k, v]) => [k, v.U, k === P.salt ? C.acc : '#94a3b8', String(v.U)]), 3900);
      K.panel(ctx, D, '原子變成離子後的大小（同一比例）'); const e = H.bySym, items = [[s.a, e[s.a].r, ca], [sup(s.a, s.q, '+'), s.ra, ca], [s.b, e[s.b].r, cb], [sup(s.b, s.q, '-'), s.rb, cb]], max = 203, k = Math.min((D.h - 84) / 2 / max, (D.w - 40) / 8.6 / max * 1.02), w = (D.w - 20) / 4;
      items.forEach(([t, r, c], i) => { const x = D.x + 10 + w * (i + .5), y = D.y + 34 + (D.h - 78) / 2; H.ball(ctx, x, y, Math.max(5, r * k), c); H.fml(ctx, t, x, D.y + D.h - 32, c, { align: 'center', size: 14 }); K.text(ctx, `${r} pm`, x, D.y + D.h - 14, C.muted, { size: 12, align: 'center' }); });
      for (const i of [1, 3]) { const x = D.x + 10 + w * i, y = D.y + 34 + (D.h - 78) / 2; g.api.drawArrow(ctx, x - 9, y, x + 9, y, C.axis, .8); }
    }
  });
})();
