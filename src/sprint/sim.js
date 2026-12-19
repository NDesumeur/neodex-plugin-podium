// Le 100 m : la simulation, sans dessin. La piste va de x = 0 (départ) à x = 100 (arrivée). « À vos marques », « Prêts », puis le coup
// de pistolet à un moment imprévisible : partir avant, c'est un faux départ (le deuxième fait perdre la course). On court en tapant
// deux touches l'une après l'autre (A puis B, ou ← puis →) : plus la cadence est rapide, plus le coureur va vite ; deux fois la même
// touche ne compte pas. Sur la fin, le plongeon (LB ou Maj) au bon moment fait gagner quelques centimètres, trop tôt il fait ralentir.
// Plusieurs courses : le premier à en gagner la majorité l'emporte.
import { NOIN, clamp, rnd } from '../core.js';

// VMAX : la vitesse de pointe (m/s) à la cadence idéale BEST (images entre deux appuis) ; ACC : l'accélération (m/s²) ; DIP : le plongeon
export const R = { L: 100, MARKS: 100, SET: [45, 150], VMAX: 11.8, BEST: 5, ACC: 6.2, DRAG: 3.2, DIP: [0.4, 2.6], DIPG: 0.3, END: 200 };

export function newMatch(cfg) {
  const N = [1, 3, 5].includes(cfg.len) ? cfg.len : 3;
  const S = { sport: 'sprint', f: 0, rng: cfg.seed | 0, cfg: { races: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ wins: 0, times: [], fsT: 0 })), race: 0, phase: 'marks', t: R.MARKS, gun: -1, winner: -1, rw: -1, ev: [] };
  newRace(S); return S;
}
function newRace(S) {
  S.phase = 'marks'; S.t = R.MARKS; S.gun = -1; S.rw = -1;
  for (const p of S.P) Object.assign(p, { x: 0, v: 0, last: -1, lf: 0, ema: 30, pa: 0, pb: 0, pd: 0, go: 0, rt: -1, ft: -1, dipX: -1, slow: 0, bk: 0, bn: 0 });
}
export const need = S => Math.ceil(S.cfg.races / 2);

// ——— l'ordinateur : sa cadence, sa réaction au pistolet, parfois un faux départ, et son plongeon ———
const LV = [{ iv: 8.6, rt: [17, 27], fs: 0.02, dip: 0.3 }, { iv: 7.3, rt: [13, 21], fs: 0.03, dip: 0.5 }, { iv: 6.3, rt: [10, 16], fs: 0.04, dip: 0.75 }, { iv: 5.6, rt: [8, 13], fs: 0.05, dip: 0.9 }];
function bot(S, i) {
  const P = S.P[i], L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)], I = { ...NOIN };
  if (S.phase === 'set' && !P.bk) { P.bk = 1; P.bfs = rnd(S) < L.fs ? S.f + 10 + ((rnd(S) * (S.t - 10)) | 0) : -1; P.brt = L.rt[0] + ((rnd(S) * (L.rt[1] - L.rt[0])) | 0); P.bdip = R.L - (rnd(S) < L.dip ? 1 + rnd(S) * 1.2 : 4 + rnd(S) * 3); }
  if (S.phase === 'set' && P.bfs > 0 && S.f >= P.bfs) { I.a = 1; P.bfs = -1; }
  if (S.phase === 'race' && P.ft < 0) {
    if (!P.go) { if (S.f - S.gun >= P.brt) I.a = 1; }
    else {
      if (S.f >= P.bn) { P.bn = S.f + Math.max(3, Math.round(L.iv + (rnd(S) - 0.5) * 2.4)); P.bt = S.f + 2; P.bkey = P.last === 0 ? 1 : 0; }
      if (S.f < P.bt) I[P.bkey ? 'b' : 'a'] = 1;
      if (P.x >= P.bdip && P.dipX < 0) I.d = 1;
    }
  }
  return I;
}

function falseStart(S, i) {
  const P = S.P[i]; P.fsT++;
  S.ev.push({ t: 'false', i, n: P.fsT });
  if (P.fsT >= 2) { endRace(S, 1 - i, 'fs'); return; }
  newRace(S);
}
function endRace(S, w, why) {
  S.rw = w; S.P[w].wins++; S.phase = 'done'; S.t = R.END;
  for (const p of S.P) p.times.push(p.ft >= 0 ? p.ft : null);
  S.ev.push({ t: 'win', i: w, why, ft: S.P.map(p => p.ft) });
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const I = [0, 1].map(i => S.cfg.bot[i] ? bot(S, i) : (ins[i] || NOIN));
  if (S.t > 0) S.t--;
  if (S.phase === 'marks') { if (S.t <= 0) { S.phase = 'set'; S.t = R.SET[0] + ((rnd(S) * (R.SET[1] - R.SET[0])) | 0); S.ev.push({ t: 'set' }); } }
  else if (S.phase === 'set') {
    for (const i of [0, 1]) { const P = S.P[i], tap = (I[i].a && !P.pa) || (I[i].b && !P.pb); if (tap) { falseStart(S, i); break; } }
    if (S.phase === 'set' && S.t <= 0) { S.phase = 'race'; S.gun = S.f; S.ev.push({ t: 'gun' }); }
  } else if (S.phase === 'race') {
    for (const i of [0, 1]) run(S, i, I[i]);
    const [a, b] = S.P;
    if (a.ft >= 0 && b.ft >= 0) endRace(S, a.ft < b.ft || (a.ft === b.ft && a.rt <= b.rt) ? 0 : 1, 'time');
    else if ((a.ft >= 0 || b.ft >= 0) && (S.f - S.gun) / 60 - Math.min(...[a.ft, b.ft].filter(t => t >= 0)) > 4) endRace(S, a.ft >= 0 ? 0 : 1, 'time');
  } else if (S.phase === 'done') {
    for (const i of [0, 1]) coast(S.P[i]);
    if (S.t <= 0) {
      if (S.P[S.rw].wins >= need(S)) { S.phase = 'over'; S.winner = S.rw; S.ev.push({ t: 'over', w: S.winner }); }
      else { S.race++; newRace(S); S.ev.push({ t: 'next', race: S.race }); }
    }
  }
  for (const i of [0, 1]) { S.P[i].pa = I[i].a; S.P[i].pb = I[i].b; S.P[i].pd = I[i].d; }
  return S;
}
// après la ligne : le coureur ralentit
function coast(P) { P.v = Math.max(0, P.v - 5 / 60); P.x += P.v / 60; }

function run(S, i, I) {
  const P = S.P[i], h = 1 / 60;
  if (P.ft >= 0) { coast(P); return; }
  const ka = I.a && !P.pa, kb = I.b && !P.pb, key = ka ? 0 : kb ? 1 : -1;
  if (key >= 0) {
    if (!P.go) { P.go = 1; P.rt = S.f - S.gun; P.last = key; P.lf = S.f; P.ema = 9; S.ev.push({ t: 'go', i, rt: P.rt }); }
    else if (key !== P.last) { const d = S.f - P.lf; P.ema = P.ema * 0.6 + d * 0.4; P.last = key; P.lf = S.f; S.ev.push({ t: 'tap', i }); }
  }
  if (!P.go) return;
  // la cadence du moment : la moyenne des derniers appuis, ou le temps depuis le dernier si l'on s'arrête de taper
  const iv = Math.max(P.ema, S.f - P.lf), vt = R.VMAX * clamp(R.BEST / iv, 0, 1) * (P.slow ? 0.82 : 1);
  P.v = vt > P.v ? Math.min(vt, P.v + R.ACC * h * (1 - P.v / (R.VMAX * 1.15))) : Math.max(vt, P.v - R.DRAG * h);
  if (I.d && !P.pd && P.dipX < 0) { P.dipX = P.x; if (R.L - P.x > R.DIP[1]) { P.slow = 1; S.ev.push({ t: 'dip', i, ok: 0 }); } else S.ev.push({ t: 'dip', i, ok: 1 }); }
  // le plongeon réussi : le buste passe la ligne un peu avant les pieds
  const lean = P.dipX >= 0 && R.L - P.dipX >= R.DIP[0] && R.L - P.dipX <= R.DIP[1] ? R.DIPG : 0;
  const x0 = P.x; P.x += P.v * h;
  if (P.x + lean >= R.L) { const k = (R.L - lean - x0) / (P.x - x0 || 1); P.ft = Math.round((S.f - 1 + k - S.gun) / 60 * 100) / 100; S.ev.push({ t: 'finish', i, ft: P.ft }); }
}
