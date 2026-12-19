// Les défis : cinq par sport. Chacun se joue en match contre l'ordi (niveau lvl, longueur len), et se valide à la fin du match
// d'après les événements de la partie (L : tous les événements, dans l'ordre) et l'état final S. Toi : le joueur 0.
const me = e => e.i === 0, won = S => S.winner === 0;
const n = (L, f) => L.filter(f).length;
// la plus longue suite d'événements « oui » sans « non » entre eux
const run = (L, yes, no) => { let b = 0, c = 0; for (const e of L) { if (yes(e)) b = Math.max(b, ++c); else if (no(e)) c = 0; } return b; };
// au basket, le tir ne dit pas qui tire : on suit le tireur d'après « start » et « turn »
const hoopShots = L => { let cur = 0; const out = []; for (const e of L) { if (e.t === 'start' || e.t === 'turn') cur = e.i; else if (e.t === 'shot' && cur === 0) out.push(e); } return out; };
const HIT = new Set(['single', 'double', 'triple', 'hr']);

export const DEFIS = {
  tennis: [
    { t: 'Gagne un point sur un ace', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'point' && e.w === 0 && e.why === 'ace') },
    { t: 'Gagne 4 points d\'affilée', lvl: 1, len: 1, ok: L => run(L, e => e.t === 'point' && e.w === 0, e => e.t === 'point') >= 4 },
    { t: 'Gagne un jeu sans perdre un point', lvl: 1, len: 3, ok: L => { let lost = 0; for (const e of L) { if (e.t === 'point' && e.w === 1) lost = 1; if (e.t === 'game') { if (e.w === 0 && !lost) return true; lost = 0; } } return false; } },
    { t: 'Bats le Pro', lvl: 2, len: 1, ok: (L, S) => won(S) },
    { t: 'Bats le Champion en 3 jeux', lvl: 3, len: 3, ok: (L, S) => won(S) },
  ],
  boxe: [
    { t: 'Envoie l\'autre au tapis', lvl: 1, len: 1, ok: L => L.some(e => e.t === 'down' && e.i === 1) },
    { t: 'Place 3 contres', lvl: 1, len: 1, ok: L => n(L, e => e.t === 'hit' && me(e) && e.counter) >= 3 },
    { t: 'Esquive 3 coups', lvl: 1, len: 3, ok: L => n(L, e => e.t === 'dodge' && me(e)) >= 3 },
    { t: 'Gagne par K.-O.', lvl: 1, len: 3, ok: L => L.some(e => e.t === 'over' && e.w === 0 && e.why === 'ko') },
    { t: 'Bats le Champion', lvl: 3, len: 3, ok: (L, S) => won(S) },
  ],
  bowling: [
    { t: 'Fais un strike', lvl: 0, len: 3, ok: L => L.some(e => e.t === 'result' && me(e) && e.kind === 'strike') },
    { t: 'Fais un spare', lvl: 0, len: 3, ok: L => L.some(e => e.t === 'result' && me(e) && e.kind === 'spare') },
    { t: 'Renverse la quille dorée', lvl: 0, len: 3, ok: L => L.some(e => e.t === 'gold' && me(e)) },
    { t: 'Deux strikes d\'affilée', lvl: 1, len: 5, ok: L => run(L.filter(e => e.t === 'result' && me(e)), e => e.kind === 'strike', () => true) >= 2 },
    { t: 'Bats le Champion', lvl: 3, len: 5, ok: (L, S) => won(S) },
  ],
  penalty: [
    { t: 'Marque 3 buts', lvl: 1, len: 5, ok: L => n(L, e => e.t === 'res' && me(e) && e.kind === 'but') >= 3 },
    { t: 'Arrête un tir', lvl: 1, len: 5, ok: L => L.some(e => e.t === 'res' && e.i === 1 && e.kind === 'arret') },
    { t: 'Marque tous tes tirs', lvl: 0, len: 3, ok: L => { const m = L.filter(e => e.t === 'res' && me(e)); return m.length >= 3 && m.every(e => e.kind === 'but'); } },
    { t: 'Arrête 2 tirs', lvl: 2, len: 5, ok: L => n(L, e => e.t === 'res' && e.i === 1 && e.kind === 'arret') >= 2 },
    { t: 'Bats le Champion', lvl: 3, len: 5, ok: (L, S) => won(S) },
  ],
  archery: [
    { t: 'Touche le 10', lvl: 0, len: 3, ok: L => L.some(e => e.t === 'hit' && me(e) && e.v === 10) },
    { t: 'Au moins 8 à chaque flèche', lvl: 0, len: 3, ok: L => { const h = L.filter(e => e.t === 'hit' && me(e) && !e.so); return h.length >= 3 && h.every(e => e.v >= 8); } },
    { t: 'Marque 50 points en 6 flèches', lvl: 1, len: 6, ok: L => L.filter(e => e.t === 'hit' && me(e) && !e.so).reduce((s, e) => s + e.v, 0) >= 50 },
    { t: 'Bats le Pro', lvl: 2, len: 6, ok: (L, S) => won(S) },
    { t: 'Bats le Champion', lvl: 3, len: 6, ok: (L, S) => won(S) },
  ],
  sprint: [
    { t: 'Pars en 0,20 s ou moins', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'go' && me(e) && e.rt <= 12) },
    { t: 'Plonge sur la ligne', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'dip' && me(e) && e.ok) },
    { t: 'Cours en moins de 11,5 s', lvl: 1, len: 1, ok: L => L.some(e => e.t === 'finish' && me(e) && e.ft > 0 && e.ft < 11.5) },
    { t: 'Gagne sans faux départ', lvl: 2, len: 3, ok: (L, S) => won(S) && !L.some(e => e.t === 'false' && me(e)) },
    { t: 'Bats le Champion', lvl: 3, len: 3, ok: (L, S) => won(S) },
  ],
  golf: [
    { t: 'Termine un trou au par', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'cup' && me(e) && e.sh <= e.par) },
    { t: 'Fais un birdie', lvl: 1, len: 3, ok: L => L.some(e => e.t === 'cup' && me(e) && e.sh < e.par) },
    { t: 'Trois trous sans hors-limites', lvl: 1, len: 3, ok: L => L.some(e => e.t === 'over') && !L.some(e => e.t === 'ob' && me(e)) },
    { t: 'Bats le Pro', lvl: 2, len: 3, ok: (L, S) => won(S) },
    { t: 'Bats le Champion', lvl: 3, len: 3, ok: (L, S) => won(S) },
  ],
  baseball: [
    { t: 'Frappe un coup sûr', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'hit' && me(e) && HIT.has(e.r)) },
    { t: 'Frappe un circuit', lvl: 1, len: 2, ok: L => L.some(e => e.t === 'hit' && me(e) && e.r === 'hr') },
    { t: 'Retire 3 frappeurs sur prises', lvl: 1, len: 2, ok: L => n(L, e => e.t === 'res' && e.r === 'k' && e.i === 1) >= 3 },
    { t: 'Marque 3 points', lvl: 1, len: 1, ok: L => L.filter(e => e.t === 'runs' && me(e)).reduce((s, e) => s + e.n, 0) >= 3 },
    { t: 'Bats le Champion', lvl: 3, len: 2, ok: (L, S) => won(S) },
  ],
  swim: [
    { t: 'Remonte au bon moment', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'surface' && me(e) && e.k === 'top') },
    { t: 'Plonge en 0,25 s ou moins', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'go' && me(e) && e.rt <= 15) },
    { t: '10 mouvements parfaits', lvl: 1, len: 1, ok: L => n(L, e => e.t === 'stroke' && me(e) && e.k === 'top') >= 10 },
    { t: 'Gagne sans jamais être à bout de forces', lvl: 2, len: 1, ok: (L, S) => won(S) && !L.some(e => e.t === 'empty' && me(e)) },
    { t: 'Bats le Champion', lvl: 3, len: 3, ok: (L, S) => won(S) },
  ],
  trap: [
    { t: 'Casse 5 plateaux', lvl: 0, len: 10, ok: L => n(L, e => e.t === 'break' && me(e)) >= 5 },
    { t: 'Casse 5 plateaux du premier coup', lvl: 0, len: 10, ok: L => n(L, e => e.t === 'break' && me(e) && e.n === 1) >= 5 },
    { t: 'Casse 6 plateaux', lvl: 1, len: 10, ok: L => n(L, e => e.t === 'break' && me(e)) >= 6 },
    { t: 'Bats le Pro', lvl: 2, len: 10, ok: (L, S) => won(S) },
    { t: 'Bats le Champion', lvl: 3, len: 10, ok: (L, S) => won(S) },
  ],
  pool: [
    { t: 'Gagne une manche', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'frame' && me(e)) },
    { t: 'Gagne la manche sur la noire', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'frame' && me(e) && e.how === 'black') },
    { t: 'Rentre 3 coups d\'affilée', lvl: 1, len: 1, ok: L => run(L, e => e.t === 'again' && me(e), e => e.t === 'turn' || e.t === 'foul' || e.t === 'next') >= 3 },
    { t: 'Gagne sans faire de faute', lvl: 0, len: 1, ok: (L, S) => won(S) && !L.some(e => e.t === 'foul' && me(e)) },
    { t: 'Bats le Champion', lvl: 3, len: 2, ok: (L, S) => won(S) },
  ],
  petanque: [
    { t: 'Gagne une mène', lvl: 0, len: 5, ok: L => L.some(e => e.t === 'mene' && me(e)) },
    { t: 'Fais un carreau', lvl: 1, len: 5, ok: L => L.some(e => e.t === 'carreau' && me(e)) },
    { t: 'Marque 3 points dans une mène', lvl: 1, len: 5, ok: L => L.some(e => e.t === 'mene' && me(e) && e.n >= 3) },
    { t: 'Bats le Pro', lvl: 2, len: 5, ok: (L, S) => won(S) },
    { t: 'Bats le Champion', lvl: 3, len: 9, ok: (L, S) => won(S) },
  ],
  hoops: [
    { t: 'Marque 15 points dans une manche', lvl: 0, len: 1, ok: L => L.some(e => e.t === 'round' && me(e) && e.pts >= 15) },
    { t: '5 tirs parfaits d\'affilée', lvl: 0, len: 1, ok: L => run(hoopShots(L), e => Math.abs(e.e) <= 1, () => true) >= 5 },
    { t: 'Rentre 3 ballons tricolores', lvl: 1, len: 1, ok: L => hoopShots(L).filter(e => e.money && Math.abs(e.e) <= 1).length >= 3 },
    { t: 'Marque 22 points dans une manche', lvl: 1, len: 1, ok: L => L.some(e => e.t === 'round' && me(e) && e.pts >= 22) },
    { t: 'Bats le Champion', lvl: 3, len: 2, ok: (L, S) => won(S) },
  ],
};
// les défis réussis par ce match (indices), d'après tous ses événements
export const passed = (sport, k, L, S) => !!DEFIS[sport]?.[k]?.ok(L, S);
