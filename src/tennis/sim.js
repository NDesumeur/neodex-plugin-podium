// Le tennis : la simulation, sans dessin. Elle avance d'une image (1/60 s) avec les touches des deux joueurs, et ne lit rien d'autre :
// le même état et les mêmes touches donnent toujours la même partie (le jeu en ligne en a besoin).
// Repère : x en travers du court, y vers le haut, z dans la longueur ; le filet est en z = 0. Le joueur 0 est du côté z > 0, le joueur 1 en face.
// Les mesures sont celles d'un vrai court (en mètres).
import { DT, NOIN, clamp, rnd } from '../core.js';

export const C = { L: 11.885, W: 4.115, WD: 5.485, SVC: 6.40, NETC: 0.914, NETP: 1.07, POST: 6.4, R: 0.0335 };
const G = 9.81, DRAG = 0.0105, MAG = 0.11, VMAX = 7.2, ACC = 42, REACH = 0.9, PREPV = 0.75, AID = 0.84;   // AID : la vitesse du déplacement aidé (courir soi-même au stick va plus vite)
// PREPV : la part de vitesse gardée quand le coup est armé
const SUB = 2, H = DT / SUB;
export const TIMING = 8;   // relâcher le bouton 8 images avant que la balle arrive : le contact parfait
export const SRV_Y = 2.55;   // la hauteur idéale de frappe au service (bras et raquette tendus)
// les coups : vitesse de base (m/s), effet (+ lifté, - coupé), profondeur visée (m après le filet)
export const SHOTS = {
  lift: { v: 25, s: 1, d: 9.6 },
  slice: { v: 19, s: -0.8, d: 8.6 },
  lob: { v: 12.5, s: 0.4, d: 10.2 },
  amortie: { v: 8.5, s: -1, d: 3.4 },
  smash: { v: 33, s: 0.2, d: 8.5 },
};
const TYPES = ['lift', 'slice', 'lob'];
export const SIDE = i => i === 0 ? 1 : -1;   // le côté du joueur : +1 en z > 0
// sa droite est vers x = -SIDE (le joueur 0 regarde vers z < 0 ; repère de Babylon, main gauche)
export const netH = x => C.NETC + (C.NETP - C.NETC) * Math.min(1, Math.abs(x) / C.POST);

export function newMatch(cfg) {
  const S = { sport: 'tennis', f: 0, rng: cfg.seed | 0, cfg: { games: cfg.games || 3, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1], auto: cfg.auto || [1, 1] },
    P: [0, 1].map(i => ({ x: 0, z: SIDE(i) * 12.3, vx: 0, vz: 0, prep: '', ch: 0, sw: 0, swT: '', swS: 1, swQ: 0, pa: 0, pb: 0, pc: 0, pf: 0, man: 0, go: 0, react: 0, aim: 0, aimZ: 0 })),
    ball: { x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0, s: 0, live: 0, last: -1, bn: 0, bside: 0, serve: 0, net: 0, hits: 0 },
    phase: 'serve', t: 50, server: 0, srv: 'ready', fault: 0, pts: [0, 0], games: [0, 0], winner: -1, rally: 0,
    st: { aces: [0, 0], winners: [0, 0], fautes: [0, 0], maxV: [0, 0], longest: 0 }, ev: [] };
  setServe(S);
  return S;
}

// une image de balle : la pesanteur, l'air qui freine, l'effet qui fait plonger (lifté) ou flotter (coupé)
function ballStep(b, h) {
  const sp = Math.hypot(b.vx, b.vy, b.vz), vh = Math.hypot(b.vx, b.vz);
  b.vx -= DRAG * sp * b.vx * h; b.vz -= DRAG * sp * b.vz * h;
  b.vy += (-G - DRAG * sp * b.vy - MAG * b.s * vh) * h;
  b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
}
function bounce(b) {
  b.y = C.R; const s = b.s;
  b.vy = -b.vy * (s < 0 ? 0.68 : 0.76);
  const k = s > 0 ? 0.74 + 0.06 * s : 0.7 + 0.08 * s;   // le lifté repart vite et haut, le coupé glisse et reste bas
  b.vx *= k; b.vz *= k; b.s *= 0.4;
}
// où la balle touche le sol si on la lance avec cette vitesse (pour viser) ; et sa hauteur au-dessus du filet
function flight(x, y, z, vx, vy, vz, s) {
  const b = { x, y, z, vx, vy, vz, s }; let netY = 99;
  for (let i = 0; i < 900; i++) { const z0 = b.z; ballStep(b, H * 2); if (z0 * b.z <= 0 && netY === 99) netY = b.y - netH(b.x); if (b.y <= C.R) return { x: b.x, z: b.z, netY }; }
  return { x: b.x, z: b.z, netY };
}
// la vitesse à donner pour que la balle tombe en (tx, tz) avec la vitesse horizontale h et l'effet s ; monte si le filet est trop haut
function aimShot(p, tx, tz, h, s, minNet = 0.12) {
  const dx = tx - p.x, dz = tz - p.z, D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D;
  const dist = vy => { const r = flight(p.x, p.y, p.z, ux * h, vy, uz * h, s); return { d: (r.x - p.x) * ux + (r.z - p.z) * uz, n: r.netY }; };
  for (let tries = 0; tries < 8; tries++) {
    let lo = -8, hi = 16;
    if (dist(lo).d > D) { h *= 0.86; continue; }   // même en frappant vers le bas, elle irait trop loin : moins fort
    if (dist(hi).d < D) { h *= 1.12; continue; }
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (dist(m).d < D) lo = m; else hi = m; }
    let vy = (lo + hi) / 2;
    for (let k = 0; k < 30 && dist(vy).n < minNet; k++) vy += 0.12;   // passer le filet, quitte à aller plus loin
    return { vx: ux * h, vy, vz: uz * h };
  }
  return { vx: ux * h, vy: 3, vz: uz * h };
}

function setServe(S) {
  const sv = S.server, rc = 1 - sv, deuce = (S.pts[0] + S.pts[1]) % 2 === 0, side = deuce ? 1 : -1;
  const A = S.P[sv], B = S.P[rc];
  A.x = -SIDE(sv) * side * 0.9; A.z = SIDE(sv) * (C.L + 0.25); A.vx = A.vz = 0;
  B.x = SIDE(sv) * side * 2.6; B.z = SIDE(rc) * (C.L + 0.6); B.vx = B.vz = 0;
  for (const P of S.P) { P.prep = ''; P.sw = 0; P.ch = 0; P.go = 0; P.man = 0; }
  Object.assign(S.ball, { x: A.x, y: -5, z: A.z, vx: 0, vy: 0, vz: 0, s: 0, live: 0, last: -1, bn: 0, bside: 0, serve: 0, net: 0, hits: 0 });
  S.srv = 'ready'; S.rally = 0;
}

function pointTo(S, w, why) {
  if (S.phase !== 'rally' && S.phase !== 'serve') return;
  S.phase = 'point'; S.t = 100; S.pw = w; S.ev.push({ t: 'point', w, why });
  const l = 1 - w;
  if (why === 'ace') S.st.aces[w]++; else if (why === 'gagnant') S.st.winners[w]++; else if (why === 'faute' || why === 'filet' || why === 'double') S.st.fautes[l]++;
  S.st.longest = Math.max(S.st.longest, S.rally);
}
function award(S) {
  const w = S.pw, l = 1 - w;
  S.pts[w]++;
  if (S.pts[w] >= 4 && S.pts[w] - S.pts[l] >= 2) {
    S.games[w]++; S.pts = [0, 0]; S.server = 1 - S.server; S.fault = 0; S.ev.push({ t: 'game', w });
    const N = S.cfg.games;
    if ((S.games[w] >= N && S.games[w] - S.games[l] >= 2) || S.games[w] > N) { S.phase = 'over'; S.winner = w; S.ev.push({ t: 'over', w }); return; }
  }
  S.fault = 0; S.phase = 'serve'; S.t = 40; setServe(S);
}

// où le joueur i devrait se placer pour frapper la balle qui arrive (null si elle ne vient pas chez lui)
export function predict(S, i) {
  const b = S.ball, sg = SIDE(i);
  if (!b.live || b.last === i) return null;
  const P = S.P[i], q = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, s: b.s }; let bn = b.bside === sg ? b.bn : 0, best = null, any = null;
  // le premier point où la balle est bonne à frapper ET où le joueur peut arriver à temps (sinon, plus loin sur sa course)
  const reach = (x, z, k) => { const fore = (x - P.x) * -sg >= -0.2 ? 1 : -1, px = x + fore * sg * REACH, d = Math.hypot(px - P.x, z + sg * 0.35 - P.z); return d < 0.35 || d / (VMAX * (P.prep ? PREPV : 1) * 0.92) + 0.12 <= k * DT; };   // déjà en place : plus besoin de temps pour démarrer
  for (let k = 1; k < 200; k++) {
    for (let j = 0; j < SUB; j++) { ballStep(q, H); if (q.y <= C.R && q.vy < 0) { if (q.z * sg > 0) bn++; bounce(q); } }
    if (q.z * sg < 0.4) continue;
    if (bn >= 2) break;
    if (Math.abs(q.z) > C.L + 5 || Math.abs(q.x) > 9) break;
    const good = bn === 1 ? q.y < 1.5 && q.y > 0.3 && (q.vy < 1 || q.y > 1.1) : (Math.abs(q.z) < 6 && q.y < 2.4 && !b.serve && q.y > 0.5);   // après le rebond, ou une volée près du filet
    if (!good) continue;
    const pt = { x: q.x, y: q.y, z: q.z, k };
    if (!any) any = pt;
    if (reach(q.x, q.z, k)) { best = pt; break; }
    any = pt;   // garder le plus loin possible : c'est là qu'on a le plus de temps
  }
  best = best || any;
  if (!best) return null;
  const fore = (best.x - P.x) * -sg >= -0.2 ? 1 : -1;   // coup droit à droite, revers à gauche (droitiers)
  return { x: best.x + fore * sg * REACH, z: best.z + sg * 0.35, k: best.k, by: best.y, bx: best.x, bz: best.z, fore };
}

// le bot : il joue avec les mêmes touches qu'un humain
const LV = [ // réaction (images), vitesse du stick, précision (0 à 1), coups variés, erreur de ses frappes, part des balles jouées loin de l'adversaire
  { react: 22, spd: 0.68, acc: 0.45, mix: 0.2, err: 1.0, away: 0.3 },
  { react: 13, spd: 0.85, acc: 0.68, mix: 0.45, err: 0.6, away: 0.55 },
  { react: 6, spd: 0.97, acc: 0.88, mix: 0.6, err: 0.28, away: 0.75 },
  { react: 2, spd: 1, acc: 1, mix: 0.7, err: 0.08, away: 0.9 },
];
export function botInput(S, i) {
  const L = LV[S.cfg.lvl[i]] || LV[1], P = S.P[i], b = S.ball, sg = SIDE(i), I = { mx: 0, mz: 0, a: 0, b: 0, c: 0 };
  const toward = (x, z, k = 1) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < 0.12) return; const m = Math.min(1, d / 0.6) * L.spd * k; I.mx = -dx / d * m * sg; I.mz = dz / d * m * sg; };
  if (S.phase === 'serve' && S.server === i) {
    if (S.t > 0) return I;
    if (S.srv === 'ready') { if (P.react++ > 25) { P.react = 0; const r = rnd(S), k = ['cccb', 'cbbc', 'abbc', 'aabc'][S.cfg.lvl[i]] || 'abbc'; I[k[(r * 4) | 0]] = 1; P.aim = (rnd(S) < 0.5 ? -1 : 1) * (0.3 + 0.6 * L.acc); } return I; }
    if (S.srv === 'toss' && b.vy < 0.4 + (1 - L.acc) * (rnd(S) - 0.5) * 3 && b.y > 2) { I.a = 1; I.mx = P.aim; }
    return I;
  }
  const t = predict(S, i);
  if (!t) { if (S.phase === 'rally' || S.phase === 'serve') toward(clamp(b.x * 0.3, -2, 2), sg * (C.L + 0.8), 0.7); return I; }
  if (b.last !== i && b.hits !== P.seen) { P.seen = b.hits; P.react = L.react; }
  if (P.react > 0) { P.react--; return I; }
  toward(t.x, t.z);
  if (!P.prep && t.k < 34 && !P.sw) {
    const r = rnd(S), high = t.by > 1.6;
    I.a = 1; if (r < L.mix * 0.35) { I.a = 0; I.b = 1; } else if (r < L.mix * 0.45 && !high) { I.a = 0; I.c = 1; }
    P.aim = (rnd(S) < L.away ? Math.sign(S.P[1 - i].x) * sg || 1 : rnd(S) < 0.5 ? -1 : 1) * (0.25 + 0.75 * L.acc * (0.4 + 0.6 * rnd(S))); P.aimZ = rnd(S) < 0.2 * L.mix ? 0.8 : -0.4 * L.acc;
  }
  if (P.prep && t.k < 4) { I.mx = P.aim; I.mz = P.aimZ; }   // au moment de frapper, le stick vise
  return I;
}

// la frappe : le type, la charge (plus on prépare tôt, plus c'est fort), la visée au stick, la qualité du contact
function strike(S, i, I) {
  const P = S.P[i], b = S.ball, sg = SIDE(i), lat = (b.x - P.x) * -sg, fwd = (P.z - b.z) * sg;
  let type = P.prep; const high = b.y > 2.15 && Math.abs(lat) < 1.1;
  if (high && type === 'lift') type = 'smash';
  if (type === 'slice' && I.mz > 0.5) type = 'amortie';   // coupé en tirant le stick vers soi : amortie
  const L = S.cfg.bot[i] ? LV[S.cfg.lvl[i]] || LV[1] : null, T = SHOTS[type], ch = Math.min(1, P.ch / 50);
  // le contact : bien placé sur le côté, à bonne hauteur, un peu devant soi
  const eL = Math.abs(Math.abs(lat) - REACH) / 0.8, eY = high ? 0 : Math.abs(b.y - 1.0) / 1.4, eF = Math.abs(fwd - 0.3) / 0.7;
  // le moment où le bouton a été relâché (le cercle au vert) : c'est lui qui fait le contact parfait ; late > 0 : relâché trop tard
  const late = P.man ? TIMING - (24 - P.go) : 0, tq = P.man ? clamp(1.15 - Math.abs(late) / 12, 0, 1) : 1;
  let q = clamp(1 - (eL * 0.55 + eY * 0.3 + eF * 0.35), 0, 1); if (P.man) q = clamp(q * 0.45 + tq * 0.6, 0, 1); if (L) q = Math.max(q, L.acc * 0.92);
  const ax = clamp(I.mx, -1, 1), az = clamp(I.mz, -1, 1);
  // tôt (balle devant) : croisé ; tard : décroisé. Le stick vise en plus.
  const pull = clamp((fwd - 0.3) * 2.2, -1.5, 1.5) * Math.sign(lat || 1);
  let tx = -sg * (ax * 3.3) + sg * pull, depth = T.d + (az < -0.3 ? 1.1 : az > 0.3 && type !== 'amortie' ? -2.2 : 0);
  // la pression : une balle qui arrive vite, ou qu'on va chercher loin du corps, est plus dure à bien renvoyer (surtout si on frappe fort)
  const vin = Math.hypot(b.vx, b.vy, b.vz), stretch = Math.max(0, Math.abs(lat) - 1.3) / 0.7, press = clamp((vin - 15) / 22, 0, 1) * 0.7 + stretch * 0.6;
  const err = (1 - q) * (P.man ? 1.5 : 1) * (0.6 + ch * 0.8) + press * (0.45 + ch * 0.6) + (type === 'smash' ? 0.2 : 0) + (L ? L.err : 0);
  tx += (rnd(S) - 0.5) * err * 3.2; depth += (rnd(S) - 0.5) * err * 3;
  tx = clamp(tx, -C.W - 1.5, C.W + 1.5);
  const tz = -sg * depth, h = T.v * (0.78 + 0.42 * ch) * (0.8 + 0.2 * q);
  const v = aimShot(b, tx, tz, h, T.s, type === 'lob' ? 1.8 : 0.1 + (1 - q) * 0.1);
  if (q < 0.25 && rnd(S) < 0.5) v.vy -= 1.2 * (1 - q);   // un contact raté part dans le filet
  Object.assign(b, v); b.s = T.s; b.last = i; b.serve = 0; b.bn = 0; b.bside = 0; b.hits++; b.net = 0;
  const sp = Math.hypot(v.vx, v.vy, v.vz); S.st.maxV[i] = Math.max(S.st.maxV[i], sp);
  P.sw = 26; P.swT = type; P.swS = lat >= 0 ? 1 : -1; P.swQ = q; P.prep = ''; P.ch = 0; P.go = 0; S.rally++;
  S.ev.push({ t: 'hit', i, type, q, v: sp, x: b.x, y: b.y, z: b.z, fw: P.man ? -late : fwd - 0.3 });   // fw > 0 : frappé tôt
}

function serveHit(S, i, I, key) {
  const P = S.P[i], b = S.ball, sg = SIDE(i);
  const q = clamp(1 - Math.abs(b.y - SRV_Y) / 0.9 - Math.abs(b.vy) / 9, 0, 1);
  const box = -Math.sign(P.x) || -sg, T = key === 'b' ? { v: 25, s: -0.5 } : key === 'c' ? { v: 21, s: 1.3 } : { v: 34, s: 0.15 };
  S.box = box; let tx = box * 2.05 - sg * clamp(I.mx, -1, 1) * 1.55, depth = 5.3;
  const err = (1 - q) * (key === 'a' ? 2.6 : 1.6);
  tx += (rnd(S) - 0.5) * err * 1.6; depth += (rnd(S) - 0.5) * err * 1.4 + (1 - q) * 0.6;
  const v = aimShot(b, tx, -sg * depth, T.v * (0.75 + 0.25 * q), T.s, 0.06 + q * 0.1);
  Object.assign(b, v); b.s = T.s; b.last = i; b.serve = 1; b.bn = 0; b.bside = 0; b.hits++; b.net = 0;
  const sp = Math.hypot(v.vx, v.vy, v.vz); S.st.maxV[i] = Math.max(S.st.maxV[i], sp);
  P.sw = 30; P.swT = 'service'; P.swS = 1; P.swQ = q; S.srv = 'hit'; S.phase = 'rally';
  S.ev.push({ t: 'hit', i, type: 'service', q, v: sp, x: b.x, y: b.y, z: b.z });
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  if (S.phase === 'point') { if (--S.t <= 0) award(S); else movePlayers(S, ins, true); ballPhysics(S); return S; }
  if (S.t > 0) S.t--;
  // les entrées : le bot remplace les touches de son joueur
  const IN = [0, 1].map(i => S.cfg.bot[i] ? botInput(S, i) : (ins[i] || NOIN));
  const b = S.ball;
  if (S.phase === 'serve') {
    const i = S.server, P = S.P[i], I = IN[i], pa = I.a && !P.pa, pb = I.b && !P.pb, pc = I.c && !P.pc;
    if (S.t <= 0 && S.srv === 'ready' && (pa || pb || pc)) {
      S.srv = 'toss'; S.srvKey = pa ? 'a' : pb ? 'b' : 'c'; const sg = SIDE(i);
      Object.assign(b, { x: P.x - sg * 0.25, y: 1.5, z: P.z - sg * 0.35, vx: 0, vy: 4.9, vz: 0, s: 0, live: 1 }); S.ev.push({ t: 'toss', i });
    } else if (S.srv === 'toss' && (pa || pb || pc) && b.y > 1.7) serveHit(S, i, I, S.srvKey);   // un deuxième appui (relâcher le premier ne frappe pas)
    else if (S.srv === 'ready' && S.t <= 0) { const sg = SIDE(i); P.x = clamp(P.x - clamp(I.mx, -1, 1) * sg * 0.05, Math.sign(P.x) > 0 ? 0.2 : -4, Math.sign(P.x) > 0 ? 4 : -0.2); }
    if (S.srv === 'toss') { for (let j = 0; j < SUB; j++) { b.vy -= G * H; b.y += b.vy * H; } if (b.y < 1.1 && b.vy < 0) { S.srv = 'ready'; b.live = 0; b.y = -5; S.t = 10; } }
    movePlayers(S, IN, false, i);
    S.P.forEach((P, k) => { P.pa = IN[k].a; P.pb = IN[k].b; P.pc = IN[k].c; P.pf = IN[k].f || 0; });
    return S;
  }
  // l'échange
  for (let i = 0; i < 2; i++) {
    const P = S.P[i], I = IN[i], pa = I.a && !P.pa, pb = I.b && !P.pb, pc = I.c && !P.pc;
    if (P.sw > 0) P.sw--;
    if ((pa || pb || pc) && !P.sw) { const t = pa ? 'lift' : pb ? 'slice' : 'lob'; if (P.prep !== t) { P.prep = t; P.ch = P.prep ? P.ch : 0; } P.man = I.m ? 1 : 0; P.go = 0; }
    if (P.prep && !P.man) { P.ch++; if (P.ch > 160) { P.prep = ''; P.ch = 0; } }
    // joueur humain (P.man) : le coup est armé tant que le bouton est tenu, il part quand on le relâche ; la durée donne la puissance,
    // et la balle doit arriver dans les 0,4 s qui suivent (sinon le coup part dans le vide)
    if (P.prep && P.man && I.f && !P.pf && !P.go) { P.go = 24; P.ch = [0, 16, 32, 50][I.f] || 16; }
    if (P.go > 0 && --P.go === 0 && P.prep) { P.prep = ''; P.ch = 0; P.man = 0; P.sw = 20; P.swT = 'rate'; P.swS = 1; S.ev.push({ t: 'whiff', i }); }
    P.pa = I.a; P.pb = I.b; P.pc = I.c; P.pf = I.f || 0;
  }
  movePlayers(S, IN, false);
  ballPhysics(S);
  // la frappe part toute seule quand la balle entre dans la zone du joueur qui a préparé son coup
  if (S.phase === 'rally' && b.live) for (let i = 0; i < 2; i++) {
    const P = S.P[i], sg = SIDE(i);
    if (!P.prep || (P.man && !P.go) || b.last === i || b.z * sg < 0.2 || b.bn >= 2 || (b.serve && b.bn === 0)) continue;
    const lat = (b.x - P.x) * -sg, fwd = (P.z - b.z) * sg, hi = b.y > 2.15;
    if (Math.abs(lat) < 2.0 && Math.abs(lat) > (hi ? 0 : 0.15) && fwd < 0.95 && fwd > -0.45 && b.y < 2.9 && b.y > 0.12) strike(S, i, IN[i]);
    else if (fwd < -0.9 && Math.abs(lat) < 3) { P.prep = ''; P.ch = 0; P.sw = 20; P.swT = 'rate'; P.swS = lat >= 0 ? 1 : -1; S.ev.push({ t: 'whiff', i }); }   // trop tard : dans le vide
  }
  return S;
}

function movePlayers(S, IN, idle, server = -1) {
  for (let i = 0; i < 2; i++) {
    const P = S.P[i], sg = SIDE(i), I = IN[i] || NOIN;
    if (i === server && S.srv !== 'hit') { P.vx = P.vz = 0; continue; }
    let wx = -clamp(I.mx, -1, 1) * sg, wz = clamp(I.mz, -1, 1) * sg;
    const m = Math.hypot(wx, wz);
    // l'aide : si on ne touche pas au stick, le joueur va tout seul vers la balle (comme sur Wii Sports)
    if (!idle && m < 0.15 && S.cfg.auto[i] && !S.cfg.bot[i]) {
      const t = predict(S, i), tx = t ? t.x : clamp(S.ball.x * 0.3, -2, 2), tz = t ? t.z : sg * (C.L + 0.8);
      const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz);
      if (d > 0.1) { const k = Math.min(1, d / 0.7) * (t ? AID : 0.6); wx = dx / d * k; wz = dz / d * k; }
    } else if (m > 1) { wx /= m; wz /= m; }
    if (idle) { wx *= 0.25; wz *= 0.25; }
    const vmax = VMAX * (P.prep ? PREPV : 1) * (P.sw ? 0.5 : 1);
    const tvx = wx * vmax, tvz = wz * vmax, dvx = tvx - P.vx, dvz = tvz - P.vz, dv = Math.hypot(dvx, dvz), a = ACC * DT;
    if (dv <= a) { P.vx = tvx; P.vz = tvz; } else { P.vx += dvx / dv * a; P.vz += dvz / dv * a; }
    P.x = clamp(P.x + P.vx * DT, -8, 8); P.z = sg > 0 ? clamp(P.z + P.vz * DT, 0.6, 17) : clamp(P.z + P.vz * DT, -17, -0.6);
  }
}

function ballPhysics(S) {
  const b = S.ball; if (!b.live) return;
  for (let j = 0; j < SUB; j++) {
    const z0 = b.z; ballStep(b, H);
    // le filet
    if (z0 * b.z <= 0 && z0 !== 0 && Math.abs(b.x) < C.POST + 0.3 && b.y < netH(b.x) + C.R) {
      if (b.y > netH(b.x) - 0.06 && Math.hypot(b.vx, b.vz) > 6) { b.vy = Math.abs(b.vy) * 0.3 + 0.8; b.vz *= 0.45; b.vx *= 0.6; b.net = 1; S.ev.push({ t: 'cord' }); }   // la bande : elle passe, ralentie
      else { b.z = Math.sign(z0) * 0.05; b.vz = -b.vz * 0.12; b.vx *= 0.3; b.vy *= 0.3; b.net = 2; S.ev.push({ t: 'net' }); }
    }
    if (b.y <= C.R && b.vy < 0) {
      const side = b.z > 0 ? 1 : -1, hitter = b.last, hs = hitter >= 0 ? SIDE(hitter) : 0;
      const inCourt = Math.abs(b.x) <= C.W + C.R && Math.abs(b.z) <= C.L + C.R;
      S.ev.push({ t: 'bounce', x: b.x, z: b.z, s: b.s, v: Math.abs(b.vy) });
      if (b.bside !== side) { b.bside = side; b.bn = 0; }
      b.bn++;
      if (S.phase === 'rally' && hitter >= 0) {
        if (b.serve && b.bn === 1) {
          const inBox = side === -hs && Math.abs(b.z) <= C.SVC + C.R && b.x * S.box >= -C.R && Math.abs(b.x) <= C.W + C.R;
          if (!inBox) { fault(S, hitter, b.net ? 'filet' : 'out'); }
          else if (b.net === 1) { S.ev.push({ t: 'let' }); S.phase = 'serve'; S.t = 50; setServe(S); return; }
        } else if (b.bn === 1) {
          if (side === hs) pointTo(S, 1 - hitter, b.net === 2 ? 'filet' : 'faute');
          else if (!inCourt) { pointTo(S, 1 - hitter, 'faute'); S.ev.push({ t: 'out', x: b.x, z: b.z }); }
        } else if (b.bn === 2 && side === -hs) pointTo(S, hitter, b.serve && S.rally === 0 ? 'ace' : 'gagnant');
      }
      bounce(b);
    }
    if (Math.abs(b.z) > 26 || Math.abs(b.x) > 16 || (b.bn >= 1 && Math.hypot(b.vx, b.vy, b.vz) < 0.6)) {   // partie au loin ou arrêtée : le point se joue quand même
      const h = b.last; b.live = 0;
      if (S.phase === 'rally' && h >= 0) { if (b.bn === 0 || b.bside === SIDE(h)) pointTo(S, 1 - h, 'faute'); else pointTo(S, h, 'gagnant'); }
      break; }
  }
}

function fault(S, i, why) {
  S.ev.push({ t: 'fault', i, why, second: S.fault });
  if (S.fault === 0) { S.fault = 1; S.phase = 'serve'; S.t = 70; setServe(S); S.ev.push({ t: 'faute1' }); }
  else { S.fault = 0; S.phase = 'rally'; pointTo(S, 1 - i, 'double'); }
}

// le score à afficher : 0, 15, 30, 40, égalité, avantage
export function scoreText(S, i) {
  const a = S.pts[i], b = S.pts[1 - i];
  if (a >= 3 && b >= 3) return a === b ? '40' : a > b ? 'AV' : '40';
  return ['0', '15', '30', '40'][Math.min(a, 3)];
}
export function callText(S) {
  const a = S.pts[S.server], b = S.pts[1 - S.server];
  if (a >= 3 && b >= 3) return a === b ? 'Égalité' : 'Avantage';
  if (a === b) return a === 0 ? '' : ['', '15 partout', '30 partout'][a] || '';
  return ['0', '15', '30', '40'][Math.min(a, 3)] + '–' + ['0', '15', '30', '40'][Math.min(b, 3)];
}
export { TYPES };
