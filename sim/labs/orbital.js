// 原子軌域與電子組態。左：氫原子波函數 |ψ|² 的取樣點雲（可旋轉、可切片）；右上：徑向分布；右下：依能階填電子（Z = 1–36）。
// 長度單位為波耳半徑 a₀ = 52.9 pm。徑向函數省略常數，最後用數值積分歸一化。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num, TAU } = K, POS = '#2563eb', NEG = '#ea580c', view = { yaw: .5, pitch: .3 };
  const R = { '1s': r => Math.exp(-r), '2s': r => (2 - r) * Math.exp(-r / 2), '2p': r => r * Math.exp(-r / 2), '3s': r => (27 - 18 * r + 2 * r * r) * Math.exp(-r / 3), '3p': r => r * (6 - r) * Math.exp(-r / 3), '3d': r => r * r * Math.exp(-r / 3) };
  const Y = { s: () => 1, pz: (x, y, z) => z, px: x => x, py: (x, y) => y, dz2: (x, y, z) => (3 * z * z - 1) / 2, dx2: (x, y) => x * x - y * y, dxy: (x, y) => 2 * x * y };
  const ORB = { '1s': ['1s', 's', 5, 0, 0], '2s': ['2s', 's', 13, 1, 0], '2pz': ['2p', 'pz', 14, 0, 1], '2px': ['2p', 'px', 14, 0, 1], '2py': ['2p', 'py', 14, 0, 1], '3s': ['3s', 's', 25, 2, 0], '3pz': ['3p', 'pz', 25, 1, 1], '3dz2': ['3d', 'dz2', 24, 0, 2], '3dx2': ['3d', 'dx2', 24, 0, 2], '3dxy': ['3d', 'dxy', 24, 0, 2] };
  const dist = Object.fromEntries(Object.entries(R).map(([k, f]) => { const n = 1200, max = 30, h = max / n, w = Array.from({ length: n + 1 }, (_, i) => (i * h * f(i * h)) ** 2); const sum = w.reduce((a, b) => a + b, 0) * h, cdf = []; let s = 0; w.forEach(v => { s += v * h / sum; cdf.push(s); }); const peak = w.indexOf(Math.max(...w)) * h; return [k, { p: r => (r * f(r)) ** 2 / sum, cdf, h, peak }]; }));
  function cloud(id, n) {
    const [rk, yk] = ORB[id], d = dist[rk], out = [];
    while (out.length < n) {
      const z = Math.random() * 2 - 1, a = Math.random() * TAU, q = Math.sqrt(1 - z * z), x = q * Math.cos(a), y = q * Math.sin(a), f = Y[yk](x, y, z); if (Math.random() > f * f) continue;
      const u = Math.random(); let lo = 0, hi = d.cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (d.cdf[m] < u) lo = m + 1; else hi = m; } const r = (lo - Math.random()) * d.h;
      out.push([x * r, z * r, y * r, f * R[rk](r) >= 0 ? 1 : -1]); // 畫面的上方是 z 軸
    }
    return out;
  }
  const ORDER = [['1s', 1], ['2s', 1], ['2p', 3], ['3s', 1], ['3p', 3], ['4s', 1], ['3d', 5], ['4p', 3]];
  function config(Z) { const o = {}; let n = Z; for (const [k, b] of ORDER) { const m = Math.min(n, b * 2); if (m) o[k] = m; n -= m; } if (Z === 24) { o['4s'] = 1; o['3d'] = 5; } if (Z === 29) { o['4s'] = 1; o['3d'] = 10; } return o; }
  const lone = (m, b) => m <= b ? m : 2 * b - m;
  function write(Z) { const o = config(Z), core = Z > 18 ? ['[Ar] ', ['3d', '4s', '4p']] : Z > 10 ? ['[Ne] ', ['3s', '3p']] : Z > 2 ? ['[He] ', ['2s', '2p']] : ['', ['1s']]; return core[0] + core[1].filter(k => o[k]).map(k => `${k}^${o[k]}`).join(' '); }

  K.define('orbital', {
    title: '原子軌域與電子組態', speed: 1, height: 560, phoneHeight: 1010,
    copy: '電子沒有固定的路線，只能說它「在哪裡出現的機率大」。左圖每一點代表量到一次電子的位置，點越密機率越大。<b>拖曳圖形可以旋轉</b>。右下角則是原子裡的電子由低能量到高能量，一格一格填進軌域。',
    legend: [[POS, '波函數為正'], [NEG, '波函數為負'], [C.acc, '徑向分布'], [C.W, '未成對電子']],
    controls: [
      { id: 'orb', label: '看哪一種軌域', options: [['1s', '1s（球形）'], ['2s', '2s（球形，1 個節面）'], ['2pz', '2p：z 方向'], ['2px', '2p：x 方向'], ['2py', '2p：y 方向'], ['3s', '3s（球形，2 個節面）'], ['3pz', '3p：z 方向'], ['3dz2', '3d：z² 型'], ['3dx2', '3d：x²−y² 型'], ['3dxy', '3d：xy 型']] },
      { id: 'n', label: '量測次數（點數）', min: 200, max: 5000, step: 200, value: 3000 },
      { id: 'Z', label: '填電子的元素', min: 1, max: 36, step: 1, value: 6, live: true, fmt: v => `${v}（${H.TABLE[v - 1].name} ${H.TABLE[v - 1].sym}）` }
    ],
    presets: [
      ['1s 與氫', { orb: '1s', Z: 1 }], ['2s 的節面', { orb: '2s', Z: 4, cut: true }], ['2p 啞鈴形與碳', { orb: '2pz', Z: 6, cut: false }], ['氮：3 個未成對', { orb: '2px', Z: 7, cut: false }],
      ['3d 花瓣形與鐵', { orb: '3dx2', Z: 26, cut: false }], ['鉻：例外', { orb: '3dxy', Z: 24, cut: false }], ['銅：例外', { orb: '3dz2', Z: 29, cut: false }]
    ],
    checks: [['cut', '只看中間切片（看得到節面）', false], ['axis', '顯示座標軸', true]],
    note: `<p><strong>講法：</strong>先把點數拉到最小再慢慢加，讓學生體會「電子雲」是很多次量測疊出來的，單獨一次只會看到一個點。按「2s 的節面」，切片後中間有一圈完全沒有點，那就是<b>節面</b>。</p>
<p><strong>填電子的三個規則：</strong>先填能量低的；一個軌域最多 2 個電子，而且自旋相反；能量相同的軌域先各填一個、自旋相同，再配對（洪德定則）。按「氮」看 3 個未成對電子。</p>
<p><strong>例外：</strong>鉻是 3d⁵4s¹、銅是 3d¹⁰4s¹，因為 4s 和 3d 能量很接近，半滿或全滿的 3d 整體能量較低。</p>
<p><strong>簡化：</strong>左圖是氫原子的軌域形狀，核電荷大的原子形狀相同但縮小很多。能階高低只畫出填入的順序，間距沒有照比例。</p>`,
    start: P => ({ pts: cloud(P.orb, P.n) }),
    step: (S, P, dt) => H.turn(view, dt, .3),
    drag: H.spin(view, (x, y, S) => S.A && x > S.A.x && x < S.A.x + S.A.w && y > S.A.y && y < S.A.y + S.A.h),
    badges(S, P) {
      const [rk, , , rn, an] = ORB[P.orb], o = config(P.Z), un = ORDER.reduce((s, [k, b]) => s + (o[k] ? lone(o[k], b) : 0), 0), e = H.TABLE[P.Z - 1];
      return [
        [`${rk} 軌域`, `最可能距離 ${num(dist[rk].peak, 1)} a₀ ＝ ${(dist[rk].peak * 52.9).toFixed(0)} pm（氫原子）`],
        [`節面 ${rn + an} 個`, `球形節面 ${rn} 個，平面或錐形節面 ${an} 個`],
        [`${e.name}：${H.html(write(P.Z))}`, P.Z === 24 || P.Z === 29 ? '不照順序的例外' : '依能量由低到高填入'],
        [`未成對電子 ${un} 個`, un ? '有磁矩，會被磁場吸引（順磁性）' : '全部配對（反磁性）']
      ];
    },
    draw(g, S, P) {
      const { ctx, compact } = g, [A, B, D] = H.areas(g, 390, 220, .54, .4); S.A = A;
      K.panel(ctx, A, `${ORB[P.orb][0]} 軌域的電子雲（可拖曳旋轉）`, C.soft);
      const cx = A.x + A.w / 2, cy = A.y + 14 + A.h / 2, ext = ORB[P.orb][2], s = (Math.min(A.w, A.h - 34) / 2 - 8) / ext;
      if (P.axis) for (const [v, t] of [[[1, 0, 0], 'x'], [[0, 1, 0], 'z'], [[0, 0, 1], 'y']]) { const p = H.rot(v.map(q => q * ext * .95), view); K.line(ctx, [[cx - p[0] * s, cy + p[1] * s], [cx + p[0] * s, cy - p[1] * s]], '#cbd5e1', 1.2); K.text(ctx, t, cx + p[0] * s * 1.03, cy - p[1] * s * 1.03, C.muted, { italic: true, bold: true, align: 'center', halo: C.soft }); }
      const a = [[], []], cutW = ext * .06; for (const p of S.pts) { const q = H.rot(p, view); if (P.cut && Math.abs(P.orb.endsWith('s') ? q[2] : p[2]) > cutW * 1.6) continue; a[p[3] > 0 ? 0 : 1].push(q); }
      for (const [i, col] of [[0, '37,99,235'], [1, '234,88,12']]) { ctx.fillStyle = `rgba(${col},${P.cut ? .8 : .5})`; for (const q of a[i]) { const z = P.cut ? 2.6 : 2 + q[2] / ext * .8; ctx.fillRect(cx + q[0] * s, cy - q[1] * s, z, z); } }
      H.ball(ctx, cx, cy, 3.5, '#111827');
      const bar = 200 / 52.9 * s; K.line(ctx, [[A.x + 16, A.y + A.h - 16], [A.x + 16 + bar, A.y + A.h - 16]], C.ink, 2.4); K.text(ctx, '200 pm', A.x + 16, A.y + A.h - 29, C.ink, { size: 12 });

      const rk = ORB[P.orb][0], d = dist[rk], pl = K.plot(ctx, B, { title: '離核多遠最常找到電子（徑向分布）', x: [0, ext], y: [0, d.p(d.peak) * 1.15], xt: '距離（a₀）', left: 18 , ystep: 9 });
      pl.fn(d.p, C.acc, 2.4); pl.v(d.peak, C.acc, [4, 4]); K.text(ctx, `最大在 ${num(d.peak, 1)} a₀`, pl.X(d.peak) + (d.peak > ext * .6 ? -8 : 8), pl.T + 10, C.acc, { size: 12, bold: true, halo: true, align: d.peak > ext * .6 ? 'right' : 'left' });

      K.panel(ctx, D, `電子怎麼填：${H.TABLE[P.Z - 1].name} ${H.TABLE[P.Z - 1].sym}（${P.Z} 個電子）`);
      const o = config(P.Z), rh = (D.h - 48) / 8, bw = Math.min(26, (D.w - 120) / 9.4), bh = Math.min(rh - 4, 24);
      ORDER.forEach(([k, b], i) => {
        const y = D.y + D.h - 14 - rh * (i + .5), l = { s: 0, p: 1.3, d: 4.5 }[k[1]], x = D.x + 62 + l * bw, m = o[k] || 0; K.text(ctx, k, x - 8, y, m ? C.ink : '#9aa7b6', { bold: true, align: 'right', size: 14 });
        for (let j = 0; j < b; j++) {
          const up = m > j, dn = m > b + j; ctx.save(); ctx.strokeStyle = m ? '#475569' : '#cbd5e1'; ctx.fillStyle = up ? '#ffffff' : '#f8fafc'; ctx.lineWidth = 1.3; ctx.fillRect(x + j * bw, y - bh / 2, bw, bh); ctx.strokeRect(x + j * bw, y - bh / 2, bw, bh); ctx.restore();
          const c = dn ? POS : C.W, z = bh * .34; if (up) arrow(ctx, x + j * bw + bw * (dn ? .32 : .5), y + z, y - z, c); if (dn) arrow(ctx, x + j * bw + bw * .68, y - z, y + z, c);
        }
      });
      g.api.drawArrow(ctx, D.x + 18, D.y + D.h - 18, D.x + 18, D.y + 44, C.muted, .9); K.text(ctx, '能量', D.x + 26, D.y + 42, C.muted, { size: 12 });
    }
  });
  function arrow(ctx, x, y0, y1, c) { const s = Math.sign(y1 - y0); K.line(ctx, [[x, y0], [x, y1]], c, 1.8); K.line(ctx, [[x - 3, y1 - s * 4], [x, y1], [x + 3, y1 - s * 4]], c, 1.8); }
})();
