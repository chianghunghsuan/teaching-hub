// 碰撞理論：A + B → 產物。圓盤做彈性碰撞；沿兩心連線方向的相對動能 ≥ 活化能才算有效碰撞。
// 平衡氣體中，有效碰撞的比例為 e^(−Ea/RT)，畫面下的計數可以和它比較。活化能刻意取得比一般反應小，才看得到反應。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, R = 8.314e-3, V2 = 170, CAT = .55, CA = '#2563eb', CB = '#ea580c', CP = '#15803d';
  const ea = P => P.Ea * (P.cat ? CAT : 1);

  K.define('rate', {
    title: '反應速率：碰撞理論', speed: 1, height: 560, phoneHeight: 1020,
    copy: '分子要反應，必須先<b>碰撞</b>，而且要<b>撞得夠大力</b>，能量超過活化能 E<sub>a</sub> 才行。大部分的碰撞只是彈開。升溫、增加濃度、加催化劑，分別改變了什麼？',
    legend: [[CA, '反應物 A'], [CB, '反應物 B'], [CP, '產物'], [C.gold, '有效碰撞'], ['#94a3b8', '無效碰撞']],
    controls: [
      { id: 'T', label: '溫度', min: 250, max: 600, step: 10, value: 300, fmt: v => `${v} K（${num(v - 273, 0)} °C）` },
      { id: 'n', label: 'A、B 各有幾個', min: 5, max: 40, step: 1, value: 20, fmt: v => `${v} 個` },
      { id: 'Ea', label: '活化能', min: 2, max: 20, step: .5, value: 10, fmt: v => `${v.toFixed(1)} kJ/mol` }
    ],
    presets: [['常溫', { T: 300, n: 20, Ea: 10, cat: false }], ['升溫到 450 K', { T: 450, n: 20, Ea: 10, cat: false }], ['濃度加倍', { T: 300, n: 40, Ea: 10, cat: false }], ['加催化劑', { T: 300, n: 20, Ea: 10, cat: true }], ['活化能太高', { T: 300, n: 20, Ea: 18, cat: false }]],
    checks: [['cat', '加入催化劑', false], ['ring', '標出碰撞', true]],
    note: `<p><strong>講法：</strong>先用「常溫」，數一數灰圈（彈開）和金圈（反應）各有多少，學生會發現絕大多數碰撞都沒有用。再按「升溫」，碰撞次數其實只多了約兩成，但<b>夠大力的比例</b>變成好幾倍，這才是升溫讓反應變快的主因。</p>
<p><strong>三種方法的差別：</strong>濃度加倍，是碰撞次數變多；升溫，主要是有效比例變大；催化劑，是把門檻降低。只有催化劑會改變活化能。</p>
<p><strong>能量分布圖：</strong>陰影是能量超過門檻的分子。溫度升高，曲線往右攤平，陰影變大。</p>
<p><strong>催化劑：</strong>畫面用「活化能變成 ${Math.round(CAT * 100)}%」表示它提供了另一條比較容易的路徑，催化劑本身不會被消耗。</p>
<p><strong>簡化：</strong>一般反應的活化能約 50 kJ/mol 以上，常溫下幾億次碰撞才成功一次；這裡取小了才看得到。另外沒有考慮分子撞擊的方向與逆反應。能量高的分子會先反應掉，所以門檻低、反應快時，實際比例會比理論值略低。</p>`,
    start(P) { const W = H.world(), n = P.n, s = Math.sqrt(V2 * P.T / 300); for (let i = 0; i < 2 * n; i++) { const c = H.scatter(W, 2, undefined, 40); H.add(W, { kind: i % 2, r: 2, ...c, vx: s * H.gauss(), vy: s * H.gauss() }); } return { W, n, hit: 0, eff: 0, fx: [], log: [[0, n]], done: null }; },
    step(S, P, dt, now) {
      const W = S.W, p = W.p, m = Math.max(1, Math.ceil(dt * 160)), h = dt / m, E = ea(P), kT = V2 * P.T / 300, unit = R * P.T / kT; // 模擬能量 → kJ/mol
      for (let s = 0; s < m; s++) {
        for (const a of p) { a.x += a.vx * h; a.y += a.vy * h; if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx); } if (a.x > W.w - a.r) { a.x = W.w - a.r; a.vx = -Math.abs(a.vx); } if (a.y < a.r) { a.y = a.r; a.vy = Math.abs(a.vy); } if (a.y > W.h - a.r) { a.y = W.h - a.r; a.vy = -Math.abs(a.vy); } }
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
          const a = p[i], b = p[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, D = a.r + b.r; if (d2 >= D * D) continue; const d = Math.sqrt(d2) || .01, nx = dx / d, ny = dy / d, vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, o = (D - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; if (vn <= 0) continue;
          a.vx -= vn * nx; a.vy -= vn * ny; b.vx += vn * nx; b.vy += vn * ny;
          if (a.kind + b.kind === 1 && a.kind < 2 && b.kind < 2) { S.hit++; const ok = vn * vn / 4 * unit >= E; if (ok) { S.eff++; a.kind = b.kind = 2; S.log.push([now, S.n - S.eff]); if (S.eff === S.n) S.done = now; } S.fx.push([(a.x + b.x) / 2, (a.y + b.y) / 2, now, ok]); }
        }
      }
      S.fx = S.fx.filter(q => now - q[2] < (q[3] ? .9 : .35)); S.now = now;
    },
    badges(S, P) {
      const f = Math.exp(-ea(P) / (R * P.T)), half = S.log.find(q => q[1] <= S.n / 2); return [[`碰撞 ${S.hit} 次`, 'A 與 B 相撞的次數'], [`有效碰撞 ${S.eff} 次`, `占 ${S.hit ? num(S.eff / S.hit * 100, 1) : '0'}%，理論值約 ${num(f * 100, 1)}%`], [`活化能 ${num(ea(P), 1)} kJ/mol`, P.cat ? `催化劑讓它由 ${num(P.Ea, 1)} 降下來` : '沒有催化劑'], [S.done ? `${num(S.done, 1)} 秒全部反應完` : half ? `反應一半花了 ${num(half[0], 1)} 秒` : `剩下 ${S.n - S.eff}／${S.n} 對`, '每次重新開始都會略有不同']];
    },
    draw(g, S, P) {
      const { ctx } = g, [A, B, D] = H.areas(g, 390, 300, .54, .52), W = S.W, E = ea(P); K.panel(ctx, A, '容器裡的分子', C.soft); K.stage(ctx, A); const f = H.fit(W, A), now = S.now || 0; K.line(ctx, [[f.ox, f.oy], [f.ox + W.w * f.s, f.oy], [f.ox + W.w * f.s, f.oy + W.h * f.s], [f.ox, f.oy + W.h * f.s], [f.ox, f.oy]], '#94a3b8', 1.5);
      if (P.cat) { ctx.save(); ctx.fillStyle = 'rgba(100,116,139,.18)'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(f.ox + W.w * f.s * ((i * .37 + .1) % 1), f.oy + W.h * f.s * ((i * .61 + .15) % 1), 15, 0, K.TAU); ctx.fill(); } ctx.restore(); }
      for (const p of W.p) H.ball(ctx, f.X(p.x), f.Y(p.y), p.r * f.s, [CA, CB, CP][p.kind]);
      if (P.ring) for (const [x, y, t, ok] of S.fx) { const k = (now - t) / (ok ? .9 : .35); ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k); ctx.strokeStyle = ok ? C.gold : '#94a3b8'; ctx.lineWidth = ok ? 4 : 1.8; ctx.beginPath(); ctx.arc(f.X(x), f.Y(y), (ok ? 4 + k * 6 : 3.4 + k * 2) * f.s, 0, K.TAU); ctx.stroke(); ctx.restore(); }
      const mb = (e, T) => 2 * Math.sqrt(e / Math.PI) * (R * T) ** -1.5 * Math.exp(-e / (R * T)), q = K.plot(ctx, B, { title: '分子的能量分布', x: [0, 24], y: [0, mb(R * 250 / 2, 250) * 1.12], ystep: 9, xt: 'kJ/mol', left: 18 });
      ctx.save(); ctx.fillStyle = 'rgba(202,138,4,.35)'; ctx.beginPath(); ctx.moveTo(q.X(E), q.B); for (let e = E; e <= 24; e += .2) ctx.lineTo(q.X(e), q.Y(mb(e, P.T))); ctx.lineTo(q.R, q.B); ctx.closePath(); ctx.fill(); ctx.restore(); if (P.T !== 300) { q.fn(e => mb(e, 300), '#a8b3c2', 1.6, [5, 4]); } q.fn(e => mb(e, P.T), C.acc, 2.6); q.v(E, C.gold, [5, 4]); if (P.cat) q.v(P.Ea, '#cbd5e1', [3, 5]);
      K.text(ctx, `活化能 ${num(E, 1)}`, q.X(E) + 7, q.T + 12, '#92660a', { size: 12, bold: true, halo: true }); K.text(ctx, '陰影：能量夠', q.X(E) + 7, q.T + 30, '#92660a', { size: 12, halo: true }); if (P.T !== 300 && q.X(9) < q.X(E) + 9e9) K.text(ctx, '虛線：300 K', q.R - 4, q.B - 14, C.muted, { size: 12, align: 'right', halo: true });
      const tm = Math.max(20, now * 1.05), z = K.plot(ctx, D, { title: '數量隨時間的變化', x: [0, tm], y: [0, S.n * 1.08], xt: '時間（秒）', left: 36 }), st = []; for (let i = 0; i < S.log.length; i++) { if (i) st.push([S.log[i][0], S.log[i - 1][1]]); st.push(S.log[i]); } st.push([now, S.log.at(-1)[1]]); z.pts(st, CA, 2.6); z.pts(st.map(([a, b]) => [a, S.n - b]), CP, 2.6); K.keys(ctx, z.L + 40, z.T + 4, [[CA, 'A（和 B 相同）'], [CP, '產物對數']]);
    }
  });
})();
