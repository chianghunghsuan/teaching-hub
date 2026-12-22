// 原子結構：質子決定元素、中子決定同位素、電子決定離子。Z = 1–20，電子依 2、8、8、2 排進殼層。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num, TAU } = K;
  // 天然存在且視為穩定的核種（中子數）；鈣-48 半衰期約 10¹⁹ 年，歸入穩定
  const STABLE = [[], [0, 1], [1, 2], [3, 4], [5], [5, 6], [6, 7], [7, 8], [8, 9, 10], [10], [10, 11, 12], [12], [12, 13, 14], [14], [14, 15, 16], [16], [16, 17, 18, 20], [18, 20], [18, 20, 22], [20, 22], [20, 22, 23, 24, 26, 28]];
  const PRO = '#dc2f2f', NEU = '#8a97a8', ELE = '#2563eb', CAP = [2, 8, 8, 2], NOBLE = { 2: 'He', 10: 'Ne', 18: 'Ar' };
  const ne = P => Math.max(0, Math.min(20, P.Z - P.q));
  const shells = n => CAP.map(c => { const k = Math.min(c, n); n -= k; return k; }).filter(k => k);
  const chg = q => q ? `${Math.abs(q) > 1 ? Math.abs(q) : ''}${q > 0 ? '+' : '-'}` : '';
  const name = (Z, q) => H.TABLE[Z - 1].sym + (q ? `^${chg(q)}` : '');

  K.define('atom', {
    title: '原子結構：質子、中子與電子', speed: 1, height: 540, phoneHeight: 930,
    copy: '自己組一個原子。<b>質子數</b>決定它是哪一種元素，<b>中子數</b>不同就是同位素，<b>電子數</b>和質子數不同就變成離子。質量幾乎全部集中在原子核，體積則由電子占據。',
    legend: [[PRO, '質子（+1）'], [NEU, '中子（不帶電）'], [ELE, '電子（−1）'], [C.gold, '最外層：價電子']],
    controls: [
      { id: 'Z', label: '質子數（原子序）', min: 1, max: 20, step: 1, value: 6, fmt: v => `${v}（${H.TABLE[v - 1].name} ${H.TABLE[v - 1].sym}）` },
      { id: 'N', label: '中子數', min: 0, max: 28, step: 1, value: 6 },
      { id: 'q', label: '離子電荷', min: -3, max: 3, step: 1, value: 0, fmt: (v, P) => { const q = P.Z - ne(P); return q ? `${q > 0 ? '+' : '−'}${Math.abs(q)}（${q > 0 ? '失去' : '得到'} ${Math.abs(q)} 個電子）` : '0（中性原子）'; } },
      { id: 'view', label: '電子的畫法', options: [['shell', '殼層模型（好數電子）'], ['cloud', '電子雲（較接近真實）']] }
    ],
    presets: [
      ['碳-12', { Z: 6, N: 6, q: 0, view: 'shell' }], ['碳-14（同位素）', { Z: 6, N: 8, q: 0, view: 'shell' }], ['氫-1', { Z: 1, N: 0, q: 0, view: 'cloud' }],
      ['鈉原子 Na', { Z: 11, N: 12, q: 0, view: 'shell' }], ['鈉離子 Na<sup>+</sup>', { Z: 11, N: 12, q: 1, view: 'shell' }], ['氯離子 Cl<sup>−</sup>', { Z: 17, N: 18, q: -1, view: 'shell' }], ['鈣-40', { Z: 20, N: 20, q: 0, view: 'shell' }]
    ],
    checks: [['val', '標出價電子', true]],
    note: `<p><strong>講法：</strong>先按「碳-12」，只改中子數，元素名稱不變，變的是質量數，這就是<b>同位素</b>；只改質子數，元素馬上換掉；只改電荷，原子核完全沒動，變成<b>離子</b>。接著按「鈉原子」和「鈉離子」：失去最外層那 1 個電子後，電子排列和氖相同。</p>
<p><strong>核種圖：</strong>右上的灰點是天然的穩定核種。較輕的元素落在「中子數＝質子數」附近，重一點就需要多一些中子。把中子數拉離灰點，原子核會不穩定而衰變。</p>
<p><strong>比例提醒：</strong>畫面把原子核放大了非常多。若原子放大到一座棒球場，原子核只有一粒米大小。</p>
<p><strong>簡化：</strong>殼層模型只是方便數電子的畫法，電子並沒有沿著圓形軌道跑；切到「電子雲」看較接近真實的分布。</p>`,
    start: () => ({ pts: Array.from({ length: 1500 }, () => [Math.random() * TAU, H.gauss(), Math.random()]) }),
    badges(S, P) {
      const n = ne(P), q = P.Z - n, e = H.TABLE[P.Z - 1], st = STABLE[P.Z], ok = st.includes(P.N), sh = shells(n), gap = P.N < st[0] ? '中子太少' : P.N > st.at(-1) ? '中子太多' : '';
      return [
        [`${e.name}${q ? '離子' : ''} ${H.html(name(P.Z, q))}`, `原子序 ${P.Z}，質量數 A = ${P.Z} + ${P.N} = ${P.Z + P.N}`],
        [`電子 ${n} 個：${sh.join('、') || '沒有電子'}`, NOBLE[n] && q ? `排列和${H.bySym[NOBLE[n]].name}（${NOBLE[n]}）相同，很穩定` : n ? `最外層有 ${sh.at(-1)} 個電子` : '只剩原子核'],
        [q ? `總電荷 ${q > 0 ? '+' : '−'}${Math.abs(q)}` : '電中性', `質子 +${P.Z}，電子 −${n}`],
        [ok ? '原子核穩定' : '原子核不穩定', ok ? '天然存在的穩定核種' : P.Z === 19 && P.N === 21 ? '鉀-40：半衰期約 12.5 億年' : gap ? `${gap}，會衰變或無法形成` : '會衰變成其他核種', !ok]
      ];
    },
    draw(g, S, P) {
      const { ctx, compact, now } = g, [A, B, D] = H.areas(g, 400, 270), n = ne(P), sh = shells(n), q = P.Z - n;
      K.panel(ctx, A, P.view === 'shell' ? '殼層模型（原子核放大畫）' : '電子雲（點越密，電子越常出現）', C.soft);
      const cx = A.x + A.w / 2, cy = A.y + 14 + A.h / 2, R = Math.min(A.w, A.h - 40) / 2 - 16, tot = P.Z + P.N, nr = Math.max(4, Math.min(11, R * .2 / Math.sqrt(tot) * 1.2)), core = nr * 1.12 * Math.sqrt(tot) + nr;
      const rad = i => core + 22 + (R - core - 22) * (sh.length === 1 ? .45 : i / (sh.length - 1)), last = sh.length - 1;
      if (P.view === 'cloud') {
        const total = n || 1; let k = 0;
        sh.forEach((c, i) => { const m = Math.round(S.pts.length * c / total), hot = P.val && i === last; ctx.fillStyle = hot ? 'rgba(202,138,4,.62)' : 'rgba(37,99,235,.5)'; for (let j = 0; j < m && k < S.pts.length; j++, k++) { const [a, z] = S.pts[k], r = Math.abs(rad(i) * .86 + z * R * .085); ctx.fillRect(cx + r * Math.cos(a) - 1, cy + r * Math.sin(a) - 1, 2.4, 2.4); } });
      } else sh.forEach((c, i) => {
        const r = rad(i), hot = P.val && i === last; ctx.save(); ctx.strokeStyle = hot ? C.gold : '#b8c4d3'; ctx.lineWidth = hot ? 2 : 1.3; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); ctx.restore();
        for (let j = 0; j < c; j++) { const a = now * (.9 - i * .17) * (i % 2 ? -1 : 1) + j / c * TAU; H.ball(ctx, cx + r * Math.cos(a), cy + r * Math.sin(a), 7, hot ? C.gold : ELE); }
      });
      // 原子核：由內往外的螺旋排列，質子與中子平均混合
      let used = 0; for (let i = 0; i < tot; i++) { const r = nr * 1.12 * Math.sqrt(i), a = i * 2.39996, want = Math.round((i + 1) * P.Z / tot), pr = want > used; if (pr) used++; H.ball(ctx, cx + r * Math.cos(a), cy + r * Math.sin(a), nr, pr ? PRO : NEU); }
      K.text(ctx, `原子核：${P.Z} 質子、${P.N} 中子`, cx, cy + core + 11, C.ink, { size: 12, bold: true, align: 'center', halo: true });
      // 核種符號
      const bx = A.x + 14, by = A.y + 36; ctx.save(); ctx.font = `700 30px ${K.FONT}`; const sw = ctx.measureText(H.TABLE[P.Z - 1].sym).width; ctx.restore();
      K.text(ctx, String(P.Z + P.N), bx + 24, by + 9, C.ink, { size: 14, bold: true, align: 'right' }); K.text(ctx, String(P.Z), bx + 24, by + 33, PRO, { size: 14, bold: true, align: 'right' });
      K.text(ctx, H.TABLE[P.Z - 1].sym, bx + 27, by + 22, C.ink, { size: 30, bold: true }); if (q) K.text(ctx, chg(q).replace('-', '−'), bx + 30 + sw, by + 9, ELE, { size: 15, bold: true });

      const p = K.plot(ctx, B, { title: '核種圖：灰點為穩定核種', x: [0, 21], y: [0, 29], xstep: 5, ystep: 5, xt: '質子數', left: 40 });
      p.fn(x => x, '#cbd5e1', 1.4, [5, 4]); STABLE.forEach((l, z) => l.forEach(m => p.dot(z, m, '#64748b', 4)));
      K.text(ctx, '虛線：中子數＝質子數', p.R - 4, p.B - 12, C.muted, { size: 12, align: 'right' }); K.text(ctx, '中子數', p.L + 6, p.T + 4, C.axis, { size: 12 }); p.dot(P.Z, P.N, STABLE[P.Z].includes(P.N) ? C.v : C.W, 7);
      const me = p.Y(P.N); K.text(ctx, `${H.TABLE[P.Z - 1].name}-${P.Z + P.N}`, p.X(P.Z) + (P.Z > 15 ? -12 : 12), me, STABLE[P.Z].includes(P.N) ? C.v : C.W, { bold: true, halo: true, align: P.Z > 15 ? 'right' : 'left' });

      const u = .5 + .5 * Math.sin(now * 2); K.panel(ctx, D, '質量與電荷從哪裡來');
      const rows = [['質子', P.Z, PRO, `質量 ${num(P.Z * 1.0073, 2)} u，電荷 +${P.Z}`], ['中子', P.N, NEU, `質量 ${num(P.N * 1.0087, 2)} u，電荷 0`], ['電子', n, ELE, `質量 ${num(n * .000549, 4)} u，電荷 −${n}`]], rh = (D.h - 62) / 3;
      rows.forEach(([t, m, c, s], i) => { const y = D.y + 34 + rh * (i + .5); H.ball(ctx, D.x + 22, y, 8, c); K.text(ctx, `${t} ${m} 個`, D.x + 38, y, c, { bold: true }); K.text(ctx, s, D.x + D.w - 12, y, C.ink, { align: 'right', size: 13 }); });
      K.text(ctx, `電子質量只占全部的 ${(n * .000549 / (P.Z * 1.0073 + P.N * 1.0087) * 100).toFixed(3)}%`, D.x + D.w / 2, D.y + D.h - 15, K.mix('#64748b', '#1f2933', u * .3), { size: 12, align: 'center' });
    }
  });
})();
