// La boxe : la simulation, sans dessin (même principe que le tennis : mêmes touches, même partie sur les deux PC).
// Un ring de 6 m. Le joueur 0 commence côté z > 0. Quatre coups (jab, direct, crochet, uppercut), la garde, l'esquive.
// Chaque coup a une préparation (on la voit venir), une image où il touche, puis un temps de retour où l'on est exposé.
// Les points de vie tombent à 0 : le boxeur va au tapis, l'arbitre compte. Trois chutes ou dix secondes au sol : K.-O.
// À la fin des reprises sans K.-O., les juges donnent la victoire à celui qui a fait le plus de dégâts.
import { NOIN, clamp, rnd, gain, ignite } from '../core.js';

export const RING = 2.75;            // le centre d'un boxeur reste à 2,75 m du milieu (cordes à 3,05 m)
const SPD = 2.1, CLOSE = 1.22;      // vitesse de déplacement (m/s), distance minimale entre les deux corps
const ROUND = 60 * 60, REST = 60 * 5;
// w : images de préparation (60 par seconde), r : retour, next : quand le coup suivant peut partir après la touche (plus long que stun
// moins la préparation : on n'enferme pas l'autre dans une suite sans fin), dmg : dégâts, reach : distance de touche, cost : souffle, stun : sonné
export const PUNCH = {
  jab: { w: 11, r: 20, next: 12, dmg: 3.5, reach: 1.5, cost: 4, stun: 20 },
  cross: { w: 16, r: 26, next: 13, dmg: 6.5, reach: 1.5, cost: 7, stun: 27 },
  hook: { w: 15, r: 28, next: 20, dmg: 8.5, reach: 1.28, cost: 9, stun: 34, big: 1 },
  upper: { w: 18, r: 30, next: 21, dmg: 9.5, reach: 1.24, cost: 10, stun: 38, big: 1, pierce: 0.45 },
  // le coup de feu (élan plein) : longue préparation, on le voit venir ; il traverse la garde, il faut l'esquiver ou frapper avant lui
  feu: { w: 30, r: 34, next: 99, dmg: 19, reach: 1.5, cost: 0, stun: 52, big: 1, pierce: 0.5 },
};
export const ADV = 50;   // après une esquive réussie, le prochain coup est un contre pendant ce temps
export const GETUP = 120;   // se relever prend deux secondes
export const SLIP = 30;   // une esquive dure une demi-seconde ; les images 4 à 20 évitent les coups au visage
export const SIDE = i => i === 0 ? 1 : -1;

export function newMatch(cfg) {
  const S = { sport: 'boxe', f: 0, rng: cfg.seed | 0, cfg: { rounds: [1, 3, 5].includes(cfg.len) ? cfg.len : 3, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(i => ({ x: 0, z: SIDE(i) * 1.7, vx: 0, vz: 0, hp: 100, en: 100, act: '', at: 0, done: 0, stun: 0, hitT: '', hitK: 0, guard: 0, slip: 0, sd: 0,
      kd: 0, down: 0, dmg: 0, land: 0, thrown: 0, blocked: 0, pa: 0, pb: 0, pc: 0, pe: 0, pslip: 0, queue: '', weak: 0, getup: 0, bt: 0, bmx: 0, bfar: 0, safe: 0, same: 0, last: '', seen: 0, bdef: '', el: 0, fire: 0, ps: 0, adv: 0 })),
    phase: 'intro', t: 150, round: 1, clock: ROUND, count: 0, downI: -1, winner: -1, why: '', ev: [] };
  return S;
}

const dir = (S, i) => { const P = S.P[i], Q = S.P[1 - i], dx = Q.x - P.x, dz = Q.z - P.z, d = Math.hypot(dx, dz) || 1; return { ux: dx / d, uz: dz / d, d }; };

// l'ordinateur : il garde la bonne distance, tourne autour, frappe quand l'autre est à portée et pas en garde,
// se protège ou esquive quand il voit venir un coup (plus vite et plus souvent aux niveaux élevés)
const LV = [{ react: 17, def: 0.18, agg: 0.015, combo: 0.1, ctr: 0.005 }, { react: 14, def: 0.32, agg: 0.022, combo: 0.2, ctr: 0.015 }, { react: 9, def: 0.65, agg: 0.045, combo: 0.45, ctr: 0.1 }, { react: 6, def: 0.82, agg: 0.06, combo: 0.6, ctr: 0.22 }];
const ADVK = [0.03, 0.06, 0.15, 0.3];   // l'ordi profite plus ou moins vite de son esquive
export function botInput(S, i) {
  const P = S.P[i], Q = S.P[1 - i], L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)], I = { ...NOIN }, { d } = dir(S, i);
  if (S.phase !== 'fight' || P.down || P.stun) return I;
  // le coup de l'autre est parti et il n'a pas été touché : il contre pendant le retour
  if (Q.act && Q.at > PUNCH[Q.act].w && !P.act && !P.slip && d < 1.45 && P.en > 12 && rnd(S) < L.ctr) { I[d < 1.2 && rnd(S) < 0.5 ? 'c' : rnd(S) < 0.6 ? 'b' : 'a'] = 1; return I; }
  if (P.adv > 0 && !P.act && !P.slip && d < 1.4 && rnd(S) < ADVK[S.cfg.lvl[i]]) { I[d < 1.2 ? 'c' : 'b'] = 1; return I; }
  if (P.el >= 100 && !P.act && !P.slip && d < 1.4 && !Q.guard && rnd(S) < 0.03) { I.s = 1; return I; }
  // il voit l'autre armer un coup (après son temps de réaction)
  if (Q.act && Q.at < PUNCH[Q.act].w) { P.seen++; if (P.seen === L.react) P.bdef = rnd(S) < L.def + Q.same * L.def * 0.25 ? (rnd(S) < 0.35 ? 'slip' : 'guard') : ''; } else { P.seen = 0; if (!Q.act) P.bdef = ''; }
  if (P.bdef === 'guard' && Q.act) { I.d = 1; return I; }
  if (P.bdef === 'slip' && Q.act && !P.slip) { I.d = 1; I.mx = rnd(S) < 0.5 ? -1 : 1; P.bdef = 'guard'; return I; }
  // le déplacement : il entre à portée, tourne, puis ressort hors de portée un moment (des jambes qui bougent, pas deux statues)
  if (--P.bt <= 0) { P.bt = 20 + ((rnd(S) * 40) | 0); P.bmx = rnd(S) < 0.7 ? (rnd(S) < 0.5 ? -0.8 : 0.8) : 0; P.bfar = rnd(S) < 0.3 ? 1 : 0; }
  I.mx = P.bmx; const far = P.bfar ? 0.65 : 0; I.mz = d > 1.25 + far ? -0.9 : d < 1.12 + far ? 0.7 : 0;
  if (P.hp < 30 && rnd(S) < 0.4) I.mz = 0.8;   // touché, il recule
  // frapper : à portée, sans action en cours, avec du souffle
  if (!P.act && d < 1.4 && P.en > 15 && rnd(S) < L.agg * (Q.act ? 0.5 : 1) * (Q.guard ? 0.5 : 1.3)) {
    const r = rnd(S), k = d < 1.24 ? (r < 0.3 ? 'e' : r < 0.6 ? 'c' : r < 0.8 ? 'b' : 'a') : (r < 0.55 ? 'a' : 'b'); I[k] = 1;
  }
  if (P.act && P.at > PUNCH[P.act].w + 3 && rnd(S) < L.combo * 0.06) I[rnd(S) < 0.5 ? 'a' : 'b'] = 1;   // l'enchaînement
  return I;
}

function startPunch(S, i, k) {
  const P = S.P[i], p = PUNCH[k]; P.act = k; P.at = 0; P.done = 0; P.thrown++;
  P.same = k === P.last ? P.same + 1 : 0; P.last = k; P.weak = P.en < p.cost; P.en = Math.max(0, P.en - p.cost); S.ev.push({ t: 'swing', i, k });
}
// le coup arrive : touché, bloqué, esquivé ou dans le vide
function land(S, i) {
  const P = S.P[i], Q = S.P[1 - i], p = PUNCH[P.act], { d, ux, uz } = dir(S, i);
  P.done = 1;
  if (d > p.reach || Q.down) return S.ev.push({ t: 'miss', i, k: P.act });
  if (Q.slip && Q.sd >= 4 && Q.sd <= 20) { Q.adv = ADV; gain(Q, 24); }
  if (Q.slip && Q.sd >= 4 && Q.sd <= 20) return S.ev.push({ t: 'slip', i: 1 - i, k: P.act });
  // la garde ne protège que de face : un coup reçu pendant sa propre préparation fait plus mal (contre)
  let dmg = p.dmg * (P.weak ? 0.4 : 1);
  if (Q.guard && !Q.act) {
    const k = p.pierce || 0.12; Q.en = Math.max(0, Q.en - p.cost * 0.6); Q.blocked++; gain(Q, 4);
    dmg *= k; Q.hp -= dmg; P.dmg += dmg;
    S.ev.push({ t: 'block', i: 1 - i, k: P.act }); Q.vx += ux * 1.2; Q.vz += uz * 1.2;
  } else {
    const counter = P.adv > 0 || (Q.act && Q.at < PUNCH[Q.act].w); if (counter) dmg *= 1.5; P.adv = 0;
    if (P.act !== 'feu') gain(P, counter ? 16 : P.same ? 1 : 7); gain(Q, 3);   // varier les coups remplit l'élan, marteler presque pas
    Q.hp -= dmg; P.dmg += dmg; P.land++;
    // à peine remis d'un coup, on encaisse sans être sonné de nouveau (pas de suite sans fin) ; un coup sans souffle ne sonne presque pas
    if (!Q.safe || counter) { Q.act = ''; Q.stun = Math.round((p.stun + (counter ? 8 : 0)) * (P.weak ? 0.4 : 1)); }
    Q.hitT = p.big || counter ? 'big' : (P.act === 'jab' && rnd(S) < 0.35 ? 'body' : 'head'); Q.hitK++;
    Q.vx += ux * (p.big ? 2.2 : 1.4); Q.vz += uz * (p.big ? 2.2 : 1.4);
    S.ev.push({ t: 'hit', i, k: P.act, q: dmg, counter: counter ? 1 : 0, big: p.big ? 1 : 0, fire: P.act === 'feu' ? 1 : 0 });
  }
  if (Q.hp <= 0) { Q.hp = 0; Q.kd++; Q.down = 1; Q.act = ''; Q.guard = 0; Q.slip = 0; Q.stun = 0; Q.adv = 0; P.adv = 0; S.phase = 'down'; S.t = 0; S.count = 0; S.downI = 1 - i;
    S.ev.push({ t: 'down', i: 1 - i, kd: Q.kd }); }
}

function move(S, IN) {
  for (let i = 0; i < 2; i++) {
    const P = S.P[i], I = IN[i], { ux, uz } = dir(S, i), rx = uz, rz = -ux;   // sa droite
    let wx = 0, wz = 0;
    if ((S.phase === 'fight' || S.phase === 'down') && !P.down && !P.stun) { const mx = clamp(I.mx, -1, 1), mz = clamp(I.mz, -1, 1); wx = (rx * mx - ux * mz) * SPD; wz = (rz * mx - uz * mz) * SPD; }
    const slow = P.act ? 0.35 : P.guard ? 0.55 : 1;
    const a = Math.min(1, (P.stun ? 3 : 14) / 60);
    P.vx += (wx * slow - P.vx) * a; P.vz += (wz * slow - P.vz) * a;
    P.x += P.vx / 60; P.z += P.vz / 60;
    const r = Math.hypot(P.x, P.z); if (r > RING) { P.x *= RING / r; P.z *= RING / r; }
  }
  // les deux corps ne se traversent pas
  const A = S.P[0], B = S.P[1], dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1e-3;
  if (d < CLOSE) { const k = (CLOSE - d) / 2 / d; A.x -= dx * k; A.z -= dz * k; B.x += dx * k; B.z += dz * k; }
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  const IN = [0, 1].map(i => S.cfg.bot[i] ? botInput(S, i) : (ins[i] || NOIN));
  if (S.phase === 'over') { for (const P of S.P) { P.vx *= 0.9; P.vz *= 0.9; } return S; }
  if (S.phase === 'intro') { if (--S.t <= 0) { S.phase = 'fight'; S.ev.push({ t: 'bell', round: S.round }); } move(S, IN); return S; }
  if (S.phase === 'rest') {
    if (--S.t <= 0) { S.phase = 'fight'; S.round++; S.clock = ROUND; S.ev.push({ t: 'bell', round: S.round }); }
    for (const P of S.P) { P.hp = Math.min(100, P.hp + 0.08); P.en = Math.min(100, P.en + 0.4); }
    move(S, [NOIN, NOIN]); return S;
  }
  if (S.phase === 'down') {
    // l'arbitre compte une seconde à la fois ; le boxeur se relève au compte de 4 + 2 par chute, sauf à la troisième
    const Q = S.P[S.downI], W = S.P[1 - S.downI]; S.t++; Q.down++;
    if (W.act && ++W.at >= PUNCH[W.act].w + PUNCH[W.act].r) W.act = '';   // l'autre finit son geste, puis s'écarte
    W.guard = 0; W.slip = 0; W.stun = 0; W.queue = '';
    const away = { ...NOIN, mz: !W.act && dir(S, S.downI).d < 2.2 ? 0.7 : 0 };
    if (S.t % 60 === 0) { S.count++; S.ev.push({ t: 'count', n: S.count }); }
    const up = Q.kd >= 3 ? 99 : 4 + 2 * Q.kd;
    if (S.count >= 10) { S.phase = 'over'; S.winner = 1 - S.downI; S.why = 'ko'; S.ev.push({ t: 'over', w: S.winner, why: 'ko' }); }
    else if (S.count >= up) { Q.down = 0; Q.getup = GETUP; Q.hp = Math.max(25, 60 - 15 * Q.kd); S.phase = 'getup'; S.t = GETUP; S.ev.push({ t: 'up', i: S.downI }); }
    move(S, S.downI ? [away, NOIN] : [NOIN, away]); return S;
  }
  if (S.phase === 'getup') { const Q = S.P[S.downI]; Q.getup = --S.t; if (S.t <= 0) { Q.getup = 0; S.phase = 'fight'; S.ev.push({ t: 'fight' }); } move(S, [NOIN, NOIN]); return S; }

  // le combat
  if (--S.clock <= 0) {
    if (S.round >= S.cfg.rounds) { const a = S.P[0].dmg - S.P[0].kd * 15, b = S.P[1].dmg - S.P[1].kd * 15;
      S.phase = 'over'; S.winner = Math.abs(a - b) < 3 ? -1 : a > b ? 0 : 1; S.why = 'juges'; S.ev.push({ t: 'over', w: S.winner, why: 'juges' }); }
    else { S.phase = 'rest'; S.t = REST; for (const P of S.P) { P.act = ''; P.stun = 0; P.guard = 0; P.slip = 0; } S.ev.push({ t: 'bell', end: 1, round: S.round }); }
    return S;
  }
  for (let n = 0; n < 2; n++) {   // chacun passe le premier une image sur deux : deux coups qui se croisent n'avantagent personne
    const i = n ^ (S.f & 1), P = S.P[i], I = IN[i], pa = I.a && !P.pa, pb = I.b && !P.pb, pc = I.c && !P.pc, pe = I.e && !P.pe;
    P.pa = I.a; P.pb = I.b; P.pc = I.c; P.pe = I.e;
    P.en = Math.min(100, P.en + (P.act ? 0 : P.guard ? 0.12 : 0.25)); if (P.safe) P.safe--; if (P.adv && !P.act) P.adv--;   // on reprend son souffle entre les coups, pas en frappant
    if (P.stun) { if (!--P.stun) P.safe = 24; P.guard = 0; continue; }
    if (P.slip) { if (++P.sd >= SLIP) { P.slip = 0; P.sd = 0; } continue; }
    if (P.act) {
      const p = PUNCH[P.act]; P.at++;
      if (P.at === p.w && !P.done) land(S, i);
      if (P.at >= p.w + 4 && (pa || pb || pc || pe) && P.at < p.w + p.r - 4) { P.queue = pa ? 'jab' : pb ? 'cross' : pc ? 'hook' : 'upper'; }   // l'enchaînement pendant le retour
      if (P.at >= p.w + p.r || (P.queue && P.queue !== P.act && P.at >= p.w + p.next)) { P.act = ''; if (P.queue) { const q = P.queue; P.queue = ''; startPunch(S, i, q); } }
      continue;
    }
    P.guard = I.d ? 1 : 0;
    // l'esquive : en garde, un coup de stick sur le côté
    if (P.guard && Math.abs(I.mx) > 0.7 && !P.pslip && P.en >= 6) { P.slip = I.mx > 0 ? 1 : -1; P.sd = 0; P.guard = 0; P.en -= 6; S.ev.push({ t: 'dodge', i, s: P.slip }); }
    P.pslip = Math.abs(I.mx) > 0.7 && I.d ? 1 : 0;
    if (!P.slip && ignite(S, i, I)) { P.guard = 0; P.fire = 0; startPunch(S, i, 'feu'); continue; }
    if (!P.guard && !P.slip) { if (pa) startPunch(S, i, 'jab'); else if (pb) startPunch(S, i, 'cross'); else if (pc) startPunch(S, i, 'hook'); else if (pe) startPunch(S, i, 'upper'); }
  }
  move(S, IN);
  return S;
}
// le temps de la reprise en cours, pour le tableau : « 0:42 »
export const clockText = S => { const s = Math.ceil(Math.max(0, S.clock) / 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
