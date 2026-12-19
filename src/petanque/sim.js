// La pétanque en tête-à-tête : la simulation, sans dessin. Trois boules chacun, un cochonnet lancé entre 6 et 9,5 m sur un
// terrain de 4 × 15 m (x en large, z en long, le cercle en z = 0). Le joueur qui n'a pas le point rejoue jusqu'à le reprendre ou
// n'avoir plus de boule. Fin de mène : celui qui a la boule la plus près marque une boule par boule plus près que la meilleure de
// l'autre. Le terrain a des bosses (une donne différente à chaque mène) : une boule qui roule longtemps en suit les pentes.
// Jouer : le stick place la donnée (le point où la boule doit finir, ou la boule à tirer), B change le coup (roulette, demi-portée,
// plombée, tir), maintenir A balance le bras ; relâcher quand le bras passe en bas, c'est la précision.
import { NOIN, clamp, rnd } from '../core.js';

// R : rayon d'une boule ; RJ : le cochonnet ; MU : freinage au sol ; G : pesanteur ; SW : le balancier (images pour un aller-retour)
export const P = { W: 4, L: 15, R: 0.0375, RJ: 0.015, MU: 1.5, G: 9.81, E: 0.55, MB: 0.7, MJ: 0.018, SW: 70, AIMV: 2.4, SUB: 6, RES: 150, BUMP: 0.03 };
// les coups : f = la part du chemin faite en l'air, h = la hauteur du haut de la courbe, e = la dispersion selon le lâcher
export const SHOTS = [{ id: 'roulette', f: 0.18, h: 1.05, e: 0.6 }, { id: 'demi', f: 0.55, h: 2.2, e: 1 }, { id: 'plombee', f: 0.9, h: 4, e: 1.5 }, { id: 'tir', f: 1, h: 1.7, e: 1.05 }];
export const HAND = [0, 0.95, 0.35];   // d'où part la boule (devant le joueur, dans le cercle)

export function newMatch(cfg) {
  const N = [5, 9, 13].includes(cfg.len) ? cfg.len : 9;
  const S = { sport: 'petanque', f: 0, rng: cfg.seed | 0, cfg: { n: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ pts: 0, left: 3, best: 9, carreau: 0 })), mene: 0, cur: 0, jackBy: 0, winner: -1, ev: [], last: null };
  S.jackBy = rnd(S) < 0.5 ? 0 : 1; startMene(S); return S;
}
export const need = S => S.cfg.n;
function startMene(S) {
  S.P.forEach(p => { p.left = 3; });
  const bumps = []; for (let k = 0; k < 7; k++) bumps.push({ x: (rnd(S) - 0.5) * 3.4, z: 2 + rnd(S) * 10, r: 0.5 + rnd(S) * 0.9, h: (rnd(S) - 0.4) * P.BUMP });
  const d = 6 + rnd(S) * 3.5, x = (rnd(S) - 0.5) * 1.6;
  Object.assign(S, { bumps, balls: [{ o: -1, x, z: d, y: 0, vx: 0, vz: 0, vy: 0, air: 0, dead: 0 }], cur: S.jackBy, phase: 'jack', t: 0, shot: 1, tx: x, tz: d, hold: 0, sw: 0, bp: null });
  S.ev.push({ t: 'jack', x, z: d, i: S.jackBy });
}
export const jack = S => S.balls[0];
// la hauteur du terrain et sa pente (les bosses : des dômes doux)
export function ground(S, x, z) { let h = 0, gx = 0, gz = 0;
  for (const b of S.bumps) { const dx = x - b.x, dz = z - b.z, q = (dx * dx + dz * dz) / (b.r * b.r); if (q >= 1) continue; const k = (1 - q) * (1 - q); h += b.h * k; const dk = -4 * (1 - q) / (b.r * b.r) * b.h; gx += dk * dx; gz += dk * dz; }
  return [h, gx, gz]; }
const dist = (a, J) => Math.hypot(a.x - J.x, a.z - J.z);
// qui tient le point : l'indice du joueur dont la boule est la plus près, ou -1
export function holder(S) { const J = jack(S); let best = 9, who = -1; for (const b of S.balls) if (b.o >= 0 && !b.dead) { const d = dist(b, J); if (d < best) { best = d; who = b.o; } } return who; }

// ——— la physique : la boule en l'air (une courbe), puis elle roule en freinant et suit les pentes ; chocs entre boules ———
function physics(S, ev) {
  let moving = false; const h = 1 / 60 / P.SUB;
  for (let s = 0; s < P.SUB; s++) {
    for (const b of S.balls) { if (b.dead) continue;
      if (b.air) { moving = true; b.vy -= P.G * h; b.x += b.vx * h; b.z += b.vz * h; b.y += b.vy * h;
        if (b.y <= 0) { b.y = 0; b.air = 0; const v = Math.hypot(b.vx, b.vz), k = v > 1e-6 ? b.land / v : 0; b.vx *= k; b.vz *= k; ev.push({ t: 'land', x: b.x, z: b.z, k: Math.min(1, -b.vy / 7) });
          // la boule tombe sur une autre : le carreau (elle prend sa place, l'autre part)
          for (const c of S.balls) if (c !== b && !c.dead && !c.air && Math.hypot(c.x - b.x, c.z - b.z) < P.R + (c.o < 0 ? P.RJ : P.R) + 0.03) {
            const nx = (c.x - b.x) || 1e-3, nz = (c.z - b.z) || 1e-3, d = Math.hypot(nx, nz), sp = c.o < 0 ? 1.8 : Math.max(2.4, b.fly * 0.75);
            c.vx = nx / d * sp * 0.4 + b.dx * sp; c.vz = nz / d * sp * 0.4 + b.dz * sp; b.vx *= 0.08; b.vz *= 0.08; ev.push({ t: 'hit', o: c.o, k: 1, onto: 1 }); b.hit = 1; break; } }
        continue; }
      const v = Math.hypot(b.vx, b.vz); if (v < 0.01) { b.vx = b.vz = 0; continue; }
      moving = true; const [, gx, gz] = ground(S, b.x, b.z), slope = b.o < 0 ? 0.5 : 0.7;
      b.vx -= gx * P.G * slope * h; b.vz -= gz * P.G * slope * h;
      const v2 = Math.hypot(b.vx, b.vz), k = Math.max(0, v2 - P.MU * (b.o < 0 ? 1.4 : 1) * h) / (v2 || 1); b.vx *= k; b.vz *= k;
      b.x += b.vx * h; b.z += b.vz * h;
      if (Math.abs(b.x) > P.W / 2 || b.z > P.L || b.z < -0.5) { b.dead = 1; b.vx = b.vz = 0; ev.push({ t: 'out', o: b.o }); }
    }
    const bs = S.balls;
    for (let i = 0; i < bs.length; i++) { const a = bs[i]; if (a.dead || a.air) continue;
      for (let j = i + 1; j < bs.length; j++) { const c = bs[j]; if (c.dead || c.air) continue;
        const ra = a.o < 0 ? P.RJ : P.R, rc = c.o < 0 ? P.RJ : P.R, dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz); if (d >= ra + rc || d < 1e-9) continue;
        const nx = dx / d, nz = dz / d, rv = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz, ma = a.o < 0 ? P.MJ : P.MB, mc = c.o < 0 ? P.MJ : P.MB, push = (ra + rc - d);
        a.x -= nx * push * mc / (ma + mc); a.z -= nz * push * mc / (ma + mc); c.x += nx * push * ma / (ma + mc); c.z += nz * push * ma / (ma + mc);
        if (rv <= 0) continue; const J = (1 + P.E) * rv / (1 / ma + 1 / mc);
        a.vx -= J / ma * nx; a.vz -= J / ma * nz; c.vx += J / mc * nx; c.vz += J / mc * nz;
        for (const o of [a, c]) if (o.o < 0) { const v = Math.hypot(o.vx, o.vz); if (v > 2.2) { o.vx *= 2.2 / v; o.vz *= 2.2 / v; } } if (rv > 0.15) ev.push({ t: 'hit', o: c.o, k: Math.min(1, rv / 4) });   // le bois freine dans les graviers : le cochonnet ne s'envole pas
      } }
  }
  return moving;
}

// ——— lancer : la donnée (tx, tz), le coup, et l'erreur du lâcher (q = 0 parfait, 1 très raté) ———
function launch(S, q, late) {
  const sh = SHOTS[S.shot], J = { x: HAND[0], z: HAND[2] }, D = Math.hypot(S.tx - J.x, S.tz - J.z), dx = (S.tx - J.x) / D, dz = (S.tz - J.z) / D;
  // l'erreur : en longueur et sur le côté, plus forte pour un coup haut et loin
  const e = (0.02 + q * 0.5) * sh.e * (0.5 + D / 10), el = (rnd(S) - 0.5) * 2 * e * 0.5 + late * q * e * 0.8, es = (rnd(S) - 0.5) * 2 * e * 0.6;
  const tx = S.tx + dx * el - dz * es, tz = S.tz + dz * el + dx * es, Dt = Math.hypot(tx - J.x, tz - J.z), ux = (tx - J.x) / Dt, uz = (tz - J.z) / Dt;
  const dLand = Dt * sh.f, roll = Dt - dLand, y0 = HAND[1], vy = Math.sqrt(2 * P.G * Math.max(0.05, sh.h - y0)), T = (vy + Math.sqrt(vy * vy + 2 * P.G * y0)) / P.G, vh = dLand / T;
  const land = sh.id === 'tir' ? 2.6 : Math.sqrt(2 * P.MU * roll);   // la vitesse au sol juste après la chute
  const b = { o: S.cur, x: J.x, z: J.z, y: y0, vx: ux * vh, vz: uz * vh, vy, air: 1, dead: 0, land, fly: vh, dx: ux, dz: uz };
  S.balls.push(b); S.P[S.cur].left--; S.phase = 'roll'; S.t = 0; S.last = { i: S.cur, shot: sh.id, q, n: S.balls.length - 1, hold: holder(S) };
  S.ev.push({ t: 'throw', i: S.cur, shot: sh.id, q, T });
}

// ——— l'ordinateur : il pointe au cochonnet ; s'il est battu de près par une bonne boule, il la tire (selon son niveau) ———
const LV = [{ q: [0.28, 0.6], tir: 0.1, read: 0.5 }, { q: [0.18, 0.45], tir: 0.4, read: 0.75 }, { q: [0.12, 0.34], tir: 0.6, read: 0.9 }, { q: [0.06, 0.24], tir: 0.8, read: 1 }];
function plan(S) {
  const L = LV[clamp(S.cfg.lvl[S.cur] | 0, 0, 3)], J = jack(S), i = S.cur;
  const theirs = S.balls.filter(b => b.o === 1 - i && !b.dead).sort((a, b) => dist(a, J) - dist(b, J))[0];
  const mineBest = Math.min(9, ...S.balls.filter(b => b.o === i && !b.dead).map(b => dist(b, J)));
  if (theirs && dist(theirs, J) < 0.25 && mineBest > dist(theirs, J) && rnd(S) < L.tir) return { shot: 3, tx: theirs.x, tz: theirs.z, q: L.q[0] + rnd(S) * (L.q[1] - L.q[0]) };
  // pointer : la demi-portée en général, la plombée si une boule barre le chemin
  const blocked = S.balls.some(b => b.o >= 0 && !b.dead && b.z < J.z - 0.1 && Math.abs(b.x - J.x) < 0.25);
  // il connaît la pente selon son niveau : il vise un peu à côté pour compenser
  let tx = J.x, tz = J.z - 0.04; const shot = blocked ? 2 : 1;
  if (L.read > 0) { const [, gx, gz] = ground(S, J.x, J.z - 0.5); tx += gx * 3 * L.read; tz += gz * 3 * L.read; }
  return { shot, tx, tz, q: L.q[0] + rnd(S) * (L.q[1] - L.q[0]) };
}
function bot(S) {
  const I = { ...NOIN };
  if (S.phase !== 'aim') return I;
  if (!S.bp) { S.bp = plan(S); S.bp.tx = clamp(S.bp.tx, -P.W / 2 + 0.1, P.W / 2 - 0.1); S.bp.tz = clamp(S.bp.tz, 1.5, P.L - 0.5); }
  const p = S.bp;
  if (S.shot !== p.shot) { if (!S.pb) I.b = 1; return I; }
  const dx = p.tx - S.tx, dz = p.tz - S.tz;
  if (Math.hypot(dx, dz) > 0.02) { I.mx = clamp(dx / (P.AIMV / 60), -1, 1); I.mz = clamp(-dz / (P.AIMV / 60), -1, 1); return I; }
  if (S.t < 40) return I;
  // le balancier : il lâche quand l'écart voulu est atteint
  if (S.hold < P.SW * 0.3 || swingPh(S) < 0.5 - p.q / 4) I.a = 1;   // il lâche un peu avant ou au bon moment, selon son niveau
  return I;
}
// le balancier : ph va de 0 à 1 par aller-retour ; le bras part en arrière (ph 0,25 : tout en haut derrière), repasse en bas en
// allant vers l'avant (ph 0,5 : le bon moment), monte devant (0,75) et revient. Lâcher avant le bas : la boule part haut et court ;
// après : bas et long. Lâcher pendant que le bras recule : raté complet.
export const swingPh = S => (S.hold / P.SW) % 1;
export const swing = S => Math.sin(2 * Math.PI * swingPh(S));   // 1 : bras tout en arrière, -1 : tout devant
export const swingErr = S => Math.min(1, Math.abs(swingPh(S) - 0.5) * 4);   // 0 au bon moment

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.cur, I = S.cfg.bot[i] ? bot(S) : (ins[i] || NOIN); if (S.phase !== 'res') S.t++;
  if (S.phase === 'jack') { if (S.t > 70) { S.phase = 'aim'; S.t = 0; aimAtJack(S); } }
  else if (S.phase === 'aim') {
    S.tx = clamp(S.tx + (I.mx || 0) * P.AIMV / 60, -P.W / 2 + 0.1, P.W / 2 - 0.1); S.tz = clamp(S.tz - (I.mz || 0) * P.AIMV / 60, 1.5, P.L - 0.5);
    if (I.b && !S.pb) { S.shot = (S.shot + 1) % SHOTS.length; S.ev.push({ t: 'shot', v: SHOTS[S.shot].id }); }
    if (I.a) S.hold++;
    else if (S.hold > P.SW * 0.25) { const q = swingErr(S), late = swingPh(S) > 0.5 ? 1 : -1; S.hold = 0; launch(S, q, late); }
    else S.hold = 0;
  } else if (S.phase === 'roll') {
    const ev = [], m = physics(S, ev); S.ev.push(...ev);
    if (!m && S.t > 20) after(S);
  } else if (S.phase === 'res') { if (--S.t <= 0) nextMene(S); }
  S.pb = I.b;
  return S;
}
function aimAtJack(S) { const J = jack(S); S.tx = J.x; S.tz = J.z; S.bp = null; S.hold = 0; }
// tout est arrêté : qui joue maintenant ?
function after(S) {
  const J = jack(S), L = S.last;
  if (J.dead) { S.ev.push({ t: 'void' }); S.phase = 'res'; S.t = 90; S.void = 1; return; }   // le cochonnet est sorti : mène nulle
  const h = holder(S); if (L) { const b = S.balls[L.n]; if (L.shot === 'tir' && b.hit && !b.dead && dist(b, J) < 0.5 && L.hold !== L.i && h === L.i) { S.P[L.i].carreau++; S.ev.push({ t: 'carreau', i: L.i }); } }
  S.ev.push({ t: 'hold', i: h, d: h >= 0 ? Math.min(...S.balls.filter(b => b.o === h && !b.dead).map(b => dist(b, J))) : 0 });
  const a = S.P[0].left, b = S.P[1].left;
  if (!a && !b) return scoreMene(S);
  // celui qui n'a pas le point rejoue ; s'il n'a plus de boule, l'autre joue les siennes
  let n = h < 0 ? S.cur : 1 - h; if (!S.P[n].left) n = 1 - n;
  S.cur = n; S.phase = 'aim'; S.t = 0; aimAtJack(S);
}
function scoreMene(S) {
  const J = jack(S), d = o => S.balls.filter(b => b.o === o && !b.dead).map(b => dist(b, J)).sort((a, b) => a - b), d0 = d(0), d1 = d(1);
  const b0 = d0[0] ?? 99, b1 = d1[0] ?? 99, w = b0 < b1 ? 0 : 1, other = w ? b0 : b1, n = (w ? d1 : d0).filter(x => x < other).length;
  S.P[w].pts += n; S.mw = w; S.phase = 'res'; S.t = P.RES; S.void = 0; S.ev.push({ t: 'mene', i: w, n });
}
function nextMene(S) {
  if (!S.void && S.P[S.mw].pts >= S.cfg.n) { S.phase = 'over'; S.winner = S.mw; S.ev.push({ t: 'over', w: S.mw }); return; }
  if (!S.void) S.jackBy = S.mw;   // celui qui a marqué lance le cochonnet et joue le premier
  S.mene++; startMene(S);
}
