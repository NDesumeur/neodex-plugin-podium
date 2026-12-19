// Les tirs au but : la simulation, sans dessin. Le but en z = 0 (x de -3,66 à 3,66 m, barre à 2,44 m), le point de penalty à 11 m (z = 11).
// Chacun tire à son tour, l'autre garde le but. Le tireur vise avec le stick, maintient le bouton pour prendre son élan et relâche pour
// régler la force (dans le vert : fort et précis ; trop fort : la balle monte et s'écarte). Le gardien choisit où plonger (stick) et plonge
// (bouton) : avant la frappe il devine et arrive partout, après il réagit mais n'a plus le temps d'aller loin. Les coins sont imprenables,
// mais viser près des poteaux, c'est risquer le poteau ou le tir à côté.
import { NOIN, clamp, rnd } from '../core.js';

export const G = { W: 3.66, H: 2.44, SPOT: 11, BR: 0.11, RUN: 50, DIVE: 13, AIM: 60 * 9 };
export const PWOK = [0.62, 0.84];   // la zone verte de la force
const GR = 9.81;

export function newMatch(cfg) {
  return { sport: 'penalty', f: 0, rng: cfg.seed | 0, cfg: { shots: [3, 5, 7].includes(cfg.len) ? cfg.len : 5, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ shots: [], tell: 0, ax: 0, ay: 1.1, h: 0, pw: 0, rel: 0, pa: 0, bt: 0, bx: 0, by: 0, bp: 0 })),
    kick: 0, phase: 'aim', t: 70, w: 0, r: 0, kf: -1, cross: 0,
    K: { dx: 0, dy: 0, f: -1, pa: 0, bt: 0, bx: 0, by: 0 },   // le gardien : où il plonge, et l'image où il est parti (-1 : pas encore)
    ball: { x: 0, y: G.BR, z: G.SPOT, vx: 0, vy: 0, vz: 0, live: 0, sp: 0, net: 0 }, res: '', rx: 0, ry: 0, winner: -1, ev: [] };
}
export const goals = S => S.P.map(p => p.shots.reduce((a, b) => a + b, 0));

// où le corps du gardien couvre le but : un segment (des pieds aux mains) épais de r, selon son plongeon et son avancée e (0 à 1)
export function keeper(K, e) {
  const side = Math.abs(K.dx) > 0.25, hx = side ? K.dx * 3.35 : 0, hy = side ? clamp(1.05 + K.dy * 1.15, 0.25, 2.35) : K.dy > 0.3 ? 2.55 : K.dy < -0.3 ? 0.35 : 1.9;
  const A = [hx * 0.12 * e, 0.15 + (side ? 0.15 * e : K.dy > 0.3 ? 0.5 * e : 0)], B = [hx * e, 1.95 + (hy - 1.95) * e];
  return { A, B, r: 0.44 - 0.12 * e };
}
const segDist = (p, A, B) => { const ux = B[0] - A[0], uy = B[1] - A[1], l = ux * ux + uy * uy, k = l ? clamp(((p[0] - A[0]) * ux + (p[1] - A[1]) * uy) / l, 0, 1) : 0; return Math.hypot(p[0] - A[0] - ux * k, p[1] - A[1] - uy * k); };
export const ext = (S, f) => S.K.f < 0 || f < S.K.f ? 0 : clamp((f - S.K.f) / G.DIVE, 0, 1);

// la force au moment de la frappe : la vitesse, l'écart (au mètre, au but) et combien la balle monte en trop
const speed = pw => 11 + 15 * clamp(pw, 0, 1.1);   // un peu moins vite qu'en vrai : un gardien humain a le temps de lire le tir
const spread = pw => 0.2 + 2 * Math.max(0, pw - PWOK[1]) + 0.25 * Math.max(0, PWOK[0] - pw);

// ——— l'ordinateur ———
// m : la marge gardée avec le poteau ; p : l'écart sur la force ; rd : le temps de réaction du gardien (images) ; ok : il lit bien le tir ;
// early : il devine avant la frappe ; wait : il voit le gardien partir trop tôt ; tell : sa course montre le côté où il va tirer
const LV = [{ m: 1.0, p: 0.22, rd: 18, ok: 0.45, early: 0.25, wait: 0, tell: 0.8 }, { m: 0.9, p: 0.14, rd: 15, ok: 0.52, early: 0.3, wait: 0.15, tell: 0.68 },
  { m: 0.75, p: 0.08, rd: 13, ok: 0.6, early: 0.36, wait: 0.4, tell: 0.58 }, { m: 0.6, p: 0.04, rd: 11, ok: 0.68, early: 0.42, wait: 0.6, tell: 0.52 }];
const lv = (S, i) => LV[clamp(S.cfg.lvl[i] | 0, 0, 3)];
function botKicker(S, i) {
  const P = S.P[i], L = lv(S, i), I = { ...NOIN };
  if (S.phase === 'aim') {
    if (!P.bt) { const s = rnd(S) < 0.5 ? -1 : 1, mid = rnd(S) < 0.1;
      P.bx = mid ? (rnd(S) - 0.5) * 0.8 : s * (G.W - L.m - rnd(S) * 0.5); P.by = 0.3 + rnd(S) * 1.7; P.bp = clamp(0.74 + (rnd(S) - 0.5) * 2 * L.p, 0.3, 1.1); P.tell = rnd(S) < L.tell ? Math.sign(P.bx) : -Math.sign(P.bx); P.bt = 50 + ((rnd(S) * 70) | 0); }
    const dx = P.bx - P.ax, dy = P.by - P.ay;
    if (Math.abs(dx) > 0.06) I.mx = clamp(dx * 3, -1, 1); if (Math.abs(dy) > 0.06) I.mz = clamp(-dy * 3, -1, 1);
    if (S.t <= 0 && --P.bt <= 1) I.a = 1;
  } else if (S.phase === 'run') I.a = P.h / 48 < P.bp ? 1 : 0;
  return I;
}
function botKeeper(S, i) {
  const K = S.K, L = lv(S, i), I = { ...NOIN };
  if (S.phase === 'run' && !K.bt) {   // la décision : parfois deviner avant la frappe, sinon réagir après
    K.bt = 1; K.early = rnd(S) < L.early; K.react = L.rd + ((rnd(S) * 4) | 0); K.right = rnd(S) < L.ok;
    if (K.early) { const s = rnd(S); K.bx = s < 0.4 ? -0.8 : s < 0.8 ? 0.8 : 0; K.by = (rnd(S) - 0.5) * 1.6; K.at = G.RUN - 4 - ((rnd(S) * 8) | 0); }
  }
  if (S.phase === 'run' && K.early && S.r >= K.at) { I.mx = K.bx; I.mz = -K.by; I.a = 1; }
  if (S.phase === 'flight' && !K.early && S.f - S.kf >= K.react) {
    const b = S.ball, T = b.vz < -0.1 ? b.z / -b.vz : 0, x = b.x + b.vx * T, y = b.y + b.vy * T - GR * T * T / 2;   // où la balle va passer
    if (K.right) { I.mx = clamp(x / 3.25, -1, 1); I.mz = -clamp((y - 1.05) / 1.15, -1, 1); }
    else { const g = rnd(S); I.mx = g < 0.5 ? -0.8 : 0.8; I.mz = 0; }
    I.a = 1;
  }
  return I;
}

function kick(S) {
  const i = S.kick, P = S.P[i], pw = P.rel ? P.pw : P.h / 48;
  let tx = P.ax, ty = P.ay;
  // à partir de Pro, l'ordinateur voit le gardien partir trop tôt et tire de l'autre côté
  if (S.cfg.bot[i] && S.K.f >= 0 && Math.abs(S.K.dx) > 0.25 && rnd(S) < lv(S, i).wait) { tx = -Math.sign(S.K.dx) * (G.W - 1.1); ty = 0.4 + rnd(S) * 0.8; }
  const sd = spread(pw); tx += (rnd(S) + rnd(S) - 1) * sd * 2.4; ty += (rnd(S) + rnd(S) - 1) * sd + Math.max(0, pw - PWOK[1]) * 10;
  const v = speed(pw), dz = G.SPOT, T = Math.hypot(dz, tx) / v;
  Object.assign(S.ball, { x: 0, y: G.BR, z: G.SPOT, vx: tx / T, vz: -dz / T, vy: (ty - G.BR + GR * T * T / 2) / T, live: 1, sp: (rnd(S) - 0.5) * 30, net: 0 });
  const q = pw >= PWOK[0] && pw <= PWOK[1] ? 1 : 0;
  S.phase = 'flight'; S.kf = S.f; S.cross = 0; P.pw = pw;
  S.ev.push({ t: 'kick', i, v, pw, q });
}

// la balle : la pesanteur, le sol, les montants, le filet
function ballStep(S, h) {
  const b = S.ball; if (!b.live) return;
  const z0 = b.z;
  b.vy -= GR * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
  if (b.y < G.BR) { b.y = G.BR; if (b.vy < 0) b.vy = -b.vy * 0.45; b.vx *= 0.97; b.vz *= 0.97; }
  if (b.net) {   // dans les filets : la toile freine tout
    if (b.z < -1.9) { b.z = -1.9; b.vz = Math.abs(b.vz) * 0.08; b.vx *= 0.3; b.vy *= 0.3; }
    if (Math.abs(b.x) > G.W - G.BR) { b.x = Math.sign(b.x) * (G.W - G.BR); b.vx *= -0.2; } if (b.y > G.H - G.BR) { b.y = G.H - G.BR; b.vy = -Math.abs(b.vy) * 0.2; }
  }
  if (z0 > 0 && b.z <= 0 && !S.cross) cross(S, z0);
}
// la balle passe la ligne : arrêt, poteau, but ou à côté
function cross(S, z0) {
  const b = S.ball, k = z0 / (z0 - b.z), x = b.x - b.vx / 60 * (1 - k), y = b.y, e = ext(S, S.f), C = keeper(S.K, e);
  S.cross = 1; S.rx = x; S.ry = y; let kind;
  const ax = Math.abs(x), post = Math.abs(ax - G.W) < G.BR + 0.06 && y < G.H + G.BR, bar = Math.abs(y - G.H) < G.BR + 0.06 && ax < G.W + G.BR;
  if (segDist([x, y], C.A, C.B) < C.r + G.BR && (ax < G.W + 0.2 && y < G.H + 0.3)) {   // le gardien la touche : arrêtée, repoussée sur le côté
    kind = 'arret'; b.z = 0.3; b.vz = 4 + Math.abs(b.vz) * 0.15; b.vx = Math.sign(x || 1) * (4 + rnd(S) * 4); b.vy = 2 + rnd(S) * 3;
  } else if (post || bar) { kind = 'poteau'; b.z = 0.12; b.vz = Math.abs(b.vz) * 0.45; if (post) b.vx = -b.vx * 0.5; else b.vy = -Math.abs(b.vy) * 0.6 - 1; }
  else if (ax < G.W - G.BR && y < G.H - G.BR) { kind = 'but'; b.net = 1; }
  else kind = 'rate';
  const i = S.kick; S.res = kind; S.P[i].shots.push(kind === 'but' ? 1 : 0);
  S.ev.push({ t: 'res', i, kind, x, y, e }); S.phase = 'result'; S.t = kind === 'but' ? 170 : 150;
}

function next(S) {
  const [g0, g1] = goals(S), [n0, n1] = S.P.map(p => p.shots.length), N = S.cfg.shots;
  let over = false;
  if (n0 <= N && n1 <= N && (g0 + (N - n0) < g1 || g1 + (N - n1) < g0)) over = true;   // l'autre ne peut plus revenir
  else if (n0 >= N && n0 === n1 && g0 !== g1) over = true;   // après la série (ou à la mort subite), à égalité de tirs
  if (over) { S.phase = 'over'; S.winner = g0 > g1 ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; }
  S.kick = 1 - S.kick; const P = S.P[S.kick];
  Object.assign(P, { ax: 0, ay: 1.1, h: 0, pw: 0, rel: 0, bt: 0, tell: 0 }); Object.assign(S.K, { dx: 0, dy: 0, f: -1, bt: 0, early: 0 });
  Object.assign(S.ball, { x: 0, y: G.BR, z: G.SPOT, vx: 0, vy: 0, vz: 0, live: 0, net: 0 });
  S.phase = 'aim'; S.t = 90; S.w = 0; S.r = 0; S.res = ''; S.ev.push({ t: 'next', i: S.kick, sudden: n0 >= N && n1 >= N ? 1 : 0 });
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.kick, k = 1 - i, P = S.P[i], K = S.K;
  const I = S.cfg.bot[i] ? botKicker(S, i) : (ins[i] || NOIN), J = S.cfg.bot[k] ? botKeeper(S, k) : (ins[k] || NOIN);
  if (S.t > 0) S.t--;
  // le gardien : il choisit sa direction tant qu'il n'est pas parti, et plonge une fois la course du tireur commencée
  if (K.f < 0) { K.dx = clamp(J.mx, -1, 1); K.dy = clamp(-J.mz, -1, 1);
    if (J.a && !K.pa && (S.phase === 'run' || S.phase === 'flight')) { K.f = S.f; S.ev.push({ t: 'dive', i: k, dx: K.dx, dy: K.dy, early: S.phase === 'run' ? 1 : 0 }); } }
  K.pa = J.a;
  if (S.phase === 'aim') {
    P.ax = clamp(P.ax + clamp(I.mx, -1, 1) * 0.045, -4.2, 4.2); P.ay = clamp(P.ay - clamp(I.mz, -1, 1) * 0.03, 0.1, 3);
    if (S.t <= 0) { S.w++; if ((I.a && !P.pa) || S.w > G.AIM) { S.phase = 'run'; S.r = 0; P.h = 0; P.rel = 0; S.ev.push({ t: 'run', i }); } }
  } else if (S.phase === 'run') {
    S.r++;
    if (!P.rel) { if (I.a || S.w > G.AIM) P.h = Math.min(72, P.h + 1); else if (P.h > 0) { P.rel = 1; P.pw = P.h / 48; } }
    if (S.r >= G.RUN) kick(S);
  } else if (S.phase === 'flight' || S.phase === 'result') {
    for (let s = 0; s < 4; s++) ballStep(S, 1 / 240);
    if (S.phase === 'flight' && S.f - S.kf > 120) { S.cross = 1; S.res = 'rate'; P.shots.push(0); S.ev.push({ t: 'res', i, kind: 'rate', x: 0, y: 0, e: 0 }); S.phase = 'result'; S.t = 120; }
    else if (S.phase === 'result' && S.t <= 0) next(S);
  }
  P.pa = I.a;
  return S;
}
