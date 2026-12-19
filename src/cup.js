// Les Jeux : toi et trois rivaux sur cinq épreuves tirées au hasard. À chaque épreuve tu affrontes un rival (chacun son tour) ;
// le match des deux autres se joue « en coulisses » : seul son résultat compte, on ne le montre pas (ce serait trop long).
// Une victoire vaut 3 points, une égalité 1. Au bout des cinq épreuves, les trois premiers montent sur le podium.
export const TIERS = [{ id: 'bronze', name: 'Coupe Bronze', lvl: [0, 0, 1] }, { id: 'argent', name: 'Coupe Argent', lvl: [1, 2, 2] }, { id: 'or', name: 'Coupe Or', lvl: [2, 3, 3] }];
const NAMES = [['Nora Vidal', 1], ['Kenji Sato', 0], ['Amara Diallo', 1], ['Lukas Berg', 0], ['Sofia Rossi', 1], ['Diego Ramos', 0], ['Mila Novak', 1], ['Owen Hart', 0],
  ['Yara Haddad', 1], ['Tomás Silva', 0], ['Ingrid Holm', 1], ['Ravi Patel', 0]];
export const EVENTS = 5;

const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function newCup(tier, sports, rnd = Math.random) {
  const T = TIERS[tier], riv = shuffle(NAMES, rnd).slice(0, 3).map(([name, femme], k) => ({ name, femme, kit: k, lvl: T.lvl[k] }));
  return { tier, riv, sports: shuffle(sports, rnd).slice(0, EVENTS), ev: 0, pts: [0, 0, 0, 0], res: [], side: [] };
}
// l'adversaire de l'épreuve e (1 à 3) ; les deux autres rivaux jouent entre eux
export const rivalOf = (C, e = C.ev) => 1 + (e % 3);
// w : le gagnant de ton match (0 toi, 1 le rival, -1 égalité). Renvoie le match d'à côté [gagnant, perdant] (indices 1 à 3).
export function cupApply(C, w, rnd = Math.random) {
  const r = rivalOf(C), [a, b] = [1, 2, 3].filter(x => x !== r);
  if (w === 0) C.pts[0] += 3; else if (w === 1) C.pts[r] += 3; else { C.pts[0]++; C.pts[r]++; }
  const pa = 0.5 + (C.riv[a - 1].lvl - C.riv[b - 1].lvl) * 0.15, side = rnd() < pa ? [a, b] : [b, a];
  C.pts[side[0]] += 3; C.res.push(w); C.side.push(side); C.ev++;
  return side;
}
// le classement par points ; à égalité, toi devant, puis les rivaux dans leur ordre
export const standings = C => [0, 1, 2, 3].sort((x, y) => C.pts[y] - C.pts[x] || x - y);
