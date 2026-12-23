// 新實驗共用的小工具庫：用一份「規格」產生介面（滑桿、選單、預設鈕、勾選、數據卡），並提供畫圖表的函式。
// 用法：SIM_KIT.define(id, { title, copy, legend, height, phoneHeight, controls, presets, checks, note, start, step, draw, badges, drag })
//   controls：[{ id, label, min, max, step, value, fmt, show }] 或 [{ id, label, options: [[值, 文字]], show }]
//   presets ：[[文字, { 控制項: 值 }]]，第一個就是一開始的狀態
//   start(P)：回傳初始狀態 S；參數一改就重新開始（控制項有 live: true 時不重來）
//   step(S, P, dt, now)：推進一小段時間；draw(g, S, P)：g = { ctx, w, h, compact, api, now }
window.SIM_KIT = (() => {
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = {
    ink: '#1f2933', axis: '#475569', muted: '#64748b', grid: '#e8edf3', frame: '#cbd5e1', soft: '#f8fafc',
    a: '#2563eb', b: '#7c3aed', v: '#15803d', acc: '#7c3aed', W: '#be123c', T: '#2563eb', N: '#0d9488', f: '#ea580c', E: '#ea580c', cm: '#111827', gold: '#ca8a04', rail: '#334155'
  };
  const TAU = Math.PI * 2;

  // 文字會超出範圍 [lo, hi] 時往內移，回傳新的 x（請先設好 ctx.font）
  function fitX(ctx, str, x, align, lo, hi) {
    const w = ctx.measureText(str).width, left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    return x + Math.max(lo, Math.min(hi - w, left)) - left;
  }
  function text(ctx, str, x, y, color = C.ink, o = {}) {
    ctx.save();
    ctx.font = `${o.italic ? 'italic ' : ''}${o.bold ? '700 ' : ''}${o.size || 13}px ${FONT}`;
    const s = ctx.simStage;   // 主畫面裡的標籤（有白邊或 fit）：貼近邊界時留在框內
    if (s && (o.halo || o.fit) && x > s.x - 30 && x < s.x + s.w + 30) {
      x = fitX(ctx, str, x, o.align, s.x + 6, s.x + s.w - 6);
      if (y > s.y - 20 && y < s.y + s.h + 20) y = Math.max(s.y + 10, Math.min(s.y + s.h - 10, y));
    }
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle';
    if (o.halo) { ctx.strokeStyle = o.halo === true ? '#ffffff' : o.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
    ctx.restore();
  }
  // 主畫面的裁切區：stage() 開始裁切，下一次畫 panel（旁邊的圖表）或 endStage() 時自動解除
  function stage(ctx, r) { endStage(ctx); ctx.save(); ctx.beginPath(); ctx.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 8); ctx.clip(); ctx.simStage = r; }
  function endStage(ctx) { if (ctx.simStage) { ctx.simStage = false; ctx.restore(); } }
  function panel(ctx, r, title, fill = '#ffffff', color = C.ink) {
    endStage(ctx);
    ctx.save(); ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke(); ctx.restore();
    if (title) text(ctx, title, r.x + 11, r.y + 16, color, { bold: true });
  }
  function line(ctx, pts, color, width = 2, dash) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.restore();
  }
  function disc(ctx, x, y, r, color, o = {}) {
    ctx.save(); ctx.globalAlpha = o.alpha ?? 1;
    if (o.flat) ctx.fillStyle = color;
    else { const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, mix(color, '#ffffff', .55)); g.addColorStop(1, color); ctx.fillStyle = g; }
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.restore();
    if (o.label) text(ctx, o.label, x, y + .5, '#ffffff', { bold: true, align: 'center', size: Math.max(12, Math.min(16, r * .9)) });
  }
  function block(ctx, x, y, w, h, color, label) {
    ctx.save(); const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, mix(color, '#ffffff', .22)); g.addColorStop(1, color);
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill(); ctx.restore();
    if (label) text(ctx, label, x + w / 2, y + h / 2, '#ffffff', { bold: true, align: 'center' });
  }
  function mix(a, b, t) {
    const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), x = p(a), y = p(b);
    return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
  }
  // 彈簧：由 (x1,y1) 到 (x2,y2)，圈數固定
  function spring(ctx, x1, y1, x2, y2, o = {}) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, n = o.n || 12, a = o.amp || 8, e = Math.min(12, L * .12), pts = [[x1, y1], [x1 + ux * e, y1 + uy * e]];
    for (let i = 0; i < n * 2; i++) { const s = e + (L - 2 * e) * (i + .5) / (n * 2), k = i % 2 ? -a : a; pts.push([x1 + ux * s - uy * k, y1 + uy * s + ux * k]); }
    pts.push([x2 - ux * e, y2 - uy * e], [x2, y2]); line(ctx, pts, o.color || '#64748b', o.width || 1.8);
  }
  // 斜線陰影：牆、地面、天花板
  function wall(ctx, x1, y1, x2, y2, side = 1) {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let s = 4; s < L; s += 9) { ctx.moveTo(x1 + ux * s, y1 + uy * s); ctx.lineTo(x1 + ux * (s - 7) - uy * 8 * side, y1 + uy * (s - 7) + ux * 8 * side); }
    ctx.stroke(); ctx.restore(); line(ctx, [[x1, y1], [x2, y2]], C.rail, 2.4);
  }
  // 向量箭頭；太短就不畫，標籤放在箭頭前方
  function vec(g, x, y, dx, dy, color, label, o = {}) {
    const L = Math.hypot(dx, dy); if (L < 4) return;
    const s = Math.min(o.scale || 1.05, .35 + L / 40);
    if (o.dash) { g.ctx.save(); g.ctx.setLineDash([5, 4]); g.api.drawArrow(g.ctx, x, y, x + dx, y + dy, color, s); g.ctx.restore(); }
    else g.api.drawArrow(g.ctx, x, y, x + dx, y + dy, color, s);
    if (label) text(g.ctx, label, x + dx + dx / L * 9 + (o.ox || 0), y + dy + dy / L * 11 + (o.oy || 0), color, { bold: true, halo: true, align: o.align || (dx > L * .35 ? 'left' : dx < -L * .35 ? 'right' : 'center') });
  }
  const nice = raw => { const p = 10 ** Math.floor(Math.log10(raw || 1)), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
  const minus = s => String(s).replace('-', '−');
  const num = (v, d = 2) => { const s = Number(v).toFixed(d); return minus(Number(s) === 0 ? (0).toFixed(d) : s); };
  // 座標圖：回傳 X()、Y() 與畫線、畫點的函式。xt / yt 為軸標題
  function plot(ctx, r, o) {
    panel(ctx, r, o.title, '#ffffff', o.color || C.ink);
    const L = r.x + (o.left ?? 46), R = r.x + r.w - (o.right ?? 16), T = r.y + (o.top ?? 34), B = r.y + r.h - (o.bottom ?? 32);
    let [x0, x1] = o.x, [y0, y1] = o.y; if (!(y1 > y0)) y1 = y0 + 1; if (!(x1 > x0)) x1 = x0 + 1;
    const X = v => L + (v - x0) / (x1 - x0) * (R - L), Y = v => B - (v - y0) / (y1 - y0) * (B - T);
    const sx = o.xstep || nice((x1 - x0) / Math.max(2, (R - L) / 62)), sy = o.ystep || nice((y1 - y0) / Math.max(2, (B - T) / 34));
    const dec = s => Math.max(0, -Math.floor(Math.log10(s) + 1e-9) + (Math.abs(s / 10 ** Math.floor(Math.log10(s) + 1e-9) - 2.5) < .01 ? 1 : 0));
    ctx.save(); ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
    const tx = [], ty = [];
    for (let v = Math.ceil(x0 / sx - 1e-9) * sx; v <= x1 + sx * 1e-6; v += sx) { tx.push(v); ctx.moveTo(X(v), T); ctx.lineTo(X(v), B); }
    for (let v = Math.ceil(y0 / sy - 1e-9) * sy; v <= y1 + sy * 1e-6; v += sy) { ty.push(v); ctx.moveTo(L, Y(v)); ctx.lineTo(R, Y(v)); }
    ctx.stroke(); ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(L, T); ctx.lineTo(L, B); const yz = y0 <= 0 && y1 >= 0 ? Y(0) : B; ctx.moveTo(L, yz); ctx.lineTo(R, yz); ctx.stroke(); ctx.restore();
    const tw = o.xt ? o.xt.length * 9 + 10 : 0;
    for (const v of tx) if (X(v) < R - tw || !o.xt) text(ctx, o.xf ? o.xf(v) : num(v, dec(sx)), X(v), B + 12, C.axis, { size: 12, align: 'center' });
    for (const v of ty) text(ctx, num(v, dec(sy)), L - 6, Y(v), C.axis, { size: 12, align: 'right' });
    if (o.xt) text(ctx, o.xt, R + 6, B + 13, C.axis, { size: 12, align: 'right' });
    const clip = fn => { ctx.save(); ctx.beginPath(); ctx.rect(L - 1, T - 3, R - L + 2, B - T + 6); ctx.clip(); fn(); ctx.restore(); };
    return {
      X, Y, L, R, T, B,
      fn: (f, color, w = 2, dash, a = x0, b = x1) => clip(() => { const p = []; for (let i = 0; i <= 200; i++) { const v = a + (b - a) * i / 200, q = f(v); if (Number.isFinite(q)) p.push([X(v), Y(q)]); } line(ctx, p, color, w, dash); }),
      pts: (p, color, w = 2, dash) => clip(() => line(ctx, p.map(q => [X(q[0]), Y(q[1])]), color, w, dash)),
      dot: (a, b, color, rad = 5) => { if (a >= x0 && a <= x1 && b >= y0 && b <= y1) { ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(a), Y(b), rad, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); } },
      v: (a, color = C.axis, dash = [4, 4], label) => { if (a < x0 || a > x1) return; line(ctx, [[X(a), T], [X(a), B]], color, 1.3, dash); if (label) text(ctx, label, X(a), T - 8, color, { size: 12, align: 'center', bold: true, halo: true }); },
      hl: (b, color = C.axis, label, dash = [5, 4]) => { if (b < y0 || b > y1) return; line(ctx, [[L, Y(b)], [R, Y(b)]], color, 1.3, dash); if (label) text(ctx, label, R - 4, Y(b) - 9, color, { size: 12, align: 'right', bold: true, halo: true }); }
    };
  }
  // 圖例：一列小色塊
  function keys(ctx, x, y, items) { for (const [c, t, dash] of items) { line(ctx, [[x, y], [x + 16, y]], c, 2.6, dash); text(ctx, t, x + 21, y, c, { size: 12, bold: true }); ctx.save(); ctx.font = `700 12px ${FONT}`; x += 34 + ctx.measureText(t).width; ctx.restore(); } }
  // 橫向長條：[名稱, 值, 顏色]
  function bars(ctx, r, title, items, max, unit = '', d = 2) {
    panel(ctx, r, title); const n = items.length, h = (r.h - 36) / n, lead = Math.max(62, 24 + 13 * Math.max(...items.map(q => q[0].length))), x0 = r.x + lead, W = r.w - lead - 76; let y = r.y + 30;
    for (const [name, v, color, note] of items) {
      const bh = Math.min(17, h * .6), cy = y + h / 2; text(ctx, name, x0 - 8, cy, color, { size: 13, bold: true, align: 'right' });
      ctx.save(); ctx.fillStyle = '#eef2f6'; ctx.fillRect(x0, cy - bh / 2, W, bh); ctx.fillStyle = color; ctx.fillRect(x0, cy - bh / 2, Math.max(0, Math.min(1, v / (max || 1))) * W, bh); ctx.restore();
      text(ctx, note ?? `${num(v, d)}${unit}`, x0 + W + 7, cy, C.ink, { size: 12 }); y += h;
    }
  }

  function define(id, spec) {
    const el = {}, key = n => `${id}-${n}`, speed = { id: 'speed', label: '播放速度', min: .1, max: 2, step: .05, value: spec.speed || 1, fmt: v => `${v.toFixed(2)}x`, live: true };
    const controls = [...spec.controls, speed];
    const S = { s: null, clock: 0, last: null, P: null, preset: 0 };
    const read = () => {
      const P = {};
      for (const c of controls) P[c.id] = c.options ? el[c.id].value : Number(el[c.id].value);
      for (const [n] of spec.checks || []) P[n] = el[n].checked;
      return P;
    };
    const restart = () => { S.P = read(); S.clock = 0; S.s = spec.start ? spec.start(S.P) : {}; };
    const mark = i => { S.preset = i; S.lastVal = ''; el.presets.forEach((b, k) => { b.classList.toggle('active', k === i); b.setAttribute('aria-pressed', String(k === i)); }); };
    const first = spec.presets?.[0]?.[1] || {};
    const ctl = c => {
      const val = first[c.id] ?? c.value;
      return `<div class="control" data-kit="${c.id}"><label for="${key(c.id)}">${c.label}${c.options ? '' : `：<span id="${key(c.id)}-out"></span>`}</label>${c.options
        ? `<select id="${key(c.id)}">${c.options.map(([v, t]) => `<option value="${v}"${String(v) === String(val ?? c.options[0][0]) ? ' selected' : ''}>${t}</option>`).join('')}</select>`
        : `<input id="${key(c.id)}" type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${val}">`}</div>`;
    };
    window.SIM_PLUGINS = window.SIM_PLUGINS || {};
    window.SIM_PLUGINS[id] = {
      html: `<div class="module-head"><div><h2>${spec.title}</h2><p class="module-copy">${spec.copy}</p></div>
<div class="legend">${spec.legend.map(([c, t]) => `<span style="color:${c}"><i class="dot"></i>${t}</span>`).join('')}</div></div>
<div class="values" aria-live="polite">${[1, 2, 3, 4].map(i => `<div class="badge" id="${key(`b${i}`)}"></div>`).join('')}</div>
<div class="plot-wrap"><canvas id="${key('canvas')}" role="img" aria-label="${spec.title}"></canvas></div>
<div class="presets">${(spec.presets || []).map(([t]) => `<button type="button" class="preset" data-kit-preset="${id}">${t}</button>`).join('')}</div>
<div class="controls">${controls.map(ctl).join('')}</div>
<div class="checks">${(spec.checks || []).map(([n, t, on]) => `<label class="check"><input type="checkbox" id="${key(n)}"${on ? ' checked' : ''}>${t}</label>`).join('')}</div>
<section class="teacher-note">${spec.note}</section>
<style>#panel-${id} .values .badge{min-height:74px}#${key('canvas')}{height:${spec.height || 520}px;min-height:${spec.height || 520}px${spec.drag ? ';touch-action:pan-y' : ''}}@media (max-width:760px){#${key('canvas')}{height:${spec.phoneHeight || 900}px;min-height:${spec.phoneHeight || 900}px}}</style>`,
      init(api) {
        for (const c of controls) { el[c.id] = api.$(key(c.id)); el[`${c.id}Box`] = el[c.id].closest('.control'); }
        for (const [n] of spec.checks || []) el[n] = api.$(key(n));
        el.presets = [...document.querySelectorAll(`[data-kit-preset="${id}"]`)];
        el.presets.forEach((b, i) => b.addEventListener('click', () => {
          for (const [k, v] of Object.entries(spec.presets[i][1])) { if (el[k].type === 'checkbox') el[k].checked = v; else el[k].value = String(v); }
          mark(i); restart(); api.redraw();
        }));
        // capture：要比共用的監聽器（會立刻重畫）先執行
        for (const c of controls) if (!c.live) for (const type of ['input', 'change']) el[c.id].addEventListener(type, () => {
          if (S.lastVal === `${c.id}=${el[c.id].value}`) return;
          if (c.options && spec.onSelect) spec.onSelect(c.id, el[c.id].value, (k, v) => { el[k].value = String(v); });
          mark(-1); restart();
          S.lastVal = `${c.id}=${el[c.id].value}`;
        }, true);
        const cv = api.$(key('canvas'));
        if (spec.drag) {
          let held = null; const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
          const put = (k, v) => { const c = controls.find(q => q.id === k); el[k].value = String(Math.max(c.min, Math.min(c.max, v))); mark(-1); restart(); api.redraw(); };
          cv.addEventListener('pointerdown', e => { held = spec.drag.pick(...pos(e), S.s, S.P); if (held) { cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; e.preventDefault(); if (spec.drag.tap) spec.drag.tap(held, S.s, S.P, put); } });
          cv.addEventListener('pointermove', e => { const [x, y] = pos(e); if (held) spec.drag.move(held, x, y, S.s, S.P, put); else cv.style.cursor = spec.drag.pick(x, y, S.s, S.P) ? 'grab' : ''; });
          for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { held = null; cv.style.cursor = ''; });
        }
        if (el.presets.length) mark(0);
        for (const [k, v] of Object.entries(first)) if (el[k].type === 'checkbox') el[k].checked = v;
        restart();
      },
      playback: () => Number(el.speed.value),
      reset() { S.last = null; restart(); },
      draw(api) {
        const P = S.P = read(), raw = api.time;
        if (S.last !== null && raw < S.last) S.last = null;
        const dt = S.last === null ? 0 : Math.min(raw - S.last, .1); S.last = raw;
        if (dt > 0) { S.clock += dt; if (spec.step) spec.step(S.s, P, dt, S.clock); }
        if (spec.loop && S.clock > spec.loop(S.s, P)) restart();
        for (const c of controls) {
          if (!c.options) api.setText(`${key(c.id)}-out`, c.fmt ? c.fmt(P[c.id], P) : minus(P[c.id]));
          const show = !c.show || !!c.show(P); if (el[`${c.id}Box`].hidden === show) el[`${c.id}Box`].hidden = !show;
        }
        for (const [n, , , show] of spec.checks || []) if (show) { const box = el[n].closest('.check'); box.hidden = !show(P); }
        spec.badges(S.s, P, S.clock, api.math).forEach(([t, sub, warn], i) => {
          const b = api.$(key(`b${i + 1}`)), h = `${t}<small>${sub || ''}</small>`; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } b.classList.toggle('warning', !!warn);
        });
        const { ctx, w, h } = api.resizeCanvas(api.$(key('canvas'))); api.clearCanvas(ctx, w, h);
        spec.draw({ ctx, w, h, compact: w < 680, api, now: S.clock }, S.s, P);
      }
    };
  }
  return { define, text, fitX, stage, endStage, panel, line, disc, block, spring, wall, vec, plot, keys, bars, num, minus, nice, mix, C, TAU, FONT };
})();
