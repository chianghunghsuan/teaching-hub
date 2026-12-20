// 理想氣體：P、V、n、T 與狀態圖。
// PV = nRT（單原子理想氣體，U = (3/2)nRT = (3/2)PV，γ = 5/3）。
// 單位：內部 P 用 kPa、V 用 L，所以 P·V 的單位是 J；畫面上的壓力一律換成 atm（1 atm = 101.325 kPa）。
// 操作：
//   狀態列：四個滑桿就是「現在的狀態」。拖動沒有固定的量，另一個量依 PV = nRT 跟著變（準靜態過程）。
//   外在條件：密閉（n 不變）、等溫（T）、等壓（P）、等容（V）、絕熱（Q = 0，PV^γ = 定值，需密閉）。勾選的量就不能動。
//   末狀態：一開始是空白。依條件輸入需要的量（其餘由 PV = nRT 算出），按「開始變化」才會動畫到末狀態。
//   每一段過程有自己的顏色，在 P-V、P-T、V-T 圖與三維 P-V-T 圖上用同一個顏色；軌跡預設不保留，可勾選顯示。
//   循環預設（卡諾、史特靈、奧圖、狄塞爾…）由幾段標準過程接起來，自動依序播放。
// 功 W = ∫P dV（氣體對外做功）；ΔU = (3/2)(P₂V₂ − P₁V₁)；密閉時 Q = ΔU + W。
//   等溫：W = nRT ln(V₂/V₁)；絕熱：W = −ΔU。n 改變時有氣體進出，不用第一定律算 Q。
(() => {
  const ID = 'pv';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#334155', piston: '#64748b',
    Wpos: '#ea580c', Wneg: '#2563eb', Qin: '#be123c', Qout: '#2563eb' };
  const PALETTE = ['#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777'];
  const R = 8.314, GAMMA = 5 / 3, VMAX = 50, ATM = 101.325;
  const VARS = ['P', 'V', 'n', 'T'];
  const UNIT = { P: 'atm', V: 'L', n: 'mol', T: 'K' };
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
    const f = Math.max(0, Math.min(1, Math.log(Math.max(T, 1) / 150) / Math.log(1200 / 150)));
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
    if (key === 'P') { const p = v / ATM, b = Math.abs(p); return b >= 100 ? p.toFixed(0) : b >= 10 ? p.toFixed(1) : b >= 1 ? p.toFixed(2) : p.toFixed(3); }
    const a = Math.abs(v);
    return a >= 1000 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2);
  }
  const tick = v => String(parseFloat(v.toFixed(Math.abs(v) >= 10 ? 1 : 2)));
  const J = v => `${v < -0.05 ? '−' : ''}${Math.abs(v) >= 100 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(1)}`;
  const circled = i => (i >= 1 && i <= 20 ? String.fromCharCode(0x2460 + i - 1) : `(${i})`);
  const withP = s => ({ ...s, P: s.n * R * s.T / s.V });
  const inRange = s => VARS.every(v => isFinite(s[v]) && s[v] >= LIM[v][0] - 1e-9 && s[v] <= LIM[v][1] + 1e-9);
  const sameState = (a, b) => VARS.every(v => Math.abs(a[v] - b[v]) <= 2e-4 * Math.max(1, Math.abs(a[v])));

  // ---------- 狀態 ----------
  let cur = withP(DEFAULT);
  let marks = [cur];            // 狀態點 1、2、3…
  let markIdx = 1;              // 現在所在的狀態點編號
  let history = [];             // 已完成的過程：[{ pts, adi, color, name, E, label }]
  let live = null;              // 拖動滑桿中的過程
  let run = null;               // 「開始變化」的動畫
  let cycle = null;             // 循環播放：{ name, legs, i, start, done }
  let order = [];               // 末狀態欄位的輸入先後
  let axes = { P: 0, T: 0 };
  let hint = '';
  let view3 = { yaw: -0.62, pitch: 0.42 };
  let lastReal = null, lastApiTime = 0, flow = { dV: 0, dQ: 0, dn: 0, at: -1e9 };
  const htmlCache = {};
  function setHTML(api, id, html) { if (htmlCache[id] !== html) { htmlCache[id] = html; api.$(id).innerHTML = html; } }
  const nextColor = () => PALETTE[history.length % PALETTE.length];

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
    for (const v of given) t[v] = Number(val(v)) * (v === 'P' ? ATM : 1);
    if (given.some(v => !(t[v] > 0))) { out.err = '輸入的值必須大於 0。'; return out; }
    const done = pathPoint(cur, t, out, 1);
    out.target = done;
    const bad = VARS.find(v => !(done[v] >= LIM[v][0] && done[v] <= LIM[v][1]));
    if (bad) out.err = bad === 'V' ? `V₂ = ${fmt(done.V, 'V')} L，超出汽缸範圍（1–50 L）。` : `${bad}₂ = ${fmt(done[bad], bad)} ${UNIT[bad]}，超出可模擬的範圍。`;
    else if (sameState(done, cur)) out.err = '末狀態和現在的狀態一樣。';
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

  // ---------- 過程：命名與能量 ----------
  function constant(pts, k) {
    const a = pts[0][k];
    return pts.every(q => Math.abs(q[k] - a) <= 1e-6 * Math.max(1, Math.abs(a)));
  }
  function nameSeg(pts, adi) {
    const a = pts[0], b = pts[pts.length - 1];
    const dir = (k, up, down) => (b[k] > a[k] * (1 + 1e-6) ? up : b[k] < a[k] * (1 - 1e-6) ? down : '');
    if (adi) return `絕熱${dir('V', '膨脹', '壓縮')}`;
    if (!constant(pts, 'n')) {
      if (constant(pts, 'T') && constant(pts, 'V')) return `定溫定容${dir('n', '打氣', '漏氣')}`;
      if (constant(pts, 'T') && constant(pts, 'P')) return `定溫定壓${dir('n', '加入氣體', '放出氣體')}`;
      return `氣體${dir('n', '流入', '流出')}`;
    }
    if (constant(pts, 'T')) return `等溫${dir('V', '膨脹', '壓縮')}`;
    if (constant(pts, 'P')) return `等壓${dir('T', '升溫', '降溫')}`;
    if (constant(pts, 'V')) return `等容${dir('T', '升溫', '降溫')}`;
    return '一般過程';
  }
  function segEnergy(pts, adi) {
    if (!pts || pts.length < 2) return null;
    const a = pts[0], b = pts[pts.length - 1];
    const closed = constant(pts, 'n');
    const dU = 1.5 * (b.P * b.V - a.P * a.V);
    let W = 0;
    if (adi) W = -dU;
    else if (closed && constant(pts, 'T')) W = a.n * R * a.T * Math.log(b.V / a.V);
    else for (let i = 1; i < pts.length; i += 1) W += (pts[i].P + pts[i - 1].P) / 2 * (pts[i].V - pts[i - 1].V);
    return { W, dU, Q: dU + W, closed, a, b };
  }
  function addMark(s) {
    const k = marks.findIndex(m => sameState(m, s));
    if (k >= 0) return k + 1;
    marks.push({ ...s });
    return marks.length;
  }
  function pushSeg(pts, adi, color, extra = {}) {
    const from = markIdx, to = addMark(pts[pts.length - 1]);
    history.push({ pts, adi, color, from, name: nameSeg(pts, adi), E: segEnergy(pts, adi), label: `${circled(from)}→${circled(to)}`, ...extra });
    markIdx = to;
  }
  // 拖動滑桿：同樣條件下連續的小步（例如用方向鍵一格一格調）併成同一段
  function beginLive(Q, key, from) {
    const last = history[history.length - 1];
    if (last && last.drag && last.key === key && last.adi === Q && performance.now() - last.at < 2500 && sameState(last.pts[last.pts.length - 1], from)) {
      history.pop();
      if (markIdx === marks.length && markIdx > last.from) marks.pop();
      markIdx = last.from;
      return { pts: last.pts, adi: Q, color: last.color, key };
    }
    return { pts: [{ ...from }], adi: Q, color: nextColor(), key };
  }

  function setSliders(api) {
    for (const v of VARS) api.$(`pv-${v}`).value = String(cur[v]);
  }
  function clearEnd(api) {
    order = [];
    for (const v of VARS) { const el = api.$(`pv-e-${v}`); el.value = ''; el.classList.remove('calc'); }
  }
  function clearTrails() {
    history = []; live = null; marks = [{ ...cur }]; markIdx = 1; axes = { P: 0, T: 0 };
  }
  function finishLive() {
    if (live && live.pts.length > 1) pushSeg(live.pts, live.adi, live.color, { drag: true, key: live.key, at: performance.now() });
    live = null;
  }
  function noteFlow(a, b) {
    const closed = Math.abs(a.n - b.n) < 1e-12;
    const dU = 1.5 * (b.P * b.V - a.P * a.V), W = (a.P + b.P) / 2 * (b.V - a.V);
    flow = { dV: b.V - a.V, dQ: closed ? dU + W : 0, dn: b.n - a.n, at: performance.now() };
  }
  function startRun(sol, to) {
    const from = { ...cur };
    const pts = Array.from({ length: 61 }, (_, i) => pathPoint(from, to, sol, i / 60));
    pts[60] = { ...to };
    run = { from, to, sol, pts, s: 0, trace: [from], color: nextColor() };
    lastReal = null;
  }

  // ---------- 循環 ----------
  // 每段：[條件, 給定的量, 值]；條件 'T'、'P'、'V' 為等溫／等壓／等容，'Q' 為絕熱（皆為密閉）
  const CYCLES = {
    'pv-cy-carnot': { name: '卡諾循環', s: { V: 10, n: 1, T: 500 }, legs: [['T', 'V', 20], ['Q', 'T', 300], ['T', 'V', 10 * Math.pow(5 / 3, 1.5)], ['Q', 'T', 500]],
      note: '高溫 500 K 等溫膨脹 → 絕熱膨脹降到 300 K → 低溫等溫壓縮 → 絕熱壓縮回到起點。' },
    'pv-cy-stirling': { name: '史特靈循環', s: { V: 10, n: 1, T: 500 }, legs: [['T', 'V', 30], ['V', 'T', 300], ['T', 'V', 10], ['V', 'T', 500]],
      note: '兩段等溫、兩段等容。' },
    'pv-cy-otto': { name: '奧圖循環（汽油引擎）', s: { V: 40, n: 1, T: 300 }, legs: [['Q', 'V', 10], ['V', 'T', 1200], ['Q', 'V', 40], ['V', 'T', 300]],
      note: '絕熱壓縮 → 點火等容升溫 → 絕熱膨脹（做功）→ 排氣等容降溫。' },
    'pv-cy-diesel': { name: '狄塞爾循環（柴油引擎）', s: { V: 40, n: 1, T: 300 }, legs: [['Q', 'V', 8], ['P', 'V', 16], ['Q', 'V', 40], ['V', 'T', 300]],
      note: '絕熱壓縮 → 噴油燃燒等壓膨脹 → 絕熱膨脹 → 等容降溫。' },
    'pv-cy-three': { name: '三段循環', s: { V: 20, n: 1, T: 600 }, legs: [['T', 'V', 40], ['P', 'V', 20], ['V', 'T', 600]],
      note: '等溫膨脹 → 等壓降溫 → 等容升溫。' },
    'pv-cy-rect': { name: '矩形循環', s: { V: 15, n: 1, T: 400 }, legs: [['P', 'V', 40], ['V', 'P', 400 * R / 15 / 2], ['P', 'V', 15], ['V', 'P', 400 * R / 15]],
      note: '等壓膨脹 → 等容降壓 → 等壓壓縮 → 等容升壓。' }
  };
  function legSol(leg) {
    const [c, g] = leg;
    const Q = c === 'Q';
    const fixed = new Set(Q ? ['n'] : ['n', c]);
    const free = ['P', 'V', 'T'].filter(v => !fixed.has(v));
    return { Q, fixed, given: [g], calc: free.filter(v => v !== g) };
  }
  function setLegBoxes(api, leg) {
    for (const v of [...VARS, 'Q']) api.$(`pv-c-${v}`).checked = v === 'n' || v === leg[0];
    syncCondBoxes(api);
  }
  function startLeg(api) {
    const leg = cycle.legs[cycle.i];
    setLegBoxes(api, leg);
    const sol = legSol(leg);
    let to = pathPoint(cur, { ...cur, [leg[1]]: leg[2] }, sol, 1);
    if (cycle.i === cycle.legs.length - 1) to = { ...cycle.s0 };      // 最後一段回到起點
    startRun(sol, to);
  }
  function startCycle(api, id) {
    const cy = CYCLES[id];
    run = null; live = null;
    cur = withP(cy.s); clearTrails(); clearEnd(api); setSliders(api);
    syncCount(cur.n, false);
    // 先算出整個循環的點，讓座標軸一開始就夠大
    let s = { ...cur };
    const pts = [s];
    for (const leg of cy.legs) { const sol = legSol(leg); for (let k = 1; k <= 20; k += 1) pts.push(pathPoint(s, { ...s, [leg[1]]: leg[2] }, sol, k / 20)); s = pts[pts.length - 1]; }
    cycle = { id, name: cy.name, note: cy.note, legs: cy.legs, i: 0, start: 0, done: false, s0: { ...cur }, pts };
    startLeg(api);
  }
  function cycleSummary() {
    if (!cycle) return null;
    const segs = history.slice(cycle.start);
    if (!segs.length) return null;
    let W = 0, Qin = 0, Qout = 0, Tmin = Infinity, Tmax = 0;
    for (const sg of segs) {
      W += sg.E.W;
      if (sg.E.Q > 0) Qin += sg.E.Q; else Qout -= sg.E.Q;
      for (const q of sg.pts) { Tmin = Math.min(Tmin, q.T); Tmax = Math.max(Tmax, q.T); }
    }
    return { W, Qin, Qout, eta: Qin > 0 ? W / Qin : 0, carnot: 1 - Tmin / Tmax, Tmin, Tmax, n: segs.length };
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
    const title = cycle && !cycle.done && run ? `${cycle.name}：${nameSeg(run.pts, run.sol.Q)}` : lawOf(fixed, Q)[0];
    const cw = Math.min(compact ? 150 : 180, r.w * 0.46);
    const top = r.y + (compact ? 76 : 96), bottom = r.y + r.h - (compact ? 100 : 112);
    const cx = r.x + (r.w - cw) / 2 + (compact ? 14 : 18);
    const fullH = bottom - top;
    const gh = fullH * st.V / VMAX;
    aspect = fullH / cw;
    const py = bottom - gh;
    text(ctx, title, r.x + 10, r.y + 16, run ? run.color : C.ink, 14, 'left', 'middle', 'bold ');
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
    ctx.strokeStyle = C.wall; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 2, top - 10); ctx.lineTo(cx - 2, vy - 6); ctx.moveTo(cx - 2, vy + 6); ctx.lineTo(cx - 2, bottom + 2);
    ctx.lineTo(cx + cw + 2, bottom + 2); ctx.lineTo(cx + cw + 2, top - 10); ctx.stroke();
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
    const rows = [[`P = ${fmt(st.P, 'P')} atm`, '#be123c'], [`V = ${fmt(st.V, 'V')} L`, '#2563eb'], [`n = ${fmt(st.n, 'n')} mol`, '#15803d'], [`T = ${fmt(st.T, 'T')} K`, tempColor(st.T)]];
    const rx = r.x + 10, ry = r.y + r.h - (compact ? 40 : 66);
    rows.forEach(([s, col], i) => text(ctx, s, rx + (compact ? (i % 2) * 130 : 0), ry + (compact ? Math.floor(i / 2) * 20 : i * 18), col, 14, 'left', 'middle', 'bold '));
  }

  // 要畫的軌跡：[{ pts, color, dash }]
  function visibleSegs(G) {
    const out = [];
    if (G.showTrail) for (const sg of G.history) out.push({ pts: sg.pts, color: sg.color });
    if (G.live) out.push({ pts: G.live.pts, color: G.live.color });
    if (G.run) { out.push({ pts: G.run.pts, color: G.run.color, dash: true }); out.push({ pts: G.run.trace, color: G.run.color }); }
    return out;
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
      text(ctx, tick(yq === 'P' ? yv / ATM : yv), L - 6, SY(yv), C.axis, 12, 'right');
      text(ctx, tick(xv), SX(xv), B + 12, C.axis, 12, 'center');
    }
    text(ctx, xq === 'V' ? 'V（L）' : 'T（K）', Rr, B + 24, C.axis, 13, 'right');
    text(ctx, yq === 'P' ? 'P（atm）' : 'V（L）', L - 46, T0 - 12, C.axis, 13, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(L, T0, Rr - L, B - T0); ctx.clip();
    const labels = [];
    if (G.showRef) {
      if (kind === 'PV') {
        for (const T of [50, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 3000, 4000]) {
          const nRT = n * R * T;
          if (nRT / VMAX > ymax) continue;
          ctx.strokeStyle = tempColor(T, 0.35); ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let i = 0; i <= 90; i += 1) { const V = 0.6 + (VMAX - 0.6) * i / 90; const y = SY(nRT / V); if (i) ctx.lineTo(SX(V), y); else ctx.moveTo(SX(V), y); }
          ctx.stroke();
          labels.push({ s: `${T} K`, x: Rr - 4, y: SY(nRT / (VMAX - 2)) - 7, col: tempColor(T), side: true });
        }
      } else {
        const fam = kind === 'PT' ? [2, 5, 10, 15, 20, 30, 40, 50] : [1, 2, 3, 4, 5, 6, 8, 10].map(k => k * niceCeil(axes.P / ATM / 8) * ATM);
        for (const c of fam) {
          const slope = n * R / c;
          ctx.strokeStyle = kind === 'PT' ? 'rgba(37,99,235,.22)' : 'rgba(190,18,60,.2)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(SX(xmax), SY(slope * xmax)); ctx.stroke();
          const Te = Math.min(xmax, ymax / slope);
          labels.push({ s: kind === 'PT' ? `${c} L` : `${tick(c / ATM)} atm`, x: SX(Te), y: SY(slope * Te), col: kind === 'PT' ? '#2563eb' : '#be123c', side: false });
        }
      }
    }
    // 這一段的功（P-V 圖面積）
    const seg = G.active;
    if (kind === 'PV' && G.loop) {
      ctx.fillStyle = G.loop.W >= 0 ? 'rgba(234,88,12,.2)' : 'rgba(37,99,235,.18)';
      ctx.beginPath(); G.loop.pts.forEach((q, i) => i ? ctx.lineTo(X(q), Y(q)) : ctx.moveTo(X(q), Y(q))); ctx.closePath(); ctx.fill();
      const cx0 = G.loop.pts.reduce((a, q) => a + X(q), 0) / G.loop.pts.length, cy0 = G.loop.pts.reduce((a, q) => a + Y(q), 0) / G.loop.pts.length;
      labels.push({ s: `淨功 W = ${J(G.loop.W)} J`, x: cx0 - 40, y: cy0, col: '#c2410c', tag: true });
    } else if (kind === 'PV' && seg && seg.length > 1 && Math.abs(seg[seg.length - 1].V - seg[0].V) > 1e-3) {
      const pos = seg[seg.length - 1].V > seg[0].V;
      ctx.fillStyle = pos ? 'rgba(234,88,12,.16)' : 'rgba(37,99,235,.15)';
      ctx.beginPath(); ctx.moveTo(X(seg[0]), SY(0));
      for (const q of seg) ctx.lineTo(X(q), Y(q));
      ctx.lineTo(X(seg[seg.length - 1]), SY(0)); ctx.closePath(); ctx.fill();
    }
    // 延長線通過原點（定量的等容線在 P-T 圖、定量的等壓線在 V-T 圖）
    const lastSeg = G.run ? G.run.pts : G.live ? G.live.pts : null;
    if (lastSeg && kind !== 'PV' && constant(lastSeg, 'n') && constant(lastSeg, kind === 'PT' ? 'V' : 'P') && !constant(lastSeg, 'T')) {
      const a = lastSeg[0];
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(X(a), Y(a)); ctx.stroke(); ctx.restore();
      labels.push({ s: '延長線通過原點（0 K）', x: SX(0) + 8, y: SY(0) - 14, col: '#475569', tag: true });
    }
    // 軌跡（每段一個顏色）
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const sg of visibleSegs(G)) {
      const pts = sg.pts;
      if (!pts || pts.length < 2) continue;
      ctx.save();
      if (sg.dash) { ctx.setLineDash([5, 5]); ctx.globalAlpha = 0.45; }
      ctx.strokeStyle = sg.color; ctx.lineWidth = sg.dash ? 1.8 : 3;
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(X(q), Y(q)) : ctx.moveTo(X(q), Y(q))); ctx.stroke(); ctx.restore();
      if (sg.dash) continue;
      const m = pts[Math.floor(pts.length * 0.55)], m2 = pts[Math.min(pts.length - 1, Math.floor(pts.length * 0.55) + 2)];
      if (Math.hypot(X(m2) - X(m), Y(m2) - Y(m)) > 0.5) arrowHead(ctx, X(m2), Y(m2), Math.atan2(Y(m2) - Y(m), X(m2) - X(m)), sg.color, 12);
    }
    if (G.target && !G.run) {
      const q = G.target;
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(X(q), Y(q), 8, 0, 2 * Math.PI); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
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
    if (G.showTrail) {
      G.marks.forEach((q, i) => {
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X(q), Y(q), 4, 0, 2 * Math.PI); ctx.fill();
        tagText(ctx, circled(i + 1), X(q) - 8, Y(q) - 13, C.ink, 'right', 13);
      });
    }
    if (G.target && !G.run) tagText(ctx, '末', X(G.target) + 11, Y(G.target) - 12, '#7c3aed', 'left', 13);
    const q = G.cur;
    ctx.fillStyle = tempColor(q.T); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(q), Y(q), 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }

  // ---------- 三維 P-V-T 圖 ----------
  function draw3D(ctx, r, G, compact) {
    panel(ctx, r);
    const n = G.cur.n;
    const Tm = Math.max(axes.T, 600);
    const Pm = Math.max(axes.P, niceCeil(n * R * Tm / 10 / ATM) * ATM);
    text(ctx, 'P-V-T 立體圖：理想氣體曲面 PV = nRT', r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, compact ? `左右滑動旋轉；n = ${fmt(n, 'n')} mol` : `拖曳可旋轉；曲面以 n = ${fmt(n, 'n')} mol 畫。三個面上的淡線是軌跡在 P-V、P-T、V-T 面的投影。`, r.x + 10, r.y + 35, C.axis, 12);
    const cyw = Math.cos(view3.yaw), syw = Math.sin(view3.yaw), cp = Math.cos(view3.pitch), sp = Math.sin(view3.pitch);
    const unit = (x, y, z) => {
      const a = x - 0.5, b = y - 0.5, c = z - 0.5;
      const x1 = a * cyw - b * syw, d1 = a * syw + b * cyw;
      return [x1, c * cp + d1 * sp, d1 * cp - c * sp];
    };
    // 依旋轉角度縮放，讓整個立方體（含軸名）留在框內
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const cx of [0, 1.12]) for (const cy of [0, 1.12]) for (const cz of [0, 1.12]) {
      const [u, v] = unit(cx, cy, cz);
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
    }
    const top = r.y + 52, bot = r.y + r.h - 18;
    const s = Math.min((r.w - 60) / (x1 - x0), (bot - top) / (y1 - y0));
    const ox = r.x + r.w / 2 - s * (x0 + x1) / 2, oy = (top + bot) / 2 + s * (y0 + y1) / 2;
    const prj = (x, y, z) => { const [u, v, d] = unit(x, y, z); return { X: ox + s * u, Y: oy - s * v, d }; };
    const W3 = (V, T, P) => prj(V / VMAX, T / Tm, P / Pm);
    const poly = (pts, fill, stroke, lw = 1) => {
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.X, p.Y) : ctx.moveTo(p.X, p.Y)); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };
    // 三個背面：V-T 底面（P = 0）、P-T 牆（V = 0）、P-V 牆（T = 最大）
    const faces = [
      { c: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], name: 'V-T 面', at: [0.5, 0.5, 0] },
      { c: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], name: 'P-T 面', at: [0, 0.55, 0.8] },
      { c: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], name: 'P-V 面', at: [0.6, 1, 0.8] }
    ];
    for (const f of faces) poly(f.c.map(p => prj(...p)), 'rgba(241,245,249,.75)', '#cbd5e1');
    ctx.strokeStyle = 'rgba(203,213,225,.7)'; ctx.lineWidth = 0.8;
    for (let k = 1; k < 5; k += 1) {
      const u = k / 5;
      for (const [a, b] of [[[u, 0, 0], [u, 1, 0]], [[0, u, 0], [1, u, 0]], [[0, u, 0], [0, u, 1]], [[0, 0, u], [0, 1, u]], [[u, 1, 0], [u, 1, 1]], [[0, 1, u], [1, 1, u]]]) {
        const p = prj(...a), q = prj(...b);
        ctx.beginPath(); ctx.moveTo(p.X, p.Y); ctx.lineTo(q.X, q.Y); ctx.stroke();
      }
    }
    for (const f of faces) { const p = prj(...f.at); text(ctx, f.name, p.X, p.Y, '#94a3b8', 12, 'center', 'middle', 'bold '); }
    // 軌跡的投影
    const segs = visibleSegs(G).filter(sg => !sg.dash);
    for (const sg of segs) {
      ctx.save(); ctx.strokeStyle = sg.color; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.8; ctx.setLineDash([4, 3]);
      for (const map of [q => W3(q.V, q.T, 0), q => W3(0, q.T, q.P), q => W3(q.V, Tm, q.P)]) {
        ctx.beginPath(); sg.pts.forEach((q, i) => { const p = map(q); if (i) ctx.lineTo(p.X, p.Y); else ctx.moveTo(p.X, p.Y); }); ctx.stroke();
      }
      ctx.restore();
    }
    // 曲面（由遠到近畫）
    const NV = compact ? 26 : 36, NT = compact ? 14 : 20;
    const grid = [];
    for (let i = 0; i <= NV; i += 1) {
      grid.push([]);
      for (let j = 0; j <= NT; j += 1) {
        const T = Tm * j / NT, V0 = Math.max(1, Math.min(VMAX, n * R * T / Pm));
        const V = V0 * Math.pow(VMAX / V0, i / NV), P = n * R * T / V;
        grid[i].push({ V, T, P, p: W3(V, T, Math.min(P, Pm)) });
      }
    }
    const quads = [];
    for (let i = 0; i < NV; i += 1) {
      for (let j = 0; j < NT; j += 1) {
        const c = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
        quads.push({ c, d: c.reduce((a, q) => a + q.p.d, 0) / 4, T: (c[0].T + c[2].T) / 2 });
      }
    }
    quads.sort((a, b) => b.d - a.d);
    for (const qd of quads) poly(qd.c.map(q => q.p), tempColor(Math.max(qd.T, 60), 0.42), 'rgba(255,255,255,.55)', 0.6);
    // 坐標軸
    const axis = (a, b, label, ticks) => {
      const p = prj(...a), q = prj(...b);
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(p.X, p.Y); ctx.lineTo(q.X, q.Y); ctx.stroke();
      for (const [u, s2] of ticks) {
        const t = prj(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
        text(ctx, s2, t.X - 6, t.Y + 2, C.axis, 11, 'right', 'top');
      }
      const e = prj(a[0] + (b[0] - a[0]) * 1.1, a[1] + (b[1] - a[1]) * 1.1, a[2] + (b[2] - a[2]) * 1.1);
      text(ctx, label, e.X, e.Y, C.ink, 13, 'center', 'middle', 'bold ');
    };
    const tk = (max, k = 5) => Array.from({ length: k + 1 }, (_, i) => [i / k, tick(max * i / k)]).slice(1);
    axis([0, 0, 0], [1, 0, 0], 'V（L）', tk(VMAX));
    axis([0, 0, 0], [0, 1, 0], 'T（K）', tk(Tm));
    axis([0, 0, 0], [0, 0, 1], 'P（atm）', tk(Pm / ATM));
    // 軌跡本身
    for (const sg of segs) {
      ctx.save(); ctx.strokeStyle = sg.color; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
      ctx.beginPath(); sg.pts.forEach((q, i) => { const p = W3(q.V, q.T, Math.min(q.P, Pm)); if (i) ctx.lineTo(p.X, p.Y); else ctx.moveTo(p.X, p.Y); }); ctx.stroke();
      ctx.restore();
    }
    // 現在的狀態：往三個面畫投影線
    const q = G.cur, pc = W3(q.V, q.T, Math.min(q.P, Pm));
    ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#475569'; ctx.lineWidth = 1;
    for (const p of [W3(q.V, q.T, 0), W3(0, q.T, Math.min(q.P, Pm)), W3(q.V, Tm, Math.min(q.P, Pm))]) {
      ctx.beginPath(); ctx.moveTo(pc.X, pc.Y); ctx.lineTo(p.X, p.Y); ctx.stroke();
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(p.X, p.Y, 3, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = tempColor(q.T); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pc.X, pc.Y, 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    if (q.P > Pm) text(ctx, '（現在的 P 超出圖的範圍）', r.x + 10, r.y + r.h - 14, '#b91c1c', 12);
  }

  function growAxes(points) {
    let p = 0, t = 0;
    for (const q of points) { if (q) { p = Math.max(p, q.P); t = Math.max(t, q.T); } }
    const needP = niceCeil(p * 1.15 / ATM) * ATM, needT = niceCeil(t * 1.15);
    axes.P = axes.P >= needP && axes.P <= needP * 4 ? axes.P : needP;
    axes.T = axes.T >= needT && axes.T <= needT * 4 ? axes.T : needT;
  }

  // 過程列表（HTML，在畫布下方）
  function listHTML(api, showTrail) {
    const hidden = Math.max(0, history.length - 12);
    const rows = history.slice(hidden).map(sg => {
      const E = sg.E;
      const q = E.closed ? `Q = ${J(E.Q)} J` : `n ${fmt(E.a.n, 'n')} → ${fmt(E.b.n, 'n')} mol`;
      return `<li><i style="background:${sg.color}"></i><b>${sg.label} ${sg.name}</b><span>W = ${J(E.W)} J</span><span>ΔU = ${J(E.dU)} J</span><span>${q}</span></li>`;
    });
    const cur2 = run || live;
    if (cur2) rows.push(`<li class="now"><i style="background:${cur2.color}"></i><b>${circled(markIdx)}→ 進行中</b></li>`);
    let sum = '';
    const cs = cycleSummary();
    if (cycle && cs) {
      sum = `<div class="pv-sum"><b>${cycle.name}${cycle.done ? '' : '（播放中）'}</b>：${cycle.note}`
        + (cycle.done ? `<br>淨功 W = ${J(cs.W)} J（= P-V 圖圍出的面積），吸熱 Q<sub>吸</sub> = ${J(cs.Qin)} J，放熱 ${J(cs.Qout)} J，效率 η = W/Q<sub>吸</sub> = ${(cs.eta * 100).toFixed(1)}%；同溫度範圍（${fmt(cs.Tmin, 'T')}–${fmt(cs.Tmax, 'T')} K）的卡諾效率 1 − T<sub>低</sub>/T<sub>高</sub> = ${(cs.carnot * 100).toFixed(1)}%` : '')
        + '</div>';
    }
    if (!rows.length && !sum) return `<p class="pv-empty">還沒有過程。${showTrail ? '' : '軌跡預設不保留；勾選「保留過程軌跡」可以把每段過程（每段一個顏色）留在圖上。'}</p>`;
    if (hidden) rows.unshift(`<li class="now"><b>（前面還有 ${hidden} 段）</b></li>`);
    return `${sum}<ol>${rows.join('')}</ol>${showTrail ? '' : '<p class="pv-empty">目前不保留軌跡：完成的過程只列在這裡。勾選「保留過程軌跡」就會留在圖上。</p>'}`;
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
  <p class="module-copy">汽缸內是單原子理想氣體，<span data-latex="PV=nRT"></span>。先勾選外在條件，再拖動狀態列，或輸入末狀態後按「開始變化」；也可以直接播放卡諾等循環。同一段過程在 P-V、P-T、V-T 與立體圖上用同一個顏色。</p></div>
  <div class="legend" aria-label="狀態圖圖例">
    <span style="color:#dc2626"><i class="dot" style="background:#dc2626"></i>每段過程一個顏色</span>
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
<div class="plot-wrap"><canvas id="pv-canvas" role="img" aria-label="左邊是活塞汽缸與氣體分子動畫，右邊是可切換的 P-V、P-T、V-T 圖或三維 P-V-T 圖，每段過程用不同顏色畫出。"></canvas></div>
<div class="pv-list" id="pv-list" aria-live="polite"></div>
<div class="pv-box">
  <div class="pv-title">狀態列（目前的狀態）<small>拖動沒有固定的量，另一個量由 PV = nRT 跟著變</small></div>
  <div class="controls pv-state">
    <div class="control"><label for="pv-P">壓力 P：<span id="pv-P-out">1.23 atm</span><span class="pv-lock" id="pv-P-lock"></span></label>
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
    <label>P₂ <input id="pv-e-P" type="number" inputmode="decimal" min="0" step="any" placeholder="atm"></label>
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
    <select id="pv-graph"><option value="PV" selected>P-V 圖</option><option value="PT">P-T 圖</option><option value="VT">V-T 圖</option><option value="all">P-V、P-T、V-T 三張一起看</option><option value="3d">P-V-T 立體圖（可拖曳旋轉）</option></select></div>
  <div class="control"><label for="pv-speed">變化速度：<span id="pv-speed-out">1.00x</span></label>
    <input id="pv-speed" type="range" min="0.2" max="3" step="0.05" value="1"></div>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="pv-trail">保留過程軌跡（每段一個顏色）</label>
  <label class="check"><input type="checkbox" id="pv-ref" checked>顯示參考曲線（P-V 等溫線、P-T 等容線、V-T 等壓線）</label>
  <label class="check"><input type="checkbox" id="pv-loop">循環重複播放</label>
</div>
<div class="pv-title pv-preset-title">氣體定律</div>
<div class="presets" role="group" aria-label="氣體定律">
  <button type="button" class="preset" id="pv-law-boyle">波以耳定律</button>
  <button type="button" class="preset" id="pv-law-charles">查理定律</button>
  <button type="button" class="preset" id="pv-law-gay">給呂薩克定律</button>
  <button type="button" class="preset" id="pv-law-avogadro">亞佛加厥定律</button>
  <button type="button" class="preset" id="pv-law-leak">漏氣（定溫定容）</button>
  <button type="button" class="preset" id="pv-law-adiabatic">絕熱壓縮</button>
  <button type="button" class="preset" id="pv-law-general">定量氣體 PV/T</button>
</div>
<div class="pv-title pv-preset-title">循環（按下直接播放）</div>
<div class="presets" role="group" aria-label="熱力學循環">
  <button type="button" class="preset" id="pv-cy-carnot">卡諾循環</button>
  <button type="button" class="preset" id="pv-cy-stirling">史特靈循環</button>
  <button type="button" class="preset" id="pv-cy-otto">奧圖循環（汽油引擎）</button>
  <button type="button" class="preset" id="pv-cy-diesel">狄塞爾循環（柴油引擎）</button>
  <button type="button" class="preset" id="pv-cy-three">等溫膨脹→等壓降溫→等容升溫</button>
  <button type="button" class="preset" id="pv-cy-rect">矩形循環</button>
</div>
<section class="teacher-note">
  <p><strong>操作：</strong>先勾選外在條件，被固定的量在狀態列與末狀態都不能動。可以直接拖動狀態列，或在「末狀態」輸入目標值後按「開始變化」。軌跡預設不保留，下方列表會記下每段過程的名稱、W、ΔU、Q；勾選「保留過程軌跡」就會把每段（不同顏色）留在圖上，並標出狀態點 ①②③。</p>
  <p><strong>同一個過程、不同的圖：</strong>選「三張一起看」，同一段過程在 P-V、P-T、V-T 圖上是同一個顏色：等溫在 P-T、V-T 圖是鉛直線；等壓在 V-T 圖、等容在 P-T 圖是延長通過原點的直線。選「立體圖」可以看到所有狀態都在 PV = nRT 這張曲面上，三張平面圖就是曲面上的軌跡投影到三個面。</p>
  <p><strong>循環：</strong>卡諾循環由兩段等溫、兩段絕熱組成，效率 = 1 − T<sub>低</sub>/T<sub>高</sub>；其他循環播完後會顯示淨功、吸熱與效率，並和同溫度範圍的卡諾效率比較。壓力以 atm 顯示（1 atm = 101.325 kPa），功與熱用焦耳：1 L·atm ≈ 101.3 J。取消「密閉」時閥門打開，n 可以改變；有物質進出時不以 Q = ΔU + W 計算熱量。</p>
</section>
<style>
#pv-canvas{height:min(72vh,600px);min-height:540px}
#pv-canvas.all{height:min(86vh,760px);min-height:680px}
#pv-canvas.d3{cursor:grab;touch-action:pan-y}
.pv-list{margin-top:8px;font-size:14px}
.pv-list ol{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px 14px}
.pv-list li{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pv-list li i{display:inline-block;width:18px;height:5px;border-radius:3px}
.pv-list li span{color:#475569}
.pv-list li.now b{color:#64748b}
.pv-sum{margin:4px 0 6px;padding:6px 10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;line-height:1.6}
.pv-empty{margin:2px 0;color:#64748b}
.pv-box{margin-top:10px;border:1px solid #d9e2e7;border-radius:10px;padding:8px 12px 10px;background:#fbfdfe}
.pv-title{font-weight:700;margin:8px 0 4px;color:#1f2933}
.pv-title small{font-weight:400;color:#64748b;margin-left:8px}
.pv-preset-title{margin-top:14px;margin-bottom:-6px}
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
      const stopRun = () => { cycle = null; if (run) { cur = run.trace[run.trace.length - 1]; run = null; } };
      for (const v of VARS) {
        api.$(`pv-${v}`).addEventListener('input', () => {
          stopRun();
          const { Q, fixed } = conds(api);
          const val = Number(api.$(`pv-${v}`).value);
          const from = { ...cur }, pts = [];
          const el = api.$(`pv-${v}`);
          const steps = Math.max(4, Math.min(400, Math.ceil(240 * Math.abs(val - from[v]) / (Number(el.max) - Number(el.min)))));
          for (let k = 1; k <= steps; k += 1) {
            const s = moveTo(cur, v, from[v] + (val - from[v]) * k / steps, Q, fixed);
            if (!s || !inRange(s)) break;
            pts.push(s); cur = s;
          }
          if (pts.length) {
            if (!live) live = beginLive(Q, `${[...fixed].sort().join('')}${Q ? 'Q' : ''}:${v}`, from);
            live.pts.push(...pts);
            noteFlow(from, cur);
          }
          for (const w of VARS) if (w !== v || pts.length < steps) api.$(`pv-${w}`).value = String(cur[w]);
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
        cycle = null; finishLive(); startRun(sol, sol.target); api.redraw();
      });
      api.$('pv-clear').addEventListener('click', () => { stopRun(); live = null; clearTrails(); api.redraw(); });
      for (const [id, law] of Object.entries(LAWS)) {
        api.$(id).addEventListener('click', () => {
          run = null; live = null; cycle = null;
          for (const v of [...VARS, 'Q']) api.$(`pv-c-${v}`).checked = law.c.includes(v);
          syncCondBoxes(api);
          cur = withP(law.s); clearTrails(); clearEnd(api); setSliders(api);
          syncCount(cur.n, false);
          api.$('pv-graph').value = law.g;
          hint = law.hint; mark(id); api.redraw();
        });
      }
      for (const id of Object.keys(CYCLES)) {
        api.$(id).addEventListener('click', () => {
          hint = ''; api.$('pv-trail').checked = true;
          if (api.$('pv-graph').value !== '3d') api.$('pv-graph').value = 'all';
          startCycle(api, id); mark(id); api.redraw();
        });
      }
      // 立體圖：拖曳旋轉
      const cv = api.$('pv-canvas');
      let drag = null;
      cv.addEventListener('pointerdown', e => {
        if (api.$('pv-graph').value !== '3d') return;
        drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', e => {
        if (!drag) return;
        view3.yaw += (e.clientX - drag.x) * 0.008;
        view3.pitch = Math.max(-0.15, Math.min(1.45, view3.pitch + (e.clientY - drag.y) * 0.006));
        drag = { x: e.clientX, y: e.clientY }; api.redraw();
      });
      const endDrag = e => { drag = null; if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId); };
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', endDrag);
      cv.addEventListener('dblclick', () => { view3 = { yaw: -0.62, pitch: 0.42 }; api.redraw(); });
      syncCondBoxes(api); setSliders(api);
    },

    playback() { return 1; },

    reset(api) {
      run = null; live = null; cycle = null; cur = withP(DEFAULT); clearTrails(); hint = '';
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

      // 動畫：開始變化／循環
      if (run) {
        run.s = Math.min(1, run.s + realDt * speed / 3);
        const e = run.s * run.s * (3 - 2 * run.s);
        const prev = cur;
        cur = run.s >= 1 ? { ...run.to } : pathPoint(run.from, run.to, run.sol, e);
        run.trace = run.pts.slice(0, Math.round(e * 60) + 1).concat([cur]);
        noteFlow(prev, cur);
        if (run.s >= 1) {
          pushSeg(run.pts, run.sol.Q, run.color);
          run = null; clearEnd(api);
          if (cycle && !cycle.done) {
            cycle.i += 1;
            if (cycle.i < cycle.legs.length) startLeg(api);
            else {
              cycle.done = true; cycle.doneAt = now;
              for (const v of [...VARS, 'Q']) api.$(`pv-c-${v}`).checked = v === 'n';
              syncCondBoxes(api);
            }
          }
        }
        setSliders(api);
      }
      if (cycle && cycle.done && api.$('pv-loop').checked && now - cycle.doneAt > 1200) startCycle(api, cycle.id);
      const cd = conds(api);
      syncCount(cur.n, true);
      for (const p of puffs) p.t += realDt * 1.4;
      puffs = puffs.filter(p => p.t < 1);
      if (run || puffs.length || now - flow.at < 500 || (cycle && cycle.done && api.$('pv-loop').checked)) api.redraw();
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
      if (run) msg = cycle ? `${cycle.name}：第 ${cycle.i + 1}／${cycle.legs.length} 段，${nameSeg(run.pts, run.sol.Q)}…` : '變化中…';
      else if (sol.err) { msg = sol.err; err = true; }
      else if (!sol.target) {
        const names = sol.free.map(v => `${v}₂`).join('、');
        const need = sol.req - sol.given.length;
        msg = `${hint ? `${hint} ` : ''}請在 ${names} 中輸入 ${sol.req} 個${need < sol.req ? `（還差 ${need} 個）` : ''}，其餘由 ${sol.Q ? 'PV^γ = 定值與 PV = nRT' : 'PV = nRT'} 算出。也可以直接拖動上方狀態列。`;
      } else {
        const t = sol.target;
        msg = `末狀態：P₂ = ${fmt(t.P, 'P')} atm，V₂ = ${fmt(t.V, 'V')} L，n₂ = ${fmt(t.n, 'n')} mol，T₂ = ${fmt(t.T, 'T')} K。按「開始變化」。`;
      }
      const msgEl = api.$('pv-msg');
      if (msgEl.textContent !== msg) msgEl.textContent = msg;
      msgEl.classList.toggle('err', err);

      // 數值
      const [lawName, lawText] = lawOf(cd.fixed, cd.Q);
      setHTML(api, 'pv-b1', `P = ${fmt(cur.P, 'P')} atm，V = ${fmt(cur.V, 'V')} L<small>n = ${fmt(cur.n, 'n')} mol，T = ${fmt(cur.T, 'T')} K；${api.math('PV=nRT')}</small>`);
      setHTML(api, 'pv-b2', cycle ? `${cycle.name}<small>${cycle.note}</small>` : `${lawName}<small>${lawText}</small>`);
      const activeSeg = run ? { pts: run.trace, adi: run.sol.Q } : live || (history.length ? history[history.length - 1] : null);
      const activePts = activeSeg ? activeSeg.pts : null;
      const cs = cycle && cycle.done ? cycleSummary() : null;
      const E = segEnergy(activePts, activeSeg && activeSeg.adi);
      if (cs) {
        setHTML(api, 'pv-b3', `淨功 W = ${J(cs.W)} J<small>一圈回到原狀態，ΔU = 0；W = P-V 圖圍出的面積</small>`);
        setHTML(api, 'pv-b4', `效率 η = ${(cs.eta * 100).toFixed(1)}%<small>η = W/Q吸，Q吸 = ${J(cs.Qin)} J；卡諾上限 ${(cs.carnot * 100).toFixed(1)}%</small>`);
      } else if (!E) {
        setHTML(api, 'pv-b3', '功 W = P-V 圖下的面積<small>還沒有發生變化；膨脹時 W &gt; 0，壓縮時 W &lt; 0</small>');
        setHTML(api, 'pv-b4', '內能 U = (3/2)nRT<small>密閉時 Q = ΔU + W</small>');
      } else {
        const label = run || live ? '這一段（進行中）' : `上一段（${history[history.length - 1].label} ${history[history.length - 1].name}）`;
        setHTML(api, 'pv-b3', `W = ${J(E.W)} J，ΔU = ${J(E.dU)} J<small>${label}：W = P-V 圖下的面積</small>`);
        setHTML(api, 'pv-b4', E.closed
          ? `Q = ΔU + W = ${J(E.Q)} J<small>${activeSeg.adi ? '絕熱：Q = 0，功與內能互換' : Math.abs(E.Q) < 0.5 ? '不吸熱也不放熱' : E.Q > 0 ? '氣體吸熱' : '氣體放熱'}</small>`
          : `n：${fmt(E.a.n, 'n')} → ${fmt(E.b.n, 'n')} mol<small>${E.b.n < E.a.n ? '氣體跑出去' : '灌入氣體'}；有物質進出，不用 Q = ΔU + W</small>`);
      }
      const showTrail = api.$('pv-trail').checked;
      setHTML(api, 'pv-list', listHTML(api, showTrail));

      // 版面
      const view = api.$('pv-graph').value;
      const cv = api.$('pv-canvas');
      cv.classList.toggle('all', view === 'all');
      cv.classList.toggle('d3', view === '3d');
      const { ctx, w, h } = api.resizeCanvas(cv);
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
      const target = sol.target && !sol.err && !run ? sol.target : null;
      const allPts = [cur, target];
      if (showTrail) { allPts.push(...marks); for (const hh of history) for (let i = 0; i < hh.pts.length; i += 3) allPts.push(hh.pts[i]); }
      if (live) allPts.push(...live.pts);
      if (run) allPts.push(...run.pts);
      if (cycle) allPts.push(...cycle.pts);
      growAxes(allPts);
      const G = { cur, marks, history, live, run, target, showRef: api.$('pv-ref').checked, showTrail, active: run || live || showTrail ? activePts : null,
        loop: cs && showTrail ? { pts: history.slice(cycle.start).flatMap(sg => sg.pts), W: cs.W } : null };
      if (view === '3d') draw3D(ctx, graph, G, compact);
      else if (view === 'all') {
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
