// Le concours à trois points : la simulation, sans dessin. Cinq chariots de cinq ballons autour de la ligne à 3 points (les deux
// coins, les deux ailes, le haut), 60 secondes. Un ballon rentré vaut 1 point, le dernier de chaque chariot (le ballon tricolore)
// en vaut 2 : 30 au plus. Chacun tire à son tour (1, 2 ou 3 manches chacun), le plus de points gagne.
// Tirer : maintenir A, le joueur prend le ballon et saute ; lâcher au sommet du saut (la jauge au vert). Plus on lâche loin du
// sommet, plus le tir est court (trop tôt) ou long (trop tard). On peut aussi enchaîner vite : le ballon suivant est prêt plus tôt.
import { NOIN, clamp, rnd } from '../core.js';

// RIM : rayon du cercle ; BR : rayon du ballon ; APEX : images de la prise au sommet du saut ; WIN : images autour du sommet
// où le tir part bien ; TIME : la manche ; MOVE : images pour aller au chariot suivant ; GET : prendre le ballon
export const B = { RIM: 0.2286, BR: 0.12, HOOP: 3.05, APEX: 24, WIN: 3, TIME: 60 * 60, MOVE: 110, GET: 40, LAND: 18, FLY: 60, RES: 150, LAT: 0.06 };
// les chariots : l'angle autour du panier (0 : en face) et la distance de tir
export const RACKS = [[-Math.PI / 2, 6.75], [-Math.PI / 4, 7.24], [0, 7.24], [Math.PI / 4, 7.24], [Math.PI / 2, 6.75]];
export const spot = r => { const [a, d] = RACKS[r]; return [Math.sin(a) * d, -Math.cos(a) * d + 1.2]; };   // le panier en (0, 1,2) ; z < 0 vers le terrain

export function newMatch(cfg) {
  const N = [1, 2, 3].includes(cfg.len) ? cfg.len : 2;
  const S = { sport: 'hoops', f: 0, rng: cfg.seed | 0, cfg: { n: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ rounds: [], tot: 0, made: 0, shots: 0 })), cur: 0, round: 0, winner: -1, ev: [], shots: [] };
  S.cur = rnd(S) < 0.5 ? 0 : 1; S.first = S.cur; newRound(S); return S;
}
export const need = S => S.cfg.n;
function newRound(S) { Object.assign(S, { phase: 'ready', t: 0, clock: B.TIME, rack: 0, ball: 0, hold: 0, pts: 0, rackRes: [[], [], [], [], []], shots: [], bp: null }); }
// où en est le saut : 0 au sol, 1 au sommet
export const jumpH = hold => { const p = hold / B.APEX; return p <= 1 ? Math.sin(p * Math.PI / 2) : Math.max(0, Math.cos((p - 1) * Math.PI / 1.4)); };

// ——— l'ordinateur : il lâche près du sommet, plus ou moins juste selon son niveau ; il ne traîne pas ———
const LV = [{ err: 14.5, wait: 16 }, { err: 11, wait: 10 }, { err: 8.8, wait: 6 }, { err: 5.6, wait: 3 }];   // err : écart au sommet en images (le vert fait ±3)
function bot(S) {
  const L = LV[clamp(S.cfg.lvl[S.cur] | 0, 0, 3)], I = { ...NOIN };
  if (S.phase === 'ready') { if (S.t > 40) I.a = 1; return I; }
  if (S.phase !== 'shoot') return I;
  if (!S.bp) S.bp = { at: B.APEX + Math.round((rnd(S) - 0.5) * 2 * L.err), w: L.wait };
  if (S.hold === 0 && S.t < S.bp.w) return I;
  I.a = S.hold < S.bp.at ? 1 : 0;
  return I;
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.cur, I = S.cfg.bot[i] ? bot(S) : (ins[i] || NOIN), L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)];
  if (S.phase !== 'res') S.t++;
  // les ballons en l'air arrivent au panier
  for (const s of S.shots) if (!s.done && S.f >= s.at) { s.done = 1; S.ev.push({ t: s.made ? (s.swish ? 'swish' : 'in') : 'miss', rim: s.rim, money: s.money, i }); }
  if (S.phase === 'ready') { if ((I.a && !S.pa) || S.t > 600) { S.phase = 'get'; S.t = 0; S.ev.push({ t: 'start', i }); } }
  else if (S.phase === 'get') { tick(S); if (S.t >= B.GET) { S.phase = 'shoot'; S.t = 0; S.hold = 0; S.bp = null; } }
  else if (S.phase === 'shoot') {
    tick(S);
    if (I.a) { S.hold++; if (S.hold === 1) S.ev.push({ t: 'jump' }); if (S.hold > B.APEX * 2.2) shoot(S, I, L); }
    else if (S.hold > 0) shoot(S, I, L);
  } else if (S.phase === 'move') { tick(S); if (S.t >= B.MOVE) { S.phase = 'get'; S.t = 0; } }
  else if (S.phase === 'end') { if (S.shots.every(s => s.done)) { S.phase = 'res'; S.t = B.RES; endRound(S); } }
  else if (S.phase === 'res') { if (--S.t <= 0) next(S); }
  S.pa = I.a;
  return S;
}
function tick(S) { if (--S.clock <= 0) { S.clock = 0; S.phase = 'end'; S.t = 0; S.ev.push({ t: 'buzzer' }); } }
// le tir : l'écart au sommet donne la longueur, un peu de hasard sur le côté ; on décide tout de suite s'il rentre
function shoot(S, I, L) {
  const e = (S.hold - B.APEX) / B.WIN, [, d] = RACKS[S.rack], money = S.ball === 4;
  // dans le vert (|e| <= 1) le ballon rentre toujours ; au-delà, il s'écarte vite (cercle, puis à côté)
  const ae = Math.abs(e), long = Math.sign(e) * (ae <= 1 ? ae * 0.05 : 0.05 + (ae - 1) * 0.2) * (d / 7) + (rnd(S) - 0.5) * 0.04;
  const lat = (rnd(S) - 0.5) * 2 * (ae <= 1 ? 0.045 : 0.045 + (ae - 1) * 0.04);
  const off = Math.hypot(long, lat), room = B.RIM - B.BR;   // le ballon passe si son centre reste dans le cercle moins son rayon
  let made = off < room, rim = 0;
  if (!made && off < room + 0.09) { rim = 1; made = rnd(S) < 0.42 - (off - room) * 3.5; }   // il touche le cercle : il roule dedans… ou dehors
  const swish = made && off < room * 0.45;
  const sh = { rack: S.rack, ball: S.ball, long, lat, made, rim, swish, money, at: S.f + B.FLY, done: 0 }; S.shots.push(sh);
  const P = S.P[S.cur]; P.shots++; if (made) { P.made++; S.pts += money ? 2 : 1; }
  S.rackRes[S.rack].push(made ? (money ? 2 : 1) : 0);
  S.ev.push({ t: 'shot', e, money, h: jumpH(S.hold) });
  S.hold = 0; S.ball++; S.bp = null;
  if (S.ball >= 5) { S.ball = 0; S.rack++; if (S.rack >= 5) { S.phase = 'end'; S.t = 0; S.clock = Math.max(0, S.clock); return; } S.phase = 'move'; S.t = -B.LAND; }
  else { S.phase = 'get'; S.t = -B.LAND; }   // il retombe avant de reprendre un ballon
}
function endRound(S) { const P = S.P[S.cur]; P.rounds.push(S.pts); P.tot += S.pts; S.ev.push({ t: 'round', i: S.cur, pts: S.pts }); }
function next(S) {
  if (S.cur !== S.first) S.round++;
  if (S.round >= S.cfg.n) { const [a, b] = S.P, w = a.tot === b.tot ? (a.rounds.at(-1) >= b.rounds.at(-1) ? 0 : 1) : a.tot > b.tot ? 0 : 1; S.phase = 'over'; S.winner = w; S.ev.push({ t: 'over', w }); return; }
  S.cur = 1 - S.cur; newRound(S); S.ev.push({ t: 'turn', i: S.cur });
}
