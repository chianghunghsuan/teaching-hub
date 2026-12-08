// 哈伯定律與宇宙膨脹：二維「葡萄乾麵包」宇宙隨尺度因子 a(t) 均勻伸展。
// 任選一個星系當觀察者，其他星系的退行速度都 ∝ 距離（v = H d），所以沒有中心。
// 模型：共動座標 r 固定，物理距離 d = a·r；簡化為 H 不變（a ∝ e^{Ht}），此時 z = Hd/c 對任何 z 都成立，
// 而「v ≈ cz」只是 z ≪ 1 時的都卜勒近似。星系間距、箭頭長度為示意；本動速度為隨機的小量（示意）。
(() => {
  const ID = 'hubble';
  const C_KMS = 299792.458;               // 光速 km/s
  const GYR_PER_INV_H = 977.79;            // 1/H₀ 的億年換算：1/(1 km/s/Mpc) = 977.79 Gyr
  const A_MAX = 1.4;                       // 動畫中尺度因子從 1 長到 1.4 再重來
  const RATE = Math.log(1.5) / 12 / 70;    // 播放速度 1、H₀ = 70 時，約 12 秒長大 1.5 倍
  const SIGMA_PEC = 400;                   // 本動速度（每個分量的標準差，km/s）
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const font = (size, weight = '') => `${weight} ${size}px ${FONT}`.trim();
  const GREEN = '#15803d', BLUE = '#2563eb', INK = '#1f2933', AXIS = '#475569', ORANGE = '#ea580c';
  // 星系光譜中的特徵譜線（靜止波長，nm）
  const LINES = [
    { nm: 393.37, label: 'Ca K' }, { nm: 396.85, label: 'Ca H' }, { nm: 486.13, label: 'Hβ' },
    { nm: 589.3, label: 'Na D' }, { nm: 656.28, label: 'Hα' }
  ];
  const SPEC_MIN = 370, SPEC_MAX = 800;

  // ---- 狀態 ----
  let lnA = 0, lastTime = 0;
  let observer = [0, 0];                   // 觀察者所在格子（0,0）= 銀河系
  let pan = null;                          // { from:[x,y], start } 換觀察者時鏡頭平移
  let hopIndex = 0;
  let lastRedrawRequest = 0;
  let wrapped = false;                     // 尺度因子已重來過一輪（重來後才淡入）
  let galaxyHits = [];

  // ---- 無限延伸的星系場：每個格子一個星系，位置抖動、大小方向隨機（由雜湊決定，所以永遠一樣） ----
  function hash(i, j, k) {
    let x = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1442695041)) | 0;
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  function gauss(i, j, k) {   // 近似常態分布（Box–Muller）
    const u = Math.max(1e-9, hash(i, j, k)), v = hash(i, j, k + 17);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  // 共動位置（單位：格距 L）
  function cellPos(i, j) {
    if (i === 0 && j === 0) return [0, 0];
    return [i + (hash(i, j, 1) - .5) * .64, j + (hash(i, j, 2) - .5) * .64];
  }
  const pecVel = (i, j) => (i === 0 && j === 0) ? [0, 0] : [SIGMA_PEC * gauss(i, j, 3), SIGMA_PEC * gauss(i, j, 4)];

  function settings(api) {
    return {
      H: api.number('hub-h0'), R: api.number('hub-range'),
      arrows: api.$('hub-arrows').checked, grid: api.$('hub-grid').checked, pec: api.$('hub-pec').checked
    };
  }
  let cellsPerR = 5.5;                     // 量測半徑 R 內約有幾個格距（手機畫面較稀疏）
  const spacing = R => R / cellsPerR;      // 共動格距 L（Mpc）：與觀測範圍成比例，畫面密度固定（示意）

  // 觀察者到某星系：物理距離向量（Mpc）與相對速度（km/s）
  function relative(cell, s, a) {
    const L = spacing(s.R);
    const [x, y] = cellPos(...cell), [ox, oy] = cellPos(...observer);
    const dx = a * (x - ox) * L, dy = a * (y - oy) * L;
    const d = Math.hypot(dx, dy);
    let vx = s.H * dx, vy = s.H * dy;
    if (s.pec) {
      const [ux, uy] = pecVel(...cell), [uox, uoy] = pecVel(...observer);
      vx += ux - uox; vy += uy - uoy;
    }
    // 視向速度：相對速度在視線方向的分量（光譜只量得到這一項）
    const vr = d > 0 ? (vx * dx + vy * dy) / d : 0;
    return { dx, dy, d, vx, vy, vr };
  }

  // 量光譜的三個星系：在不同方向、距觀察者約 0.22R、0.45R、0.68R（a = 1 時）
  function targets() {
    const wants = [[.22, 125], [.45, 215], [.68, 25]];
    const [ox, oy] = cellPos(...observer);
    return wants.map(([frac, deg], index) => {
      const tx = ox + frac * cellsPerR * Math.cos(deg * Math.PI / 180), ty = oy - frac * cellsPerR * Math.sin(deg * Math.PI / 180);
      let best = null, bestD = Infinity;
      for (let i = Math.floor(tx) - 2; i <= Math.ceil(tx) + 2; i += 1) {
        for (let j = Math.floor(ty) - 2; j <= Math.ceil(ty) + 2; j += 1) {
          if (i === observer[0] && j === observer[1]) continue;
          const [x, y] = cellPos(i, j), dd = Math.hypot(x - tx, y - ty);
          if (dd < bestD) { bestD = dd; best = [i, j]; }
        }
      }
      return { cell: best, name: 'ABC'[index] };
    });
  }

  function setObserver(cell) {
    if (cell[0] === observer[0] && cell[1] === observer[1]) return;
    pan = { from: cameraCenter(), start: performance.now() };
    observer = cell;
  }
  function cameraCenter() {
    const target = cellPos(...observer);
    if (!pan) return target;
    const t = Math.min(1, (performance.now() - pan.start) / 700);
    const e = t * t * (3 - 2 * t);
    if (t >= 1) { pan = null; return target; }
    return [pan.from[0] + (target[0] - pan.from[0]) * e, pan.from[1] + (target[1] - pan.from[1]) * e];
  }

  // ---------- 繪圖小工具 ----------
  function panel(ctx, x, y, w, h, fill = '#ffffff') {
    ctx.save(); ctx.fillStyle = fill; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, 8); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function text(ctx, str, x, y, color, size = 13, align = 'left', weight = '', baseline = 'middle') {
    ctx.save(); ctx.fillStyle = color; ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.fillText(str, x, y); ctx.restore();
  }
  function tag(ctx, str, x, y, color, align = 'left', bounds = null) {
    ctx.save(); ctx.font = font(13, '700');
    const tw = ctx.measureText(str).width + 14;
    let left = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
    if (bounds) left = Math.max(bounds[0], Math.min(bounds[1] - tw, left));
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = color; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(left, y - 11, tw, 22, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(str, left + 7, y + .5);
    ctx.restore();
  }
  // 地圖上的文字：加半透明白底，避免被箭頭蓋住
  function note(ctx, str, x, y, color, size = 13, align = 'left', weight = '') {
    ctx.save(); ctx.font = font(size, weight);
    const tw = ctx.measureText(str).width;
    const left = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
    ctx.fillStyle = 'rgba(248,250,252,.9)'; ctx.beginPath(); ctx.roundRect(left - 5, y - size / 2 - 4, tw + 10, size + 8, 5); ctx.fill();
    ctx.restore();
    text(ctx, str, x, y, color, size, align, weight);
  }
  function niceStep(range, count) {
    const raw = range / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  const fmtInt = v => Math.round(v).toLocaleString('en-US');

  // ---------- 宇宙地圖（以觀察者為中心） ----------
  function drawMap(ctx, api, x, y, w, h, s, a, fade, tgt) {
    panel(ctx, x, y, w, h, '#f8fafc');
    ctx.save(); ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 8); ctx.clip();
    const L = spacing(s.R);
    const cx = x + w / 2, cy = y + h / 2 + 14;
    const Rpx = Math.min(w, h - 44) / 2 - 18;     // 量測範圍 R 對應的像素
    const k = Rpx / s.R;                          // 每 Mpc 幾像素（物理距離）
    const cam = cameraCenter();
    const toScreen = (gx, gy) => [cx + a * (gx - cam[0]) * L * k, cy + a * (gy - cam[1]) * L * k];

    // 共動格線：跟著空間一起伸展（葡萄乾麵包的「麵團」）
    const reach = Math.hypot(w, h) / 2 / (a * L * k) + 2;
    if (s.grid) {
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
      for (let g = Math.floor(cam[0] - reach); g <= cam[0] + reach; g += 1) {
        const [sx] = toScreen(g + .5, 0);
        ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx, y + h); ctx.stroke();
      }
      for (let g = Math.floor(cam[1] - reach); g <= cam[1] + reach; g += 1) {
        const [, sy] = toScreen(0, g + .5);
        ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x + w, sy); ctx.stroke();
      }
    }
    // 量測範圍圓
    ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, Rpx, 0, Math.PI * 2); ctx.stroke(); ctx.restore();

    galaxyHits = [];
    const targetKeys = new Map(tgt.map(t => [t.cell.join(','), t.name]));
    const arrowScale = .16 * k / 70 * 1;          // 箭頭長度（px）= v × 0.16·k/70：H₀ = 70 時為距離的 16%
    const labels = [];
    const i0 = Math.floor(cam[0] - reach), i1 = Math.ceil(cam[0] + reach);
    const j0 = Math.floor(cam[1] - reach), j1 = Math.ceil(cam[1] + reach);
    for (let i = i0; i <= i1; i += 1) {
      for (let j = j0; j <= j1; j += 1) {
        const [gx, gy] = cellPos(i, j);
        const [sx, sy] = toScreen(gx, gy);
        if (sx < x - 10 || sx > x + w + 10 || sy < y - 10 || sy > y + h + 10) continue;
        const isObs = i === observer[0] && j === observer[1];
        const rel = relative([i, j], s, a);
        const inside = rel.d * k <= Rpx;
        galaxyHits.push({ sx, sy, cell: [i, j] });
        // 速度箭頭（只畫量測範圍內）
        if (s.arrows && inside && !isObs) {
          const ex = sx + rel.vx * arrowScale, ey = sy + rel.vy * arrowScale;
          const len = Math.hypot(ex - sx, ey - sy);
          ctx.globalAlpha = fade;
          if (len > 7) api.drawArrow(ctx, sx, sy, ex, ey, GREEN, .8);
          else api.strokeSegment(ctx, { x: sx, y: sy }, { x: ex, y: ey }, GREEN, 1.6);
          ctx.globalAlpha = 1;
        }
        // 星系本體：小橢圓（深灰），大小與傾角隨機
        const size = 2.6 + hash(i, j, 5) * 2.6, tilt = hash(i, j, 6) * Math.PI;
        ctx.save(); ctx.globalAlpha = fade * (inside ? 1 : .45);
        ctx.translate(sx, sy); ctx.rotate(tilt);
        ctx.scale(1, .5);
        ctx.fillStyle = 'rgba(71,85,105,.22)'; ctx.beginPath(); ctx.arc(0, 0, size * 1.75, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(0, 0, size * .85, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (isObs) {
          ctx.save(); ctx.strokeStyle = BLUE; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        }
        const key = `${i},${j}`;
        if (i === 0 && j === 0) labels.push([sx, sy, isObs ? '銀河系（觀察者）' : '銀河系', BLUE]);
        else if (isObs) labels.push([sx, sy, '觀察者', BLUE]);
        if (targetKeys.has(key)) labels.push([sx, sy, targetKeys.get(key), INK, true]);
      }
    }
    for (const [lx, ly, str, color, small] of labels) {
      if (small) tag(ctx, str, lx - 8, ly - 18, color, 'center');
      else tag(ctx, str, lx + 14, ly + 20, color, 'left', [x + 4, x + w - 4]);
    }
    ctx.restore();

    // 標題、比例尺、說明
    note(ctx, w < 420 ? '膨脹的宇宙（觀察者在中心）' : '膨脹的宇宙：以觀察者為中心看出去', x + 12, y + 16, INK, 14, 'left', '700');
    note(ctx, `量測範圍 R = ${s.R} Mpc`, cx, cy - Rpx - 10, AXIS, 13, 'center');
    const barMpc = niceStep(s.R, 3), barPx = barMpc * k;
    const bx = x + w - 16 - barPx, by = y + h - 16;
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by); ctx.lineTo(bx + barPx, by); ctx.lineTo(bx + barPx, by - 5); ctx.stroke(); ctx.restore();
    note(ctx, `${barMpc} Mpc`, bx + barPx / 2, by - 13, INK, 13, 'center');
    note(ctx, w < 420 ? '點選星系可換觀察者' : '格線隨空間伸展；點選任一星系可換觀察者', x + 12, y + h - 14, AXIS, 13);
  }

  // ---------- v–d 圖 ----------
  function drawGraph(ctx, x, y, w, h, s, points, fit, tgtRel) {
    panel(ctx, x, y, w, h);
    const compact = w < 420;
    const L = x + 58, R = x + w - 16, T = y + 34, B = y + h - 40;
    const yMax = 160 * s.R;                        // 固定縱軸：H₀ 加倍時看得出斜率變陡
    const yStep = niceStep(yMax, 4), xStep = niceStep(s.R, compact ? 3 : 5);
    const xOf = d => L + d / s.R * (R - L), yOf = v => B - v / yMax * (B - T);
    text(ctx, compact ? 'v–d 圖（哈伯圖）' : 'v–d 圖（哈伯圖）：退行速度 vs 距離', x + 12, y + 16, INK, 14, 'left', '700');
    ctx.save(); ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
    for (let d = xStep; d <= s.R + 1e-6; d += xStep) { ctx.beginPath(); ctx.moveTo(xOf(d), T); ctx.lineTo(xOf(d), B); ctx.stroke(); }
    for (let v = yStep; v <= yMax + 1e-6; v += yStep) { ctx.beginPath(); ctx.moveTo(L, yOf(v)); ctx.lineTo(R, yOf(v)); ctx.stroke(); }
    ctx.restore();
    for (let d = 0; d <= s.R + 1e-6; d += xStep) text(ctx, String(Math.round(d)), xOf(d), B + 12, AXIS, 12, 'center');
    for (let v = 0; v <= yMax + 1e-6; v += yStep) text(ctx, String(Math.round(v / 1000)), L - 6, yOf(v), AXIS, 12, 'right');
    text(ctx, '距離 d（Mpc）', (L + R) / 2, B + 29, AXIS, 13, 'center');
    ctx.save(); ctx.translate(x + 14, (T + B) / 2); ctx.rotate(-Math.PI / 2);
    text(ctx, 'v（10³ km/s）', 0, 0, AXIS, 13, 'center'); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(L, T, R - L, B - T); ctx.clip();
    // H₀ = 70 參考線
    if (Math.abs(s.H - 70) > .5) {
      ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(xOf(0), yOf(0)); ctx.lineTo(xOf(s.R), yOf(70 * s.R)); ctx.stroke(); ctx.restore();
    }
    // 資料點與擬合直線
    ctx.fillStyle = 'rgba(21,128,61,.75)';
    for (const p of points) { ctx.beginPath(); ctx.arc(xOf(p.d), yOf(p.v), 3.4, 0, Math.PI * 2); ctx.fill(); }
    if (fit) {
      ctx.strokeStyle = GREEN; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(xOf(0), yOf(0)); ctx.lineTo(xOf(s.R), yOf(fit * s.R)); ctx.stroke();
    }
    ctx.restore();
    for (const t of tgtRel) {
      if (t.rel.d > s.R) continue;
      const px = xOf(t.rel.d), py = yOf(t.rel.vr);
      ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      text(ctx, t.name, px + 8, py + 12, INK, 13, 'left', '700');
    }
    ctx.save(); ctx.strokeStyle = AXIS; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(L, T - 4); ctx.lineTo(L, B); ctx.lineTo(R, B); ctx.stroke(); ctx.restore();
    if (fit) tag(ctx, `擬合斜率 H₀ = ${fit.toFixed(1)} km/s/Mpc`, L + 10, T + 12, GREEN);
    if (Math.abs(s.H - 70) > .5 && !compact) text(ctx, '虛線：H₀ = 70', R - 6, yOf(70 * s.R) + (s.H > 70 ? 14 : -14), '#64748b', 13, 'right');
  }

  // ---------- 光譜（深色區） ----------
  function drawSpectra(ctx, api, x, y, w, h, s, tgtRel) {
    ctx.save(); ctx.fillStyle = '#0b1220'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.restore();
    const compact = w < 420;
    text(ctx, compact ? '星系光譜：吸收線紅移' : '星系光譜：吸收線向長波長（紅端）移動', x + 12, y + 16, '#f8fafc', 14, 'left', '700');
    const sx0 = x + 14, sx1 = x + w - 14;
    const xOf = nm => sx0 + (nm - SPEC_MIN) / (SPEC_MAX - SPEC_MIN) * (sx1 - sx0);
    const noteH = compact ? 50 : 34;
    const rows = [{ name: '實驗室', z: 0, rel: null }, ...tgtRel.map(t => ({ name: t.name, z: t.rel.vr / C_KMS, rel: t.rel }))];
    const labExtra = 16;
    const rowH = (h - 34 - noteH - labExtra) / rows.length, stripH = Math.min(30, rowH - 26);
    rows.forEach((row, index) => {
      const ry = y + 34 + index * rowH + (index ? labExtra : 0), stripY = ry + 18;
      const label = row.rel
        ? (compact ? `${row.name}：d=${Math.round(row.rel.d)} Mpc　z=${row.z.toFixed(3)}` : `${row.name}：d = ${Math.round(row.rel.d)} Mpc，v = ${fmtInt(row.rel.vr)} km/s，z = Δλ/λ₀ = ${row.z.toFixed(3)}`)
        : '實驗室光源（靜止，z = 0）';
      text(ctx, label, sx0, ry + 7, row.rel ? '#f8fafc' : '#cbd5e1', 13, 'left', row.rel ? '700' : '');
      // 連續光譜（可見光區上色，紫外、紅外為暗灰）
      for (let px = sx0; px < sx1; px += 2) {
        const nm = SPEC_MIN + (px + 1 - sx0) / (sx1 - sx0) * (SPEC_MAX - SPEC_MIN);
        ctx.fillStyle = nm < 380 || nm > 750 ? '#1e293b' : api.wavelengthColor(nm, 44);
        ctx.fillRect(px, stripY, 2.4, stripH);
      }
      // 吸收線：λ = λ₀(1 + z)
      for (const line of LINES) {
        const restX = xOf(line.nm), obs = line.nm * (1 + row.z);
        if (obs > SPEC_MAX) continue;
        const ox = xOf(obs);
        ctx.fillStyle = obs > 750 ? '#94a3b8' : '#020409';
        ctx.fillRect(ox - 1.5, stripY, 3, stripH);
        if (row.rel) {
          // 靜止位置的白色小刻度，看出位移
          ctx.fillStyle = 'rgba(248,250,252,.85)'; ctx.fillRect(restX - .75, stripY - 5, 1.5, 5);
        }
      }
      if (!row.rel) {
        // 實驗室列：標出譜線名稱（Ca H、K 太近，只標一次）
        for (const line of LINES) {
          if (line.label === 'Ca H') continue;
          const lx = xOf(line.label === 'Ca K' ? 395 : line.nm);
          text(ctx, line.label === 'Ca K' ? 'Ca H,K' : line.label, lx, stripY + stripH + 9, '#94a3b8', 12, 'center');
        }
      } else {
        // Hα 的位移箭頭
        const hx0 = xOf(656.28), obs = 656.28 * (1 + row.z), hx1 = xOf(Math.min(obs, SPEC_MAX));
        if (hx1 - hx0 > 6) api.drawArrow(ctx, hx0, stripY + stripH + 6, hx1, stripY + stripH + 6, '#f8fafc', .7);
        if (obs > SPEC_MAX) text(ctx, `Hα → ${Math.round(obs)} nm（紅外）`, sx1, stripY + stripH + 9, '#fca5a5', 12, 'right');
      }
    });
    const zMax = Math.max(...tgtRel.map(t => t.rel.vr / C_KMS));
    const noteY = y + h - noteH + 10;
    const n1 = '紅移是光在途中被空間伸展拉長：1 + z = a(接收) / a(發出)';
    const n2 = zMax > .1 ? 'z 已不小：v ≈ cz 的都卜勒式只是近似' : 'z ≪ 1 時才可用都卜勒近似 v ≈ cz';
    if (compact) {
      text(ctx, '紅移來自空間伸展：1 + z = a收 / a發', sx0, noteY, '#cbd5e1', 13);
      text(ctx, n2, sx0, noteY + 20, zMax > .1 ? '#fdba74' : '#cbd5e1', 13);
    } else {
      text(ctx, `${n1}；${n2}`, sx0, noteY + 4, zMax > .1 ? '#fdba74' : '#cbd5e1', 13);
    }
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>哈伯定律與宇宙膨脹</h2><p class="module-copy">宇宙像烤箱裡膨脹的葡萄乾麵包：所有距離同時乘上尺度因子 <span data-latex="a(t)"></span>。從任何一個星系看出去，其他星系都在遠離，而且越遠退得越快：<span data-latex="v=H_0\,d"></span>。每個星系看到的都一樣，所以宇宙沒有中心。</p></div>
  <div class="legend"><span class="green"><i class="dot"></i>退行速度（相對觀察者）</span><span class="blue"><i class="dot"></i>觀察者</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="hub-b-law">哈伯定律</div>
  <div class="badge" id="hub-b-age">宇宙年齡估計</div>
  <div class="badge" id="hub-b-z">紅移</div>
  <div class="badge" id="hub-b-a">尺度因子</div>
</div>
<div class="plot-wrap"><canvas id="hubble-canvas" role="img" aria-label="二維宇宙中的星系隨空間膨脹而互相遠離，以觀察者為中心畫出各星系的退行速度箭頭；右側為退行速度對距離的哈伯圖與擬合斜率，以及三個星系光譜中吸收線的紅移。"></canvas></div>
<div class="controls">
  <div class="control"><label for="hub-h0">哈伯常數 H₀：<span id="hub-h0-out">70 km/s/Mpc</span></label>
    <input id="hub-h0" type="range" min="30" max="150" step="1" value="70"></div>
  <div class="control"><label for="hub-range">量測範圍 R：<span id="hub-range-out">300 Mpc</span></label>
    <input id="hub-range" type="range" min="100" max="1000" step="50" value="300"></div>
  <div class="control"><label for="hub-speed">播放速度：<span id="hub-speed-out">1.00x</span></label>
    <input id="hub-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="hub-p-home">從銀河系看</button>
  <button type="button" class="preset" id="hub-p-hop">換一個星系當觀察者</button>
  <button type="button" class="preset" id="hub-p-double">H₀ 加倍</button>
  <button type="button" class="preset" id="hub-p-far">測量遠方星系</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="hub-arrows" checked>顯示速度箭頭</label>
  <label class="check"><input type="checkbox" id="hub-grid" checked>顯示隨空間伸展的格線</label>
  <label class="check"><input type="checkbox" id="hub-pec" checked>加入星系本動速度（約 ±400 km/s）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先「從銀河系看」：綠色箭頭全部向外，越遠越長，好像銀河系是宇宙中心。再按「換一個星系當觀察者」（或直接點選任一星系）：鏡頭移到別的星系，看到的箭頭圖案完全一樣——連銀河系也在遠離它。這就是「沒有中心」：不是星系在空間中飛出去，而是格線（空間本身）在伸展。右上的 v–d 圖是一條過原點的直線，斜率就是 H₀；按「H₀ 加倍」，直線變陡、膨脹變快、估計年齡減半。</p>
  <p><strong>強調：</strong><span data-latex="1/H_0"></span> 有時間的單位：<span data-latex="H_0=70\,\text{km/s/Mpc}"></span> 時 <span data-latex="1/H_0\approx 1.4\times10^{10}"></span> 年，是「假設一直等速膨脹」的宇宙年齡估計（目前測得約 138 億年）。光譜裡的吸收線一起往紅端移動，<span data-latex="z=\Delta\lambda/\lambda_0"></span>；宇宙學紅移來自光在旅途中被空間拉長，<span data-latex="1+z=a_{\text{收}}/a_{\text{發}}"></span>，只有 z 很小時才能用都卜勒近似 <span data-latex="v\approx cz"></span>。本模型假設 H 不變，星系間距、箭頭長度、本動速度都是示意。1 Mpc ≈ 326 萬光年。</p>
</section>
<style>#hubble-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#hubble-canvas{height:1040px;min-height:1020px}}</style>`,

    init(api) {
      const set = (id, value) => { api.$(id).value = String(value); };
      api.$('hub-p-home').addEventListener('click', () => { setObserver([0, 0]); lnA = 0; wrapped = false; api.redraw(); });
      api.$('hub-p-hop').addEventListener('click', () => {
        // 在目前觀察者附近、輪流換方向挑一個星系
        const dirs = [[2, -1], [-2, -1], [1, 2], [-1, 2], [2, 1], [-2, 1]];
        const [di, dj] = dirs[hopIndex++ % dirs.length];
        setObserver([observer[0] + di, observer[1] + dj]);
        api.redraw();
      });
      api.$('hub-p-double').addEventListener('click', () => { set('hub-h0', 140); api.redraw(); });
      api.$('hub-p-far').addEventListener('click', () => { set('hub-range', 1000); set('hub-h0', 70); api.redraw(); });
      api.$('hubble-canvas').addEventListener('pointerdown', event => {
        const rect = event.currentTarget.getBoundingClientRect();
        const px = event.clientX - rect.left, py = event.clientY - rect.top;
        let best = null, bestD = 16;
        for (const g of galaxyHits) {
          const dd = Math.hypot(g.sx - px, g.sy - py);
          if (dd < bestD) { bestD = dd; best = g; }
        }
        if (best) { setObserver(best.cell); api.redraw(); }
      });
    },

    playback(api) { return api.number('hub-speed'); },

    reset() { lnA = 0; lastTime = 0; wrapped = false; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$(`${ID}-canvas`));
      api.clearCanvas(ctx, w, h);
      const s = settings(api);
      cellsPerR = w < 680 ? 4.2 : 5.5;

      // 尺度因子：d(ln a)/dt = H（H 不變 → a ∝ e^{Ht}）；動畫時間已壓縮，長到 A_MAX 後重來
      const t = api.time;
      let dt = t - lastTime;
      if (dt < 0) { lnA = 0; dt = 0; wrapped = false; }
      lastTime = t;
      lnA += Math.min(dt, .1) * s.H * RATE;
      if (lnA > Math.log(A_MAX)) { lnA = 0; wrapped = true; }
      const a = Math.exp(lnA);
      const loopFrac = lnA / Math.log(A_MAX);
      const fade = Math.min(1, wrapped ? loopFrac / .04 + .15 : 1, (1 - loopFrac) / .05 + .15);

      const tgt = targets();
      const tgtRel = tgt.map(tg => ({ ...tg, rel: relative(tg.cell, s, a) }));

      // 量測範圍內所有星系的 (d, v_r)，最小平方法擬合過原點直線：H = Σdv / Σd²
      const L = spacing(s.R), reach = s.R / (a * L) + 2;
      const [ox, oy] = cellPos(...observer);
      const points = [];
      let sdv = 0, sdd = 0;
      for (let i = Math.floor(ox - reach); i <= ox + reach; i += 1) {
        for (let j = Math.floor(oy - reach); j <= oy + reach; j += 1) {
          if (i === observer[0] && j === observer[1]) continue;
          const rel = relative([i, j], s, a);
          if (rel.d > s.R || rel.d === 0) continue;
          points.push({ d: rel.d, v: rel.vr });
          sdv += rel.d * rel.vr; sdd += rel.d * rel.d;
        }
      }
      const fit = sdd > 0 ? sdv / sdd : 0;

      const compact = w < 680;
      if (!compact) {
        const mapW = Math.min(Math.round(w * .48), h);
        drawMap(ctx, api, 0, 0, mapW, h, s, a, fade, tgt);
        const rx = mapW + 12, rw = w - rx, gh = Math.round(h * .5);
        drawGraph(ctx, rx, 0, rw, gh, s, points, fit, tgtRel);
        drawSpectra(ctx, api, rx, gh + 10, rw, h - gh - 10, s, tgtRel);
      } else {
        const mapH = Math.min(w + 20, 400), gh = 290;
        drawMap(ctx, api, 0, 0, w, mapH, s, a, fade, tgt);
        drawGraph(ctx, 0, mapH + 10, w, gh, s, points, fit, tgtRel);
        drawSpectra(ctx, api, 0, mapH + gh + 20, w, h - mapH - gh - 20, s, tgtRel);
      }
      // 鏡頭平移中：暫停時也要繼續畫（每幀最多要求一次，避免重複排程）
      if (pan && performance.now() - lastRedrawRequest > 14) { lastRedrawRequest = performance.now(); api.redraw(); }

      // ---- 徽章 ----
      api.$('hub-b-law').innerHTML = `v = H₀d，H₀ = ${s.H} km/s/Mpc<small>${points.length} 個星系擬合斜率 ${fit.toFixed(1)} km/s/Mpc（散布來自本動速度）</small>`;
      const age = GYR_PER_INV_H / s.H;
      api.$('hub-b-age').innerHTML = `1/H₀ ≈ ${Math.round(age * 10)} 億年<small>宇宙年齡估計（假設一直以同樣速率膨脹）；1 Mpc = 3.086×10¹⁹ km</small>`;
      const far = tgtRel[2], z = far.rel.vr / C_KMS;
      api.$('hub-b-z').innerHTML = `C 星系 z = Δλ/λ₀ = ${z.toFixed(3)}<small>Hα 656.3 → ${(656.28 * (1 + z)).toFixed(1)} nm；v ≈ cz = ${fmtInt(z * C_KMS)} km/s${z > .1 ? '（z 大時僅近似）' : '（z ≪ 1）'}</small>`;
      api.$('hub-b-a').innerHTML = `尺度因子 a = ${a.toFixed(2)}<small>所有距離 d = a·d₀ 一起變大；自 a = 1 起約 ${Math.round(lnA / s.H * GYR_PER_INV_H * 10)} 億年（假設 H 不變，動畫時間已壓縮）</small>`;
      api.setText('hub-h0-out', `${s.H} km/s/Mpc`);
      api.setText('hub-range-out', `${s.R} Mpc`);
      api.setText('hub-speed-out', `${api.number('hub-speed').toFixed(2)}x`);
    }
  };
})();
