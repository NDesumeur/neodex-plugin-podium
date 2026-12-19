// Le vestiaire : tenues, raquettes, gants et boules. Rien ne s'achète : chaque objet s'ouvre à un nombre d'étoiles des Défis
// (s) ou avec une coupe gagnée aux Jeux (cup : 0 bronze, 1 argent, 2 or). Les couleurs vont de 0 à 1.
const kit = (name, shirt, shorts, shoe, sock, trim, need = {}) => ({ name, shirt, shorts, shoe, sock, trim, ...need });
export const KITS = [
  kit('Blanc', [0.92, 0.93, 0.95], [0.1, 0.16, 0.36], [0.96, 0.96, 0.96], [0.97, 0.97, 0.97], [0.85, 0.15, 0.2]),
  kit('Rouge', [0.86, 0.22, 0.18], [0.12, 0.12, 0.13], [0.2, 0.2, 0.22], [0.95, 0.95, 0.95], [1, 1, 1]),
  kit('Vert', [0.16, 0.5, 0.36], [0.95, 0.95, 0.95], [0.95, 0.95, 0.95], [0.95, 0.95, 0.95], [0.1, 0.1, 0.1]),
  kit('Jaune', [0.98, 0.78, 0.2], [0.15, 0.2, 0.42], [0.15, 0.15, 0.17], [0.15, 0.15, 0.17], [0.1, 0.2, 0.5]),
  kit('Ciel', [0.45, 0.72, 0.95], [0.95, 0.95, 0.97], [0.95, 0.95, 0.97], [0.95, 0.95, 0.97], [0.1, 0.25, 0.55], { s: 3 }),
  kit('Nuit', [0.08, 0.1, 0.2], [0.06, 0.07, 0.12], [0.9, 0.9, 0.92], [0.08, 0.1, 0.2], [0.95, 0.75, 0.2], { s: 6 }),
  kit('Orange', [0.98, 0.45, 0.1], [0.1, 0.1, 0.12], [0.98, 0.98, 0.98], [0.98, 0.45, 0.1], [0.1, 0.1, 0.12], { s: 10 }),
  kit('Violet', [0.45, 0.2, 0.7], [0.95, 0.95, 0.95], [0.12, 0.1, 0.18], [0.95, 0.95, 0.95], [0.98, 0.8, 0.25], { s: 15 }),
  kit('Rose', [0.95, 0.5, 0.65], [0.98, 0.98, 0.98], [0.98, 0.98, 0.98], [0.98, 0.98, 0.98], [0.55, 0.1, 0.3], { s: 20 }),
  kit('Menthe', [0.6, 0.92, 0.78], [0.12, 0.3, 0.3], [0.98, 0.98, 0.98], [0.6, 0.92, 0.78], [0.12, 0.3, 0.3], { s: 25 }),
  kit('Bordeaux', [0.45, 0.07, 0.14], [0.9, 0.86, 0.78], [0.25, 0.14, 0.08], [0.9, 0.86, 0.78], [0.85, 0.7, 0.35], { s: 30 }),
  kit('Noir', [0.06, 0.06, 0.07], [0.06, 0.06, 0.07], [0.06, 0.06, 0.07], [0.06, 0.06, 0.07], [0.95, 0.2, 0.25], { s: 40 }),
  kit('Arc-en-ciel', [0.2, 0.75, 0.95], [0.95, 0.25, 0.55], [0.98, 0.85, 0.2], [0.55, 0.9, 0.35], [0.98, 0.98, 0.98], { s: 50 }),
  kit('Bronze', [0.62, 0.38, 0.2], [0.3, 0.17, 0.08], [0.62, 0.38, 0.2], [0.9, 0.85, 0.78], [0.95, 0.75, 0.5], { cup: 0 }),
  kit('Argent', [0.78, 0.8, 0.84], [0.25, 0.27, 0.32], [0.78, 0.8, 0.84], [0.95, 0.95, 0.97], [0.2, 0.22, 0.28], { cup: 1 }),
  kit('Or', [0.95, 0.74, 0.22], [0.98, 0.96, 0.9], [0.95, 0.74, 0.22], [0.98, 0.96, 0.9], [0.45, 0.3, 0.05], { cup: 2 }),
];
// raquette et gants : null = la couleur de base (la raquette prend le liseré de la tenue)
export const RACKETS = [
  { name: 'Assortie à la tenue', c: null },
  { name: 'Carbone', c: [0.08, 0.08, 0.1], s: 5 },
  { name: 'Turquoise', c: [0.1, 0.75, 0.75], s: 12 },
  { name: 'Corail', c: [0.98, 0.42, 0.35], s: 22 },
  { name: 'Lime', c: [0.6, 0.92, 0.15], s: 35 },
  { name: 'Argent', c: [0.85, 0.87, 0.9], cup: 1 },
];
export const GLOVES = [
  { name: 'Rouge', c: null },
  { name: 'Noirs', c: [0.07, 0.07, 0.08], s: 4 },
  { name: 'Blancs', c: [0.95, 0.95, 0.95], s: 14 },
  { name: 'Verts', c: [0.1, 0.55, 0.25], s: 28 },
  { name: 'Roses', c: [0.95, 0.4, 0.65], s: 45 },
  { name: 'Or', c: [0.95, 0.72, 0.18], cup: 2 },
];
// la boule : trois couleurs du dégradé, la couleur des veines, et 1 pour semer des étoiles
export const BALLS = [
  { name: 'Nuit violette', c: ['#1b1f6e', '#5a1a8a', '#10144a', '200,150,255'] },
  { name: 'Lave', c: ['#5a0a05', '#d2400f', '#2a0502', '255,200,80'], s: 2 },
  { name: 'Océan', c: ['#023a5a', '#0a8ab0', '#01203a', '160,240,255'], s: 8 },
  { name: 'Forêt', c: ['#0b3a1a', '#2f8a3a', '#062010', '200,255,170'], s: 18 },
  { name: 'Bonbon', c: ['#c03a8a', '#f5a0d0', '#7a1a5a', '255,255,255'], s: 26 },
  { name: 'Marbre', c: ['#d8d8dc', '#9a9aa2', '#f2f2f4', '60,60,70'], s: 38 },
  { name: 'Bronze', c: ['#5a3010', '#b06a2a', '#2a1404', '255,210,150'], cup: 0 },
  { name: 'Galaxie', c: ['#05010f', '#3a0a6a', '#0a2a6a', '255,255,255', 1], s: 65 },
];
// à acheter avec les pièces gagnées en jouant (p : le prix) ; band : une bande de couleur sur la poitrine
const buy = (L, items) => L.push(...items);
buy(KITS, [
  kit('Flamme', [0.95, 0.3, 0.08], [0.12, 0.06, 0.05], [0.12, 0.06, 0.05], [0.95, 0.3, 0.08], [1, 0.85, 0.2], { p: 150, band: [1, 0.85, 0.2] }),
  kit('Glacier', [0.85, 0.95, 1], [0.35, 0.6, 0.85], [0.95, 0.98, 1], [0.85, 0.95, 1], [0.35, 0.6, 0.85], { p: 150, band: [0.35, 0.6, 0.85] }),
  kit('Tigre', [0.95, 0.55, 0.1], [0.08, 0.08, 0.08], [0.08, 0.08, 0.08], [0.95, 0.55, 0.1], [0.08, 0.08, 0.08], { p: 200, band: [0.08, 0.08, 0.08] }),
  kit('Panda', [0.96, 0.96, 0.96], [0.07, 0.07, 0.08], [0.07, 0.07, 0.08], [0.96, 0.96, 0.96], [0.07, 0.07, 0.08], { p: 200, band: [0.07, 0.07, 0.08] }),
  kit('Cerise', [0.75, 0.05, 0.2], [0.98, 0.9, 0.92], [0.98, 0.9, 0.92], [0.75, 0.05, 0.2], [0.2, 0.5, 0.15], { p: 120 }),
  kit('Lagune', [0.05, 0.6, 0.65], [0.98, 0.9, 0.7], [0.98, 0.9, 0.7], [0.98, 0.98, 0.98], [0.98, 0.9, 0.7], { p: 120 }),
  kit('Sable', [0.9, 0.8, 0.6], [0.45, 0.35, 0.22], [0.45, 0.35, 0.22], [0.9, 0.8, 0.6], [0.45, 0.35, 0.22], { p: 100 }),
  kit('Olive', [0.4, 0.45, 0.2], [0.22, 0.22, 0.15], [0.3, 0.25, 0.15], [0.4, 0.45, 0.2], [0.85, 0.8, 0.6], { p: 100, band: [0.85, 0.8, 0.6] }),
  kit('Acier', [0.45, 0.5, 0.56], [0.15, 0.17, 0.2], [0.15, 0.17, 0.2], [0.45, 0.5, 0.56], [0.95, 0.4, 0.1], { p: 140 }),
  kit('Lavande', [0.72, 0.65, 0.92], [0.98, 0.98, 0.98], [0.98, 0.98, 0.98], [0.72, 0.65, 0.92], [0.4, 0.3, 0.7], { p: 120 }),
  kit('Saumon', [0.98, 0.6, 0.5], [0.15, 0.25, 0.4], [0.98, 0.98, 0.98], [0.98, 0.98, 0.98], [0.15, 0.25, 0.4], { p: 120 }),
  kit('Émeraude', [0.02, 0.55, 0.35], [0.02, 0.3, 0.2], [0.95, 0.95, 0.95], [0.02, 0.55, 0.35], [0.95, 0.85, 0.4], { p: 180, band: [0.95, 0.85, 0.4] }),
  kit('Saphir', [0.08, 0.2, 0.7], [0.04, 0.1, 0.35], [0.95, 0.95, 0.95], [0.08, 0.2, 0.7], [0.85, 0.85, 0.95], { p: 180, band: [0.85, 0.85, 0.95] }),
  kit('Rubis', [0.7, 0.02, 0.1], [0.35, 0.01, 0.05], [0.95, 0.95, 0.95], [0.7, 0.02, 0.1], [0.98, 0.8, 0.3], { p: 180, band: [0.98, 0.8, 0.3] }),
  kit('Cuivre', [0.72, 0.4, 0.2], [0.2, 0.12, 0.08], [0.72, 0.4, 0.2], [0.2, 0.12, 0.08], [0.98, 0.75, 0.5], { p: 160 }),
  kit('Néon', [0.6, 1, 0.1], [0.98, 0.2, 0.6], [0.6, 1, 0.1], [0.98, 0.2, 0.6], [0.05, 0.05, 0.05], { p: 250, band: [0.98, 0.2, 0.6] }),
  kit('Rétro', [0.95, 0.9, 0.78], [0.45, 0.25, 0.12], [0.95, 0.9, 0.78], [0.45, 0.25, 0.12], [0.85, 0.35, 0.1], { p: 220, band: [0.85, 0.35, 0.1] }),
  kit('Marine', [0.97, 0.97, 0.98], [0.05, 0.12, 0.35], [0.05, 0.12, 0.35], [0.97, 0.97, 0.98], [0.75, 0.1, 0.15], { p: 160, band: [0.05, 0.12, 0.35] }),
  kit('Royal', [0.35, 0.12, 0.55], [0.98, 0.78, 0.2], [0.35, 0.12, 0.55], [0.98, 0.78, 0.2], [0.98, 0.78, 0.2], { p: 220, band: [0.98, 0.78, 0.2] }),
  kit('Minuit doré', [0.04, 0.04, 0.06], [0.04, 0.04, 0.06], [0.95, 0.74, 0.22], [0.04, 0.04, 0.06], [0.95, 0.74, 0.22], { p: 400, band: [0.95, 0.74, 0.22] }),
]);
buy(RACKETS, [
  { name: 'Framboise', c: [0.85, 0.1, 0.4], p: 80 }, { name: 'Cobalt', c: [0.1, 0.25, 0.85], p: 80 }, { name: 'Mandarine', c: [1, 0.5, 0.05], p: 80 },
  { name: 'Ivoire', c: [0.96, 0.93, 0.85], p: 100 }, { name: 'Violette', c: [0.5, 0.15, 0.8], p: 100 }, { name: 'Or pur', c: [1, 0.78, 0.2], p: 300 },
]);
buy(GLOVES, [
  { name: 'Bleus', c: [0.1, 0.3, 0.85], p: 80 }, { name: 'Orange', c: [1, 0.45, 0.05], p: 80 }, { name: 'Violets', c: [0.45, 0.12, 0.7], p: 100 },
  { name: 'Turquoise', c: [0.05, 0.7, 0.7], p: 100 }, { name: 'Camel', c: [0.65, 0.45, 0.25], p: 120 }, { name: 'Argent', c: [0.85, 0.87, 0.9], p: 300 },
]);
buy(BALLS, [
  { name: 'Citron', c: ['#a08a00', '#f5e030', '#5a4a00', '255,255,200'], p: 90 }, { name: 'Menthe glacée', c: ['#0a6a5a', '#7af0d0', '#033a30', '230,255,250'], p: 90 },
  { name: 'Braise', c: ['#1a0202', '#a01a05', '#050000', '255,140,40'], p: 120 }, { name: 'Améthyste', c: ['#2a0a4a', '#9a5ad0', '#14052a', '240,200,255'], p: 120 },
  { name: 'Pierre', c: ['#3a3a3a', '#7a7470', '#1a1a1a', '200,200,200'], p: 100 }, { name: 'Coucher de soleil', c: ['#5a0a3a', '#f06a2a', '#f5c040', '255,240,200'], p: 180 },
  { name: 'Aurore', c: ['#032a2a', '#2af0a0', '#5a2ad0', '230,255,240', 1], p: 250 }, { name: 'Diamant', c: ['#c8e8ff', '#ffffff', '#8ab8e0', '120,160,220', 1], p: 400 },
]);
// le corps : la teinte de la peau (elle multiplie la texture du modèle), la coiffure et sa couleur
export const SKINS = [
  { name: 'Très claire', c: [1.42, 1.27, 1.17] }, { name: 'Claire', c: [1.2, 1.08, 1.0] }, { name: 'Moyenne', c: [1, 1, 1] },
  { name: 'Mate', c: [0.82, 0.7, 0.6] }, { name: 'Brune', c: [0.62, 0.48, 0.38] }, { name: 'Foncée', c: [0.42, 0.31, 0.24] },
];
// m : le modèle de cheveux (null : aucun) ; x : la forme ajoutée (chignon, queue, afro, crête)
export const HAIRS = [
  { name: 'Raie', m: 'hair_simpleparted' }, { name: 'Ras', m: 'hair_buzzed' }, { name: 'Longs', m: 'hair_long' }, { name: 'Chauve', m: null },
  { name: 'Chignon', m: 'hair_buzzed', x: 'bun' }, { name: 'Queue de cheval', m: 'hair_buzzed', x: 'tail' }, { name: 'Afro', m: 'hair_buzzed', x: 'afro', p: 150 },
  { name: 'Crête', m: 'hair_buzzed', x: 'crest', p: 150 },
];
export const HAIRC = [
  { name: 'Châtain', c: [0.16, 0.1, 0.06] }, { name: 'Noir', c: [0.05, 0.04, 0.03] }, { name: 'Blond', c: [0.55, 0.38, 0.2] }, { name: 'Brun', c: [0.3, 0.18, 0.1] },
  { name: 'Roux', c: [0.5, 0.16, 0.05] }, { name: 'Gris', c: [0.35, 0.35, 0.36] }, { name: 'Platine', c: [0.85, 0.8, 0.7], p: 100 },
  { name: 'Bleu', c: [0.05, 0.2, 0.6], p: 120 }, { name: 'Rose', c: [0.8, 0.2, 0.45], p: 120 }, { name: 'Vert', c: [0.1, 0.5, 0.2], p: 120 }, { name: 'Violet', c: [0.35, 0.1, 0.55], p: 120 },
];
export const SLOTS = { kit: KITS, racket: RACKETS, glove: GLOVES, ball: BALLS, skin: SKINS, hair: HAIRS, hairc: HAIRC };
// ouvert ? stars : les étoiles gagnées ; won : les coupes gagnées [bronze, argent, or]
// has : déjà acheté ; un objet à prix s'ouvre seulement en l'achetant
export const open = (it, stars, won, has) => it.p ? !!has : stars >= (it.s || 0) && (it.cup == null || !!won?.[it.cup]);
export const gid = (slot, it) => slot + ':' + it.name;   // la clé d'un objet acheté (les listes ne font que grandir)
// les pièces d'un match : 10 pour avoir joué, 15 de plus pour la victoire, ×1,5 contre un Pro ou un Champion
export const coinsFor = (won, lvl) => Math.round((10 + (won ? 15 : 0)) * (lvl >= 2 ? 1.5 : 1));
export const needText = it => it.cup != null ? ['Coupe de bronze', 'Coupe d\'argent', 'Coupe d\'or'][it.cup] : it.s ? it.s + ' ★' : '';
