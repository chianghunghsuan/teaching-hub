// 空氣柱共鳴：管內縱波駐波。
// 兩端開口：兩端皆為位移腹點（壓力節點）→ λ_n = 2L/n，f_n = n v / 2L，n = 1, 2, 3 …（所有整數倍）。
// 一端封閉：封閉端為位移節點（壓力腹點），開口端為位移腹點 → λ = 4L/(2n−1)，f = (2n−1) v / 4L（只有奇數倍）。
// 端點校正：開口端的腹點其實在管口外約 0.6r 處，有效長度 L' = L + 0.6r（每個開口端各加一次）。
// 共鳴管實驗：音叉頻率固定，水位下降使空氣柱變長，L + e = λ/4、3λ/4、5λ/4 … 時共鳴最響，
// 相鄰兩次共鳴相差 λ/2（端點校正 e 相減消去），因此 v = 2f(L₂ − L₁)。
(() => {
  const ID = 'aircolumn';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { disp: '#2563eb', press: '#be123c', loud: '#ea580c', air: '#334155', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', ink: '#1f2933', water: '#bfdbfe', waterEdge: '#3b82f6', glass: '#94a3b8' };
  const TUBE_MAX = 1.0;   // 共鳴管長 1.00 m
  const L_MIN = 0.02;     // 水位最高時的空氣柱長度
  const L_MAX = 0.95;
  const SWEEP_RATE = 0.04; // 自動降水位：0.04 m/s（乘上播放速度）
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const sub = n => String(n).split('').map(d => SUB[d]).join('');

  let lastApiTime = 0;

  const soundSpeed = T => 331 + 0.6 * T;

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tagCenter(api, ctx, x, y, s) {
    ctx.save(); ctx.font = `700 13px ${FONT}`; const wd = ctx.measureText(s).width + 20; ctx.restore();
    api.drawSceneLabel(ctx, x - wd / 2, y, s, 'left');
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function fork(ctx, x, y, scale, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#64748b';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-40, 0); ctx.lineTo(-16, 0);
    ctx.moveTo(26, -9); ctx.lineTo(-8, -9); ctx.arc(-8, 0, 9, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(26, 9);
    ctx.stroke();
    ctx.strokeStyle = C.loud;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.globalAlpha = Math.max(0.12, glow) * (1 - i * 0.22);
      ctx.beginPath();
      ctx.arc(30, 0, 9 + i * 8, -0.75, 0.75);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 駐波模式的形狀（x 以公尺計，管口在 x = 0，另一端在 x = L）
  function standingModel(api) {
    const type = api.$('ac-type').value;
    const L = api.number('ac-length');
    const n = Math.round(api.number('ac-n'));
    const v = soundSpeed(api.number('ac-temp'));
    const r = api.number('ac-radius') / 100;
    const e = api.$('ac-endcorr').checked ? 0.6 * r : 0;
    if (type === 'open') {
      const Le = L + 2 * e;
      const k = n * Math.PI / Le;
      // 位移 s = cos(k u)，u 從左側有效端點（管外 e 處）量起；壓力 p ∝ −∂s/∂x = sin(k u)
      return {
        type, L, n, v, e, Le, eL: e, eR: e, harmonic: n,
        lambda: 2 * Le / n, f: n * v / (2 * Le), f1: v / (2 * Le),
        disp: x => Math.cos(k * (x + e)),
        press: x => Math.sin(k * (x + e)),
        nodes: Array.from({ length: n }, (_, m) => (m + 0.5) * Le / n - e),
        antinodes: Array.from({ length: n + 1 }, (_, m) => m * Le / n - e)
      };
    }
    const Le = L + e;
    const harmonic = 2 * n - 1;
    const k = harmonic * Math.PI / (2 * Le);
    const lambda = 4 * Le / harmonic;
    const nodes = [], antinodes = [];
    for (let m = 0; L - m * lambda / 2 >= -e - 1e-9; m += 1) nodes.push(L - m * lambda / 2);
    for (let m = 0; L - (m + 0.5) * lambda / 2 >= -e - 1e-9; m += 1) antinodes.push(L - (m + 0.5) * lambda / 2);
    // 封閉端在右（x = L）：位移 s = sin(k(L − x))，壓力 p ∝ cos(k(L − x))
    return {
      type, L, n, v, e, Le, eL: e, eR: 0, harmonic,
      lambda, f: harmonic * v / (4 * Le), f1: v / (4 * Le),
      disp: x => Math.sin(k * (L - x)),
      press: x => Math.cos(k * (L - x)),
      nodes: nodes.reverse(), antinodes: antinodes.reverse()
    };
  }

  // 共鳴管：管口附近的駐波響應（示意的阻尼共振模型）
  // 響度振幅 R = δ / √(cos²(k(L+e)) + δ²)，共鳴（k(L+e) = (2m−1)π/2）時 R = 1；δ 隨管長略增（管壁損耗）。
  function experimentModel(api) {
    const f = api.number('ac-fork');
    const v = soundSpeed(api.number('ac-temp'));
    const r = api.number('ac-radius') / 100;
    const e = api.$('ac-endcorr').checked ? 0.6 * r : 0;
    const lambda = v / f;
    const k = 2 * Math.PI / lambda;
    const amp = L => { const d = 0.16 + 0.1 * L; const c = Math.cos(k * (L + e)); return d / Math.sqrt(c * c + d * d); };
    const peaks = [];
    for (let m = 1; ; m += 1) { const Lm = (2 * m - 1) * lambda / 4 - e; if (Lm > L_MAX) break; if (Lm >= L_MIN) peaks.push(Lm); }
    return { f, v, e, lambda, k, amp, peaks };
  }

  function syncVisibility(api) {
    const exp = api.$('ac-mode').value === 'experiment';
    document.querySelectorAll('#panel-aircolumn [data-ac]').forEach(el => { el.hidden = el.dataset.ac !== (exp ? 'experiment' : 'standing'); });
  }

  function setPresetActive(id) {
    document.querySelectorAll('#panel-aircolumn .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
  }

  // ---------------- 駐波模式 ----------------
  function drawStanding(api, ctx, w, h) {
    const M = standingModel(api);
    const compact = w < 680;
    const phase = 2 * Math.PI * 0.6 * api.time; // 動畫已放慢：實際頻率為數百赫茲
    const ct = Math.cos(phase);
    const showP = api.$('ac-pressure').checked;
    const showAir = api.$('ac-molecules').checked;

    // 水平座標：涵蓋 [−eL, L + eR]（管外的端點校正區）
    const mL = compact ? 30 : 92, mR = compact ? 30 : 92;
    const span = M.L + M.eL + M.eR;
    const X = x => mL + (w - mL - mR) * (x + M.eL) / span;
    const tubeTop = compact ? 98 : 92;
    const tubeH = compact ? 110 : Math.min(160, h * 0.26);
    const tubeMid = tubeTop + tubeH / 2;
    const x0 = X(0), x1 = X(M.L);

    const title = M.type === 'open' ? '兩端開口管' : '一端封閉管（右端封閉）';
    const harmText = M.type === 'open' ? `第 ${M.n} 諧音` : `第 ${M.harmonic} 諧音（${M.harmonic}f₁）`;
    if (compact) {
      text(ctx, title, 14, 16, C.ink, 14, 'left', 'middle', 'bold ');
      text(ctx, `n = ${M.n}，${harmText}，f = ${M.f.toFixed(0)} Hz`, 14, 35, C.ink, 13, 'left', 'middle', 'bold ');
    } else {
      text(ctx, `${title}　n = ${M.n}，${harmText}，f = ${M.f.toFixed(0)} Hz`, 20, 20, C.ink, 16, 'left', 'middle', 'bold ');
    }
    text(ctx, compact ? '動畫放慢；位移已放大' : '動畫已放慢（實際每秒振動數百次）；空氣分子的位移已放大；藍色分子欄便於追蹤', compact ? 14 : 20, compact ? 53 : 42, C.axis, 13);

    // 壓力色調（密部紅、疏部淡藍）
    if (showP) {
      const cols = Math.ceil(x1 - x0);
      for (let i = 0; i < cols; i += 2) {
        const x = M.L * i / cols;
        const p = M.press(x) * ct;
        ctx.fillStyle = p > 0 ? `rgba(190,18,60,${0.28 * p})` : `rgba(37,99,235,${-0.16 * p})`;
        ctx.fillRect(x0 + i, tubeTop, 2, tubeH);
      }
    }

    // 空氣分子：每一欄同一個平衡位置，沿管軸方向左右振動
    const spacing = compact ? 9 : 11;
    const kPx = (Math.PI * M.harmonic / (M.type === 'open' ? 1 : 2)) / (X(M.Le - M.eL) - X(-M.eL));
    const ampPx = Math.min(compact ? 16 : 26, 0.6 / kPx); // 位移放大；上限避免相鄰欄互相穿越
    if (showAir) {
      const cols = Math.floor((x1 - x0) / spacing);
      const rows = compact ? 6 : 8;
      ctx.fillStyle = C.air;
      for (let c = 0; c <= cols; c += 1) {
        const xe = M.L * c / cols;
        const px = x0 + (x1 - x0) * c / cols + ampPx * M.disp(xe) * ct;
        if (px < x0 + 2 || px > x1 - 2) continue;
        const tracked = c % 8 === 4; // 每隔幾欄標成藍色，方便看出各處振幅不同
        ctx.fillStyle = tracked ? C.disp : C.air;
        for (let r = 0; r < rows; r += 1) {
          const py = tubeTop + tubeH * (r + 0.5 + ((c % 2) ? 0.25 : -0.25) * 0.6) / rows;
          ctx.beginPath(); ctx.arc(px, py, (compact ? 2.1 : 2.6) + (tracked ? 0.6 : 0), 0, 2 * Math.PI); ctx.fill();
        }
      }
    }

    // 管壁
    ctx.strokeStyle = C.glass;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0, tubeTop); ctx.lineTo(x1, tubeTop); ctx.moveTo(x0, tubeTop + tubeH); ctx.lineTo(x1, tubeTop + tubeH); ctx.stroke();
    if (M.type === 'closed') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(x1, tubeTop - 2, 10, tubeH + 4);
      text(ctx, '封閉端', x1 + 5, tubeTop + tubeH + 16, C.axis, 13, 'center');
    } else {
      text(ctx, '開口', x1, tubeTop + tubeH + 16, C.axis, 13, 'center');
    }
    text(ctx, '開口', x0, tubeTop + tubeH + 16, C.axis, 13, 'center');
    // 端點校正區
    if (M.e > 0) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = C.glass;
      ctx.lineWidth = 1.5;
      const ends = M.type === 'open' ? [[X(-M.e), x0], [x1, X(M.L + M.e)]] : [[X(-M.e), x0]];
      for (const [a, b] of ends) { ctx.strokeRect(a, tubeTop, b - a, tubeH); }
      ctx.restore();
      text(ctx, '0.6r', (X(-M.e) + x0) / 2, tubeTop - 10, C.axis, 12, 'center');
    }
    // 管長標示
    const dimY = tubeTop - 28;
    {
      api.drawArrow(ctx, (x0 + x1) / 2 - 40, dimY, x0 + 2, dimY, C.axis, 0.7);
      api.drawArrow(ctx, (x0 + x1) / 2 + 40, dimY, x1 - 2, dimY, C.axis, 0.7);
      text(ctx, `L = ${M.L.toFixed(2)} m`, (x0 + x1) / 2, dimY, C.ink, 13, 'center');
    }

    // 下方圖：沿管軸的位移（與壓力）駐波
    const gTop = tubeTop + tubeH + 34;
    const gBottom = h - (compact ? 106 : 78);
    const g = { x: X(-M.eL) - 10, y: gTop, w: X(M.L + M.eR) - X(-M.eL) + 20, h: gBottom - gTop };
    panel(ctx, g);
    const gm = g.y + g.h / 2;
    const ga = g.h / 2 * 0.78;
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(g.x, gm); ctx.lineTo(g.x + g.w, gm); ctx.stroke();
    // 管口位置參考線
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.glass;
    for (const xx of [x0, x1]) { ctx.beginPath(); ctx.moveTo(xx, tubeTop + tubeH + 22); ctx.lineTo(xx, g.y + g.h); ctx.stroke(); }
    ctx.restore();

    const curve = (fn, scale, color, width, dash, alpha = 1) => {
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      const N = 300;
      for (let i = 0; i <= N; i += 1) {
        const x = -M.eL + span * i / N;
        const y = gm - ga * scale * fn(x);
        if (i) ctx.lineTo(X(x), y); else ctx.moveTo(X(x), y);
      }
      ctx.stroke();
      ctx.restore();
    };
    // 位移包絡（淡藍）與瞬時位移（藍）
    curve(x => Math.abs(M.disp(x)), 1, C.disp, 1.5, null, 0.35);
    curve(x => -Math.abs(M.disp(x)), 1, C.disp, 1.5, null, 0.35);
    if (showP) {
      curve(x => Math.abs(M.press(x)), 1, C.press, 1.5, [6, 5], 0.55);
      curve(x => -Math.abs(M.press(x)), 1, C.press, 1.5, [6, 5], 0.55);
      curve(x => M.press(x) * ct, 1, C.press, 2.4, null);
    }
    curve(x => M.disp(x) * ct, 1, C.disp, 2.8, null);

    // 節點 N、腹點 A
    for (const xn of M.nodes) {
      ctx.fillStyle = C.disp;
      ctx.beginPath(); ctx.arc(X(xn), gm, 5, 0, 2 * Math.PI); ctx.fill();
      text(ctx, 'N', X(xn), gm + 16, C.disp, 13, 'center', 'middle', 'bold ');
      ctx.save(); ctx.setLineDash([2, 5]); ctx.strokeStyle = 'rgba(37,99,235,.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X(xn), tubeTop); ctx.lineTo(X(xn), tubeTop + tubeH); ctx.stroke(); ctx.restore();
    }
    for (const xa of M.antinodes) {
      text(ctx, 'A', X(xa), g.y + 12, C.disp, 13, 'center', 'middle', 'bold ');
    }
    text(ctx, '位移', g.x + 8, g.y + g.h - 12, C.disp, 13, 'left', 'middle', 'bold ');
    if (showP) text(ctx, '壓力變化', g.x + 46, g.y + g.h - 12, C.press, 13, 'left', 'middle', 'bold ');
    if (!compact) {
      text(ctx, 'N：位移節點', 12, gm - 10, C.axis, 12);
      text(ctx, '（壓力腹點）', 12, gm + 8, C.axis, 12);
      text(ctx, 'A：位移腹點', 12, g.y + 12, C.axis, 12);
      text(ctx, '（壓力節點）', 12, g.y + 30, C.axis, 12);
    }

    // 共振頻率列表
    const listY = h - (compact ? 70 : 40);
    const freqs = Array.from({ length: 6 }, (_, i) => {
      const hn = M.type === 'open' ? i + 1 : 2 * i + 1;
      return { label: `f${sub(hn)}`, f: hn * M.f1, on: i + 1 === M.n };
    });
    const head = M.type === 'open' ? '共振頻率（所有整數倍）' : '共振頻率（只有奇數倍）';
    text(ctx, head, compact ? 14 : 20, listY - (compact ? 16 : 0), C.ink, 13, 'left', 'middle', 'bold ');
    let cx = compact ? 14 : 190;
    let cy = compact ? listY + 4 : listY;
    ctx.font = `13px ${FONT}`;
    for (const it of freqs) {
      const s = `${it.label} = ${it.f.toFixed(0)} Hz`;
      const wd = ctx.measureText(s).width + 18;
      if (cx + wd > w - 10) { cx = compact ? 14 : 190; cy += 30; }
      ctx.fillStyle = it.on ? C.disp : '#ffffff';
      ctx.strokeStyle = it.on ? C.disp : C.frame;
      ctx.beginPath(); ctx.roundRect(cx, cy - 12, wd, 24, 6); ctx.fill(); ctx.stroke();
      text(ctx, s, cx + 9, cy, it.on ? '#ffffff' : C.ink, 13);
      cx += wd + 8;
    }
    return M;
  }

  // ---------------- 共鳴管實驗 ----------------
  function drawExperiment(api, ctx, w, h, L) {
    const M = experimentModel(api);
    const compact = w < 680;
    const R = M.amp(L);
    const loud = R * R; // 相對強度 ∝ 振幅²
    const phase = 2 * Math.PI * 0.6 * api.time;

    // 左側：直立共鳴管
    const appW = compact ? w : Math.min(420, w * 0.36);
    const tubeX = compact ? w * 0.42 : appW * 0.46;
    const tubeW = compact ? 34 : 44;
    const top = compact ? 74 : 92;
    const bot = compact ? h * 0.56 : h - 40;
    const Y = d => top + (bot - top) * d / TUBE_MAX; // d：從管口往下的距離（m）
    const waterY = Y(L);

    // 管後的米尺
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(tubeX - tubeW / 2 - 30, top, 22, bot - top);
    ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 1;
    ctx.strokeRect(tubeX - tubeW / 2 - 30 + 0.5, top + 0.5, 21, bot - top - 1);
    for (let i = 0; i <= 100; i += 1) {
      const y = Y(i / 100);
      const long = i % 10 === 0;
      ctx.beginPath(); ctx.moveTo(tubeX - tubeW / 2 - 8, y); ctx.lineTo(tubeX - tubeW / 2 - (long ? 22 : i % 5 === 0 ? 16 : 12), y); ctx.stroke();
      if (long && (!compact || i % 20 === 0)) text(ctx, (i / 100).toFixed(1), tubeX - tubeW / 2 - 34, y, C.axis, 11, 'right');
    }
    text(ctx, 'm', tubeX - tubeW / 2 - 34, top - 12, C.axis, 11, 'right');

    // 水
    ctx.fillStyle = C.water;
    ctx.fillRect(tubeX - tubeW / 2, waterY, tubeW, bot - waterY);
    ctx.strokeStyle = C.waterEdge; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tubeX - tubeW / 2, waterY); ctx.lineTo(tubeX + tubeW / 2, waterY); ctx.stroke();

    // 管內位移駐波包絡（大小隨響度）：水面是位移節點，管口外 e 處是腹點
    const half = tubeW / 2 - 4;
    ctx.save();
    ctx.beginPath(); ctx.rect(tubeX - tubeW / 2, top - 30, tubeW, waterY - top + 30); ctx.clip();
    for (const sign of [1, -1]) {
      ctx.beginPath();
      for (let i = 0; i <= 120; i += 1) {
        const d = L * i / 120;          // 從管口往下的深度
        const s = Math.sin(M.k * (L - d)); // 從水面量起：sin(k·(到水面的距離))
        const x = tubeX + sign * half * R * Math.abs(s);
        if (i) ctx.lineTo(x, Y(d)); else ctx.moveTo(x, Y(d));
      }
      ctx.strokeStyle = C.disp; ctx.lineWidth = 2; ctx.globalAlpha = 0.25 + 0.75 * R;
      ctx.stroke();
    }
    ctx.restore();

    // 管壁
    ctx.strokeStyle = C.glass; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tubeX - tubeW / 2, top); ctx.lineTo(tubeX - tubeW / 2, bot);
    ctx.lineTo(tubeX + tubeW / 2, bot); ctx.lineTo(tubeX + tubeW / 2, top);
    ctx.stroke();

    // 儲水筒（連通管：水面同高）
    const resX = tubeX + tubeW / 2 + (compact ? 46 : 58);
    const resW = compact ? 34 : 44, resH = compact ? 46 : 60;
    const resTop = waterY - resH * 0.45;
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tubeX, bot); ctx.lineTo(tubeX, bot + 10);
    ctx.bezierCurveTo(tubeX + 40, bot + 22, resX - 10, resTop + resH + 60, resX, resTop + resH);
    ctx.stroke();
    ctx.fillStyle = C.water;
    ctx.fillRect(resX - resW / 2, waterY, resW, resTop + resH - waterY);
    ctx.strokeStyle = C.glass; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(resX - resW / 2, resTop); ctx.lineTo(resX - resW / 2, resTop + resH); ctx.lineTo(resX + resW / 2, resTop + resH); ctx.lineTo(resX + resW / 2, resTop); ctx.stroke();
    ctx.strokeStyle = C.waterEdge; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(resX - resW / 2, waterY); ctx.lineTo(resX + resW / 2, waterY); ctx.stroke();
    if (!compact) text(ctx, '儲水筒下移', resX, resTop - 12, C.axis, 12, 'center');

    // 音叉在管口上方
    const shake = 1.5 * Math.sin(phase * 8);
    fork(ctx, tubeX - 6, top - 26 + shake * 0, compact ? 0.8 : 1, R);
    text(ctx, `音叉 f = ${M.f.toFixed(0)} Hz`, tubeX + (compact ? 30 : 36), top - 50, C.ink, 13, 'left', 'middle', 'bold ');

    // 空氣柱長度標示
    const lx = tubeX + tubeW / 2 + 10;
    api.drawArrow(ctx, lx, (top + waterY) / 2, lx, top + 2, C.ink, 0.6);
    api.drawArrow(ctx, lx, (top + waterY) / 2, lx, waterY - 2, C.ink, 0.6);
    api.drawSceneLabel(ctx, lx + 6, (top + waterY) / 2 - 14, `L = ${L.toFixed(3)} m`, 'left');

    // 響度計
    const mx = compact ? 16 : 18, mw = compact ? 18 : 22;
    const my0 = top + 20, my1 = compact ? bot : bot - 40;
    text(ctx, '響度', mx, top, C.ink, 13, 'left', 'middle', 'bold ');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(mx, my0, mw, my1 - my0);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(mx + 0.5, my0 + 0.5, mw - 1, my1 - my0 - 1);
    const mh = (my1 - my0 - 2) * loud;
    ctx.fillStyle = C.loud; ctx.fillRect(mx + 1, my1 - 1 - mh, mw - 2, mh);
    if (loud > 0.8) tagCenter(api, ctx, tubeX, top + 8, '共鳴！');

    // 右側（或下方）：響度－空氣柱長度圖
    const g = compact
      ? { x: 44, y: h * 0.56 + 48, w: w - 60, h: h - (h * 0.56 + 48) - 44 }
      : { x: appW + 50, y: 70, w: w - appW - 76, h: h - 130 };
    panel(ctx, g);
    const GX = Lx => g.x + g.w * Lx / TUBE_MAX;
    const GY = I => g.y + g.h - 8 - (g.h - 30) * I;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 1; i < 10; i += 1) { const x = Math.round(GX(i / 10)) + 0.5; ctx.beginPath(); ctx.moveTo(x, g.y + 1); ctx.lineTo(x, g.y + g.h - 1); ctx.stroke(); }
    for (let i = 0; i <= 10; i += (compact ? 2 : 1)) text(ctx, (i / 10).toFixed(1), GX(i / 10), g.y + g.h + 12, C.axis, 12, 'center');
    text(ctx, '空氣柱長度 L（m）', g.x + g.w, g.y + g.h + 30, C.axis, 12, 'right');
    text(ctx, compact ? '響度' : '相對響度（強度）', g.x, g.y - 12, C.axis, 12, 'left');
    text(ctx, compact ? '響度－L 紀錄' : '水位下降時記錄的響度：峰值就是共鳴位置', g.x + g.w, g.y - 12, C.ink, 13, 'right', 'middle', 'bold ');
    // 已掃過的部分
    ctx.save();
    ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip();
    ctx.beginPath();
    const steps = Math.max(2, Math.ceil((GX(L) - GX(L_MIN)) * 1.5));
    for (let i = 0; i <= steps; i += 1) {
      const Lx = L_MIN + (L - L_MIN) * i / steps;
      const a = M.amp(Lx);
      if (i) ctx.lineTo(GX(Lx), GY(a * a)); else ctx.moveTo(GX(Lx), GY(a * a));
    }
    ctx.strokeStyle = C.loud; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
    // 目前位置游標
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(GX(L), g.y + 2); ctx.lineTo(GX(L), g.y + g.h - 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.loud; ctx.beginPath(); ctx.arc(GX(L), GY(loud), 5, 0, 2 * Math.PI); ctx.fill();

    // 已出現的共鳴位置（讀到 mm）
    const found = M.peaks.filter(p => p <= L + 1e-9).map(p => Math.round(p * 1000) / 1000);
    found.forEach((p, i) => {
      const x = GX(p);
      ctx.save(); ctx.setLineDash([2, 4]); ctx.strokeStyle = C.disp; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, GY(1) - 4); ctx.lineTo(x, g.y + g.h - 2); ctx.stroke(); ctx.restore();
      const name = `L${sub(i + 1)}`;
      text(ctx, compact ? name : `${name} = ${p.toFixed(3)} m`, x + 5, GY(1) - 2, C.disp, 13, 'left', 'middle', 'bold ');
    });
    if (found.length >= 2) {
      const yb = GY(0.5);
      const a = GX(found[0]), b = GX(found[1]);
      api.drawArrow(ctx, (a + b) / 2, yb, a + 2, yb, C.disp, 0.7);
      api.drawArrow(ctx, (a + b) / 2, yb, b - 2, yb, C.disp, 0.7);
      tagCenter(api, ctx, (a + b) / 2, yb + 6, 'L₂ − L₁ = λ/2');
    }
    return { M, found, L };
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>空氣柱共鳴：管內的聲波駐波</h2>
  <p class="module-copy">聲波在管內來回反射形成縱波駐波。開口端是位移腹點、封閉端是位移節點；壓力變化的節點與腹點恰好相反。只有符合兩端條件的波長才會共鳴，因此開口管有所有整數倍諧音，一端封閉管只有奇數倍。</p></div>
  <div class="legend" aria-label="空氣柱共鳴圖例">
    <span class="blue"><i class="dot"></i>位移駐波</span>
    <span class="red"><i class="dot"></i>壓力變化</span>
    <span class="orange"><i class="dot"></i>響度</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="ac-b1">波長<small></small></div>
  <div class="badge" id="ac-b2">頻率<small></small></div>
  <div class="badge" id="ac-b3">節點／腹點<small></small></div>
  <div class="badge" id="ac-b4">管型規則<small></small></div>
</div>
<div class="plot-wrap"><canvas id="ac-canvas" role="img" aria-label="空氣柱內的縱波駐波：空氣分子沿管軸振動，下方圖顯示位移與壓力的節點和腹點；共鳴管實驗模式顯示水位下降時響度與空氣柱長度的關係。"></canvas></div>
<div class="controls">
  <div class="control"><label for="ac-mode">示範模式</label>
    <select id="ac-mode"><option value="standing" selected>管內駐波</option><option value="experiment">共鳴管實驗（音叉＋水位）</option></select></div>
  <div class="control" data-ac="standing"><label for="ac-type">管型</label>
    <select id="ac-type"><option value="open">兩端開口</option><option value="closed" selected>一端封閉</option></select></div>
  <div class="control" data-ac="standing"><label for="ac-length">管長 L：<span id="ac-length-out">0.60 m</span></label>
    <input id="ac-length" type="range" min="0.2" max="1.5" step="0.01" value="0.6"></div>
  <div class="control" data-ac="standing"><label for="ac-n">共振模式 n：<span id="ac-n-out">2</span></label>
    <input id="ac-n" type="range" min="1" max="6" step="1" value="2"></div>
  <div class="control" data-ac="experiment" hidden><label for="ac-fork">音叉頻率 f：<span id="ac-fork-out">512 Hz</span></label>
    <input id="ac-fork" type="range" min="256" max="1024" step="1" value="512"></div>
  <div class="control" data-ac="experiment" hidden><label for="ac-level">空氣柱長度 L：<span id="ac-level-out">0.020 m</span></label>
    <input id="ac-level" type="range" min="0.02" max="0.95" step="0.001" value="0.02"></div>
  <div class="control"><label for="ac-temp">氣溫：<span id="ac-temp-out">20 °C</span></label>
    <input id="ac-temp" type="range" min="0" max="40" step="1" value="20"></div>
  <div class="control"><label for="ac-radius">管半徑 r：<span id="ac-radius-out">2.0 cm</span></label>
    <input id="ac-radius" type="range" min="1" max="5" step="0.1" value="2"></div>
  <div class="control"><label for="ac-speed">播放速度：<span id="ac-speed-out">1.00x</span></label>
    <input id="ac-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="ac-p-open">兩端開口：基音</button>
  <button type="button" class="preset" id="ac-p-closed">一端封閉：基音</button>
  <button type="button" class="preset active" id="ac-p-closed3">一端封閉：第 3 諧音</button>
  <button type="button" class="preset" id="ac-p-exp">共鳴管實驗 512 Hz</button>
</div>
<div class="checks">
  <label class="check" data-ac="standing"><input type="checkbox" id="ac-pressure" checked>顯示壓力變化（紅）</label>
  <label class="check" data-ac="standing"><input type="checkbox" id="ac-molecules" checked>顯示空氣分子</label>
  <label class="check"><input type="checkbox" id="ac-endcorr">端點校正 e = 0.6r</label>
  <label class="check" data-ac="experiment" hidden><input type="checkbox" id="ac-auto" checked>自動降低水位</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看「一端封閉：基音」：封閉端的空氣分子動不了（位移節點），開口端動得最大（位移腹點），管長剛好是 λ/4。再按 n = 2，管內塞進 3/4 個波長，頻率變成 3 倍——封閉管跳過偶數倍。切到兩端開口比較：兩端都是腹點，所以 1、2、3… 倍都有。</p>
  <p><strong>共鳴管實驗：</strong>音叉頻率固定，水位下降、空氣柱變長；第一次很響時 L₁ ≈ λ/4，第二次 L₂ ≈ 3λ/4。管口外的端點校正 e 未知，但相減就消掉了：λ = 2(L₂ − L₁)，v = fλ。</p>
  <p><strong>強調：</strong>位移節點就是壓力腹點：分子不動的地方，兩側分子輪流擠過來、拉開，壓力變化最大。動畫已放慢、位移已放大；響度曲線的峰寬為示意。</p>
</section>
<style>#ac-canvas{height:min(70vh,600px);min-height:480px}
@media (max-width:760px){#ac-canvas{height:560px;min-height:500px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'ac-p-open': () => { set('ac-mode', 'standing'); set('ac-type', 'open'); set('ac-n', 1); set('ac-length', 0.6); },
        'ac-p-closed': () => { set('ac-mode', 'standing'); set('ac-type', 'closed'); set('ac-n', 1); set('ac-length', 0.6); },
        'ac-p-closed3': () => { set('ac-mode', 'standing'); set('ac-type', 'closed'); set('ac-n', 2); set('ac-length', 0.6); },
        'ac-p-exp': () => { set('ac-mode', 'experiment'); set('ac-fork', 512); set('ac-level', L_MIN); api.$('ac-auto').checked = true; api.$('ac-endcorr').checked = true; }
      };
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); setPresetActive(id); syncVisibility(api); api.redraw(); });
      }
      api.$('ac-mode').addEventListener('change', () => { syncVisibility(api); setPresetActive(null); });
      for (const id of ['ac-type', 'ac-n', 'ac-length', 'ac-fork']) api.$(id).addEventListener('input', () => setPresetActive(null));
      syncVisibility(api);
    },

    playback(api) { return api.number('ac-speed'); },

    reset(api) { api.$('ac-level').value = String(L_MIN); lastApiTime = 0; },

    draw(api) {
      const exp = api.$('ac-mode').value === 'experiment';
      const T = api.number('ac-temp');
      const v = soundSpeed(T);
      api.setText('ac-length-out', `${api.number('ac-length').toFixed(2)} m`);
      api.setText('ac-fork-out', `${api.number('ac-fork').toFixed(0)} Hz`);
      api.setText('ac-temp-out', `${T.toFixed(0)} °C（v = ${v.toFixed(0)} m/s）`);
      api.setText('ac-radius-out', `${api.number('ac-radius').toFixed(1)} cm（0.6r = ${(0.6 * api.number('ac-radius')).toFixed(1)} cm）`);
      api.setText('ac-speed-out', `${api.number('ac-speed').toFixed(2)}x`);
      const n = Math.round(api.number('ac-n'));
      api.setText('ac-n-out', api.$('ac-type').value === 'open' ? `${n}（第 ${n} 諧音）` : `${n}（第 ${2 * n - 1} 諧音）`);

      // 自動降水位：以 api.time 的變化量推進
      const now = api.time;
      let d = now - lastApiTime;
      if (d < 0) d = 0;
      lastApiTime = now;
      let L = api.number('ac-level');
      if (exp && api.$('ac-auto').checked && d > 0 && L < L_MAX) {
        L = Math.min(L_MAX, L + SWEEP_RATE * Math.min(d, 0.25));
        api.$('ac-level').value = String(L);
        L = api.number('ac-level');
      }
      api.setText('ac-level-out', `${L.toFixed(3)} m`);

      const { ctx, w, h } = api.resizeCanvas(api.$('ac-canvas'));
      api.clearCanvas(ctx, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);

      if (!exp) {
        const M = drawStanding(api, ctx, w, h);
        const Lname = M.e > 0 ? "L'" : 'L';
        const lam = M.type === 'open' ? `\\lambda_n=\\dfrac{2${Lname}}{n}` : `\\lambda=\\dfrac{4${Lname}}{2n-1}`;
        api.$('ac-b1').innerHTML = `波長 λ = ${M.lambda.toFixed(3)} m<small>${api.math(lam)}${M.e > 0 ? `　有效長度 L' = ${M.Le.toFixed(3)} m` : ''}</small>`;
        const ff = M.type === 'open' ? `f_n=\\dfrac{nv}{2${Lname}}` : `f=\\dfrac{(2n-1)v}{4${Lname}}`;
        api.$('ac-b2').innerHTML = `f = ${M.f.toFixed(1)} Hz<small>${api.math(ff)}　基音 f₁ = ${M.f1.toFixed(1)} Hz</small>`;
        const list = (arr, max) => arr.slice(0, max).map(x => Math.abs(x) < 5e-4 ? '0' : (x < 0 ? '−' + (-x).toFixed(3) : x.toFixed(2))).join('、') + (arr.length > max ? '…' : '');
        api.$('ac-b3').innerHTML = `位移節點 ${M.nodes.length} 個、腹點 ${M.antinodes.length} 個<small>節點 x = ${list(M.nodes, 4)} m；腹點 x = ${list(M.antinodes, 4)} m（從左管口量起${M.e > 0 ? '，負值在管外' : ''}）</small>`;
        api.$('ac-b4').innerHTML = M.type === 'open'
          ? `兩端開口：所有整數倍<small>兩端皆位移腹點；管長 = n 個半波長</small>`
          : `一端封閉：只有奇數倍<small>封閉端節點、開口端腹點；管長 = 奇數個 λ/4</small>`;
      } else {
        const R = drawExperiment(api, ctx, w, h, L);
        const M = R.M;
        api.$('ac-b1').innerHTML = `λ = v/f = ${M.lambda.toFixed(3)} m<small>${api.math('\\lambda=v/f')}　理論值（v = ${M.v.toFixed(0)} m/s）</small>`;
        api.$('ac-b2').innerHTML = R.found.length >= 1
          ? `L₁ = ${R.found[0].toFixed(3)} m<small>第一次共鳴：${api.math('L_1+e=\\lambda/4')}</small>`
          : `L₁：尚未出現<small>水位下降中，等第一次變響</small>`;
        api.$('ac-b3').innerHTML = R.found.length >= 2
          ? `L₂ = ${R.found[1].toFixed(3)} m<small>第二次共鳴：${api.math('L_2+e=3\\lambda/4')}</small>`
          : `L₂：尚未出現<small>${api.math('L_2+e=3\\lambda/4')}</small>`;
        if (R.found.length >= 2) {
          const lamM = 2 * (R.found[1] - R.found[0]);
          const vM = M.f * lamM;
          const eM = lamM / 4 - R.found[0];
          api.$('ac-b4').innerHTML = `測得 v = ${vM.toFixed(0)} m/s<small>${api.math('v=f\\cdot 2(L_2-L_1)')}　e ≈ ${(eM * 100).toFixed(1)} cm</small>`;
        } else {
          api.$('ac-b4').innerHTML = `測得 v：需要 L₁、L₂<small>${api.math('L_2-L_1=\\lambda/2')}，端點校正相減消去</small>`;
        }
      }
    }
  };
})();
