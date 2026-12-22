// 化學平衡：N₂O₄(g) ⇌ 2NO₂(g)，ΔH = +57.2 kJ/mol，Kp(25 °C) = 0.148（bar），用凡特何夫式換算溫度；Kc = Kp / RT。
// 速率式：正反應 kf[N₂O₄]，逆反應 kr[NO₂]²，kr = kf / Kc。kf 為配合觀看而設定，不影響平衡位置。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, N0 = .5, VMAX = 60, CA = '#64748b', CB = '#a8480f';
  const Kc = T => .148 * Math.exp(57200 / 8.314 * (1 / 298.15 - 1 / (T + 273.15))) / (.08314 * (T + 273.15)), kf = T => .16 * (1 + (T - 25) / 55);
  const eq = (N, T, V) => { const k = Kc(T) * V, b = (-k / 2 + Math.sqrt(k * k / 4 + 4 * k * N)) / 2; return [N - b / 2, b]; }; // b²/(aV)=Kc，a = N − b/2

  K.define('equil', {
    title: '化學平衡與勒沙特列原理', speed: 1, height: 560, phoneHeight: 1040,
    copy: '無色的 N<sub>2</sub>O<sub>4</sub> 會分解成紅棕色的 NO<sub>2</sub>，NO<sub>2</sub> 也會兩兩結合回去。當<b>兩個方向一樣快</b>時，濃度不再改變，這就是平衡。改變溫度或體積會打破平衡，系統再往「抵銷改變」的方向移動。',
    legend: [[CA, 'N₂O₄（無色）'], [CB, 'NO₂（紅棕色）'], [C.a, '正反應速率'], [C.W, '逆反應速率']],
    controls: [
      { id: 'from', label: '一開始的狀態', options: [['eq', '已平衡（40 °C、40 L）'], ['a', '只有 N₂O₄'], ['b', '只有 NO₂'], ['add', '平衡後再加入 NO₂']] },
      { id: 'T', label: '溫度', min: 25, max: 100, step: 1, value: 40, fmt: v => `${v} °C`, live: true },
      { id: 'V', label: '容器體積', min: 20, max: VMAX, step: 1, value: 40, fmt: v => `${v} L`, live: true }
    ],
    presets: [['從 N<sub>2</sub>O<sub>4</sub> 開始', { from: 'a', T: 40, V: 40 }], ['從 NO<sub>2</sub> 開始', { from: 'b', T: 40, V: 40 }], ['升溫：顏色變深', { from: 'eq', T: 80, V: 40 }], ['降溫：顏色變淡', { from: 'eq', T: 25, V: 40 }], ['壓縮體積', { from: 'eq', T: 40, V: 20 }], ['加入 NO<sub>2</sub>', { from: 'add', T: 40, V: 40 }]],
    checks: [['swap', '標出正在轉換的分子', true]],
    note: `<p><strong>講法：</strong>先比較前兩個按鈕：一個從 N<sub>2</sub>O<sub>4</sub> 開始、一個從 NO<sub>2</sub> 開始，原子總數相同，最後濃度一樣。平衡位置和從哪邊開始無關。</p>
<p><strong>平衡時沒有停：</strong>右下兩條速率長條等長，但都不是零。畫面上仍不斷有分子分解與結合。</p>
<p><strong>升溫：</strong>分解要吸熱，所以升溫往分解的方向移動，紅棕色加深，而且<b>平衡常數 K 也改變了</b>。這是三種改變中唯一會改變 K 的。</p>
<p><strong>壓縮：</strong>剛壓縮的瞬間 NO<sub>2</sub> 濃度變大、顏色變深，接著平衡往分子數較少的 N<sub>2</sub>O<sub>4</sub> 移動，顏色再稍微變淡，但仍比壓縮前深，因為只能「部分抵銷」。</p>
<p><strong>Q 與 K：</strong>Q 小於 K 就往右，Q 大於 K 就往左，相等就是平衡。</p>
<p><strong>簡化：</strong>時間尺度經過調整；真實的這個反應在百萬分之一秒內就達到平衡。</p>`,
    start(P) {
      let a, b; if (P.from === 'a') { a = N0; b = 0; } else if (P.from === 'b') { a = 0; b = 2 * N0; } else { [a, b] = eq(N0, 40, 40); if (P.from === 'add') b += .4; }
      const S = { a, b, N: a + b / 2, T: P.from === 'eq' ? 40 : P.T, V: P.from === 'eq' ? 40 : P.V, log: [], next: 0, swap: 0, fx: [], W: H.world({ k: 1 }) }; S.unit = N0 / (H.small() ? 16 : 26); rebuild(S); return S;
    },
    step(S, P, dt, now) {
      const hold = P.from === 'eq' || P.from === 'add' ? now < 1.5 : false; if (!hold) { S.T += (P.T - S.T) * Math.min(1, dt * 1.6); S.V += (P.V - S.V) * Math.min(1, dt * 4); }
      const n = 30, h = dt / n, k1 = kf(S.T), k2 = k1 / Kc(S.T); for (let i = 0; i < n; i++) { S.f = k1 * S.a / S.V; S.r = k2 * (S.b / S.V) ** 2; const d = (S.f - S.r) * S.V * h; S.a = Math.max(0, S.a - d); S.b = Math.max(0, S.b + 2 * d); }
      if (now >= S.next) { S.next = now + .1; S.log.push([now, S.a / S.V, S.b / S.V]); if (S.log.length > 400) S.log.shift(); }
      const W = S.W, w = W.w * S.V / VMAX; H.step(W, dt, { T: 170 * (S.T + 273) / 300, g: 1.2, k: 700, box: () => [0, 0, w, W.h] }); for (const p of W.p) p.x = Math.min(p.x, w - 1);
      const A = W.p.filter(p => p.kind === 'N2O4'), want = Math.round(S.a / S.unit); if (A.length > want) split(S, A, now); else if (A.length < want) join(S, now); else if ((S.swap += dt * S.r * S.V / S.unit * .55) > 1) { S.swap = 0; if (A.length && split(S, A, now)) join(S, now); }
      S.fx = S.fx.filter(q => now - q[2] < 1); S.now = now;
    },
    badges(S, P) {
      const A = S.a / S.V, B = S.b / S.V, k = Kc(S.T), Q = A > 1e-9 ? B * B / A : Infinity, e = Q / k, bal = Math.abs(e - 1) < .03;
      return [[bal ? '達到平衡' : e < 1 ? '往右：分解較快' : '往左：結合較快', bal ? '兩個方向仍在進行，但一樣快' : `Q ${e < 1 ? '小於' : '大於'} K`], [`[${H.html('N2O4')}] = ${num(A * 1000, 1)} mM`, '1 mM = 0.001 mol/L'], [`[${H.html('NO2')}] = ${num(B * 1000, 1)} mM`, '濃度越大，顏色越深'], [`K = ${num(k * 1000, k * 1000 < 10 ? 2 : 1)}×10<sup>−3</sup>`, `Q = ${Number.isFinite(Q) && Q < 99 ? `${num(Q * 1000, Q * 1000 < 10 ? 2 : 1)}×10<sup>−3</sup>` : '非常大'}；溫度 ${num(S.T, 0)} °C`]];
    },
    draw(g, S, P) {
      const { ctx } = g, [A, B, D] = H.areas(g, 390, 330, .54, .6), W = S.W, f = (K.panel(ctx, A, '有活塞的容器', C.soft), K.stage(ctx, A), H.fit(W, A)), w = W.w * S.V / VMAX, now = S.now || 0, c = S.b / S.V;
      ctx.save(); ctx.fillStyle = `rgba(178,72,12,${Math.min(.62, c * 17).toFixed(3)})`; ctx.fillRect(f.ox, f.oy, w * f.s, W.h * f.s); ctx.restore(); K.line(ctx, [[f.ox + W.w * f.s, f.oy], [f.ox, f.oy], [f.ox, f.oy + W.h * f.s], [f.ox + W.w * f.s, f.oy + W.h * f.s]], '#475569', 3);
      const px = f.X(w); ctx.save(); const q = ctx.createLinearGradient(px, 0, px + 14, 0); q.addColorStop(0, '#64748b'); q.addColorStop(.5, '#cbd5e1'); q.addColorStop(1, '#64748b'); ctx.fillStyle = q; ctx.fillRect(px, f.oy + 2, 14, W.h * f.s - 4); ctx.fillStyle = '#94a3b8'; ctx.fillRect(px + 14, f.oy + W.h * f.s / 2 - 6, Math.max(0, A.x + A.w - px - 14), 12); ctx.restore();
      for (const p of W.p) H.mol(ctx, p.kind, f.X(p.x), f.Y(p.y), p.a, f.A); if (P.swap) for (const [x, y, t, col] of S.fx) { const k = now - t; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.X(x), f.Y(y), (3.5 + k * 4) * f.s, 0, K.TAU); ctx.stroke(); ctx.restore(); }
      H.fml(ctx, 'N2O4 ⇌ 2NO2', A.x + A.w - 48, A.y + 17, C.ink, { size: 15, align: 'right' });
      const t0 = Math.max(0, now - 30), p = K.plot(ctx, B, { title: '濃度隨時間的變化（mM）', x: [t0, t0 + 30], y: [0, Math.max(14, ...S.log.map(l => Math.max(l[1], l[2]) * 1000)) * 1.12], xt: '時間（秒）', left: 40 }); p.pts(S.log.map(l => [l[0], l[1] * 1000]), CA, 2.6); p.pts(S.log.map(l => [l[0], l[2] * 1000]), CB, 2.6); if (S.log.length) { const l = S.log.at(-1), hi = l[1] > l[2]; H.fml(ctx, 'N2O4', Math.min(p.R - 40, p.X(l[0]) + 6), p.Y(l[1] * 1000) + (hi ? -11 : 12), CA, { size: 13, halo: true }); H.fml(ctx, 'NO2', Math.min(p.R - 34, p.X(l[0]) + 6), p.Y(l[2] * 1000) + (hi ? 12 : -11), CB, { size: 13, halo: true }); }
      const m = Math.max(S.f || 0, S.r || 0, 1e-5); K.bars(ctx, D, '兩個方向的速率', [['分解 →', S.f || 0, C.a], ['← 結合', S.r || 0, C.W]].map(([a, b, d]) => [a, b, d, `${num(b * 1000, 2)} mM/s`]), m * 1.05);
    }
  });
  function rebuild(S) { const W = S.W; W.p = []; const a = Math.round(S.a / S.unit), t = Math.round((S.a + S.b / 2) / S.unit), w = W.w * S.V / VMAX; for (let i = 0; i < a; i++) H.add(W, { kind: 'N2O4', r: 3.4, m: 2, ...H.scatter(W, 3.4, [0, 0, w, W.h], 40) }); for (let i = 0; i < (t - a) * 2; i++) H.add(W, { kind: 'NO2', r: 2.6, ...H.scatter(W, 2.6, [0, 0, w, W.h], 40) }); }
  function split(S, A, now) { const p = A[Math.floor(Math.random() * A.length)], W = S.W, c = Math.cos(p.a), s = Math.sin(p.a); W.p.splice(W.p.indexOf(p), 1); for (const k of [-1, 1]) H.add(W, { kind: 'NO2', r: 2.6, x: p.x + c * 2.2 * k, y: p.y + s * 2.2 * k, a: p.a + (k > 0 ? 0 : Math.PI), vx: c * 26 * k, vy: s * 26 * k, t: now }); S.fx.push([p.x, p.y, now, C.a]); return true; }
  function join(S, now) { const W = S.W, L = W.p.filter(p => p.kind === 'NO2' && now - (p.t ?? -9) > 1); let b = null; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const d = Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y); if (!b || d < b[0]) b = [d, L[i], L[j]]; } if (!b || b[0] > 16) return; const [, p, q] = b, x = (p.x + q.x) / 2, y = (p.y + q.y) / 2; W.p = W.p.filter(o => o !== p && o !== q); H.add(W, { kind: 'N2O4', r: 3.4, m: 2, x, y, a: Math.atan2(q.y - p.y, q.x - p.x) }); S.fx.push([x, y, now, C.W]); }
})();
