// La saison carrière : 20 tournois sur les 13 sports, 40 athlètes inventés classés avec toi (41 places).
// Chaque tournoi a 8 joueurs (élimination directe, 3 tours) : tu joues tes matchs, les autres se jouent en coulisses ;
// les 33 athlètes qui ne sont pas dans ton tableau jouent le tournoi d'à côté (32 joueurs, un se repose).
// Tout ce qui est gardé tient dans opt.season (des nombres) ; les athlètes eux-mêmes ne changent pas (liste fixe).
const NAMES = 'Nora Vidal,1|Kenji Sato,0|Amara Diallo,1|Lukas Berg,0|Sofia Rossi,1|Diego Ramos,0|Mila Novak,1|Owen Hart,0|Yara Haddad,1|Tomás Silva,0|Ingrid Holm,1|Ravi Patel,0|'
  + 'Lena Fischer,1|Malik Benali,0|Chloé Martin,1|Hugo Lambert,0|Aiko Mori,1|Mateo Cruz,0|Freya Lund,1|Sami Okoye,0|Zoé Garnier,1|Leon Weber,0|Inès Rahmani,1|Jonas Eklund,0|'
  + 'Paula Costa,1|Arjun Mehta,0|Elif Yildiz,1|Noah Keller,0|Maya Cohen,1|Victor Dumas,0|Hana Kim,1|Bruno Alves,0|Clara Moreau,1|Ivan Petrov,0|Lucía Ortega,1|Kofi Mensah,0|'
  + 'Anouk Visser,1|Elias Brandt,0|Rosa Ferreira,1|Teo Marin,0';
const SP = ['tennis', 'boxe', 'bowling', 'penalty', 'archery', 'sprint', 'golf', 'baseball', 'swim', 'trap', 'pool', 'petanque', 'hoops'];
// 40 athlètes : niveau 3 pour les 8 premiers, puis 2 (12), 1 (12), 0 (8) ; chacun a son sport préféré
export const ATHS = NAMES.split('|').map((s, k) => { const [name, f] = s.split(','); return { name, femme: +f, lvl: k < 8 ? 3 : k < 20 ? 2 : k < 32 ? 1 : 0, spec: SP[(k * 5) % 13] }; });
const CITIES = ['Lyon', 'Osaka', 'Dakar', 'Oslo', 'Rome', 'Lima', 'Prague', 'Boston', 'Beyrouth', 'Porto', 'Malmö', 'Pune', 'Munich', 'Alger', 'Nantes', 'Kyoto', 'Séville', 'Accra', 'Gand', 'Sydney'];
export const TIER = ['Open', 'Masters', 'Grand Chelem'];
const BASE = [250, 500, 1000];
// points d'un tournoi selon le tour atteint (0 : battu au premier tour … 3 : vainqueur)
export const ptsFor = (tier, reach) => Math.round(BASE[tier] * [0.1, 0.2, 0.45, 1][reach]);
export const SPONSORS = [{ name: 'Velora', rank: 30, pay: 20 }, { name: 'Kinetix', rank: 20, pay: 40 }, { name: 'Aurum Sport', rank: 10, pay: 70 }, { name: 'Nova Prime', rank: 3, pay: 120 }];
export const STOPS = 20;

const rng = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

export function newSeason(seed = (Math.random() * 1e9) | 0) {
  const r = rng(seed), order = SP.slice().sort(() => r() - 0.5), cal = [];
  for (let k = 0; k < STOPS; k++) cal.push({ sport: k < 13 ? order[k] : order[(k * 7) % 13], tier: k % 5 === 4 ? 2 : k % 5 === 2 ? 1 : 0, city: CITIES[k] });
  // les points de départ : selon le niveau, avec un peu d'écart ; toi, 0 (41e)
  const pts = [0, ...ATHS.map(A => Math.round([150, 700, 1700, 3200][A.lvl] + r() * [300, 600, 900, 1300][A.lvl]))];
  // trois rivaux : des athlètes de niveau 1 ou 2, ceux qui croiseront ta route
  const pool = ATHS.map((A, k) => k + 1).filter(i => ATHS[i - 1].lvl === 1 || ATHS[i - 1].lvl === 2).sort(() => r() - 0.5);
  return { seed, cal, at: 0, pts, form: ATHS.map(() => 0), fat: 0, last: [], riv: pool.slice(0, 3), h2h: [[0, 0], [0, 0], [0, 0]], titles: 0, won: 0, lost: 0, coins: 0, cur: null, log: [] };
}
export const rankOf = (Z, i) => order(Z).indexOf(i) + 1;
export const order = Z => Z.pts.map((p, i) => i).sort((a, b) => Z.pts[b] - Z.pts[a] || a - b);
// ta forme : sur tes 4 derniers matchs ; la fatigue monte à chaque match, retombe au repos
export const formOf = Z => Z.last.slice(-4).reduce((s, w) => s + (w ? 1 : -1), 0);
export const tired = Z => Z.fat >= 70;
export const sponsorsOf = Z => SPONSORS.filter(S => rankOf(Z, 0) <= S.rank);
// la force d'un athlète pour les matchs joués en coulisses
const power = (Z, i, sport) => i === 0 ? 1.4 + formOf(Z) * 0.15 : ATHS[i - 1].lvl + (ATHS[i - 1].spec === sport ? 0.6 : 0) + Z.form[i - 1] * 0.5;
const play = (Z, a, b, sport, r) => r() < 1 / (1 + Math.exp(-(power(Z, a, sport) - power(Z, b, sport)) * 1.3)) ? a : b;
// le niveau de l'ordi contre toi : celui de l'athlète, un cran de plus si tu es fatigué
export const botLvl = (Z, i) => Math.min(3, ATHS[i - 1].lvl + (tired(Z) ? 1 : 0));

// le tableau du tournoi : toi, tes rivaux (s'ils sont dans les parages) et les athlètes classés près de toi ;
// un Grand Chelem fait venir deux des huit premiers
export function enter(Z) {
  const T = Z.cal[Z.at], r = rng(Z.seed + Z.at * 977), ord = order(Z), me = ord.indexOf(0);
  const near = ord.filter(i => i).sort((a, b) => Math.abs(ord.indexOf(a) - me) - Math.abs(ord.indexOf(b) - me) || a - b);
  const pick = new Set(); if (T.tier === 2) ord.filter(i => i).slice(0, 8).sort(() => r() - 0.5).slice(0, 2).forEach(i => pick.add(i));
  Z.riv.forEach(i => { if (pick.size < 7 && r() < 0.6) pick.add(i); });
  for (const i of near) { if (pick.size >= 7) break; pick.add(i); }
  // têtes de série : le mieux classé d'un côté, le deuxième de l'autre
  const draw = [0, ...pick].sort((a, b) => Z.pts[b] - Z.pts[a] || a - b), D = [draw[0], draw[7], draw[4], draw[3], draw[2], draw[5], draw[6], draw[1]];
  Z.cur = { draw: D, alive: D.slice(), round: 0, res: [] };
  return Z.cur;
}
export const foe = Z => { const A = Z.cur.alive, k = A.indexOf(0); return k < 0 ? -1 : A[k ^ 1]; };
export const ROUNDS = ['Quart de finale', 'Demi-finale', 'Finale'];
// ton match est joué (w : 0 tu gagnes, 1 tu perds, -1 égalité = tu perds aux tirs) ; les autres matchs du tour se jouent ;
// renvoie true quand le tournoi est fini pour toi
export function result(Z, w) {
  const C = Z.cur, T = Z.cal[Z.at], r = rng(Z.seed + Z.at * 131 + C.round * 7), o = foe(Z), win = w === 0, next = [];
  Z.last.push(win ? 1 : 0); Z.fat = Math.min(100, Z.fat + 14); win ? Z.won++ : Z.lost++;
  const ri = Z.riv.indexOf(o); if (ri >= 0) Z.h2h[ri][win ? 0 : 1]++;
  for (let k = 0; k < C.alive.length; k += 2) { const a = C.alive[k], b = C.alive[k + 1]; next.push(a === 0 || b === 0 ? (win ? 0 : o) : play(Z, a, b, T.sport, r)); }
  C.res.push(C.alive.slice()); C.alive = next; C.round++;
  if (win && C.round < 3) return false;
  // tu es sorti (ou tu as gagné) : le reste du tableau se joue
  const reach = win ? 3 : C.round - 1; while (C.alive.length > 1) { const n = []; for (let k = 0; k < C.alive.length; k += 2) n.push(play(Z, C.alive[k], C.alive[k + 1], T.sport, r)); C.res.push(C.alive.slice()); C.alive = n; }
  close(Z, reach); return true;
}
// passer le tournoi : pas de points, la fatigue retombe beaucoup
export function rest(Z) { Z.cur = null; Z.fat = Math.max(0, Z.fat - 60); finish(Z, null); }

function close(Z, reach) {
  const T = Z.cal[Z.at], C = Z.cur, champ = C.alive[0];
  // les points de ton tableau : chacun selon le tour où il a été battu
  const R = [...C.res, C.alive]; for (const i of C.draw) { if (i === 0) continue; Z.pts[i] += ptsFor(T.tier, i === champ ? 3 : R.findIndex(x => !x.includes(i)) - 1); }
  Z.pts[0] += Math.round(ptsFor(T.tier, reach) * (formOf(Z) >= 3 ? 1.15 : 1)); if (reach === 3) Z.titles++;
  const pay = sponsorsOf(Z).reduce((s, S) => s + S.pay, 0) * (reach === 3 ? 2 : 1); Z.coins += pay;
  Z.fat = Math.max(0, Z.fat - 25); finish(Z, { reach, champ, pay });
}
// le tournoi d'à côté pour les 33 autres, la forme qui bouge, puis l'étape suivante
function finish(Z, mine) {
  const T = Z.cal[Z.at], r = rng(Z.seed + Z.at * 4421), inMine = new Set(Z.cur?.draw || []);
  let field = ATHS.map((A, k) => k + 1).filter(i => !inMine.has(i)).sort(() => r() - 0.5).slice(0, 32), round = 0;
  const tier = Math.max(0, T.tier - 1);
  while (field.length > 1) { const n = []; for (let k = 0; k < field.length; k += 2) { const w = play(Z, field[k], field[k + 1], T.sport, r), l = w === field[k] ? field[k + 1] : field[k]; Z.pts[l] += round >= 2 ? ptsFor(tier, round - 2) : 0; n.push(w); } field = n; round++; }
  const other = field[0]; Z.pts[other] += ptsFor(tier, 3);
  Z.form = Z.form.map(f => Math.max(-1, Math.min(1, f * 0.6 + (r() - 0.5) * 0.9)));
  Z.log.push({ at: Z.at, mine, other }); if (Z.log.length > STOPS) Z.log.shift();
  Z.cur = null; Z.at++;
}
export const over = Z => Z.at >= STOPS;
// la récompense de fin de saison selon ton rang
export const endCoins = rank => rank <= 1 ? 800 : rank <= 3 ? 500 : rank <= 10 ? 300 : rank <= 20 ? 150 : 50;
