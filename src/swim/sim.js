// La natation, 50 m nage libre : la simulation, sans dessin. Le bassin va de x = 0 (plots) à x = 50 (mur d'arrivée). « À vos marques »,
// « Prêts », puis le bip : plonger avant, c'est un faux départ (le deuxième fait perdre la course). Après le plongeon on glisse sous
// l'eau : on choisit quand remonter (A), au moment où la glisse ralentit jusqu'à la vitesse de nage. Puis on nage : un appui sur A à
// chaque bras, dans le rythme. On choisit son allure (↑ ↓) : Souple, Rapide ou Sprint. Plus l'allure est vive, plus on va vite, mais
// l'énergie se vide ; à vide, on peine à l'allure souple jusqu'à en avoir repris un quart. La course se gagne en gardant de quoi
// sprinter à la fin.
import { NOIN, clamp, rnd } from '../core.js';

// TEMPO : images entre deux bras, vitesse, énergie dépensée par seconde (négatif : on récupère) ; WIN : la zone verte (± images) ;
// TOP : ± images pour un bras parfait ; SURF : la vitesse de glisse où remonter est parfait ; LATE : la profondeur max de la glisse (m)
export const R = { L: 50, MARKS: 100, SET: [45, 150], WIN: 8, TOP: 3, DIVE: 3.4, SURF: 2.3, LATE: 15, TIRED: 0.8, BACK: 0.25, END: 220,
  TEMPO: [{ per: 40, v: 2.02, e: -0.03 }, { per: 32, v: 2.26, e: 0.014 }, { per: 26, v: 2.5, e: 0.07 }] };
export const NAMES = ['Souple', 'Rapide', 'Sprint'];

export function newMatch(cfg) {
  const N = [1, 3, 5].includes(cfg.len) ? cfg.len : 3;
  const S = { sport: 'swim', f: 0, rng: cfg.seed | 0, cfg: { races: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ wins: 0, times: [], fsT: 0, strokes: 0, good: 0 })), race: 0, phase: 'marks', t: R.MARKS, gun: -1, winner: -1, rw: -1, ev: [] };
  newRace(S); return S;
}
function newRace(S) {
  S.phase = 'marks'; S.t = R.MARKS; S.gun = -1; S.rw = -1;
  for (const p of S.P) Object.assign(p, { x: 0, v: 0, go: 0, rt: -1, ft: -1, swim: 0, nx: 0, ls: 0, last: -1, q: 0.8, en: 1, ex: 0, tempo: 1, pa: 0, pmz: 0, bk: 0, bn: 0, br: 0 });
}
export const need = S => Math.ceil(S.cfg.races / 2);
// l'allure en cours : à vide (ex), on nage souple et en peinant
export const tempoOf = P => P.ex ? 0 : P.tempo;
const target = P => R.TEMPO[tempoOf(P)].v * (P.ex ? R.TIRED : 1) * (0.55 + 0.45 * P.q);

// ——— l'ordinateur : sa justesse dans le rythme, sa réaction au bip, quand il remonte, quand il lance le sprint ———
// te : erreur de rythme (images) ; surf : erreur sur la vitesse de remontée ; plan : 0 souple, 1 rapide puis sprint tard, 2-3 sprint calculé
const LV = [{ te: 9, rt: [18, 28], fs: 0.02, surf: 0.5, plan: 0 }, { te: 7, rt: [15, 22], fs: 0.03, surf: 0.35, plan: 1 }, { te: 6, rt: [12, 18], fs: 0.04, surf: 0.22, plan: 2 }, { te: 4.6, rt: [11, 17], fs: 0.05, surf: 0.16, plan: 3 }];
function bot(S, i) {
  const P = S.P[i], L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)], I = { ...NOIN };
  if (S.phase === 'set' && !P.bk) { P.bk = 1; P.bfs = rnd(S) < L.fs ? S.f + 10 + ((rnd(S) * (S.t - 10)) | 0) : -1; P.brt = L.rt[0] + ((rnd(S) * (L.rt[1] - L.rt[0])) | 0); P.bsv = R.SURF + (rnd(S) - 0.5) * 2 * L.surf; }
  if (S.phase === 'set' && P.bfs > 0 && S.f >= P.bfs) { I.a = 1; P.bfs = -1; }
  if (S.phase !== 'race' || P.ft >= 0) return I;
  if (!P.go) { if (S.f - S.gun >= P.brt) I.a = 1; return I; }
  if (!P.swim) { if (P.x > 3.6 && P.v <= P.bsv && !P.pa) I.a = 1; return I; }
  // l'allure : le débutant reste souple puis rapide ; les autres nagent rapide et sprintent quand l'énergie restante suffit pour finir
  const left = R.L - P.x, sprintFor = P.en / R.TEMPO[2].e * R.TEMPO[2].v;
  const want = L.plan === 0 ? (left < 12 ? 1 : 0) : L.plan === 1 ? (left < 9 ? 2 : 1) : (left < sprintFor * (L.plan === 2 ? 0.75 : 0.9) ? 2 : 1);
  if (want !== P.tempo && !P.pmz) I.mz = want > P.tempo ? -1 : 1;
  if (P.bn <= P.ls) P.bn = P.nx + Math.round((rnd(S) + rnd(S) - 1) * L.te * 1.6);   // quand il compte poser le prochain bras
  if (S.f >= P.bn && !P.pa) I.a = 1;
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
    for (const i of [0, 1]) { const P = S.P[i]; if (I[i].a && !P.pa) { falseStart(S, i); break; } }
    if (S.phase === 'set' && S.t <= 0) { S.phase = 'race'; S.gun = S.f; S.ev.push({ t: 'gun' }); }
  } else if (S.phase === 'race') {
    for (const i of [0, 1]) swim(S, i, I[i]);
    const [a, b] = S.P;
    if (a.ft >= 0 && b.ft >= 0) endRace(S, a.ft < b.ft || (a.ft === b.ft && a.rt <= b.rt) ? 0 : 1, 'time');
    else if ((a.ft >= 0 || b.ft >= 0) && (S.f - S.gun) / 60 - Math.min(...[a.ft, b.ft].filter(t => t >= 0)) > 6) endRace(S, a.ft >= 0 ? 0 : 1, 'time');
  } else if (S.phase === 'done') {
    for (const P of S.P) { P.v = Math.max(0, P.v - 1.5 / 60); if (P.ft < 0) P.x = Math.min(R.L, P.x + P.v / 60); }
    if (S.t <= 0) {
      if (S.P[S.rw].wins >= need(S)) { S.phase = 'over'; S.winner = S.rw; S.ev.push({ t: 'over', w: S.winner }); }
      else { S.race++; newRace(S); S.ev.push({ t: 'next', race: S.race }); }
    }
  }
  for (const i of [0, 1]) { S.P[i].pa = I[i].a; S.P[i].pmz = Math.round(I[i].mz || 0); }
  return S;
}

function swim(S, i, I) {
  const P = S.P[i], h = 1 / 60, press = I.a && !P.pa, mz = Math.round(I.mz || 0);
  if (P.ft >= 0) { P.v = Math.max(0, P.v - 1.5 * h); return; }
  if (!P.go) { if (press) { P.go = 1; P.rt = S.f - S.gun; P.v = R.DIVE; S.ev.push({ t: 'go', i, rt: P.rt }); } return; }
  if (mz && mz !== P.pmz) { const t = clamp(P.tempo - mz, 0, 2); if (t !== P.tempo) { P.tempo = t; S.ev.push({ t: 'tempo', i, v: t }); } }   // ↑ : plus vite
  if (!P.swim) {   // le plongeon puis la glisse sous l'eau : elle ralentit ; remonter trop tôt ou trop tard coûte de la vitesse
    P.v = Math.max(1.2, P.v - (P.x < 3.4 ? 0.3 : 0.75) * h);
    if ((press && P.x > 3.6) || P.x >= R.LATE) {
      const err = Math.abs(P.v - R.SURF); P.swim = 1; P.nx = S.f + 10; P.ls = S.f; P.q = clamp(1 - err * 0.9, 0.45, 1);
      S.ev.push({ t: 'surface', i, k: P.x >= R.LATE ? 'late' : err < 0.15 ? 'top' : P.v > R.SURF ? 'early' : 'late' });
    }
  } else {
    const per = R.TEMPO[tempoOf(P)].per;
    if (press) {
      const d = S.f - P.nx; let q, k;
      if (Math.abs(d) <= R.TOP) { q = 1; k = 'top'; }
      else if (Math.abs(d) <= R.WIN) { q = 1 - 0.25 * (Math.abs(d) - R.TOP) / (R.WIN - R.TOP); k = 'ok'; }
      else if (d < 0) { q = 0.35; k = 'early'; }   // trop tôt : le bras « patine »
      else { q = 0.5; k = 'late'; }
      P.q = P.q * 0.5 + q * 0.5; P.ls = S.f; P.nx = S.f + per; P.last = 1 - Math.max(0, P.last); P.strokes++; if (q >= 0.75) P.good++;
      S.ev.push({ t: 'stroke', i, k, arm: P.last });
    } else if (S.f > P.nx + R.WIN) { P.q = Math.max(0.2, P.q - 0.01); }   // le bras attend : on ralentit
    P.en = clamp(P.en - R.TEMPO[tempoOf(P)].e * h, 0, 1);
    if (!P.ex && P.en <= 0) { P.ex = 1; S.ev.push({ t: 'empty', i }); }
    else if (P.ex && P.en >= R.BACK) { P.ex = 0; S.ev.push({ t: 'back', i }); }
  }
  const vt = P.swim ? target(P) : P.v;
  if (P.swim) P.v += (vt - P.v) * Math.min(1, h * 2.2);
  const x0 = P.x; P.x += P.v * h;
  if (P.x >= R.L) { const k = (R.L - x0) / (P.x - x0 || 1); P.x = R.L; P.ft = Math.round((S.f - 1 + k - S.gun) / 60 * 100) / 100; S.ev.push({ t: 'finish', i, ft: P.ft }); }
}
