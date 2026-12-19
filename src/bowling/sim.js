// Le bowling : la simulation, sans dessin. Une piste aux vraies mesures, vue de dessus (x en travers, z le long de la piste) :
// la ligne de faute en z = 0, la quille de tête à 18,29 m (z < 0). Les deux joueurs lancent chacun leur tour, une « frame » à la fois.
// La boule et les quilles sont des disques qui se choquent (masses réelles : 6,8 kg et 1,5 kg). Une quille bousculée assez fort tombe
// et devient un disque plus large qui balaie les autres. La piste est huilée sur ses 12 premiers mètres : l'effet ne prend qu'après.
import { NOIN, clamp, rnd } from '../core.js';

export const L = { LEN: 18.29, LW: 0.527, GW: 0.762, PIT: -19.25, BR: 0.1085, PR: 0.06, FR: 0.095, OIL: -12, START: 4.2 };
// réglés pour qu'un lancer droit fasse rarement un abat (< 20 %) et qu'une boule avec effet dans la poche en fasse environ un sur deux :
// une quille ne tombe que sur un vrai choc (KN, en m/s), les quilles freinent vite sur le bois (DU debout, DF couchées), la boule perd
// de la vitesse et dévie à chaque quille (MP : masse d'une quille posée sur la piste, plus lourde à pousser que ses 1,5 kg)
const KN = 1.8, MB = 6.8, MP = 2.5, EB = 0.45, EP = 0.35, DU = 9, DF = 5, SUB = 4, H = 1 / 60 / SUB;
export const GOLD = 5;   // les points de la quille dorée, en plus du score officiel
export const ANG = 0.05;   // viser en biais : au plus 0,05 rad (90 cm au bout de la piste)
export const IDEAL = 88, FOUL = 100;   // le bouton maintenu (en images) : idéal, et la ligne de faute franchie
const PINS = []; for (let r = 0; r < 4; r++) for (let j = 0; j <= r; j++) PINS.push([(j - r / 2) * 0.3048, -L.LEN - r * 0.264]);
export { PINS };

export function newMatch(cfg) {
  const S = { sport: 'bowling', f: 0, rng: cfg.seed | 0, cfg: { frames: [3, 5, 10].includes(cfg.len) ? cfg.len : 5, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ x: 0, h: 0, spin: 0, z: L.START, rolls: [], bt: 0, bx: 0, bs: 0, bh: 0, pa: 0, ang: 0, gold: 0 })),
    turn: 0, fr: 0, roll: 0, phase: 'aim', t: 40, foul: 0, last: 0, fresh: 0, left: 10, kind: '', ball: { x: 0, z: 1, vx: 0, vz: 0, s: 0, live: 0, gut: 0 },
    gold: 0, goldOn: 0, pins: [], winner: -1, ev: [] };
  resetPins(S);
  return S;
}
function resetPins(S) { S.pins = PINS.map(([x, z]) => ({ x, z, vx: 0, vz: 0, up: 1, fall: 0, ax: 0, az: -1, gone: 0 }));
  S.gold = 1 + ((rnd(S) * 9) | 0); S.goldOn = 1; }   // une quille dorée (jamais celle de tête) : la toucher avec la boule elle-même : la faire tomber rapporte GOLD points

// le chemin de la boule sans quilles (pour l'ordinateur et la ligne de visée) : où elle passe à la hauteur de la quille de tête
export function ballPath(x, v, s, a = 0) {
  const b = { x, z: -0.2, vx: Math.sin(a) * v, vz: -Math.cos(a) * v, s }; let n = 0;
  while (b.z > -L.LEN && n++ < 2000) { for (let k = 0; k < SUB; k++) ballStep(b, H); if (Math.abs(b.x) > L.LW) return { x: b.x, gut: 1 }; }
  return { x: b.x, gut: 0 };
}
function ballStep(b, h) {
  if (b.z < L.OIL && !b.gut) b.vx += -b.s * 1.15 * h;   // l'effet accroche la piste sèche
  b.vz *= 1 - 0.02 * h; b.x += b.vx * h; b.z += b.vz * h;
}

// le score officiel : abat (strike) = 10 + les deux lancers suivants, réserve (spare) = 10 + le suivant ; la dernière frame a ses lancers bonus
export function score(rolls, frames) {
  const out = []; let i = 0, tot = 0;
  for (let f = 0; f < frames; f++) {
    const r0 = rolls[i], r1 = rolls[i + 1], r2 = rolls[i + 2];
    if (r0 === undefined) break;
    if (r0 === 10) { if (r1 === undefined || r2 === undefined) break; tot += 10 + r1 + r2; i += f === frames - 1 ? 3 : 1; }
    else { if (r1 === undefined) break; if (r0 + r1 === 10) { if (r2 === undefined) break; tot += 10 + r2; i += f === frames - 1 ? 3 : 2; } else { tot += r0 + r1; i += 2; } }
    out.push(tot);
  }
  return out;
}
// les lancers d'une frame donnée (pour la feuille de score) : renvoie le tableau des lancers et l'indice du premier
export function frameRolls(rolls, frames) {
  const F = []; let i = 0;
  for (let f = 0; f < frames && i < rolls.length; f++) {
    const last = f === frames - 1, r0 = rolls[i];
    if (last) { F.push(rolls.slice(i, i + 3)); break; }
    if (r0 === 10) { F.push([10]); i++; } else { F.push(rolls.slice(i, i + 2)); i += 2; }
  }
  return F;
}
const total = (P, n) => { const s = score(P.rolls, n); return (s.length ? s[s.length - 1] : 0) + P.gold * GOLD; };
export const totals = S => S.P.map(P => total(P, S.cfg.frames));

// l'ordinateur : il choisit un effet, cherche la place d'où la boule arrive dans la « poche » (entre les quilles 1 et 3), puis lance
const LV = [{ px: 0.2, h: 20, sp: 0.15 }, { px: 0.1, h: 12, sp: 0.45 }, { px: 0.05, h: 7, sp: 0.7 }, { px: 0.02, h: 3, sp: 0.85 }];
export function botInput(S, i) {
  const P = S.P[i], Lv = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)], I = { ...NOIN };
  if (S.phase === 'aim') {
    if (!P.bt) {   // la décision, une fois par lancer
      P.bs = Lv.sp * (0.7 + rnd(S) * 0.3); P.bh = Math.min(FOUL - 3, IDEAL + Math.round((rnd(S) - 0.5) * 2 * Lv.h));
      // la cible : la poche au premier lancer, sinon la quille restante la plus proche du centre
      const left = S.pins.filter(p => p.up && !p.gone); let tx = -0.07;
      if (S.roll > 0 && left.length && left.length < 10) { const c = left.reduce((a, p) => a + p.x, 0) / left.length; tx = left.reduce((a, p) => Math.abs(p.x - c) < Math.abs(a - c) ? p.x : a, 9); }
      let best = 0, be = 9, v = speedOf(P.bh);
      for (let x = -0.45; x <= 0.451; x += 0.025) { const r = ballPath(x, v, P.bs); const e = Math.abs(r.x - tx) + r.gut * 9; if (e < be) { be = e; best = x; } }
      P.bx = clamp(best + (rnd(S) - 0.5) * 2 * Lv.px, -0.45, 0.45); P.bt = 40 + ((rnd(S) * 40) | 0);
    }
    if (Math.abs(P.x - P.bx) > 0.012) I.mx = P.x > P.bx ? 0.6 : -0.6;   // la droite du joueur est vers x < 0
    else if (--P.bt <= 1) I.a = 1;;
  } else if (S.phase === 'run') { I.a = P.h < P.bh ? 1 : 0; I.mx = P.bs; }
  return I;
}
export const speedOf = h => h < 30 ? 4.5 : 6.2 + 2.6 * clamp(h / IDEAL, 0, 1.08);

function release(S, i) {
  // même un lâcher parfait n'est jamais tout à fait le même (± 4 cm aux quilles) ; un lâcher raté part nettement de travers
  const P = S.P[i], q = 1 - clamp(Math.abs(P.h - IDEAL) / 24, 0, 1), err = P.ang + (0.0022 + (1 - q) * 0.009) * (rnd(S) + rnd(S) - 1);
  S.foul = P.h > FOUL ? 1 : 0;
  Object.assign(S.ball, { x: P.x, z: -0.25, vx: Math.sin(err) * speedOf(P.h), vz: -Math.cos(err) * speedOf(P.h), s: clamp(P.spin, -1, 1), live: 1, gut: 0 });
  S.phase = 'roll'; S.t = 0; S.ev.push({ t: 'throw', i, v: speedOf(P.h), q, foul: S.foul });
}

// une étape de choc entre deux disques (masses ma, mb), e : le rebond
function collide(a, ra, ma, b, rb, mb, e) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = ra + rb; if (d >= m || d < 1e-6) return 0;
  const nx = dx / d, nz = dz / d, rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  const push = (m - d) / (1 / ma + 1 / mb); a.x -= nx * push / ma; a.z -= nz * push / ma; b.x += nx * push / mb; b.z += nz * push / mb;
  if (rv >= 0) return 0;
  const j = -(1 + e) * rv / (1 / ma + 1 / mb);
  a.vx -= j * nx / ma; a.vz -= j * nz / ma; b.vx += j * nx / mb; b.vz += j * nz / mb;
  return -rv;
}
// la boule touche la quille dorée, au premier lancer d'un jeu neuf : GOLD points de plus
function goldHit(S, p) {
  if (S.pins.indexOf(p) !== S.gold || !S.goldOn || !(S.roll === 0 || S.fresh)) return;
  S.goldOn = 0; if (!S.foul) S.P[S.turn].gold++; S.ev.push({ t: 'gold', i: S.turn, x: p.x, z: p.z });
}
function knock(S, p, v) {
  if (!p.up || v < KN) return;
  p.up = 0; const s = Math.hypot(p.vx, p.vz) || 1; p.ax = p.vx / s; p.az = p.vz / s; const k = S.pins.indexOf(p); S.ev.push({ t: 'pin', v, k });
}
function physics(S) {
  const b = S.ball, pins = S.pins;
  for (let k = 0; k < SUB; k++) {
    if (b.live) {
      ballStep(b, H);
      if (!b.gut && Math.abs(b.x) > L.LW && b.z > -L.LEN + 0.2) { b.gut = 1; b.x = Math.sign(b.x) * 0.645; b.vx = 0; S.ev.push({ t: 'gutter' }); }
      if (b.z < L.PIT) { b.live = 0; S.ev.push({ t: 'pit' }); }
      if (!b.gut) for (const p of pins) if (!p.gone) { const v = collide(b, L.BR, MB, p, p.up ? L.PR : L.FR, MP, EB); if (v) { if (p.up) S.ev.push({ t: 'hitpin', v }); goldHit(S, p); knock(S, p, v); } }
    }
    for (let a = 0; a < pins.length; a++) { const p = pins[a]; if (p.gone) continue;
      for (let c = a + 1; c < pins.length; c++) { const q = pins[c]; if (q.gone) continue; const v = collide(p, p.up ? L.PR : L.FR, MP, q, q.up ? L.PR : L.FR, MP, EP);
        if (v) { knock(S, p, v); knock(S, q, v); } } }
    for (const p of pins) { if (p.gone) continue;
      p.x += p.vx * H; p.z += p.vz * H;
      const sp = Math.hypot(p.vx, p.vz), dec = (p.up ? DU : DF) * H; if (sp > 0) { const k = Math.max(0, sp - dec) / sp; p.vx *= k; p.vz *= k; }
      if (p.z < L.PIT) p.gone = 1;
      else if (Math.abs(p.x) > L.GW) { p.x = Math.sign(p.x) * L.GW; p.vx = -p.vx * 0.5; }   // les murs (« kickbacks ») renvoient les quilles
      else if (Math.abs(p.x) > L.LW + 0.03 && p.z > -L.LEN + 0.6) { p.up = 0; p.gone = 1; }   // tombée dans la rigole
    }
  }
  for (const p of pins) if (!p.up && p.fall < 12) p.fall++;
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.turn, P = S.P[i], I = S.cfg.bot[i] ? botInput(S, i) : (ins[i] || NOIN), held = I.a || I.b || I.c;
  if (S.t > 0 && S.phase !== 'roll') S.t--;
  if (S.phase === 'aim') {
    P.z = L.START; P.h = 0;
    if (S.t <= 0) { const mx = clamp(I.mx, -1, 1);
      if (I.d) P.ang = clamp(P.ang - mx * 0.0006, -ANG, ANG); else P.x = clamp(P.x - mx * 0.008, -0.45, 0.45);   // garde tenue : on pivote sur place
      if (held && !P.pa) { S.phase = 'run'; P.h = 0; } }
  } else if (S.phase === 'run') {
    P.h++; P.spin = clamp(I.mx, -1, 1); P.z = L.START - P.h * 0.042;
    if (!held || P.h >= 120) { if (P.h < 12) { S.phase = 'aim'; S.t = 10; } else release(S, i); }
  } else if (S.phase === 'roll') {
    physics(S); S.t++;
    const moving = S.pins.some(p => !p.gone && Math.hypot(p.vx, p.vz) > 0.05);
    if ((!S.ball.live && !moving && S.t > 30) || S.t > 60 * 7) result(S);
  } else if (S.phase === 'result') {
    if (S.t <= 0) next(S);
  }
  P.pa = held;
  return S;
}
// le compte des quilles tombées
function result(S) {
  const P = S.P[S.turn], down = S.pins.filter(p => !p.up || p.gone).length, before = S.roll === 0 || S.fresh ? 0 : 10 - S.left;
  const n = S.foul ? 0 : down - before;
  P.rolls.push(n); S.last = n; S.left = 10 - down;
  const first = S.roll === 0 || S.fresh;
  const kind = first && n === 10 ? 'strike' : !first && n + before === 10 && !S.foul ? 'spare' : n === 0 ? (S.ball.gut ? 'gutter' : 'zero') : 'pins';
  S.ev.push({ t: 'result', i: S.turn, n, kind, foul: S.foul, split: first && isSplit(S) ? 1 : 0 });
  S.kind = kind; S.phase = 'result'; S.t = kind === 'strike' || kind === 'spare' ? 190 : 110;   // le temps de fêter ça
}
// un « split » : la quille de tête tombée, et deux groupes de quilles debout séparés par un trou
function isSplit(S) {
  const up = S.pins.map((p, k) => p.up && !p.gone ? k : -1).filter(k => k >= 0); if (S.pins[0].up || up.length < 2) return false;
  const xs = up.map(k => PINS[k][0]).sort((a, b) => a - b); for (let k = 1; k < xs.length; k++) if (xs[k] - xs[k - 1] > 0.31) return true; return false;
}
function next(S) {
  const P = S.P[S.turn], last = S.fr === S.cfg.frames - 1, k = S.kind, F = frameRolls(P.rolls, S.cfg.frames)[S.fr] || [];
  let done;
  if (!last) done = k === 'strike' || F.length >= 2;
  else { const [a = 0, b = 0] = F; done = F.length === 3 || (F.length === 2 && a + b < 10); }
  if (!done) {   // deuxième lancer : on enlève les quilles tombées (ou on remet tout dans la dernière frame après un abat ou une réserve)
    const full = last && (k === 'strike' || k === 'spare');
    if (full) { resetPins(S); S.fresh = 1; } else { S.pins.forEach(p => { if (!p.up || p.gone) p.gone = 1; else { p.vx = p.vz = 0; } }); S.fresh = 0; }
    S.roll++; S.phase = 'aim'; S.t = 50; P.ang = 0; P.z = L.START; P.bt = 0; S.ball.live = 0; S.goldOn = full ? 1 : 0; S.ev.push({ t: 'sweep', full: full ? 1 : 0 });
    return;
  }
  // frame finie : au suivant
  resetPins(S); S.fresh = 0; S.roll = 0; S.ball.live = 0; P.bt = 0; P.ang = 0;
  if (S.turn === 1) S.fr++;
  S.turn = 1 - S.turn; S.P[S.turn].bt = 0;
  if (S.fr >= S.cfg.frames) { const t = totals(S); S.phase = 'over'; S.winner = t[0] === t[1] ? -1 : t[0] > t[1] ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); return; }
  S.phase = 'aim'; S.t = 60; S.ev.push({ t: 'sweep', full: 1, turn: S.turn });
}
