// 理想氣體：P、V、n、T 與狀態圖。
// PV = nRT（單原子理想氣體，U = (3/2)nRT = (3/2)PV，γ = 5/3）。單位：P 用 kPa、V 用 L，所以 P·V 的單位是 J。
// 操作：
//   狀態列：四個滑桿就是「現在的狀態」。拖動沒有固定的量，另一個量依 PV = nRT 跟著變（準靜態過程），圖上畫出軌跡。
//   外在條件：密閉（n 不變）、等溫（T）、等壓（P）、等容（V）、絕熱（Q = 0，PV^γ = 定值，需密閉）。勾選的量就不能動。
//   末狀態：一開始是空白。依條件輸入需要的量（其餘由 PV = nRT 算出），按「開始變化」才會動畫到末狀態。
// 功 W = ∫P dV（氣體對外做功）；ΔU = (3/2)(P₂V₂ − P₁V₁)；密閉時 Q = ΔU + W。n 改變時有氣體進出，不用第一定律算 Q。
(() => {
  const ID = 'pv';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#334155', piston: '#64748b',
    Wpos: '#ea580c', Wneg: '#2563eb', Qin: '#be123c', Qout: '#2563eb', path: '#1f2933', hist: '#64748b' };
  const R = 8.314, GAMMA = 5 / 3, VMAX = 50;
  const VARS = ['P', 'V', 'n', 'T'];
  const UNIT = { P: 'kPa', V: 'L', n: 'mol', T: 'K' };
  const LIM = { P: [1, 20000], V: [1, 50], n: [0.05, 5], T: [10, 5000] };
  const DEFAULT = { V: 20, n: 1, T: 300 };
  const FOLLOW = { P: ['V', 'T', 'n'], V: ['P', 'T', 'n'], T: ['P', 'V', 'n'], n: ['P', 'V', 'T'] };

  // ---------- 小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function tagText(ctx, s, x, y, color, align = 'left', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceCeil(v) {
    if (!(v > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => v / p <= k + 1e-9) * p;
  }
  const TSTOPS = [[0, [37, 99, 235]], [0.3, [14, 165, 233]], [0.55, [202, 138, 4]], [0.78, [234, 88, 12]], [1, [190, 18, 60]]];
  function tempColor(T, alpha = 1) {
    const f = Math.max(0, Math.min(1, Math.log(T / 150) / Math.log(1200 / 150)));
    for (let i = 1; i < TSTOPS.length; i += 1) {
      if (f <= TSTOPS[i][0]) {
        const [f0, c0] = TSTOPS[i - 1], [f1, c1] = TSTOPS[i];
        const u = (f - f0) / (f1 - f0);
        const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * u));
        return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
      }
    }
    return `rgba(190,18,60,${alpha})`;
  }
  function arrowHead(ctx, x, y, ang, color, size = 9) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x - size * Math.cos(ang - 0.42), y - size * Math.sin(ang - 0.42));
    ctx.lineTo(x - size * Math.cos(ang + 0.42), y - size * Math.sin(ang + 0.42));
    ctx.closePath(); ctx.fill();
  }
  function fmt(v, key) {
    if (!isFinite(v)) return '—';
    if (key === 'n') return v.toFixed(2);
    if (key === 'T') return v.toFixed(0);
    const a = Math.abs(v);
    return a >= 1000 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2);
  }
  const tick = v => (Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : v.toFixed(1));
  const J = v => `${v < -0.05 ? '−' : ''}${Math.abs(v) >= 100 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(1)}`;
  const withP = s => ({ ...s, P: s.n * R * s.T / s.V });
  const inRange = s => VARS.every(v => isFinite(s[v]) && s[v] >= LIM[v][0] - 1e-9 && s[v] <= LIM[v][1] + 1e-9);

  // ---------- 狀態 ----------
  let cur = withP(DEFAULT);
  let marks = [cur];            // 狀態點 1、2、3…
  let history = [];             // 已完成的過程：[{ pts }]
  let live = null;              // 拖動滑桿中的過程
  let run = null;               // 「開始變化」的動畫
  let order = [];               // 末狀態欄位的輸入先後
  let axes = { P: 0, T: 0 };
  let hint = '';
  let lastReal = null, lastApiTime = 0, flow = { dV: 0, dQ: 0, dn: 0, at: -1e9 };
  const htmlCache = {};
  function setHTML(api, id, html) { if (htmlCache[id] !== html) { htmlCache[id] = html; api.$(id).innerHTML = html; } }

  function conds(api) {
    const Q = api.$('pv-c-Q').checked;
    const fixed = new Set(VARS.filter(v => api.$(`pv-c-${v}`).checked));
    if (Q) fixed.add('n');
    return { Q, fixed };
  }
  function syncCondBoxes(api) {
    const Q = api.$('pv-c-Q').checked;
    const box = v => api.$(`pv-c-${v}`);
    if (Q) {
      box('n').checked = true;
      for (const v of ['P', 'V', 'T']) box(v).checked = false;
      for (const v of VARS) box(v).disabled = true;
      box('Q').disabled = false;
    } else {
      const cnt = VARS.filter(v => box(v).checked).length;
      for (const v of VARS) box(v).disabled = !box(v).checked && cnt >= 2;
      box('Q').disabled = ['P', 'V', 'T'].some(v => box(v).checked);
    }
    for (const v of [...VARS, 'Q']) box(v).closest('.check').style.opacity = box(v).disabled && !box(v).checked ? 0.45 : '';
    const { fixed } = conds(api);
    for (const v of VARS) {
      api.$(`pv-${v}`).disabled = fixed.has(v);
      api.$(`pv-${v}-lock`).textContent = fixed.has(v) ? '（固定）' : '';
    }
  }
  function lawOf(fixed, Q) {
    if (Q) return ['絕熱過程', 'Q = 0：PV^γ = 定值（γ = 5/3），壓縮時溫度升高'];
    const key = ['n', 'T', 'P', 'V'].filter(v => fixed.has(v)).join('');
    return ({
      nT: ['波以耳定律', '定量、定溫：PV = 定值，P 與 V 成反比'],
      nP: ['查理定律', '定量、定壓：V 與 T 成正比（V/T = 定值）'],
      nV: ['給呂薩克定律', '定量、定容：P 與 T 成正比（P/T = 定值）'],
      TP: ['亞佛加厥定律', '定溫、定壓：V 與 n 成正比'],
      TV: ['定溫、定容', 'P 與 n 成正比：打氣壓力變大，漏氣壓力變小'],
      PV: ['定壓、定容', 'nT = 定值：加熱時氣體會跑出去'],
      n: ['定量氣體', 'PV/T = 定值（波以耳－查理定律）'],
      T: ['定溫', 'PV 與 n 成正比'], P: ['定壓', 'V 與 nT 成正比'], V: ['定容', 'P 與 nT 成正比'],
      '': ['沒有固定的量', 'PV = nRT']
    })[key];
  }

  // 把某個量 key 改成 val：其餘量依條件決定
  function moveTo(from, key, val, Q, fixed) {
    const s = { ...from, [key]: val };
    if (Q) {
      const K = from.P * Math.pow(from.V, GAMMA);
      if (key === 'V') s.P = K / Math.pow(s.V, GAMMA);
      else if (key === 'P') s.V = Math.pow(K / s.P, 1 / GAMMA);
      else { s.V = from.V * Math.pow(from.T / s.T, 1 / (GAMMA - 1)); s.P = K / Math.pow(s.V, GAMMA); }
      s.T = s.P * s.V / (s.n * R);
      return s;
    }
    const f = FOLLOW[key].find(v => !fixed.has(v));
    if (!f) return null;
    if (f === 'P') s.P = s.n * R * s.T / s.V;
    else if (f === 'V') s.V = s.n * R * s.T / s.P;
    else if (f === 'T') s.T = s.P * s.V / (s.n * R);
    else s.n = s.P * s.V / (R * s.T);
    return s;
  }

  // 末狀態：依輸入算出目標
  function solve(api) {
    const { Q, fixed } = conds(api);
    const free = VARS.filter(v => !fixed.has(v));
    const req = free.length - 1 - (Q ? 1 : 0);
    const val = v => api.$(`pv-e-${v}`).value.trim();
    order = order.filter(v => free.includes(v) && val(v) !== '' && isFinite(Number(val(v))));
    const given = req > 0 ? order.slice(-req) : [];
    const calc = free.filter(v => !given.includes(v));
    const out = { Q, fixed, free, req, given, calc };
    if (req <= 0) { out.err = '固定的量太多，狀態不能改變。'; return out; }
    if (given.length < req) return out;
    const t = { ...cur };
    for (const v of given) t[v] = Number(val(v));
    if (given.some(v => !(t[v] > 0))) { out.err = '輸入的值必須大於 0。'; return out; }
    if (Q) {
      const g = given[0], K = cur.P * Math.pow(cur.V, GAMMA);
      if (g === 'V') t.P = K / Math.pow(t.V, GAMMA);
      else if (g === 'P') t.V = Math.pow(K / t.P, 1 / GAMMA);
      else { t.V = cur.V * Math.pow(cur.T / t.T, 1 / (GAMMA - 1)); t.P = K / Math.pow(t.V, GAMMA); }
      t.T = t.P * t.V / (t.n * R);
    } else {
      const c = calc[0];
      if (c === 'P') t.P = t.n * R * t.T / t.V;
      else if (c === 'V') t.V = t.n * R * t.T / t.P;
      else if (c === 'T') t.T = t.P * t.V / (t.n * R);
      else t.n = t.P * t.V / (R * t.T);
    }
    out.target = t;
    const bad = VARS.find(v => !(t[v] >= LIM[v][0] && t[v] <= LIM[v][1]));
    if (bad) out.err = bad === 'V' ? `V₂ = ${fmt(t.V, 'V')} L，超出汽缸範圍（1–50 L）。` : `${bad}₂ = ${fmt(t[bad], bad)} ${UNIT[bad]}，超出可模擬的範圍。`;
    else if (VARS.every(v => Math.abs(t[v] - cur[v]) <= 1e-3 * cur[v])) out.err = '末狀態和現在的狀態一樣。';
    return out;
  }
  function pathPoint(from, to, sol, s) {
    if (sol.Q) {
      const g = sol.given[0];
      return moveTo(from, g, from[g] + (to[g] - from[g]) * s, true, sol.fixed);
    }
    const p = { ...from };
    for (const v of sol.given) p[v] = from[v] + (to[v] - from[v]) * s;
    const c = sol.calc[0];
    if (c === 'P') p.P = p.n * R * p.T / p.V;
    else if (c === 'V') p.V = p.n * R * p.T / p.P;
    else if (c === 'T') p.T = p.P * p.V / (p.n * R);
    else p.n = p.P * p.V / (R * p.T);
    return p;
  }
  function segEnergy(pts, adi) {
    if (!pts || pts.length < 2) return null;
    let W = 0;
    for (let i = 1; i < pts.length; i += 1) W += (pts[i].P + pts[i - 1].P) / 2 * (pts[i].V - pts[i - 1].V);
    const a = pts[0], b = pts[pts.length - 1];
    const closed = pts.every(q => Math.abs(q.n - a.n) < 1e-9);
    const dU = 1.5 * (b.P * b.V - a.P * a.V);
    if (adi) W = -dU;                 // 絕熱：W = −ΔU（避免數值積分誤差）
    return { W, dU, Q: dU + W, closed, a, b };
  }

  function setSliders(api) {
    for (const v of VARS) api.$(`pv-${v}`).value = String(cur[v]);
  }
  function clearEnd(api) {
    order = [];
    for (const v of VARS) { const el = api.$(`pv-e-${v}`); el.value = ''; el.classList.remove('calc'); }
  }
  function clearTrails() {
    history = []; live = null; marks = [{ ...cur }]; axes = { P: 0, T: 0 };
  }
  function finishLive() {
    if (live && live.pts.length > 1) { history.push(live); marks.push({ ...cur }); }
    live = null;
  }
  function noteFlow(a, b) {
    const closed = Math.abs(a.n - b.n) < 1e-12;
    const dU = 1.5 * (b.P * b.V - a.P * a.V), W = (a.P + b.P) / 2 * (b.V - a.V);
    flow = { dV: b.V - a.V, dQ: closed ? dU + W : 0, dn: b.n - a.n, at: performance.now() };
  }

  // ---------- 分子 ----------
  const NMAX = 160;
  let aspect = 2, active = 40;
  const mx = new Float64Array(NMAX), my = new Float64Array(NMAX), mvx = new Float64Array(NMAX), mvy = new Float64Array(NMAX);
  for (let i = 0; i < NMAX; i += 1) {
    mx[i] = Math.random(); my[i] = Math.random() * 0.4;
    const a = Math.random() * 2 * Math.PI; mvx[i] = Math.cos(a); mvy[i] = Math.sin(a);
  }
  let puffs = [];               // 進出閥門的分子：{ t, out, y }
  function stepMolecules(dt, hgt, T) {
    const v = 0.55 * Math.sqrt(T / 300);
    for (let i = 0; i < active; i += 1) {
      const sp = Math.hypot(mvx[i], mvy[i]) || 1;
      mvx[i] *= v / sp; mvy[i] *= v / sp;
      mx[i] += mvx[i] * dt; my[i] += mvy[i] * dt;
      if (mx[i] < 0) { mx[i] = -mx[i]; mvx[i] = Math.abs(mvx[i]); }
      if (mx[i] > 1) { mx[i] = 2 - mx[i]; mvx[i] = -Math.abs(mvx[i]); }
      if (my[i] < 0) { my[i] = -my[i]; mvy[i] = Math.abs(mvy[i]); }
      if (my[i] > hgt) { my[i] = Math.max(0, 2 * hgt - my[i]); mvy[i] = -Math.abs(mvy[i]); }
    }
  }
  function syncCount(n, animate) {
    const want = Math.max(3, Math.min(NMAX, Math.round(n * 40)));
    while (active > want) { active -= 1; if (animate) puffs.push({ t: 0, out: true, y: Math.random() }); }
    while (active < want) {
      mx[active] = 0.02; my[active] = Math.random() * 0.05;
      const a = (Math.random() - 0.5) * 1.2; mvx[active] = Math.cos(a); mvy[active] = Math.sin(a);
      active += 1; if (animate) puffs.push({ t: 0, out: false, y: Math.random() });
    }
    if (puffs.length > 60) puffs = puffs.slice(-60);
  }

  // ---------- 場景：汽缸 ----------
  function drawScene(ctx, r, st, cd, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const { Q, fixed } = cd;
    const [lawName] = lawOf(fixed, Q);
    const cw = Math.min(compact ? 150 : 180, r.w * 0.46);
    const top = r.y + (compact ? 76 : 96), bottom = r.y + r.h - (compact ? 100 : 112);
    const cx = r.x + (r.w - cw) / 2 + (compact ? 14 : 18);
    const fullH = bottom - top;
    const gh = fullH * st.V / VMAX;
    aspect = fullH / cw;
    const py = bottom - gh;
    text(ctx, lawName, r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, '分子數 ∝ n，速率 ∝ √T（示意）', r.x + 10, r.y + 36, C.axis, 13);
    if (fixed.has('T')) {
      ctx.fillStyle = 'rgba(14,165,233,.16)';
      ctx.fillRect(cx - 22, top + fullH * 0.08, cw + 44, fullH * 0.92 + 14);
      text(ctx, `恆溫槽 ${fmt(st.T, 'T')} K`, cx + cw / 2, bottom + 26, '#0369a1', 13, 'center', 'middle', 'bold ');
    }
    if (Q) {
      ctx.save(); ctx.fillStyle = '#fde68a';
      for (const x0 of [cx - 16, cx + cw + 4]) ctx.fillRect(x0, top - 6, 12, fullH + 18);
      ctx.fillRect(cx - 16, bottom + 4, cw + 32, 10);
      ctx.restore();
      text(ctx, '絕熱材料：Q = 0', cx + cw / 2, bottom + 26, '#a16207', 13, 'center', 'middle', 'bold ');
    }
    // 氣體與分子
    ctx.fillStyle = tempColor(st.T, 0.12); ctx.fillRect(cx, py, cw, gh);
    const rad = compact ? 2.8 : 3.3;
    ctx.fillStyle = tempColor(st.T, 0.9);
    ctx.beginPath();
    const hW = st.V / VMAX * aspect;
    for (let i = 0; i < active; i += 1) {
      const X = cx + rad + mx[i] * (cw - 2 * rad);
      const Y = bottom - rad - Math.min(my[i], hW) / hW * Math.max(0, gh - 2 * rad);
      ctx.moveTo(X + rad, Y); ctx.arc(X, Y, rad, 0, 2 * Math.PI);
    }
    ctx.fill();
    // 閥門與管子（左下）
    const vy = bottom - 14, open = !fixed.has('n');
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(cx - 52, vy - 5, 50, 10);
    ctx.fillStyle = open ? '#16a34a' : '#dc2626';
    ctx.beginPath(); ctx.arc(cx - 28, vy, 7, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (open) { ctx.moveTo(cx - 33, vy); ctx.lineTo(cx - 23, vy); } else { ctx.moveTo(cx - 28, vy - 5); ctx.lineTo(cx - 28, vy + 5); }
    ctx.stroke();
    text(ctx, open ? '閥門開' : '閥門關', cx - 28, vy - 16, open ? '#15803d' : '#b91c1c', 12, 'center', 'middle', 'bold ');
    for (const p of puffs) {
      const u = Math.min(1, p.t);
      const x = p.out ? cx - 4 - u * 70 : cx - 74 + u * 70;
      const y = vy - 3 + p.y * 6 + (p.out ? (p.y - 0.5) * 24 * u : (p.y - 0.5) * 24 * (1 - u));
      ctx.fillStyle = tempColor(st.T, 0.9 * (p.out ? 1 - u : 0.3 + 0.7 * u));
      ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI); ctx.fill();
    }
    // 汽缸壁
    ctx.strokeStyle = C.wall; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 2, top - 10); ctx.lineTo(cx - 2, vy - 6); ctx.moveTo(cx - 2, vy + 6); ctx.lineTo(cx - 2, bottom + 2);
    ctx.lineTo(cx + cw + 2, bottom + 2); ctx.lineTo(cx + cw + 2, top - 10); ctx.stroke();
    // 活塞
    const ph = 13;
    ctx.fillStyle = C.piston; ctx.fillRect(cx, py - ph, cw, ph);
    ctx.fillRect(cx + cw / 2 - 5, Math.max(r.y + 50, py - ph - 28), 10, 28);
    if (fixed.has('P')) {
      ctx.fillStyle = '#334155'; ctx.fillRect(cx + cw * 0.15, py - ph - 28, cw * 0.7, 24);
      text(ctx, '重物：外壓固定', cx + cw / 2, py - ph - 16, '#ffffff', 12, 'center', 'middle', 'bold ');
    }
    if (fixed.has('V')) {
      ctx.fillStyle = '#0f172a';
      for (const x0 of [cx - 12, cx + cw - 4]) ctx.fillRect(x0, py - ph - 9, 16, 6);
      text(ctx, '插銷', cx + cw + 16, py - ph - 6, C.axis, 13, 'left');
    }
    // 熱與功的箭頭（剛發生的變化）
    const fresh = performance.now() - flow.at < 450;
    if (fresh && Math.abs(flow.dQ) > 1e-6 && !Q) {
      const inflow = flow.dQ > 0, col = inflow ? C.Qin : C.Qout;
      const qx = cx + cw / 2, qy = bottom + (fixed.has('T') ? 44 : 28);
      const y0 = inflow ? qy + 22 : qy - 4, y1 = inflow ? qy - 4 : qy + 22;
      ctx.strokeStyle = col; ctx.lineWidth = 4;
      for (const dx of [-26, 0, 26]) {
        ctx.beginPath(); ctx.moveTo(qx + dx, y0); ctx.lineTo(qx + dx, y1 + (inflow ? 8 : -8)); ctx.stroke();
        arrowHead(ctx, qx + dx, y1, inflow ? -Math.PI / 2 : Math.PI / 2, col, 11);
      }
      tagText(ctx, inflow ? '吸熱' : '放熱', qx + 42, qy + 9, col, 'left');
    }
    if (fresh && Math.abs(flow.dV) > 1e-6) {
      const up = flow.dV > 0, col = up ? C.Wpos : C.Wneg;
      const ax = cx + cw + (compact ? 20 : 28), ay = py - ph / 2;
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ax, ay + (up ? 18 : -18)); ctx.lineTo(ax, ay + (up ? -12 : 12)); ctx.stroke();
      arrowHead(ctx, ax, ay + (up ? -18 : 18), up ? -Math.PI / 2 : Math.PI / 2, col, 11);
      if (!compact) tagText(ctx, up ? '對外做功' : '外界做功', ax + 6, ay + (up ? -28 : 28), col, 'left');
    }
    const rows = [[`P = ${fmt(st.P, 'P')} kPa`, '#be123c'], [`V = ${fmt(st.V, 'V')} L`, '#2563eb'], [`n = ${fmt(st.n, 'n')} mol`, '#15803d'], [`T = ${fmt(st.T, 'T')} K`, tempColor(st.T)]];
    const rx = r.x + 10, ry = r.y + r.h - (compact ? 40 : 66);
    rows.forEach(([s, col], i) => text(ctx, s, rx + (compact ? (i % 2) * 130 : 0), ry + (compact ? Math.floor(i / 2) * 20 : i * 18), col, 14, 'left', 'middle', 'bold '));
  }

  // ---------- 狀態圖（P-V、P-T、V-T）----------
  function drawGraph(ctx, r, kind, G, compact) {
    panel(ctx, r);
    const xq = kind === 'PV' ? 'V' : 'T', yq = kind === 'VT' ? 'V' : 'P';
    const small = r.h < 300;
    const L = r.x + 52, Rr = r.x + r.w - (compact ? 14 : 20), T0 = r.y + (small ? 58 : 64), B = r.y + r.h - 32;
    const xmax = xq === 'V' ? VMAX : axes.T, ymax = yq === 'V' ? VMAX : axes.P;
    const SX = v => L + (Rr - L) * v / xmax, SY = v => B - (B - T0) * v / ymax;
    const X = q => SX(q[xq]), Y = q => SY(q[yq]);
    const n = G.cur.n;
    text(ctx, { PV: 'P-V 圖', PT: 'P-T 圖', VT: 'V-T 圖' }[kind], r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    if (G.showRef) {
      const sub = { PV: `淡線：等溫線（反比曲線），n = ${fmt(n, 'n')} mol`, PT: `淡線：等容線（延長過原點），n = ${fmt(n, 'n')} mol`, VT: `淡線：等壓線（延長過原點），n = ${fmt(n, 'n')} mol` }[kind];
      text(ctx, sub, r.x + 10, r.y + 35, C.axis, 12);
    }
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i += 1) {
      const yv = ymax * i / 5, xv = xmax * i / 5;
      ctx.beginPath(); ctx.moveTo(L, SY(yv)); ctx.lineTo(Rr, SY(yv)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(SX(xv), T0); ctx.lineTo(SX(xv), B); ctx.stroke();
      text(ctx, tick(yv), L - 6, SY(yv), C.axis, 12, 'right');
      text(ctx, tick(xv), SX(xv), B + 12, C.axis, 12, 'center');
    }
    text(ctx, xq === 'V' ? 'V（L）' : 'T（K）', Rr, B + 24, C.axis, 13, 'right');
    text(ctx, yq === 'P' ? 'P（kPa）' : 'V（L）', L - 46, T0 - 12, C.axis, 13, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(L, T0, Rr - L, B - T0); ctx.clip();
    const labels = [];
    if (G.showRef) {
      if (kind === 'PV') {
        for (const T of [50, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 3000, 4000]) {
          const nRT = n * R * T;
          if (nRT / VMAX > ymax) continue;
          ctx.strokeStyle = tempColor(T, 0.45); ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (let i = 0; i <= 90; i += 1) { const V = 0.6 + (VMAX - 0.6) * i / 90; const y = SY(nRT / V); if (i) ctx.lineTo(SX(V), y); else ctx.moveTo(SX(V), y); }
          ctx.stroke();
          labels.push({ s: `${T} K`, x: Rr - 4, y: SY(nRT / (VMAX - 2)) - 7, col: tempColor(T), side: true });
        }
      } else {
        const fam = kind === 'PT' ? [2, 5, 10, 15, 20, 30, 40, 50] : [1, 2, 3, 4, 5, 6, 8, 10].map(k => k * niceCeil(axes.P / 8));
        for (const c of fam) {
          const slope = n * R / c;
          ctx.strokeStyle = kind === 'PT' ? 'rgba(37,99,235,.28)' : 'rgba(190,18,60,.25)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(SX(xmax), SY(slope * xmax)); ctx.stroke();
          const Te = Math.min(xmax, ymax / slope);
          labels.push({ s: kind === 'PT' ? `${c} L` : `${tick(c)} kPa`, x: SX(Te), y: SY(slope * Te), col: kind === 'PT' ? '#2563eb' : '#be123c', side: false });
        }
      }
    }
    // 目前這一段的功（P-V 圖面積）
    const seg = G.active;
    if (kind === 'PV' && seg && seg.length > 1 && Math.abs(seg[seg.length - 1].V - seg[0].V) > 1e-3) {
      const pos = seg[seg.length - 1].V > seg[0].V;
      ctx.fillStyle = pos ? 'rgba(234,88,12,.2)' : 'rgba(37,99,235,.18)';
      ctx.beginPath(); ctx.moveTo(X(seg[0]), SY(0));
      for (const q of seg) ctx.lineTo(X(q), Y(q));
      ctx.lineTo(X(seg[seg.length - 1]), SY(0)); ctx.closePath(); ctx.fill();
    }
    // 延長線通過原點（定量的等容線在 P-T 圖、定量的等壓線在 V-T 圖）
    const lastSeg = G.run ? G.run.pts : G.live ? G.live.pts : G.history.length ? G.history[G.history.length - 1].pts : null;
    if (lastSeg && kind !== 'PV' && G.fixed.has('n') && G.fixed.has(kind === 'PT' ? 'V' : 'P')) {
      const a = lastSeg[0];
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(X(a), Y(a)); ctx.stroke(); ctx.restore();
      labels.push({ s: '延長線通過原點（0 K）', x: SX(0) + 8, y: SY(0) - 14, col: '#475569', tag: true });
    }
    // 軌跡
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const stroke = (pts, col, w, dash) => {
      if (!pts || pts.length < 2) return;
      ctx.save(); if (dash) ctx.setLineDash(dash);
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(X(q), Y(q)) : ctx.moveTo(X(q), Y(q))); ctx.stroke(); ctx.restore();
      if (dash) return;
      const k = Math.max(0, pts.length - 4), a = pts[k], b = pts[pts.length - 1];
      if (Math.hypot(X(b) - X(a), Y(b) - Y(a)) > 2) arrowHead(ctx, X(b), Y(b), Math.atan2(Y(b) - Y(a), X(b) - X(a)), col, 11);
    };
    for (const hh of G.history) stroke(hh.pts, C.hist, 2.4);
    if (G.live) stroke(G.live.pts, C.path, 3);
    if (G.run) { stroke(G.run.pts, 'rgba(31,41,51,.4)', 1.8, [5, 5]); stroke(G.run.trace, C.path, 3); }
    if (G.target && !G.run) {
      const q = G.target;
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(X(q), Y(q), 8, 0, 2 * Math.PI); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    // 參考線標籤
    let lastY = -1e9, lastX = -1e9;
    for (const lb of labels.filter(l => !l.tag).sort((a, b) => a.side ? a.y - b.y : a.x - b.x || b.y - a.y)) {
      if (lb.side) {
        if (lb.y < T0 + 8 || lb.y > B - 8 || lb.y - lastY < 15) continue;
        text(ctx, lb.s, lb.x, lb.y, lb.col, 11, 'right', 'middle', 'bold '); lastY = lb.y;
      } else {
        const atTop = lb.y < T0 + 4, lx = atTop ? lb.x : Rr - 4, ly = atTop ? T0 + 9 : lb.y + 9;
        if (lx < L + 30 || (atTop ? lx - lastX < 44 : Math.abs(ly - lastY) < 15)) continue;
        text(ctx, lb.s, lx - 2, ly, lb.col, 11, 'right', 'middle', 'bold ');
        if (atTop) lastX = lx; else lastY = ly;
      }
    }
    for (const lb of labels.filter(l => l.tag)) tagText(ctx, lb.s, lb.x, lb.y, lb.col, 'left', 12);
    // 狀態點編號
    G.marks.forEach((q, i) => {
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X(q), Y(q), 4.5, 0, 2 * Math.PI); ctx.fill();
      tagText(ctx, String(i + 1), X(q) - 8, Y(q) - 13, C.ink, 'right', 13);
    });
    if (G.target && !G.run) tagText(ctx, '末', X(G.target) + 11, Y(G.target) - 12, '#7c3aed', 'left', 13);
    const q = G.cur;
    ctx.fillStyle = tempColor(q.T); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(q), Y(q), 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }

  function growAxes(points) {
    let p = 0, t = 0;
    for (const q of points) { if (q) { p = Math.max(p, q.P); t = Math.max(t, q.T); } }
    const needP = niceCeil(p * 1.15), needT = niceCeil(t * 1.15);
    axes.P = axes.P >= needP && axes.P <= needP * 4 ? axes.P : needP;
    axes.T = axes.T >= needT && axes.T <= needT * 4 ? axes.T : needT;
  }

  const LAWS = {
    'pv-law-boyle': { c: ['n', 'T'], s: { V: 20, n: 1, T: 300 }, g: 'PV', hint: '波以耳定律：輸入 V₂（例如 40）或 P₂，看 P 與 V 成反比。' },
    'pv-law-charles': { c: ['n', 'P'], s: { V: 20, n: 1, T: 300 }, g: 'VT', hint: '查理定律：輸入 T₂（例如 600）或 V₂，看 V-T 圖上的直線延長通過 0 K。' },
    'pv-law-gay': { c: ['n', 'V'], s: { V: 20, n: 1, T: 300 }, g: 'PT', hint: '給呂薩克定律：輸入 T₂（例如 600）或 P₂，看 P-T 圖上的直線延長通過 0 K。' },
    'pv-law-avogadro': { c: ['T', 'P'], s: { V: 20, n: 1, T: 300 }, g: 'PV', hint: '亞佛加厥定律：閥門打開，輸入 n₂（例如 2）或 V₂，看 V 與 n 成正比。' },
    'pv-law-leak': { c: ['T', 'V'], s: { V: 20, n: 2, T: 300 }, g: 'PT', hint: '漏氣：輸入 n₂（例如 0.5），看分子跑出去、壓力下降。' },
    'pv-law-adiabatic': { c: ['Q'], s: { V: 40, n: 1, T: 300 }, g: 'PV', hint: '絕熱壓縮：輸入 V₂（例如 10），和等溫線比較，溫度會上升。' },
    'pv-law-general': { c: ['n'], s: { V: 20, n: 1, T: 300 }, g: 'all', hint: '定量氣體：輸入 P、V、T 其中兩個，第三個由 PV/T = 定值算出。' }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>理想氣體：P、V、n、T 與狀態圖</h2>
  <p class="module-copy">汽缸內是單原子理想氣體，<span data-latex="PV=nRT"></span>。先勾選外在條件（固定哪些量），再拖動狀態列，或輸入末狀態後按「開始變化」，看分子和 P-V／P-T／V-T 圖一起變。</p></div>
  <div class="legend" aria-label="狀態圖圖例">
    <span style="color:#1f2933"><i class="dot" style="background:#1f2933"></i>這一段過程</span>
    <span style="color:#64748b"><i class="dot" style="background:#64748b"></i>之前的過程</span>
    <span class="purple"><i class="dot"></i>末狀態</span>
    <span class="orange"><i class="dot"></i>W &gt; 0（膨脹）</span>
    <span class="blue"><i class="dot"></i>W &lt; 0（壓縮）</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="pv-b1">狀態<small></small></div>
  <div class="badge" id="pv-b2">條件<small></small></div>
  <div class="badge" id="pv-b3">功<small></small></div>
  <div class="badge" id="pv-b4">熱<small></small></div>
</div>
<div class="plot-wrap"><canvas id="pv-canvas" role="img" aria-label="左邊是活塞汽缸與氣體分子動畫，右邊是可切換的 P-V、P-T、V-T 圖，畫出狀態變化的軌跡。"></canvas></div>
<div class="pv-box">
  <div class="pv-title">狀態列（目前的狀態）<small>拖動沒有固定的量，另一個量由 PV = nRT 跟著變</small></div>
  <div class="controls pv-state">
    <div class="control"><label for="pv-P">壓力 P：<span id="pv-P-out">124.7 kPa</span><span class="pv-lock" id="pv-P-lock"></span></label>
      <input id="pv-P" type="range" min="5" max="1500" step="0.5" value="124.7"></div>
    <div class="control"><label for="pv-V">體積 V：<span id="pv-V-out">20.0 L</span><span class="pv-lock" id="pv-V-lock"></span></label>
      <input id="pv-V" type="range" min="1" max="50" step="0.5" value="20"></div>
    <div class="control"><label for="pv-n">莫耳數 n：<span id="pv-n-out">1.00 mol</span><span class="pv-lock" id="pv-n-lock"></span></label>
      <input id="pv-n" type="range" min="0.1" max="3" step="0.05" value="1"></div>
    <div class="control"><label for="pv-T">溫度 T：<span id="pv-T-out">300 K</span><span class="pv-lock" id="pv-T-lock"></span></label>
      <input id="pv-T" type="range" min="50" max="1200" step="5" value="300"></div>
  </div>
  <div class="pv-title">外在條件<small>勾選的量固定不變（最多固定兩個）</small></div>
  <div class="checks pv-conds">
    <label class="check"><input type="checkbox" id="pv-c-n" checked>密閉（n 不變）</label>
    <label class="check"><input type="checkbox" id="pv-c-T">等溫（T 不變）</label>
    <label class="check"><input type="checkbox" id="pv-c-P">等壓（P 不變）</label>
    <label class="check"><input type="checkbox" id="pv-c-V">等容（V 不變）</label>
    <label class="check"><input type="checkbox" id="pv-c-Q">絕熱（Q = 0，需密閉）</label>
  </div>
  <div class="pv-title">末狀態<small>輸入要達到的值；固定的量不能改，其餘自動算出</small></div>
  <div class="pv-end">
    <label>P₂ <input id="pv-e-P" type="number" inputmode="decimal" min="0" step="any" placeholder="kPa"></label>
    <label>V₂ <input id="pv-e-V" type="number" inputmode="decimal" min="0" step="any" placeholder="L"></label>
    <label>n₂ <input id="pv-e-n" type="number" inputmode="decimal" min="0" step="any" placeholder="mol"></label>
    <label>T₂ <input id="pv-e-T" type="number" inputmode="decimal" min="0" step="any" placeholder="K"></label>
    <button type="button" id="pv-go" disabled>開始變化 ▶</button>
    <button type="button" class="secondary" id="pv-clear">清除軌跡</button>
  </div>
  <div class="pv-msg" id="pv-msg" aria-live="polite"></div>
</div>
<div class="controls">
  <div class="control"><label for="pv-graph">要看的圖</label>
    <select id="pv-graph"><option value="PV" selected>P-V 圖</option><option value="PT">P-T 圖</option><option value="VT">V-T 圖</option><option value="all">三張圖一起看</option></select></div>
  <div class="control"><label for="pv-speed">變化速度：<span id="pv-speed-out">1.00x</span></label>
    <input id="pv-speed" type="range" min="0.2" max="3" step="0.05" value="1"></div>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="pv-ref" checked>顯示參考曲線（P-V 等溫線、P-T 等容線、V-T 等壓線）</label>
</div>
<div class="presets" role="group" aria-label="氣體定律">
  <button type="button" class="preset" id="pv-law-boyle">波以耳定律</button>
  <button type="button" class="preset" id="pv-law-charles">查理定律</button>
  <button type="button" class="preset" id="pv-law-gay">給呂薩克定律</button>
  <button type="button" class="preset" id="pv-law-avogadro">亞佛加厥定律</button>
  <button type="button" class="preset" id="pv-law-leak">漏氣（定溫定容）</button>
  <button type="button" class="preset" id="pv-law-adiabatic">絕熱壓縮</button>
  <button type="button" class="preset" id="pv-law-general">定量氣體 PV/T</button>
</div>
<section class="teacher-note">
  <p><strong>操作：</strong>先勾選外在條件，被固定的量在狀態列與末狀態都不能動。可以直接拖動狀態列（例如等溫時拖 V，P 跟著變），或在「末狀態」輸入目標值後按「開始變化」，汽缸、分子和狀態圖會一起動。每完成一段，圖上會留下編號 1、2、3…，可以接著做下一段。</p>
  <p><strong>三張圖：</strong>等溫線在 P-V 圖是反比曲線（可關掉）；定量氣體的等容線在 P-T 圖、等壓線在 V-T 圖都是延長通過原點（0 K）的直線，分別對應給呂薩克定律與查理定律。等溫過程在 P-T、V-T 圖上都是鉛直線。</p>
  <p><strong>氣體進出：</strong>取消「密閉」時閥門打開，n 可以改變，分子會從閥門進出（亞佛加厥定律、漏氣）。此時有物質進出，本頁不以 Q = ΔU + W 計算熱量；內能 U = (3/2)PV 仍然成立。</p>
</section>
<style>
#pv-canvas{height:min(72vh,600px);min-height:540px}
#pv-canvas.all{height:min(86vh,760px);min-height:680px}
.pv-box{margin-top:12px;border:1px solid #d9e2e7;border-radius:10px;padding:8px 12px 10px;background:#fbfdfe}
.pv-title{font-weight:700;margin:8px 0 4px;color:#1f2933}
.pv-title small{font-weight:400;color:#64748b;margin-left:8px}
.pv-box .controls{margin-top:4px}
.pv-box .checks{margin-top:2px}
.pv-lock{color:#b45309;font-weight:700;margin-left:4px}
.pv-end{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
.pv-end label{display:flex;align-items:center;gap:5px;font-weight:700}
.pv-end input{width:92px;padding:5px 7px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;background:#fff}
.pv-end input:disabled{background:#f1f5f9;color:#64748b}
.pv-end input.calc{background:#f0fdf4;color:#15803d;font-style:italic}
.pv-end button:disabled{opacity:.45;cursor:not-allowed}
.pv-msg{margin-top:8px;font-size:14px;color:#334155;min-height:20px}
.pv-msg.err{color:#b91c1c}
@media (max-width:760px){#pv-canvas{height:850px;min-height:830px}#pv-canvas.all{height:1450px;min-height:1450px}.pv-end input{width:80px}.pv-box .pv-state{grid-template-columns:1fr 1fr;gap:8px}.pv-box .pv-state .control{padding:8px}}
</style>`,

    init(api) {
      const mark = id => document.querySelectorAll('#panel-pv .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      const stopRun = () => { if (run) { cur = run.trace[run.trace.length - 1]; run = null; } };
      for (const v of VARS) {
        api.$(`pv-${v}`).addEventListener('input', () => {
          stopRun();
          const { Q, fixed } = conds(api);
          const val = Number(api.$(`pv-${v}`).value);
          const from = { ...cur }, pts = [];
          for (let k = 1; k <= 6; k += 1) {
            const s = moveTo(cur, v, from[v] + (val - from[v]) * k / 6, Q, fixed);
            if (!s || !inRange(s)) break;
            pts.push(s); cur = s;
          }
          if (pts.length) {
            if (!live) live = { pts: [from], adi: Q };
            live.pts.push(...pts);
            noteFlow(from, cur);
          }
          for (const w of VARS) if (w !== v || pts.length < 6) api.$(`pv-${w}`).value = String(cur[w]);
          mark(null); api.redraw();
        }, true);     // capture：在共用的重畫之前先更新狀態
        api.$(`pv-${v}`).addEventListener('change', () => { finishLive(); setSliders(api); api.redraw(); });
        api.$(`pv-e-${v}`).addEventListener('input', () => {
          const el = api.$(`pv-e-${v}`);
          el.classList.remove('calc');
          order = order.filter(x => x !== v);
          if (el.value.trim() !== '') order.push(v);
          api.redraw();
        }, true);
      }
      for (const v of [...VARS, 'Q']) {
        api.$(`pv-c-${v}`).addEventListener('change', () => {
          stopRun(); finishLive(); syncCondBoxes(api); clearEnd(api); hint = ''; mark(null); api.redraw();
        });
      }
      api.$('pv-go').addEventListener('click', () => {
        const sol = solve(api);
        if (!sol.target || sol.err) return;
        finishLive();
        const from = { ...cur }, to = sol.target;
        const pts = Array.from({ length: 61 }, (_, i) => pathPoint(from, to, sol, i / 60));
        pts[60] = { ...to };
        run = { from, to, sol, pts, s: 0, trace: [from] };
        lastReal = null; api.redraw();
      });
      api.$('pv-clear').addEventListener('click', () => { stopRun(); live = null; clearTrails(); api.redraw(); });
      for (const [id, law] of Object.entries(LAWS)) {
        api.$(id).addEventListener('click', () => {
          run = null; live = null;
          for (const v of [...VARS, 'Q']) api.$(`pv-c-${v}`).checked = law.c.includes(v);
          syncCondBoxes(api);
          cur = withP(law.s); clearTrails(); clearEnd(api); setSliders(api);
          syncCount(cur.n, false);
          api.$('pv-graph').value = law.g;
          hint = law.hint; mark(id); api.redraw();
        });
      }
      syncCondBoxes(api); setSliders(api);
    },

    playback() { return 1; },

    reset(api) {
      run = null; live = null; cur = withP(DEFAULT); clearTrails(); hint = '';
      if (api) { clearEnd(api); setSliders(api); }
    },

    draw(api) {
      const now = performance.now();
      const realDt = lastReal === null ? 0 : Math.min(0.1, (now - lastReal) / 1000);
      lastReal = now;
      const simDt = Math.max(0, Math.min(0.1, api.time - lastApiTime));
      lastApiTime = api.time;
      const speed = api.number('pv-speed');
      api.setText('pv-speed-out', `${speed.toFixed(2)}x`);
      const cd = conds(api);

      // 動畫：開始變化
      if (run) {
        run.s = Math.min(1, run.s + realDt * speed / 3);
        const e = run.s * run.s * (3 - 2 * run.s);
        const prev = cur;
        cur = run.s >= 1 ? { ...run.to } : pathPoint(run.from, run.to, run.sol, e);
        run.trace = run.pts.slice(0, Math.round(e * 60) + 1).concat([cur]);
        noteFlow(prev, cur);
        if (run.s >= 1) {
          history.push({ pts: run.pts, adi: run.sol.Q });
          marks.push({ ...cur });
          run = null; clearEnd(api);
        }
        setSliders(api);
      }
      syncCount(cur.n, true);
      for (const p of puffs) p.t += realDt * 1.4;
      puffs = puffs.filter(p => p.t < 1);
      if (run || puffs.length || now - flow.at < 500) api.redraw();
      for (const v of VARS) api.setText(`pv-${v}-out`, `${fmt(cur[v], v)} ${UNIT[v]}`);

      // 末狀態欄位
      const sol = solve(api);
      for (const v of VARS) {
        const el = api.$(`pv-e-${v}`);
        const locked = sol.fixed.has(v);
        el.disabled = locked || !!run;
        if (locked) { const s = fmt(cur[v], v); if (el.value !== s) el.value = s; el.classList.remove('calc'); }
        else if (sol.calc.includes(v) && document.activeElement !== el) {
          const s = sol.target ? fmt(sol.target[v], v) : '';
          if (el.value !== s) el.value = s;
          el.classList.toggle('calc', !!sol.target);
        }
      }
      api.$('pv-go').disabled = !sol.target || !!sol.err || !!run;
      let msg, err = false;
      if (run) msg = '變化中…';
      else if (sol.err) { msg = sol.err; err = true; }
      else if (!sol.target) {
        const names = sol.free.map(v => `${v}₂`).join('、');
        const need = sol.req - sol.given.length;
        msg = `${hint ? `${hint} ` : ''}請在 ${names} 中輸入 ${sol.req} 個${need < sol.req ? `（還差 ${need} 個）` : ''}，其餘由 ${sol.Q ? 'PV^γ = 定值與 PV = nRT' : 'PV = nRT'} 算出。也可以直接拖動上方狀態列。`;
      } else {
        const t = sol.target;
        msg = `末狀態：P₂ = ${fmt(t.P, 'P')} kPa，V₂ = ${fmt(t.V, 'V')} L，n₂ = ${fmt(t.n, 'n')} mol，T₂ = ${fmt(t.T, 'T')} K。按「開始變化」。`;
      }
      const msgEl = api.$('pv-msg');
      if (msgEl.textContent !== msg) msgEl.textContent = msg;
      msgEl.classList.toggle('err', err);

      // 數值
      const [lawName, lawText] = lawOf(cd.fixed, cd.Q);
      setHTML(api, 'pv-b1', `P = ${fmt(cur.P, 'P')} kPa，V = ${fmt(cur.V, 'V')} L<small>n = ${fmt(cur.n, 'n')} mol，T = ${fmt(cur.T, 'T')} K；${api.math('PV=nRT')}</small>`);
      setHTML(api, 'pv-b2', `${lawName}<small>${lawText}</small>`);
      const activeSeg = run ? { pts: run.trace, adi: run.sol.Q } : live || (history.length ? history[history.length - 1] : null);
      const activePts = activeSeg ? activeSeg.pts : null;
      const E = segEnergy(activePts, activeSeg && activeSeg.adi);
      if (!E) {
        setHTML(api, 'pv-b3', '功 W = P-V 圖下的面積<small>還沒有發生變化；膨脹時 W &gt; 0，壓縮時 W &lt; 0</small>');
        setHTML(api, 'pv-b4', '內能 U = (3/2)nRT<small>密閉時 Q = ΔU + W</small>');
      } else {
        const label = run || live ? `這一段（${marks.length}→現在）` : `上一段（${marks.length - 1}→${marks.length}）`;
        setHTML(api, 'pv-b3', `W = ${J(E.W)} J，ΔU = ${J(E.dU)} J<small>${label}：W = P-V 圖下的面積，ΔU = (3/2)(P₂V₂ − P₁V₁)</small>`);
        setHTML(api, 'pv-b4', E.closed
          ? `Q = ΔU + W = ${J(E.Q)} J<small>${cd.Q ? '絕熱：Q = 0，外界做的功全變成內能' : Math.abs(E.Q) < 0.5 ? '不吸熱也不放熱' : E.Q > 0 ? '氣體吸熱' : '氣體放熱'}</small>`
          : `n：${fmt(E.a.n, 'n')} → ${fmt(E.b.n, 'n')} mol<small>${E.b.n < E.a.n ? '氣體跑出去' : '灌入氣體'}；有物質進出，不用 Q = ΔU + W</small>`);
      }

      // 版面
      const view = api.$('pv-graph').value;
      api.$('pv-canvas').classList.toggle('all', view === 'all');
      const { ctx, w, h } = api.resizeCanvas(api.$('pv-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      stepMolecules(simDt, cur.V / VMAX * aspect, cur.T);
      let scene, graph;
      if (compact) {
        scene = { x: 0, y: 0, w, h: 360 };
        graph = { x: 4, y: 366, w: w - 8, h: h - 416 };
      } else {
        const lw = Math.round(Math.min(400, w * 0.34));
        scene = { x: 0, y: 0, w: lw, h };
        graph = { x: lw + 10, y: 8, w: w - lw - 18, h: h - 16 };
      }
      drawScene(ctx, scene, cur, cd, compact);
      const target = sol.target && !sol.err ? sol.target : null;
      const allPts = [cur, target, ...marks];
      if (live) allPts.push(...live.pts);
      if (run) allPts.push(...run.pts);
      for (const hh of history) for (let i = 0; i < hh.pts.length; i += 3) allPts.push(hh.pts[i]);
      growAxes(allPts);
      const G = { cur, marks, history, live, run, target, showRef: api.$('pv-ref').checked, active: activePts, fixed: cd.fixed };
      if (view === 'all') {
        const g = graph, gap = 8;
        let rects;
        if (compact) {
          const gh = (g.h - 2 * gap) / 3;
          rects = [0, 1, 2].map(i => ({ x: g.x, y: g.y + i * (gh + gap), w: g.w, h: gh }));
        } else {
          const topH = Math.round(g.h * 0.52), bw = (g.w - gap) / 2;
          rects = [{ x: g.x, y: g.y, w: g.w, h: topH },
            { x: g.x, y: g.y + topH + gap, w: bw, h: g.h - topH - gap },
            { x: g.x + bw + gap, y: g.y + topH + gap, w: bw, h: g.h - topH - gap }];
        }
        drawGraph(ctx, rects[0], 'PV', G, compact);
        drawGraph(ctx, rects[1], 'PT', G, true);
        drawGraph(ctx, rects[2], 'VT', G, true);
      } else drawGraph(ctx, graph, view, G, compact);
    }
  };
})();
