// 週期表與週期性：前 36 號元素。點元素看資料，切換性質看同週期、同族的變化。
// 資料：共價半徑（Cordero 2008）、第一游離能、電負度（Pauling，惰性氣體不列）。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C } = K, T = H.TABLE;
  const place = z => z === 1 ? [1, 1] : z === 2 ? [1, 18] : z <= 4 ? [2, z - 2] : z <= 10 ? [2, z + 8] : z <= 12 ? [3, z - 10] : z <= 18 ? [3, z] : [4, z - 18]; // [週期, 族]
  const kind = z => { const [, g] = place(z); return z === 1 ? 'nonmetal' : g === 18 ? 'noble' : g === 17 ? 'halogen' : g === 1 ? 'alkali' : g === 2 ? 'earth' : g >= 3 && g <= 12 ? 'trans' : [5, 14, 32, 33].includes(z) ? 'semi' : [13, 31].includes(z) ? 'metal' : 'nonmetal'; };
  const KIND = { alkali: ['鹼金屬', '#fecaca', '#991b1b'], earth: ['鹼土金屬', '#fed7aa', '#9a3412'], trans: ['過渡金屬', '#fde68a', '#854d0e'], metal: ['其他金屬', '#d9e2ec', '#334155'], semi: ['類金屬', '#c7e8dc', '#115e59'], nonmetal: ['非金屬', '#bfdbfe', '#1e40af'], halogen: ['鹵素', '#bbf7d0', '#166534'], noble: ['惰性氣體', '#ddd6fe', '#5b21b6'] };
  const PROP = {
    kind: ['元素分類', '', null], r: ['原子半徑', ' pm', '#0f766e', '同週期往右變小：核電荷變大，把電子拉得更近；同族往下變大：多了一層電子'],
    ie: ['第一游離能', ' kJ/mol', '#be123c', '同週期往右大致變大：電子被抓得更緊；同族往下變小：外層電子離核較遠'], en: ['電負度', '', '#7c3aed', '同週期往右變大，同族往下變小；氟最大（3.98）']
  };
  const val = e => { const [, g] = place(e.z); return e.z === 2 ? 2 : g <= 2 ? g : g >= 13 ? g - 10 : null; };
  const hit = (S, x, y) => S.cells?.find(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);

  K.define('periodic', {
    title: '週期表與元素的週期性', speed: 1, height: 590, phoneHeight: 640,
    copy: '<b>直接點週期表上的元素</b>。同一直行（族）的價電子數相同，所以化學性質相近；同一橫列（週期）的電子層數相同。切換「顯示的性質」，看半徑、游離能和電負度怎麼重複變化。',
    legend: [['#0f766e', '原子半徑'], ['#be123c', '第一游離能'], ['#7c3aed', '電負度'], [C.gold, '選取的元素']],
    controls: [
      { id: 'prop', label: '顯示的性質', options: [['r', '原子半徑'], ['ie', '第一游離能'], ['en', '電負度'], ['kind', '元素分類']] },
      { id: 'Z', label: '選取的元素', min: 1, max: 36, step: 1, value: 11, fmt: v => `${v}（${T[v - 1].name} ${T[v - 1].sym}）` }
    ],
    presets: [['半徑：鈉', { prop: 'r', Z: 11 }], ['半徑：鉀', { prop: 'r', Z: 19 }], ['游離能：氦最大', { prop: 'ie', Z: 2 }], ['游離能的小轉折：氧', { prop: 'ie', Z: 8 }], ['電負度：氟最大', { prop: 'en', Z: 9 }], ['分類：鹵素', { prop: 'kind', Z: 17 }]],
    checks: [['same', '標出同族與同週期', true]],
    note: `<p><strong>講法：</strong>先選「原子半徑」，從鈉往右一個一個點到氬，圓越來越小，但電子其實越來越多。學生常以為電子多就比較大，關鍵在於<b>電子層數沒變、核電荷卻增加</b>。再點鋰、鈉、鉀，看同族往下變大。</p>
<p><strong>下方折線圖：</strong>每隔一段就重複一次高低，這就是「週期性」。游離能的高峰都是惰性氣體，低谷都是鹼金屬。</p>
<p><strong>兩個小轉折：</strong>鈹→硼：硼的電子進入能量較高的 2p；氮→氧：氧的 2p 開始有成對電子，互相排斥，比較容易拿走。</p>
<p><strong>資料：</strong>半徑為共價半徑；不同定義的半徑數字會不同，趨勢相同。惰性氣體很少形成化合物，沒有列出電負度。</p>`,
    start: () => ({}),
    drag: { pick: (x, y, S) => hit(S, x, y) || null, tap: (c, S, P, put) => put('Z', c.z), move(c, x, y, S, P, put) { const n = hit(S, x, y); if (n && n.z !== P.Z) put('Z', n.z); } },
    badges(S, P) {
      const e = T[P.Z - 1], [per, grp] = place(P.Z), v = val(e), K2 = KIND[kind(P.Z)];
      return [
        [`${e.name} ${e.sym}（${P.Z} 號）`, `原子量 ${e.mass}，${K2[0]}`],
        [`第 ${per} 週期，第 ${grp} 族`, v ? `電子有 ${per} 層，價電子 ${v} 個` : `電子有 ${per} 層；過渡金屬常有多種價數`],
        [`半徑 ${e.r} pm`, `第一游離能 ${e.ie} kJ/mol`],
        [e.en ? `電負度 ${e.en.toFixed(2)}` : '電負度不列', e.en ? (e.en > 2.8 ? '很會搶電子' : e.en < 1.1 ? '容易失去電子' : '介於中間') : '惰性氣體不易形成化學鍵']
      ];
    },
    draw(g, S, P) {
      const { ctx, w, h, compact } = g, p = 10, A = { x: p, y: p, w: w - 20, h: compact ? 262 : 300 }, B = { x: p, y: A.h + 20, w: w - 20, h: h - A.h - 30 };
      const pr = PROP[P.prop], cw = (A.w - 16) / 18, ch = (A.h - (compact ? 70 : 66)) / 4, x0 = A.x + 8, y0 = A.y + (compact ? 50 : 48), me = place(P.Z);
      K.panel(ctx, A, compact ? `週期表：${pr[0]}` : `週期表（前 36 號元素）：${pr[0]}`, C.soft);
      const all = T.map(e => e[P.prop]).filter(v => v > 0), lo = Math.min(...all), hi = Math.max(...all); S.cells = [];
      for (let i = 1; i <= 18; i++) if (!compact || i <= 2 || i >= 13) K.text(ctx, String(i), x0 + cw * (i - .5), y0 - 9, P.same && i === me[1] ? C.gold : C.muted, { size: 12, align: 'center', bold: i === me[1] });
      for (const e of T) {
        const [per, grp] = place(e.z), x = x0 + cw * (grp - 1), y = y0 + ch * (per - 1), v = e[P.prop], on = e.z === P.Z, rel = P.same && (per === me[0] || grp === me[1]); S.cells.push({ x, y, w: cw, h: ch, z: e.z });
        const f = P.prop === 'kind' ? null : v > 0 ? (v - lo) / (hi - lo) : -1, fill = P.prop === 'kind' ? KIND[kind(e.z)][1] : f < 0 ? '#eef2f6' : K.mix('#f6f9fc', pr[2], .06 + f * .62), dark = f !== null && f > .55;
        ctx.save(); ctx.globalAlpha = P.same && !rel ? .5 : 1; ctx.fillStyle = fill; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x + 1, y + 1, cw - 2, ch - 2, 4); ctx.fill(); ctx.stroke();
        const ink = dark ? '#fff' : P.prop === 'kind' ? KIND[kind(e.z)][2] : C.ink;
        if (compact) K.text(ctx, e.sym, x + cw / 2, y + ch / 2, ink, { size: 12, bold: true, align: 'center' });
        else { K.text(ctx, String(e.z), x + 5, y + 10, ink, { size: 12 }); K.text(ctx, e.sym, x + cw / 2 - 2, y + ch * .4, ink, { size: 17, bold: true, align: 'center' }); K.text(ctx, e.name, x + cw - 5, y + 11, ink, { size: 12, align: 'right' }); K.text(ctx, P.prop === 'kind' ? KIND[kind(e.z)][0] : v > 0 ? (P.prop === 'en' ? v.toFixed(2) : String(v)) : '—', x + cw / 2, y + ch - 12, ink, { size: 12, align: 'center' }); }
        ctx.restore(); if (on) { ctx.save(); ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x + 1.5, y + 1.5, cw - 3, ch - 3, 4); ctx.stroke(); ctx.restore(); }
      }
      // 上方空白處：把選取的元素與同週期、同族鄰居畫成大小不同的圓
      if (!compact) { const e = T[P.Z - 1], cx = x0 + cw * 7.5, cy = y0 + ch * .88, s = ch * .85 / 203; H.ball(ctx, cx, cy, e.r * s, '#0f766e'); K.text(ctx, e.sym, cx, cy, '#fff', { bold: true, align: 'center', size: 15, halo: '#0f3d38' }); K.text(ctx, `${e.name}原子的相對大小`, cx + cw * 1.1, cy - 9, C.ink, { bold: true }); K.text(ctx, `半徑 ${e.r} pm（鉀最大，203 pm）`, cx + cw * 1.1, cy + 10, C.muted, { size: 12 }); }
      if (P.prop === 'kind') {
        K.panel(ctx, B, '各類元素的特徵'); const L = Object.entries({ alkali: '易失 1 個電子，遇水劇烈反應', earth: '易失 2 個電子', trans: '多種價數，化合物常有顏色', metal: '會導電、有光澤', semi: '介於金屬與非金屬，如矽', nonmetal: '多以共價鍵結合', halogen: '易得 1 個電子，活性大', noble: '電子層已滿，幾乎不反應' }), n = compact ? 1 : 2, rh = (B.h - 40) / Math.ceil(L.length / n);
        L.forEach(([k, t], i) => { const x = B.x + 14 + (i % n) * (B.w / n), y = B.y + 34 + rh * (Math.floor(i / n) + .5); ctx.fillStyle = KIND[k][1]; ctx.strokeStyle = KIND[k][2]; ctx.beginPath(); ctx.roundRect(x, y - 9, 18, 18, 4); ctx.fill(); ctx.stroke(); K.text(ctx, KIND[k][0], x + 26, y, KIND[k][2], { bold: true }); K.text(ctx, t, x + 96, y, C.ink, { size: 13 }); }); return;
      }
      const q = K.plot(ctx, B, { title: `${pr[0]}隨原子序的變化${pr[1] ? `（${pr[1].trim()}）` : ''}`, color: pr[2], x: [0, 37], y: [0, hi * 1.12], xstep: compact ? 6 : 2, xt: '原子序', left: 48, bottom: compact ? 34 : 50 });
      for (const z of [2, 10, 18, 36]) q.v(z, '#c4b5fd', [3, 5]); let run = []; for (const e of [...T, { [P.prop]: 0 }]) { if (e[P.prop] > 0) run.push([e.z, e[P.prop]]); else { if (run.length > 1) q.pts(run, pr[2], 2); run = []; } }
      for (const e of T) if (e[P.prop] > 0) q.dot(e.z, e[P.prop], pr[2], compact ? 2.5 : 4); const e = T[P.Z - 1]; if (e[P.prop] > 0) { q.dot(e.z, e[P.prop], C.gold, 7); K.text(ctx, `${e.sym} ${e[P.prop]}`, q.X(e.z) + (e.z > 30 ? -10 : 10), q.Y(e[P.prop]) - 12, C.ink, { bold: true, halo: true, align: e.z > 30 ? 'right' : 'left' }); }
      if (!compact) K.text(ctx, pr[3], B.x + B.w / 2, B.y + B.h - 14, C.muted, { size: 13, align: 'center' });
    }
  });
})();
