// Le tir à l'arc : la simulation, sans dessin. La cible (122 cm, 10 anneaux de 6,1 cm) est à 70 m, son centre à 1,3 m du sol, en z = 0 ;
// le pas de tir en z = 70. Chacun tire une flèche à son tour. On maintient le bouton pour bander l'arc (il faut aller au bout), le stick
// déplace le viseur, on relâche pour tirer. Le viseur tremble un peu, de plus en plus si l'on garde l'arc bandé longtemps ; le vent
// (affiché, avec ses rafales) pousse la flèche de côté : il faut viser contre le vent. Après la série, à égalité : une flèche chacun,
// la plus près du centre gagne.
import { NOIN, clamp, rnd } from '../core.js';

export const A = { D: 70, R: 0.61, RING: 0.061, CY: 1.3, DRAW: 42, TIRED: 60 * 4, FLY: 68, AIM: 60 * 20 };
export const DRIFT = 0.055;   // m de dérive à 70 m par m/s de vent de côté

export function newMatch(cfg) {
  const S = { sport: 'archery', f: 0, rng: cfg.seed | 0, cfg: { arrows: [3, 6, 10].includes(cfg.len) ? cfg.len : 6, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ sc: [], hits: [], pa: 0, bt: 0, bx: 0, by: 0, bw: 0 })),
    turn: 0, phase: 'aim', t: 60, w: 0, draw: 0, hold: 0, ax: 0, ay: 0, s1: 0, s2: 0, wind: 0, gust: 0, wg: 0, shot: null, so: 0, winner: -1, ev: [] };
  newShot(S); return S;
}
export const total = S => S.P.map(p => p.sc.reduce((a, b) => a + b, 0));
export const score = r => r > A.R ? 0 : Math.max(1, 10 - Math.floor(r / A.RING));
// le vent du moment (m/s, > 0 vers la droite du tireur) : un fond pour la flèche, des rafales lentes
export const windAt = (S, f) => S.wind + S.gust * Math.sin((f - S.wg) * 0.021) * Math.sin((f - S.wg) * 0.0077 + 1);
// le tremblement du viseur (m sur la cible), qui grandit quand le tireur se fatigue
export function sway(S, f) {
  const k = 0.055 + 0.07 * clamp((S.hold - A.TIRED) / (60 * 3), 0, 1), t = f * 1;
  return [k * (Math.sin(t * 0.047 + S.s1) + 0.6 * Math.sin(t * 0.131 + S.s2 * 2)), k * (Math.sin(t * 0.061 + S.s2) + 0.5 * Math.sin(t * 0.113 + S.s1 * 3))];
}
function newShot(S) {
  S.wind = Math.round(((rnd(S) * 2 - 1) * 5) * 10) / 10; S.gust = 0.4 + rnd(S) * 1.6; S.wg = S.f;
  S.s1 = rnd(S) * 6.28; S.s2 = rnd(S) * 6.28;
  // le viseur part un peu à côté (on le ramène soi-même)
  S.ax = (rnd(S) * 2 - 1) * 0.5; S.ay = (rnd(S) * 2 - 1) * 0.4; S.draw = 0; S.hold = 0; S.w = 0; S.shot = null;
}

// l'ordi : il bande, amène le viseur contre le vent (avec son erreur), et lâche ; plus il est fort, plus il vise juste et vite
const LV = [{ e: 0.16, sp: 0.6, read: 0.45 }, { e: 0.1, sp: 0.75, read: 0.7 }, { e: 0.065, sp: 0.9, read: 0.85 }, { e: 0.04, sp: 1, read: 0.95 }];
function bot(S, i) {
  const P = S.P[i], L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)];
  if (S.phase !== 'aim' || S.t > 0) return NOIN;
  if (!P.bt) { const g = () => rnd(S) + rnd(S) + rnd(S) - 1.5;
    P.bt = 1; P.bw = 50 + ((rnd(S) * 70) | 0);
    P.bx = -windAt(S, S.f + P.bw + 40) * DRIFT * L.read + g() * L.e * 1.2; P.by = g() * L.e * 1.2; }
  const dx = P.bx - S.ax, dy = P.by - S.ay, near = Math.hypot(dx, dy) < 0.02;
  const mx = clamp(dx / 0.03, -1, 1) * L.sp, mz = -clamp(dy / 0.03, -1, 1) * L.sp;
  const hold = S.draw < A.DRAW || !near || S.hold < P.bw;
  return { ...NOIN, mx: Math.round(mx * 10) / 10, mz: Math.round(mz * 10) / 10, a: hold ? 1 : 0 };
}

function release(S, i) {
  const P = S.P[i], sw = sway(S, S.f), w = windAt(S, S.f + 30), full = clamp(S.draw / A.DRAW, 0, 1);
  // le vent qui compte est celui du milieu du vol (une rafale peut tourner) ; une flèche lâchée avant le bout de la bande part moins vite et tombe sous le viseur
  const x = S.ax + sw[0] + w * DRIFT * (2 - full), y = S.ay + sw[1] - (1 - full) * 2.2;
  S.shot = { x, y, w, full, r: Math.hypot(x, y) }; S.phase = 'flight'; S.t = A.FLY + Math.round((1 - full) * 30);
  S.ev.push({ t: 'shoot', i, full });
}
function land(S) {
  const i = S.turn, P = S.P[i], s = S.shot, v = score(s.r);
  if (S.so) P.so = s.r; else { P.sc.push(v); P.hits.push([s.x, s.y]); }
  S.phase = 'result'; S.t = v === 10 ? 150 : 120;
  S.ev.push({ t: 'hit', i, v, x: s.x, y: s.y, r: s.r, so: S.so });
}
function next(S) {
  const [a, b] = total(S), n = S.P.map(p => p.sc.length), N = S.cfg.arrows;
  if (S.so) {   // le barrage : la flèche la plus près du centre
    if (S.P[0].so != null && S.P[1].so != null) { S.phase = 'over'; S.winner = S.P[0].so <= S.P[1].so ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; }
  } else if (n[0] === N && n[1] === N) {
    if (a !== b) { S.phase = 'over'; S.winner = a > b ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; }
    S.so = 1; S.P[0].so = S.P[1].so = null;
  } else if (n[0] <= N && n[1] <= N && (a + 10 * (N - n[0]) < b || b + 10 * (N - n[1]) < a)) { S.phase = 'over'; S.winner = a > b ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; }
  S.turn = 1 - S.turn; S.P[S.turn].bt = 0; S.phase = 'aim'; S.t = 50; newShot(S);
  S.ev.push({ t: 'next', i: S.turn, so: S.so });
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.turn, P = S.P[i], I = S.cfg.bot[i] ? bot(S, i) : (ins[i] || NOIN);
  if (S.t > 0) S.t--;
  if (S.phase === 'aim') {
    if (S.t <= 0) {
      S.w++;
      const k = S.draw >= A.DRAW ? 0.009 : 0.007;   // l'arc bandé, le viseur se règle finement
      S.ax = clamp(S.ax + clamp(I.mx, -1, 1) * k, -1.6, 1.6); S.ay = clamp(S.ay - clamp(I.mz, -1, 1) * k, -1.2, 1.2);
      if (I.a) { if (S.draw === 0) S.ev.push({ t: 'draw', i }); S.draw = Math.min(A.DRAW, S.draw + 1); if (S.draw >= A.DRAW) S.hold++; }
      else if (S.draw > 6) release(S, i);
      else S.draw = 0;
      if (S.w > A.AIM && S.phase === 'aim') { S.draw = Math.max(S.draw, 1); release(S, i); }   // trop long : la flèche part toute seule
    }
  } else if (S.phase === 'flight') { if (S.t <= 0) land(S); }
  else if (S.phase === 'result') { if (S.t <= 0) next(S); }
  P.pa = I.a;
  return S;
}
