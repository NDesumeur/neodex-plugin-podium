// Le billard américain (8-ball) : la simulation, sans dessin. La table fait 2,54 × 1,27 m (x en long, z en large, centre en 0),
// six poches, 16 billes de 57 mm. Le premier qui empoche une bille prend sa famille (pleines 1-7 ou rayées 9-15) ; il faut toutes
// les rentrer puis la noire (8). Faute (blanche empochée, aucune bille touchée, mauvaise famille touchée en premier) : l'autre a la
// blanche en main et la pose où il veut. Rentrer la noire trop tôt, ou avec la blanche : la manche est perdue.
// Jouer : le stick tourne la queue (lentement en tenant LB / Maj), B change l'effet (rétro, aucun, coulé), maintenir A recule la
// queue : plus on tient, plus c'est fort ; relâcher, c'est le coup.
import { NOIN, clamp, rnd } from '../core.js';

// R : rayon des billes ; PR : rayon d'entrée d'une poche ; MU : freinage en roulant (m/s²) ; E : rebond sur la bande ; VMAX : coup le plus fort
export const B = { L: 2.54, W: 1.27, R: 0.0285, PR: 0.062, PRM: 0.056, MU: 0.32, E: 0.78, EB: 0.95, VMAX: 6.2, SUB: 8, AIM: 1.1, FINE: 0.12, POW: 75, SPIN: 0.55, RES: 70 };
export const POCKETS = [[-B.L / 2, -B.W / 2], [0, -B.W / 2 - 0.012], [B.L / 2, -B.W / 2], [-B.L / 2, B.W / 2], [0, B.W / 2 + 0.012], [B.L / 2, B.W / 2]];
export const HEAD = -B.L / 4;   // la ligne de casse : la blanche part de là
export const group = n => n === 0 ? -1 : n === 8 ? 8 : n < 8 ? 0 : 1;   // 0 pleines, 1 rayées

export function newMatch(cfg) {
  const N = [1, 2, 3].includes(cfg.len) ? cfg.len : 2;
  const S = { sport: 'pool', f: 0, rng: cfg.seed | 0, cfg: { n: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ wins: 0, pots: 0, shots: 0, fouls: 0 })), frame: 0, cur: 0, winner: -1, ev: [] };
  S.cur = rnd(S) < 0.5 ? 0 : 1; rack(S); return S;
}
export const need = S => S.cfg.n;
// le triangle : la 8 au milieu, une pleine et une rayée aux coins du fond, le reste mélangé
function rack(S) {
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  for (let i = order.length - 1; i > 0; i--) { const j = (rnd(S) * (i + 1)) | 0; if (order[i] === 8 || order[j] === 8) continue; [order[i], order[j]] = [order[j], order[i]]; }
  const k = order.indexOf(8); [order[4], order[k]] = [order[k], order[4]];
  const d = B.R * 2 + 0.0005, bs = [{ n: 0, x: HEAD, z: 0, vx: 0, vz: 0, in: 0 }]; let q = 0;
  for (let row = 0; row < 5; row++) for (let c = 0; c <= row; c++) bs.push({ n: order[q++], x: B.L / 4 + row * d * 0.866, z: (c - row / 2) * d, vx: 0, vz: 0, in: 0 });
  Object.assign(S, { balls: bs, grp: [-1, -1], open: 1, brk: 1, hand: 0, aim: 0, spin: 0, hold: 0, phase: 'aim', t: 0, shot: null, ph: 0, pb: 0 });
  S.aim = 0;   // vers +x : vers le triangle
}
const cue = S => S.balls[0];
export const onTable = S => S.balls.filter(b => !b.in);

// ——— la physique : roulement freiné, chocs entre billes (masses égales), bandes, poches ———
export function physics(bs, h, ev = null, spin = null) {
  let moving = false;
  for (let s = 0; s < B.SUB; s++) {
    const dt = h / B.SUB;
    for (const b of bs) { if (b.in) continue; const v = Math.hypot(b.vx, b.vz); if (v < 0.004) { b.vx = b.vz = 0; continue; }
      moving = true; const k = Math.max(0, v - B.MU * dt) / v; b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt; }
    for (let i = 0; i < bs.length; i++) { const a = bs[i]; if (a.in) continue;
      for (let j = i + 1; j < bs.length; j++) { const c = bs[j]; if (c.in) continue;
        const dx = c.x - a.x, dz = c.z - a.z, d2 = dx * dx + dz * dz; if (d2 >= 4 * B.R * B.R || d2 < 1e-12) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rv = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz, push = (2 * B.R - d) / 2;
        a.x -= nx * push; a.z -= nz * push; c.x += nx * push; c.z += nz * push;
        if (rv <= 0) continue; const j0 = rv * (1 + B.EB) / 2;
        a.vx -= j0 * nx; a.vz -= j0 * nz; c.vx += j0 * nx; c.vz += j0 * nz;
        ev?.push({ t: 'clack', a: a.n, b: c.n, k: rv });
        // l'effet de la blanche : après son premier choc, elle file (coulé) ou revient (rétro) le long de sa direction d'avant
        if (spin && spin.k && (a.n === 0 || c.n === 0) && !spin.used) { spin.used = 1; const w = a.n === 0 ? a : c; w.vx += spin.dx * spin.k * rv; w.vz += spin.dz * spin.k * rv; }
      } }
    for (const b of bs) { if (b.in) continue;
      for (const [px, pz] of POCKETS) { const pr = px === 0 ? B.PRM : B.PR; if ((b.x - px) ** 2 + (b.z - pz) ** 2 < pr * pr) { b.in = 1; b.vx = b.vz = 0; ev?.push({ t: 'pot', n: b.n, x: px, z: pz }); break; } }
      if (b.in) continue;
      const X = B.L / 2 - B.R, Z = B.W / 2 - B.R;
      if (b.x < -X || b.x > X) { b.x = clamp(b.x, -X, X); b.vx *= -B.E; b.vz *= 0.94; ev?.push({ t: 'rail', k: Math.abs(b.vx) }); }
      if (b.z < -Z || b.z > Z) { b.z = clamp(b.z, -Z, Z); b.vz *= -B.E; b.vx *= 0.94; ev?.push({ t: 'rail', k: Math.abs(b.vz) }); }
    }
  }
  return moving;
}
// la première bille que la blanche touche en partant dans la direction a, et le point de contact (pour le guide et l'ordinateur)
export function firstHit(S, a, from = cue(S)) {
  const dx = Math.cos(a), dz = Math.sin(a); let best = null, bt = 9;
  for (const b of S.balls) { if (b.in || b === from) continue;
    const ox = b.x - from.x, oz = b.z - from.z, t = ox * dx + oz * dz; if (t <= 0) continue;
    const perp2 = ox * ox + oz * oz - t * t, R2 = 4 * B.R * B.R; if (perp2 > R2) continue;
    const tt = t - Math.sqrt(R2 - perp2); if (tt < bt) { bt = tt; best = b; } }
  // sinon, la bande
  let tw = 9; const X = B.L / 2 - B.R, Z = B.W / 2 - B.R;
  if (dx > 1e-6) tw = Math.min(tw, (X - from.x) / dx); if (dx < -1e-6) tw = Math.min(tw, (-X - from.x) / dx);
  if (dz > 1e-6) tw = Math.min(tw, (Z - from.z) / dz); if (dz < -1e-6) tw = Math.min(tw, (-Z - from.z) / dz);
  if (best && bt < tw) { const cx = from.x + dx * bt, cz = from.z + dz * bt, nx = (best.x - cx) / (2 * B.R), nz = (best.z - cz) / (2 * B.R); return { b: best, t: bt, x: cx, z: cz, nx, nz }; }
  return { b: null, t: tw, x: from.x + dx * tw, z: from.z + dz * tw };
}
const vOf = p => 0.35 + Math.pow(p, 1.4) * (B.VMAX - 0.35);   // la force (0 à 1) en vitesse de la blanche

// ——— l'ordinateur : il cherche la bille de sa famille la plus facile à rentrer (angle de coupe, distances, rien sur le chemin) ———
const LV = [{ ae: 0.022, pe: 0.2, think: 60 }, { ae: 0.016, pe: 0.16, think: 50 }, { ae: 0.008, pe: 0.1, think: 40 }, { ae: 0.0035, pe: 0.06, think: 35 }];
const clear = (S, x0, z0, x1, z1, skip) => { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1;
  for (const b of S.balls) { if (b.in || skip.includes(b)) continue; const t = ((b.x - x0) * dx + (b.z - z0) * dz) / L; if (t < 0 || t > L) continue;
    if (Math.abs((b.x - x0) * dz - (b.z - z0) * dx) / L < 2 * B.R - 0.002) return false; } return true; };
function targets(S, i) { const g = S.grp[i], left = S.balls.filter(b => !b.in && group(b.n) === g).length;
  return S.balls.filter(b => !b.in && b.n && (S.open ? b.n !== 8 : g < 0 ? false : left ? group(b.n) === g : b.n === 8)); }
export function plan(S, i) {
  const c = cue(S); let best = null;
  if (S.brk) return { a: 0 + (rnd(S) - 0.5) * 0.02, p: 1, sp: 0 };
  for (const b of targets(S, i)) for (const [px, pz] of POCKETS) {
    const bx = px - b.x, bz = pz - b.z, bd = Math.hypot(bx, bz), gx = b.x - bx / bd * 2 * B.R, gz = b.z - bz / bd * 2 * B.R;   // la bille fantôme
    const cx = gx - c.x, cz = gz - c.z, cd = Math.hypot(cx, cz), cut = Math.acos(clamp((cx * bx + cz * bz) / (cd * bd), -1, 1));
    if (cut > 1.3 || !clear(S, c.x, c.z, gx, gz, [c, b]) || !clear(S, b.x, b.z, px, pz, [b])) continue;
    const score = cut * 1.6 + bd * 0.5 + cd * 0.25 + (px === 0 ? 0.25 : 0);
    if (!best || score < best.s) best = { s: score, a: Math.atan2(cz, cx), p: clamp(0.18 + (bd + cd) * 0.16 / Math.max(0.3, Math.cos(cut)), 0.15, 0.85), sp: 0 };
  }
  if (best) return best;
  // rien de facile : une touche douce sur la plus proche de sa famille (ou n'importe laquelle si la table est ouverte)
  const t = targets(S, i).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] || onTable(S).find(b => b.n);
  return { a: Math.atan2(t.z - c.z, t.x - c.x), p: 0.3, sp: 0 };
}
// au début d'un tour, la queue se tourne vers la bille jouable la plus proche : on n'a plus qu'à ajuster
function face(S) { const c = cue(S), t = targets(S, S.cur).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]; if (t) S.aim = Math.atan2(t.z - c.z, t.x - c.x); }
function bot(S) {
  const L = LV[clamp(S.cfg.lvl[S.cur] | 0, 0, 3)], I = { ...NOIN };
  if (S.phase === 'hand') { if (S.t > 20) I.a = 1; return I; }   // il laisse la blanche où elle est
  if (S.phase !== 'aim') return I;
  if (!S.bp) { const p = plan(S, S.cur); S.bp = { ...p, a: p.a + (rnd(S) - 0.5) * 2 * L.ae, p: clamp(p.p * (1 + (rnd(S) - 0.5) * 2 * L.pe), 0.08, 1) }; }
  let da = S.bp.a - S.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
  if (Math.abs(da) > 0.0015) { const fine = Math.abs(da) < 0.12; I.mx = -clamp(da / ((fine ? B.FINE : B.AIM) / 60), -1, 1); I.d = fine ? 1 : 0; return I; }
  if (S.t < L.think) return I;
  if (S.hold / B.POW < S.bp.p) I.a = 1;
  return I;
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.cur, I = S.cfg.bot[i] ? bot(S) : (ins[i] || NOIN), P = S.P[i], c = cue(S);
  if (S.phase === 'hand' || S.phase === 'aim') S.t++;
  if (S.phase === 'hand') {   // la blanche en main : le stick la déplace (sans chevaucher une bille), A la pose
    const nx = clamp(c.x + (I.mx || 0) * 0.9 / 60, -B.L / 2 + 0.06, B.L / 2 - 0.06), nz = clamp(c.z - (I.mz || 0) * 0.9 / 60, -B.W / 2 + 0.06, B.W / 2 - 0.06);
    if (S.balls.every(b => b === c || b.in || (b.x - nx) ** 2 + (b.z - nz) ** 2 > 4 * B.R * B.R)) { c.x = nx; c.z = nz; }
    if (I.a && !S.pa && S.t > 10) { S.phase = 'aim'; S.t = 0; S.bp = null; S.lock = 1; face(S); S.ev.push({ t: 'placed', i }); }
  } else if (S.phase === 'aim') {
    S.aim -= (I.mx || 0) * (I.d ? B.FINE : B.AIM) / 60;   // stick à droite : la queue tourne vers la droite de l'écran
    if (S.lock) { if (!I.a) S.lock = 0; S.pa = I.a; S.pb = I.b; S.pc = I.c; return S; }   // A encore tenu depuis la pose de la blanche : il ne compte pas
    if (I.b && !S.pb) { S.spin = S.spin === 0 ? 1 : S.spin === 1 ? -1 : 0; S.ev.push({ t: 'spin', v: S.spin }); }
    if (I.a) S.hold = Math.min(B.POW, S.hold + 1);
    else if (S.hold > 0) {   // le coup
      const p = S.hold / B.POW, v = vOf(p), dx = Math.cos(S.aim), dz = Math.sin(S.aim);
      c.vx = dx * v; c.vz = dz * v; P.shots++;
      S.shot = { first: -1, pots: [], rail: 0, dx, dz, k: S.spin * B.SPIN, used: 0 }; S.hold = 0; S.phase = 'roll'; S.t = 0; S.bp = null;
      S.ev.push({ t: 'shot', i, p, spin: S.spin });
    }
  } else if (S.phase === 'roll') {
    const ev = [], moving = physics(S.balls, 1 / 60, ev, S.shot);
    for (const e of ev) {
      if (e.t === 'clack' && S.shot.first < 0 && (e.a === 0 || e.b === 0)) S.shot.first = e.a === 0 ? e.b : e.a;
      if (e.t === 'pot') S.shot.pots.push(e.n);
      if (e.t === 'rail') S.shot.rail++;
      if (e.t !== 'rail' || e.k > 0.3) S.ev.push(e);
    }
    if (!moving) settle(S);
  } else if (S.phase === 'res') { if (--S.t <= 0) nextFrame(S); }
  if (I.c && !S.pc) S.top = !S.top;   // C : la table vue d'en haut, en entier
  S.pa = I.a; S.pb = I.b; S.pc = I.c;
  return S;
}
// tout est arrêté : on regarde ce qui s'est passé
function settle(S) {
  const i = S.cur, P = S.P[i], sh = S.shot, g = S.grp[i], pots = sh.pots.filter(n => n), own = n => group(n) === g;
  const remaining = gi => S.balls.filter(b => !b.in && group(b.n) === gi).length;
  let foul = sh.pots.includes(0) || sh.first < 0 || (!S.open && sh.first !== 8 && group(sh.first) !== g) || (!S.open && sh.first === 8 && remaining(g) > 0) || (S.open && sh.first === 8);
  P.pots += pots.length;
  // la noire
  if (pots.includes(8)) {
    const legal = !S.open && remaining(g) === 0 && !sh.pots.includes(0) && !foul;
    return endFrame(S, legal ? i : 1 - i, legal ? 'black' : sh.pots.includes(0) ? 'black-scratch' : 'black-early');
  }
  // la famille : la première bille rentrée (hors casse) la donne
  if (S.open && !foul && pots.length && !S.brk) { const gg = group(pots[0]); S.grp[i] = gg; S.grp[1 - i] = 1 - gg; S.open = 0; S.ev.push({ t: 'group', i, g: gg }); }
  const kept = !foul && (S.brk ? pots.length > 0 : pots.some(n => S.open ? true : group(n) === S.grp[i]));
  S.brk = 0;
  if (foul) { P.fouls++; const c = cue(S); if (c.in) { c.in = 0; c.x = HEAD; c.z = 0; c.vx = c.vz = 0; } S.cur = 1 - i; S.phase = 'hand'; S.t = 0; S.ev.push({ t: 'foul', i, why: sh.pots.includes(0) ? 'scratch' : sh.first < 0 ? 'none' : 'wrong' }); }
  else if (kept) { S.phase = 'aim'; S.t = 0; S.ev.push({ t: 'again', i, n: pots.length }); }
  else { S.cur = 1 - i; S.phase = 'aim'; S.t = 0; S.ev.push({ t: 'turn', i: S.cur }); }
  S.spin = 0; S.shot = null; if (S.phase === 'aim') face(S);
}
function endFrame(S, w, how) { S.P[w].wins++; S.phase = 'res'; S.t = B.RES * 2; S.fw = w; S.ev.push({ t: 'frame', i: w, how }); }
function nextFrame(S) {
  if (S.P[S.fw].wins >= S.cfg.n) { S.phase = 'over'; S.winner = S.fw; S.ev.push({ t: 'over', w: S.fw }); return; }
  S.frame++; S.cur = 1 - S.fw; rack(S); S.ev.push({ t: 'next', frame: S.frame, i: S.cur });   // le perdant casse
}
