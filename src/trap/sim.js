// Le tir au pigeon (fosse) : la simulation, sans dessin. Le tireur est en (0, 0, 0) et regarde vers +z ; la fosse est 15 m devant lui.
// Chacun son tour : on appelle le plateau (A), il part après un court instant dans une direction imprévue, on le suit avec le viseur
// (stick ou flèches) et on tire (A). La gerbe de plombs met du temps à arriver : il faut viser devant le plateau. Deux cartouches
// par tour. Un plateau cassé au premier coup vaut 2 points, au second 1 point. Sur la fin, les doublés : deux plateaux à la fois,
// 2 points chacun. À égalité, un plateau de barrage chacun jusqu'à ce que l'un manque.
import { NOIN, clamp, rnd } from '../core.js';

// EYE : la hauteur des yeux ; TRAP : la fosse (z) ; V : la vitesse des plateaux (m/s) ; SHOT : la vitesse des plombs ; PAT : le rayon
// de la gerbe (rad) ; RANGE : au-delà, les plombs ne cassent plus rien ; RATE : la vitesse du viseur (rad/s) à fond
export const T = { EYE: 1.55, TRAP: 15, V: [23, 28], H: 0.62, E: [0.16, 0.3], G: 9.81, DRAG: 0.3, SHOT: 380, PAT: 0.03, RANGE: 48, RATE: 1.55, PULL: [8, 26], RES: 80, AIM0: -0.03, CR: 0.15 };   // CR : le rayon du plateau tel qu'il est dessiné

export function newMatch(cfg) {
  const N = [5, 10, 15].includes(cfg.len) ? cfg.len : 10;
  const S = { sport: 'trap', f: 0, rng: cfg.seed | 0, cfg: { n: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ sc: [], tot: 0, hits: 0, shots: 0 })), k: 0, cur: 0, sd: 0, phase: 'ready', t: 40, ay: 0, ap: T.AIM0, clays: [], shells: 2, pel: [], winner: -1, ev: [] };
  return S;
}
export const isDouble = (S, k = S.k) => !S.sd && k >= Math.ceil(S.cfg.n * 0.6);
export const dirOf = (ay, ap) => [Math.sin(ay) * Math.cos(ap), Math.sin(ap), Math.cos(ay) * Math.cos(ap)];
// la direction (lacet, tangage) d'un point vu des yeux du tireur
export const angOf = (x, y, z) => [Math.atan2(x, z), Math.atan2(y - T.EYE, Math.hypot(x, z))];

function launch(S) {
  const two = isDouble(S), n = two ? 2 : 1; S.clays = [];
  const h0 = (rnd(S) * 2 - 1) * T.H * (S.sd ? 1.25 : 1);   // au barrage, des plateaux plus vifs et plus en biais
  for (let c = 0; c < n; c++) {
    const h = two ? clamp(h0 * 0.5 + (c ? 0.32 : -0.32), -T.H, T.H) : h0, e = T.E[0] + rnd(S) * (T.E[1] - T.E[0]), v = (T.V[0] + rnd(S) * (T.V[1] - T.V[0])) * (S.sd ? 1.12 : 1);
    S.clays.push({ x: 0, y: 0.5, z: T.TRAP, vx: Math.sin(h) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.cos(h) * Math.cos(e) * v, on: 1, br: 0, sp: (rnd(S) - 0.5) * 0.4 });
  }
  S.ev.push({ t: 'launch', n });
}
function moveClay(c) {
  const h = 1 / 60, k = 1 - T.DRAG * h;
  c.vx *= k; c.vz *= k; c.vy = c.vy * k - T.G * h * 0.62;   // le plateau plane un peu : la gravité ne l'emporte qu'à moitié
  c.x += c.vx * h; c.y += c.vy * h; c.z += c.vz * h;
  if (c.y <= 0) { c.y = 0; c.on = 0; }
}

// ——— l'ordinateur : il réagit, suit le plateau en visant devant, tire quand le viseur est dessus (avec son erreur) ———
const LV = [{ rt: 20, err: 0.07, wait: 26, gain: 4 }, { rt: 15, err: 0.055, wait: 20, gain: 5 }, { rt: 11, err: 0.045, wait: 15, gain: 6 }, { rt: 8, err: 0.04, wait: 11, gain: 7 }];
export function lead(S, c) {   // où viser pour toucher ce plateau maintenant : sa position quand les plombs arriveront
  const q = { ...c }; let tf = 0;
  for (let n = 0; n < 40; n++) { const d = Math.hypot(q.x, q.y - T.EYE, q.z); if (tf * T.SHOT >= d || !q.on) break; moveClay(q); tf += 1 / 60; }
  return angOf(q.x, q.y, q.z);
}
function bot(S, i) {
  const L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)], I = { ...NOIN }, B = S.P[i];
  if (S.phase === 'ready' && S.t <= 0) { I.a = !B.pa ? 1 : 0; return I; }
  if (S.phase !== 'fly') return I;
  const age = S.f - S.fly0, c = S.clays.find(c => c.on && !c.br);
  if (!c || age < L.rt) return I;
  if (B.tgt !== c) { B.tgt = c; B.ly = B.lp = null; B.ex = (rnd(S) * 2 - 1) * L.err; B.ey = (rnd(S) * 2 - 1) * L.err; }
  const [ly, lp] = lead(S, c), dy = ly + B.ex - S.ay, dp = lp + B.ey - S.ap, m = T.RATE / 60;
  // la main suit le mouvement du plateau et rattrape une part de l'écart à chaque image (l'inverse de la courbe du stick)
  const vy = B.ly != null ? ly - B.ly : 0, vp = B.lp != null ? lp - B.lp : 0; B.ly = ly; B.lp = lp;
  const inv = v => { const n = clamp(v / m, -1, 1); return Math.sign(n) * Math.pow(Math.abs(n), 1 / 1.5); };
  I.mx = inv(vy + dy * L.gain / 20); I.mz = -inv(vp + dp * L.gain / 20);
  if (age > L.rt + L.wait && Math.hypot(dy, dp) < 0.012 && !B.pa && S.shells > 0) I.a = 1;
  return I;
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.cur, I = S.cfg.bot[i] ? bot(S, i) : (ins[i] || NOIN), P = S.P[i], press = I.a && !P.pa;
  if (S.t > 0) S.t--;
  // le viseur : un peu de finesse au centre du stick, rapide à fond
  if (S.phase === 'ready' || S.phase === 'pull' || S.phase === 'fly') {
    const m = T.RATE / 60, sh = v => Math.sign(v) * Math.pow(Math.abs(v), 1.5);
    S.ay = clamp(S.ay + sh(I.mx) * m, -1.2, 1.2); S.ap = clamp(S.ap - sh(I.mz) * m, -0.25, 0.9);
  }
  if (S.phase === 'ready') { if (press && S.t <= 0) { S.phase = 'pull'; S.t = T.PULL[0] + ((rnd(S) * (T.PULL[1] - T.PULL[0])) | 0); S.ev.push({ t: 'pull', i }); } }
  else if (S.phase === 'pull') { if (S.t <= 0) { launch(S); S.phase = 'fly'; S.fly0 = S.f; S.pel = []; } }
  else if (S.phase === 'fly') {
    if (press && S.shells > 0) { S.shells--; P.shots++; S.pel.push({ d: dirOf(S.ay, S.ap), r: 0, n: 2 - S.shells }); S.ev.push({ t: 'fire', i, n: 2 - S.shells }); }
    for (const c of S.clays) if (c.on && !c.br) moveClay(c);
    for (const p of S.pel) {
      if (p.r < 0) continue; p.r += T.SHOT / 60;
      for (const c of S.clays) {
        if (!c.on || c.br) continue;
        const dx = c.x, dy = c.y - T.EYE, dz = c.z, d = Math.hypot(dx, dy, dz);
        if (p.r < d) continue;
        const cos = (dx * p.d[0] + dy * p.d[1] + dz * p.d[2]) / d, err = Math.max(0, Math.acos(clamp(cos, -1, 1)) - T.CR / d);   // la gerbe touche le bord du plateau
        const pr = d > T.RANGE ? 0 : err < T.PAT * 0.55 ? 1 : err < T.PAT ? 1 - (err - T.PAT * 0.55) / (T.PAT * 0.45) : 0;
        if (pr > 0 && rnd(S) < pr) { c.br = 1; const pts = S.clays.length > 1 ? 2 : p.n === 1 ? 2 : 1; P.cur = (P.cur || 0) + pts; P.hits++; S.ev.push({ t: 'break', i, x: c.x, y: c.y, z: c.z, pts, n: p.n }); }
      }
      if (p.r > T.RANGE + 5) p.r = -1;
    }
    const live = S.clays.some(c => c.on && !c.br), pelOut = S.pel.some(p => p.r >= 0);
    if ((!live || S.shells === 0) && !pelOut) endTurn(S);
  } else if (S.phase === 'result' && S.t <= 0) next(S);
  for (const j of [0, 1]) S.P[j].pa = (j === i ? I : (S.cfg.bot[j] ? NOIN : ins[j] || NOIN)).a;
  return S;
}
function endTurn(S) {
  const P = S.P[S.cur], pts = P.cur || 0; P.cur = 0; P.sc.push(pts); P.tot += pts;
  S.ev.push({ t: 'turn', i: S.cur, pts, all: S.clays.every(c => c.br), n: S.clays.length });
  S.phase = 'result'; S.t = T.RES;
}
function next(S) {
  if (S.cur === 0) { S.cur = 1; }
  else {
    S.cur = 0; S.k++;
    const [a, b] = S.P;
    if (S.k >= S.cfg.n) {
      if (a.tot === b.tot && S.k >= S.cfg.n + 8) { const f1 = p => p.sc.filter(x => x >= 2).length; if (f1(a) !== f1(b)) { S.phase = 'over'; S.winner = f1(a) > f1(b) ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; } }   // barrage sans fin : le plus de plateaux au premier coup
      if (a.tot !== b.tot) { S.phase = 'over'; S.winner = a.tot > b.tot ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; }
      if (!S.sd) S.ev.push({ t: 'barrage' });
      S.sd = 1;
    }
  }
  S.phase = 'ready'; S.t = 40; S.ay = 0; S.ap = T.AIM0; S.clays = []; S.shells = 2; S.pel = [];
  S.ev.push({ t: 'next', i: S.cur, k: S.k });
}
