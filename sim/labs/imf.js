// 分子間作用力與沸點。左：某溫度下的分子（粒子模擬，吸引力依沸點調整，屬定性示意）；右：氫化物沸點與固液氣範圍（實驗值，1 atm）。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K;
  const S0 = { H2O: { n: '水', mp: 0, bp: 100, hb: 1, r: 2.75, M: 18 }, HF: { n: '氟化氫', mp: -83.6, bp: 19.5, hb: 1, r: 2.4, M: 20 }, NH3: { n: '氨', mp: -77.7, bp: -33.3, hb: 1, r: 2.9, M: 17 }, H2S: { n: '硫化氫', mp: -85.5, bp: -60.3, dip: 1, r: 3.3, M: 34 }, HCl: { n: '氯化氫', mp: -114.2, bp: -85.1, dip: 1, r: 3, M: 36.5 }, CH4: { n: '甲烷', mp: -182.5, bp: -161.5, r: 3.2, M: 16 } };
  const SER = [['第 16 族', '#dc2f2f', [100, -60.3, -41.3, -2.2], ['H2O', 'H2S', 'H2Se', 'H2Te']], ['第 17 族', '#5f9f1b', [19.5, -85.1, -66.8, -35.4], ['HF', 'HCl', 'HBr', 'HI']], ['第 15 族', '#2f62d9', [-33.3, -87.7, -62.5, -17], ['NH3', 'PH3', 'AsH3', 'SbH3']], ['第 14 族', '#3f4a5a', [-161.5, -112, -88, -52], ['CH4', 'SiH4', 'GeH4', 'SnH4']]];
  const uni = k => k.replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]), phase = (s, T) => T < s.mp ? 0 : T < s.bp ? 1 : 2;
  function lattice(W, s, n) { // 水的固體畫成中空的六角網，其他物質畫成緊密排列
    const out = [], ice = s === S0.H2O, a = s.r * 2.02;
    if (ice) { const dx = a * Math.sqrt(3), dy = a * 1.5; for (let j = 0; out.length < n && j < 40; j++) for (let i = 0; i * dx < W.w - 2 * a && out.length < n; i++) for (const o of [0, a * .5]) out.push([a * 1.1 + i * dx + (j % 2 ? dx / 2 : 0) + (o ? dx / 2 : 0), W.h - s.r - j * dy - (o ? a * .5 : 0)]); }
    else { const m = Math.floor((W.w - 2 * s.r) / a) - 1, side = Math.min(m, Math.ceil(Math.sqrt(n * 1.8))), x0 = (W.w - side * a) / 2; for (let j = 0; out.length < n; j++) for (let i = 0; i < side && out.length < n; i++) out.push([x0 + s.r + (i + (j % 2) / 2) * a, W.h - s.r - j * a * .866]); }
    const row = ice ? out.findIndex(([, y]) => y < W.h - s.r - a * 1.2) : 0; return out.slice(0, ice ? Math.floor(n / row) * row : n);
  }
  K.define('imf', {
    title: '分子間作用力：為什麼水的沸點這麼高', speed: 1, height: 560, phoneHeight: 1000,
    copy: '沸騰時<b>斷掉的是分子和分子之間的吸引力</b>，分子內的共價鍵沒有斷。分子越重，分散力通常越強；若 H 接在 N、O、F 上，還會多出很強的<b>氫鍵</b>，沸點就特別高。',
    legend: [['#0891b2', '氫鍵（虛線）'], ['#dc2f2f', '第 16 族氫化物'], ['#5f9f1b', '第 17 族'], ['#2f62d9', '第 15 族'], ['#3f4a5a', '第 14 族']],
    controls: [
      { id: 'sub', label: '物質', options: Object.entries(S0).map(([k, v]) => [k, `${v.n} ${uni(k)}`]) },
      { id: 'T', label: '溫度', min: -200, max: 130, step: 1, value: 25, live: true, fmt: (v, P) => `${num(v, 0)} °C（${['固體', '液體', '氣體'][phase(S0[P.sub], v)]}）` }
    ],
    presets: [['室溫的水', { sub: 'H2O', T: 25 }], ['冰：中空的排列', { sub: 'H2O', T: -20 }], ['水蒸氣', { sub: 'H2O', T: 120 }], ['室溫的硫化氫', { sub: 'H2S', T: 25 }], ['甲烷要很冷才變液體', { sub: 'CH4', T: -170 }], ['液態氨', { sub: 'NH3', T: -45 }]],
    checks: [['bond', '畫出氫鍵', true]],
    note: `<p><strong>講法：</strong>水的分子量只有 18，硫化氫是 34。如果只看分子量，水應該比硫化氫更早沸騰。右圖把第 16 族的趨勢往左延伸，水的沸點「應該」只有約 −80 °C，實際卻是 100 °C，差距就來自氫鍵。</p>
<p><strong>冰為什麼浮在水上：</strong>按「冰」，每個水分子固定用氫鍵抓住鄰居，排出中空的六角網，比液態水更占空間，所以密度較小。慢慢升溫到 0 °C 以上，網子塌下來，分子反而靠得更近。</p>
<p><strong>三種作用力：</strong>分散力（所有分子都有）、偶極力（極性分子）、氫鍵（H 接在 N、O、F 上）。</p>
<p><strong>簡化：</strong>左圖是平面示意，溫度高於沸點就讓分子散開、低於熔點就排成晶體；真實的冰是立體網狀結構。右圖數據皆為 1 atm 下的實驗值。</p>`,
    start(P) { const W = H.world(), s = S0[P.sub], n = Math.round((P.sub === 'H2O' ? 82 : 66) * (W.k === 1 ? 1 : .62)); W.home = lattice(W, s, n); W.home.forEach(([x, y], i) => H.add(W, { x, y, r: s.r, a: P.sub === 'H2O' ? (i % 2 ? -Math.PI / 2 : Math.PI / 2) : 0, i })); return { W, hot: null }; },
    step(S, P, dt) {
      const s = S0[P.sub], ph = phase(s, P.T), W = S.W, Tk = P.T + 273, kT = 95 * Math.min(2.4, Tk / (s.bp + 273)), eps = ph === 2 ? 25 : 330;
      H.step(W, dt, { T: ph === 0 ? 26 * Tk / (s.mp + 273) + 2 : kT * (ph === 2 ? 1.6 : 1), g: ph === 2 ? 1 : 4, Tr: ph === 0 ? .4 : 5, range: 3.2, k: 800,
        pair(a, b, dx, dy, d) { if (ph === 0) return; const q = d - a.r - b.r; if (q > 0 && q < 3.2) { const f = eps * Math.sin(Math.PI * q / 3.2) / d; a.fx += f * dx; a.fy += f * dy; b.fx -= f * dx; b.fy -= f * dy; } if (s.hb && ph === 1 && q < 2) { const t = Math.atan2(dy, dx); a.ft -= 60 * Math.sin(a.a - t); b.ft -= 20 * Math.sin(b.a - t + .9); } },
        each(a) { if (ph === 0) { const [x, y] = W.home[a.i]; a.fx += 160 * (x - a.x); a.fy += 160 * (y - a.y); a.ft -= 90 * Math.sin(a.a - (P.sub === 'H2O' ? (a.i % 2 ? -1 : 1) * Math.PI / 2 : 0)); } else if (ph === 1) a.fy += 170; }
      });
    },
    badges(S, P) {
      const s = S0[P.sub], ph = phase(s, P.T), names = s.hb ? '分散力＋偶極力＋氫鍵' : s.dip ? '分散力＋偶極力' : '只有分散力';
      return [[`${s.n} ${H.html(P.sub)}：${['固體', '液體', '氣體'][ph]}`, ['分子在固定位置振動', '分子互相拉著，但可以滑動', '分子各自飛行，幾乎不受吸引'][ph]], [`沸點 ${num(s.bp, 1)} °C`, `熔點 ${num(s.mp, 1)} °C`], [names, s.hb ? 'H 接在 N、O、F 上，才有氫鍵' : s.dip ? '有極性，但 H 沒有接在 N、O、F 上' : '對稱、沒有極性'], [`分子量 ${s.M}`, P.sub === 'H2O' ? '比硫化氫輕，沸點卻高 160 °C' : '一般來說越重，分散力越強']];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 400, 300, .54, .56), s = S0[P.sub], W = S.W, ph = phase(s, P.T);
      K.panel(ctx, A, `${s.n}分子（${num(P.T, 0)} °C，${['固體', '液體', '氣體'][ph]}）`, ['#eef6fd', '#eef6fb', '#fbfcfe'][ph]); K.stage(ctx, A); const f = H.fit(W, A);
      if (P.bond && s.hb && ph < 2) for (let i = 0; i < W.p.length; i++) { const a = W.p[i]; for (let j = i + 1; j < W.p.length; j++) { const b = W.p[j], d = Math.hypot(a.x - b.x, a.y - b.y); if (d < (a.r + b.r) * (ph ? 1.16 : 1.12)) K.line(ctx, [[f.X(a.x), f.Y(a.y)], [f.X(b.x), f.Y(b.y)]], '#0891b2', 2.2, [4, 4]); } }
      const sc = f.s * s.r / { H2O: 1.32, HF: 1.15, NH3: 1.35, H2S: 1.6, HCl: 1.45, CH4: 1.4 }[P.sub] * .93; for (const a of W.p) H.mol(ctx, P.sub, f.X(a.x), f.Y(a.y), a.a, sc);
      if (P.bond && s.hb && ph < 2) K.text(ctx, '虛線：氫鍵', A.x + A.w - 12, A.y + 44, '#0e7490', { size: 12, bold: true, align: 'right', halo: true });

      const p = K.plot(ctx, B, { title: '氫化物的沸點（°C）', x: [1.8, 5.1], y: [-185, 125], xstep: 1, ystep: 50, xt: '', xf: v => `第 ${v} 週期`, left: 46, right: 44 });
      p.hl(P.T, C.f, `目前 ${num(P.T, 0)} °C`); p.pts([[3, -60.3], [2, -79]], '#dc2f2f', 1.6, [4, 4]); K.text(ctx, '沒有氫鍵時約 −80', p.X(2) + 6, p.Y(-79) + 13, '#dc2f2f', { size: 12, halo: true });
      for (const [, c, v, m] of SER) { p.pts(v.map((y, i) => [i + 2, y]), c, 2); v.forEach((y, i) => { const on = m[i] === P.sub; p.dot(i + 2, y, on ? C.gold : c, on ? 7.5 : 4.5); }); H.fml(ctx, m[0], p.X(2) + 9, p.Y(v[0]) + (m[0] === 'H2O' ? -3 : m[0] === 'CH4' ? 12 : -9), c, { size: 13, halo: true }); H.fml(ctx, m[3], p.X(5) + 9, p.Y(v[3]) + { HI: 2, H2Te: -5, SnH4: 7, SbH3: -1 }[m[3]], c, { size: 12, halo: true }); }

      K.panel(ctx, D, '各物質在什麼溫度是固、液、氣'); const L = Object.entries(S0), rh = (D.h - 62) / L.length, x0 = D.x + 52, x1 = D.x + D.w - 14, X = t => x0 + (t + 200) / 330 * (x1 - x0);
      L.forEach(([k, v], i) => { const y = D.y + 32 + rh * (i + .5), h = Math.min(15, rh * .66), on = k === P.sub; ctx.save(); ctx.globalAlpha = on ? 1 : .55; for (const [a, b, c] of [[-200, v.mp, '#93c5fd'], [v.mp, v.bp, '#2563eb'], [v.bp, 130, '#fde2c4']]) { ctx.fillStyle = c; ctx.fillRect(X(a), y - h / 2, X(b) - X(a), h); } ctx.restore(); H.fml(ctx, k, x0 - 8, y, on ? C.ink : C.muted, { size: 13, align: 'right', bold: on }); });
      const y0 = D.y + 32, y1 = D.y + D.h - 30; K.line(ctx, [[X(P.T), y0 - 2], [X(P.T), y1 + 2]], C.f, 2); let kx = x0; for (const [c, t] of [['#93c5fd', '固體'], ['#2563eb', '液體'], ['#fde2c4', '氣體'], [C.f, '目前溫度']]) { ctx.fillStyle = c; ctx.fillRect(kx, D.y + D.h - 20, 12, 10); K.text(ctx, t, kx + 16, D.y + D.h - 15, C.axis, { size: 12 }); kx += t.length * 12 + 30; }
    }
  });
})();
