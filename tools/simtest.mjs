// Test sans dessin : des matchs de tennis bot contre bot à chaque niveau. Vérifie qu'ils finissent, que les échanges durent,
// que les points arrivent de toutes les façons, et que deux calculs de la même partie donnent la même empreinte.
//   node tools/simtest.mjs
import { newMatch, step, predict } from '../src/tennis/sim.js';
import { stateHash, NOIN } from '../src/core.js';
let bad = 0;
for (const lv of [[0, 0], [1, 1], [2, 2], [3, 3], [1, 3]]) {
  const S = newMatch({ seed: 1234 + lv[0] * 7 + lv[1], games: 3, bot: [1, 1], lvl: lv });
  const why = {}, rallies = []; let f = 0, hits = 0, rally = 0;
  while (S.phase !== 'over' && f < 60 * 60 * 30) {
    step(S, [NOIN, NOIN]); f++;
    for (const e of S.ev) { if (e.t === 'point') { why[e.why] = (why[e.why] || 0) + 1; rallies.push(S.rally); } if (e.t === 'hit') hits++; }
  }
  const avg = rallies.reduce((a, b) => a + b, 0) / (rallies.length || 1);
  console.log(`niveaux ${lv} : ${S.phase === 'over' ? 'fini' : 'PAS FINI'} en ${(f / 60 / 60).toFixed(1)} min, jeux ${S.games}, ${rallies.length} points, échange moyen ${avg.toFixed(1)}, plus long ${S.st.longest}, vitesse max ${(S.st.maxV[0] * 3.6).toFixed(0)} km/h`, why);
  if (S.phase !== 'over' || avg < 1.2) bad++;
}
// la même partie deux fois : même empreinte
const run = () => { const S = newMatch({ seed: 99, games: 2, bot: [1, 1], lvl: [2, 1] }); for (let i = 0; i < 6000; i++) step(S, [NOIN, NOIN]); return stateHash(S); };
if (run() !== run()) { console.log('ÉCHEC : deux calculs différents'); bad++; } else console.log('même partie, même empreinte : ok');
process.exitCode = bad ? 1 : 0;
// la boxe et le bowling : des matchs entre ordis qui se terminent, et la même empreinte deux fois
import * as BX from '../src/boxe/sim.js';
import * as BW from '../src/bowling/sim.js';
import * as PN from '../src/penalty/sim.js';
import * as AC from '../src/archery/sim.js';
import * as SP from '../src/sprint/sim.js';
import * as GO from '../src/golf/sim.js';
import * as BS from '../src/baseball/sim.js';
import * as SW from '../src/swim/sim.js';
import * as TP from '../src/trap/sim.js';
import * as PO from '../src/pool/sim.js';
import * as PT from '../src/petanque/sim.js';
import * as HP from '../src/hoops/sim.js';
for (const [nm, M, len] of [['boxe', BX, 3], ['bowling', BW, 5], ['tirs au but', PN, 5], ['tir à l\'arc', AC, 6], ['100 m', SP, 3], ['golf', GO, 3], ['baseball', BS, 2], ['natation', SW, 3], ['tir au pigeon', TP, 10], ['billard', PO, 2], ['pétanque', PT, 9], ['basket', HP, 2]]) for (const lv of [[0, 0], [3, 3]]) {
  const S = M.newMatch({ seed: 77 + lv[0], len, bot: [1, 1], lvl: lv }); let f = 0;
  while (S.phase !== 'over' && f < 60 * 60 * 20) { M.step(S, [NOIN, NOIN]); f++; }
  console.log(`${nm} niveaux ${lv} : ${S.phase === 'over' ? 'fini' : 'PAS FINI'} en ${(f / 3600).toFixed(1)} min, gagnant ${S.winner}`, nm === 'bowling' ? BW.totals(S) : M === PN ? PN.goals(S) : M === AC ? AC.total(S) : M === SP ? S.P.map(p => p.times.join('/')) : M === GO ? S.P.map(p => p.card.join('/')) : M === BS ? BS.runs(S) : S.why);
  if (S.phase !== 'over') bad++;
  const run2 = () => { const A = M.newMatch({ seed: 5, len, bot: [1, 1], lvl: [2, 1] }); for (let i = 0; i < 4000; i++) M.step(A, [NOIN, NOIN]); return stateHash(A); };
  if (run2() !== run2()) { console.log('ÉCHEC : ' + nm + ' deux calculs différents'); bad++; }
}
// marteler une seule touche ne doit jamais battre le Champion
for (const k of ['a', 'b', 'c', 'e']) { let w = 0; for (let s = 1; s <= 10; s++) { const S = BX.newMatch({ seed: s * 77, len: 3, bot: [0, 1], lvl: [1, 3] });
  for (let f = 0; S.phase !== 'over' && f < 40000; f++) BX.step(S, [{ ...NOIN, mz: -1, [k]: f % 8 < 3 ? 1 : 0 }, NOIN]); w += S.winner === 0; }
  if (w > 1) { console.log('ÉCHEC boxe : la touche', k, 'martelée gagne', w, '/ 10'); bad++; } }
// l'élan : pas de coup de feu sans jauge pleine, un seul par jauge, et le tennis joué comme l'aide le dit ne tape presque jamais dans le vide
const ok = (c, m) => { if (!c) { console.log('ÉCHEC', m); bad++; } };
for (const M of [BX]) { const S = M.newMatch({ seed: 3, bot: [0, 0] }), F = [{ ...NOIN, s: 1 }, NOIN]; let n = 0; const go = k => { for (; k--;) { M.step(S, [k % 4 < 2 ? F[0] : NOIN, NOIN]); n += S.ev.filter(e => e.t === 'fire').length; } };
  S.P[0].el = 0; go(260); S.P[0].el = 99; go(40); ok(n === 0, S.sport + ' : coup de feu sans élan'); S.P[0].el = 100; go(40); ok(n === 1 && S.P[0].el < 100, S.sport + ' : ' + n + ' coups de feu pour une jauge'); }
{ const S = BX.newMatch({ seed: 1, bot: [0, 0] }), [A, B] = S.P; S.phase = 'fight'; A.z = 0.6; B.z = -0.6;   // une esquive réussie arme un contre plus fort
  for (let f = 0, I; f < 40; f++) { I = [f < 2 ? { ...NOIN, a: 1 } : NOIN, f >= 2 && f < 6 ? { ...NOIN, d: 1, mx: 1 } : NOIN]; BX.step(S, I); } ok(B.adv > 0, "boxe : l'esquive ne donne pas de contre"); }
{ let wh = 0, n = 0; for (let s = 1; s <= 4; s++) { const S = newMatch({ seed: s * 7, games: 1, bot: [0, 1], lvl: [1, 1] }); let h = 0;
  for (let f = 0; S.phase !== 'over' && f < 40000; f++) { const I = { ...NOIN }, p = predict(S, 0);
    if (S.phase === 'serve' && S.server === 0) { if (S.t <= 0) I.a = S.srv === 'ready' ? (f % 6 < 3 ? 1 : 0) : S.ball.vy < 0.5 ? (f % 4 < 2 ? 1 : 0) : 0; }
    else if (S.phase === 'rally' && p && !S.P[0].sw) { if (p.k > 10) { I.a = I.m = 1; h++; } else if (h) { I.f = 2; I.m = 1; h = 0; } } else h = 0;
    step(S, [I, NOIN]); for (const e of S.ev) { if (e.i === 0 && e.t === 'whiff') wh++; if (e.i === 0 && e.t === 'hit' && e.type !== 'service') n++; } } }
  console.log('tennis, relâché au vert :', n, 'frappes,', wh, 'dans le vide'); ok(n > 10 && wh <= n * 0.1, 'tennis : trop de coups dans le vide'); }
{ const S = BW.newMatch({ seed: 4, len: 3 }); S.P[0].rolls = [10, 10, 10, 10, 10]; S.P[0].gold = 2; ok(BW.totals(S)[0] === 90 + 2 * BW.GOLD, 'bowling : la quille dorée ne compte pas'); }
{ const S = SP.newMatch({ seed: 4, len: 3, bot: [0, 1], lvl: [0, 1] }); let n = 0; while (S.phase !== 'set') SP.step(S, [NOIN, NOIN]);
  SP.step(S, [{ ...NOIN, a: 1 }, NOIN]); ok(S.phase === 'marks' && S.P[0].fsT === 1, '100 m : un faux départ relance la course');
  while (S.phase !== 'set') SP.step(S, [NOIN, NOIN]); SP.step(S, [NOIN, NOIN]); SP.step(S, [{ ...NOIN, b: 1 }, NOIN]); ok(S.phase === 'done' && S.rw === 1 && S.P[1].wins === 1, '100 m : deux faux départs font perdre la course'); }
{ ok(AC.score(0) === 10 && AC.score(0.0609) === 10 && AC.score(0.061) === 9 && AC.score(0.6) === 1 && AC.score(0.62) === 0, 'tir à l\'arc : barème de la cible');
  const S = AC.newMatch({ seed: 2, len: 3, bot: [0, 0] }); S.P[0].sc = [10, 10, 10]; S.P[1].sc = [10, 10, 10]; S.P[0].hits = S.P[1].hits = []; S.turn = 1; S.phase = 'result'; S.t = 1; AC.step(S, [NOIN, NOIN]);
  ok(S.so === 1 && S.phase === 'aim', 'tir à l\'arc : pas de barrage à égalité'); }
{ const S = PN.newMatch({ seed: 2, len: 3, bot: [0, 0] }); S.P[0].shots = [1, 1, 1]; S.P[1].shots = [1, 1]; S.kick = 1; S.phase = 'result'; S.t = 1; S.P[1].shots.push(1); PN.step(S, [NOIN, NOIN]);
  ok(S.phase !== 'over', 'tirs au but : la mort subite ne se joue pas'); }
const t = (r, n, w) => { const s = BW.score(r, n); if (s[s.length - 1] !== w) { console.log('ÉCHEC score bowling', r.join(','), s[s.length - 1], w); bad++; } };
t(Array(12).fill(10), 10, 300); t(Array(21).fill(5), 10, 150); t([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1], 10, 167);
process.exitCode = bad ? 1 : 0;

{ const S = GO.newMatch({ seed: 3, len: 1, bot: [0, 0], lvl: [0, 0] }); S.H.slope = [0, 0]; const P = S.P[0]; P.x = S.H.px; P.z = S.H.D - 1;
  ok(GO.predict(S, 0, 0, 0.255).cup === 1, 'golf : un putt bien dosé tombe dans le trou');
  ok(!GO.predict(S, 0, 0, 0.9).cup, 'golf : un putt bien trop fort saute le trou'); }
{ const S = GO.newMatch({ seed: 3, len: 1, bot: [0, 0], lvl: [0, 0] }); S.turn = 0; S.t = 0; S.aim = Math.atan2(S.H.px, S.H.D);
  for (let n = 0; n < 70; n++) GO.step(S, [{ ...NOIN, a: 1 }, NOIN]); let n = 0; while (S.phase !== 'aim' && n++ < 4000) GO.step(S, [NOIN, NOIN]);
  ok(S.P[0].sh === 1 && S.P[0].z > 150, 'golf : un coup plein au driver part à plus de 150 m'); }

{ const S = BS.newMatch({ seed: 5, len: 1, bot: [0, 1], lvl: [0, 0] }); let n = 0;   // un batteur humain qui ne frappe jamais : retiré sur prises ou en marchant
  while (S.phase !== 'over' && S.half === 0 && n++ < 60 * 60 * 5) BS.step(S, [NOIN, NOIN]);
  ok(S.half === 1 || S.phase === 'over', 'baseball : sans frapper, la demi-manche finit (3 retraits)'); ok(S.P[0].hits === 0, 'baseball : pas de coup sûr sans frapper'); }
{ const S = BS.newMatch({ seed: 6, len: 1, bot: [0, 0], lvl: [0, 0] }); S.bases = [1, 1, 1]; S.P[0].runs = [0];
  S.balls = 3; S.phase = 'pitch'; S.ball = { x: 0.6, y: 0.8, z: 0.5, vx: 0, vy: 0, vz: -30, ax: 0 }; S.swing = -1; S.plateF = S.f + 1;
  let n = 0; while (S.phase === 'pitch' && n++ < 100) BS.step(S, [NOIN, NOIN]); ok(S.P[0].runs[0] === 1, 'baseball : but sur balles avec les bases pleines = 1 point'); }
// Les Jeux : les points et le classement
{ const { newCup, cupApply, standings, rivalOf } = await import('../src/cup.js'); let q = 1; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const C = newCup(2, ['a', 'b', 'c', 'd', 'e', 'f'], rnd); console.assert(C.sports.length === 5 && C.riv.length === 3 && rivalOf(C) === 1);
  cupApply(C, 0, rnd); cupApply(C, -1, rnd); const tot = C.pts.reduce((s, x) => s + x, 0); console.assert(tot === 3 + 3 + 2 + 3, 'points', C.pts);
  console.assert(C.pts[0] === 4 && standings(C).length === 4 && C.ev === 2, 'jeux', C); console.log('Les Jeux : points', C.pts.join(' '), 'classement', standings(C).join(' ')); }
// les défis : cinq par sport, chacun jugé sans erreur sur un match vide et refusé
{ const { DEFIS } = await import('../src/defis.js'); const ids = ['tennis','boxe','bowling','penalty','archery','sprint','golf','baseball','swim','trap','pool','petanque','hoops'];
  const okAll = ids.every(id => DEFIS[id]?.length === 5 && DEFIS[id].every(d => d.ok([], { winner: 1 }) === false && d.lvl >= 0 && d.lvl <= 3 && d.len > 0));
  console.log(`défis : ${ids.length * 5} ${okAll ? 'ok' : 'ÉCHEC'}`); if (!okAll) process.exitCode = 1; }
// le vestiaire : ce qui est ouvert d'office, aux étoiles, aux coupes
{ const G = await import('../src/gear.js'); const o = G.open;
  const ok = o(G.KITS[0], 0, [0, 0, 0]) && !o(G.KITS[4], 2, [0, 0, 0]) && o(G.KITS[4], 3, [0, 0, 0]) && !o(G.KITS[15], 65, [1, 1, 0]) && o(G.KITS[15], 0, [0, 0, 1])
    && Object.values(G.SLOTS).every(L => o(L[0], 0, []) && L.every(it => it.name) && new Set(L.map(it => it.name)).size === L.length)
    && G.KITS.filter(it => it.p).every(it => !o(it, 65, [1, 1, 1]) && o(it, 0, [], 1)) && G.coinsFor(true, 3) === 38 && G.coinsFor(false, 0) === 10;
  console.log(`vestiaire : ${ok ? 'ok' : 'ÉCHEC'}`); if (!ok) process.exitCode = 1; }
// la saison : 20 étapes jouées au hasard, les points montent, la fatigue reste entre 0 et 100, le classement a 41 places
{
  const SE = await import('../src/season.js'); const Z = SE.newSeason(42); let played = 0;
  while (!SE.over(Z)) { if (Z.at % 6 === 5) { SE.rest(Z); continue; } SE.enter(Z); if (Z.cur.draw.length !== 8 || new Set(Z.cur.draw).size !== 8) throw new Error('saison : tableau faux');
    while (!SE.result(Z, Math.random() < 0.6 ? 0 : 1)) played++; played++; if (Z.fat < 0 || Z.fat > 100) throw new Error('saison : fatigue'); }
  const sum = Z.pts.reduce((a, b) => a + b, 0), rk = SE.rankOf(Z, 0);
  if (SE.order(Z).length !== 41 || !(rk >= 1 && rk <= 41) || Z.log.length !== 20 || Z.won + Z.lost !== played || SE.ptsFor(2, 3) !== 1000) throw new Error('saison : état faux');
  console.log('saison : ok', 'rang', rk, 'titres', Z.titles, 'matchs', played, 'pièces', Z.coins, 'total', sum);
}
