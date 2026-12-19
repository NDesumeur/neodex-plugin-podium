// Ce que tous les sports partagent : 60 images par seconde fixes, les touches vides, un hasard qu'on peut rejouer (pour le jeu en ligne,
// les deux PC doivent calculer exactement la même partie), la copie et l'empreinte de l'état.
export const HZ = 60, DT = 1 / HZ;
// une entrée : le stick (mx, mz entre -1 et 1, mz < 0 = vers le filet) et les boutons tenus
// f : un bouton de coup relâché à la manette (1 court à 3 long, une seule image) ; m : le coup vient de la manette ;
// d : la garde (boxe), viser en biais (bowling) ; e : l'uppercut (boxe) ; s : le coup spécial quand l'élan est plein
export const NOIN = Object.freeze({ mx: 0, mz: 0, a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, m: 0, s: 0 });
// l'ordre des champs dans les paquets du jeu en ligne
export const IN_KEYS = ['mx', 'mz', 'a', 'b', 'c', 'd', 'e', 'f', 'm', 's'];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clone = o => structuredClone(o);
export const inEq = (p, q) => IN_KEYS.every(k => (p[k] || 0) === (q[k] || 0));
// le stick arrondi au dixième : les deux PC voient les mêmes valeurs, et les paquets restent petits
export const quant = v => Math.round(clamp(v, -1, 1) * 10) / 10;
// le hasard de la partie : un nombre entier dans l'état, avancé à chaque tirage
export function rnd(S) { let t = (S.rng = (S.rng + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
// l'élan, commun à tous les sports : bien jouer remplit la jauge (P.el, 0 à 100) ; pleine, la touche spéciale arme le coup de feu (P.fire)
export const gain = (P, n) => { if (!P.fire) P.el = Math.min(100, P.el + n); };
export function ignite(S, i, I) { const P = S.P[i], go = I.s && !P.ps && P.el >= 100 && !P.fire; P.ps = I.s || 0; if (go) { P.fire = 1; P.el = 0; S.ev.push({ t: 'fire', i }); } return go; }
// l'empreinte de l'état : comparée de temps en temps entre les deux PC pour voir si les parties sont restées identiques
export function stateHash(S) { const s = JSON.stringify(S); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
