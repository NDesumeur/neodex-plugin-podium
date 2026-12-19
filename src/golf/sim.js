// Le golf : la simulation, sans dessin. Chaque trou part du départ (0, 0) vers le drapeau en (px, D) ; le fairway suit la ligne
// départ–drapeau, avec du rough de chaque côté, des bunkers, un green rond qui penche, et le hors-limites au-delà de 50 m de la ligne
// (un coup de pénalité, on rejoue du même endroit). Le vent pousse la balle en vol. Le joueur le plus loin du trou joue. On tourne la
// visée au stick, on maintient A pour monter le club (plus on tient, plus c'est fort ; au-delà de 100 %, la balle part plus loin mais
// plus de travers), on relâche pour frapper. Le club est choisi selon la distance. Le moins de coups sur les trous gagne ; à égalité,
// un trou de plus.
import { NOIN, clamp, rnd } from '../core.js';

export const GF = { GR: 11, CUP: 0.054, BALL: 0.021, FULL: 70, OVER: 1.1, MAXS: 8, OB: 50, GRAV: 9.81, WK: 0.07 };
// les clubs : distance en vol à 100 % (m), angle de départ ; le putter fait rouler la balle jusqu'à 20 m sur le plat (la distance suit le carré de la force : les petits putts se dosent finement)
export const CLUBS = [{ n: 'Driver', c: 230, a: 13 }, { n: 'Bois 3', c: 205, a: 15 }, { n: 'Fer 5', c: 175, a: 20 }, { n: 'Fer 7', c: 150, a: 26 }, { n: 'Fer 9', c: 125, a: 33 },
  { n: 'Wedge', c: 95, a: 42 }, { n: 'Sand', c: 60, a: 52 }, { n: 'Putter', c: 20, a: 0 }];
const FRIC = { green: 0.6, fairway: 3, rough: 6.5, sand: 99 };   // le freinage au sol (m/s²)
const BOUNCE = { green: [0.25, 0.15], fairway: [0.3, 0.25], rough: [0.15, 0.1], sand: [0, 0] };   // ce qui reste après un rebond : [vertical, horizontal]

// les parcours : le décor change, et avec lui le vent et l'eau (bord de mer : la mer d'un côté ; automne : des étangs)
export const COURSES = [{ id: 'parc', n: 'Le Parc', w: 1 }, { id: 'mer', n: 'Bord de mer', w: 1.6 }, { id: 'automne', n: 'Les Étangs', w: 0.9 }, { id: 'montagne', n: 'La Montagne', w: 0.7 }, { id: 'desert', n: 'Le Désert', w: 1.2 }];
export function newMatch(cfg) {
  const N = [1, 3, 5].includes(cfg.len) ? cfg.len : 3;
  const S = { sport: 'golf', f: 0, rng: cfg.seed | 0, cfg: { holes: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ card: [], x: 0, z: 0, sh: 0, in: 0, bt: 0 })), hole: -1, H: null, th: 0, turn: 0, phase: 'aim', t: 0, aim: 0, hold: 0, ball: null, last: null, winner: -1, ev: [] };
  S.th = cfg.course >= 0 && cfg.course < COURSES.length ? cfg.course | 0 : (rnd(S) * COURSES.length) | 0;
  newHole(S); return S;
}
export const totals = S => S.P.map(p => p.card.reduce((a, b) => a + b, 0) + (S.phase !== 'over' && S.phase !== 'hole' ? p.sh : 0));
export const pars = S => S.pars || [];

// ——— le parcours ———
function newHole(S) {
  S.hole++;
  const D = Math.round(150 + rnd(S) * 230), px = Math.round((rnd(S) - 0.5) * 40), par = D < 200 ? 3 : D < 300 ? 4 : 5;
  const side = rnd(S) < 0.5 ? -1 : 1, fz = Math.min(D - 40, 200 + rnd(S) * 25);
  const C = COURSES[S.th], H = { D, px, par, th: S.th, fw: par === 3 ? 26 : 34, water: [], sea: 0,
    wind: [Math.round((rnd(S) * 2 - 1) * 60 * C.w) / 10, Math.round((rnd(S) * 2 - 1) * 50 * C.w) / 10],
    slope: [(rnd(S) * 2 - 1) * 0.03, (rnd(S) * 2 - 1) * 0.03],   // la pente du green (sans unité : 0,02 = 2 %)
    bunk: [[px + side * (GF.GR + 3.5), D - 4 + rnd(S) * 6, 4.5 + rnd(S) * 1.5], [px - side * (GF.GR + 2), D + 9, 4], ...(par > 3 ? [[cx0(D, px, fz) - side * 13, fz, 7]] : [])] };
  if (C.id === 'mer') H.sea = rnd(S) < 0.5 ? -1 : 1;   // la mer longe le trou, à 38 m de la ligne
  if (C.id === 'automne') { if (par === 3) H.water.push([px - side * 2, D - GF.GR - 9, 8]);   // un étang devant le green
    else H.water.push([cx0(D, px, D - 75) + side * 9, D - 75, 9 + rnd(S) * 3]); }
  S.H = H; (S.pars ||= []).push(par);
  for (const p of S.P) Object.assign(p, { x: 0, z: 0, sh: 0, in: 0, bt: 0 });
  S.turn = S.hole % 2; S.phase = 'aim'; S.t = 40; S.ball = null; aimAt(S);
  S.ev.push({ t: 'hole', n: S.hole });
}
const cx0 = (D, px, z) => px * z / D;
export const cx = (H, z) => cx0(H.D, H.px, z);
export function surf(H, x, z) {
  if (Math.hypot(x - H.px, z - H.D) < GF.GR) return 'green';
  for (const [bx, bz, r] of H.bunk) if (Math.hypot(x - bx, z - bz) < r) return 'sand';
  for (const [wx, wz, r] of H.water) if (Math.hypot(x - wx, z - wz) < r) return 'water';
  if (H.sea && (x - cx(H, z)) * H.sea > 38) return 'water';
  const off = Math.abs(x - cx(H, z));
  if (off > GF.OB || z < -15 || z > H.D + 40) return 'ob';
  if ((z < 6 && Math.abs(x) < 5) || (off < H.fw / 2 && z > 10 && z < H.D)) return 'fairway';
  return 'rough';
}
export const distPin = (H, x, z) => Math.hypot(H.px - x, H.D - z);
// le club pour cette distance : le plus court qui y arrive ; le driver seulement au départ, le sand dans le sable, le putter sur le green
export function club(S, i) {
  const P = S.P[i], H = S.H, s = surf(H, P.x, P.z), d = distPin(H, P.x, P.z);
  if (s === 'green' || (s !== 'sand' && d < GF.GR + 3)) return 7;   // sur le green ou juste à côté : le putter
  if (s === 'sand') return d > 70 ? 4 : 6;
  for (let k = 6; k >= 0; k--) if (CLUBS[k].c * (s === 'rough' ? 0.85 : 1) >= d * 0.98 && (k > 0 || (P.z < 1 && P.x === 0))) return k;
  return P.z < 1 && P.x === 0 && P.sh === 0 ? 0 : 1;
}
// le joueur suivant : le plus loin du trou parmi ceux qui ne l'ont pas fini
function next(S) {
  const live = [0, 1].filter(i => !S.P[i].in);
  if (!live.length) { endHole(S); return; }
  S.turn = live.length === 1 ? live[0] : distPin(S.H, S.P[0].x, S.P[0].z) >= distPin(S.H, S.P[1].x, S.P[1].z) ? 0 : 1;
  S.phase = 'aim'; S.t = 30; S.ball = null; aimAt(S); S.ev.push({ t: 'turn', i: S.turn });
}
function aimAt(S) { const P = S.P[S.turn]; S.aim = Math.atan2(S.H.px - P.x, S.H.D - P.z); S.hold = 0; S.P[S.turn].bt = 0; }
function endHole(S) {
  for (const p of S.P) p.card.push(p.sh);
  S.phase = 'hole'; S.t = 200; S.ev.push({ t: 'holeEnd', n: S.hole, sh: S.P.map(p => p.sh) });
}

// ——— le coup ———
// la vitesse de départ d'un coup plein (sans vent : la balle tombe à c × p mètres) ou d'un putt
export function launch(S, i, aim, p) {
  const P = S.P[i], k = club(S, i), C = CLUBS[k];
  if (k === 7) { const v = Math.sqrt(2 * FRIC.green * C.c) * p * (surf(S.H, P.x, P.z) === 'green' ? 1 : 1.6); /* hors du green, l'herbe freine : on tape plus fort */ return { x: P.x, y: 0, z: P.z, vx: Math.sin(aim) * v, vy: 0, vz: Math.cos(aim) * v, k, roll: 1 }; }
  const a = C.a * Math.PI / 180, v = Math.sqrt(C.c * p * GF.GRAV / Math.sin(2 * a)), h = v * Math.cos(a);
  return { x: P.x, y: 0.02, z: P.z, vx: Math.sin(aim) * h, vy: v * Math.sin(a), vz: Math.cos(aim) * h, k, roll: 0 };
}
// une image de la balle : en l'air (pesanteur et vent), puis les rebonds, puis elle roule (la pente du green la fait tourner)
export function ballStep(H, b, h = 1 / 60) {
  if (b.stop) return;
  if (!b.roll) {
    b.vy -= GF.GRAV * h; b.vx += H.wind[0] * GF.WK * h; b.vz += H.wind[1] * GF.WK * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    if (b.y <= 0) { const s = surf(H, b.x, b.z); b.y = 0; b.land ??= [b.x, b.z, s];
      if (s === 'ob' || s === 'water') { b.stop = 1; b.ob = 1; b.wet = s === 'water'; return; }
      const [kv, kh] = BOUNCE[s]; b.vy = -b.vy * kv; b.vx *= kh; b.vz *= kh; if (b.vy < 1.2) { b.roll = 1; b.vy = 0; } }
    return;
  }
  const s = surf(H, b.x, b.z), v = Math.hypot(b.vx, b.vz);
  if (s === 'ob' || s === 'water') { b.stop = 1; b.ob = 1; b.wet = s === 'water'; return; }
  if (s === 'green') { b.vx -= H.slope[0] * GF.GRAV * h; b.vz -= H.slope[1] * GF.GRAV * h; }
  const dv = FRIC[s] * h;
  if (v <= dv) { if (s !== 'green' || Math.hypot(H.slope[0], H.slope[1]) * GF.GRAV < FRIC.green * 1.05) { b.vx = b.vz = 0; b.stop = 1; return; } }
  else { b.vx -= b.vx / v * dv; b.vz -= b.vz / v * dv; }
  const x0 = b.x, z0 = b.z; b.x += b.vx * h; b.z += b.vz * h;
  // le trou : la balle y tombe si elle passe assez près et pas trop vite
  const ux = b.x - x0, uz = b.z - z0, l2 = ux * ux + uz * uz, k = l2 ? clamp(((H.px - x0) * ux + (H.D - z0) * uz) / l2, 0, 1) : 0;
  const d = Math.hypot(x0 + ux * k - H.px, z0 + uz * k - H.D);
  if (H.noCup) return;
  if (d < GF.CUP - GF.BALL * 0.3 && v < 1.6) { b.x = H.px; b.z = H.D; b.stop = 1; b.cup = 1; }
  else if (d < GF.CUP && v < 2.2) { const n = (b.x - H.px) * b.vz - (b.z - H.D) * b.vx > 0 ? 1 : -1, a = 0.35 * n; const c = Math.cos(a), sn = Math.sin(a);   // la balle lèche le bord
    [b.vx, b.vz] = [b.vx * c - b.vz * sn, b.vx * sn + b.vz * c]; b.vx *= 0.7; b.vz *= 0.7; b.lip = 1; }
}
// où s'arrête un coup sans erreur (pour l'ordinateur, et la cible affichée)
export function predict(S, i, aim, p, wind = true, noCup = false) {
  const H = { ...S.H, wind: wind ? S.H.wind : [0, 0], noCup }, b = launch(S, i, aim, p);
  b.near = [b.x, b.z]; let dm = 1e9;
  for (let n = 0; n < 60 * 25 && !b.stop; n++) { ballStep(H, b); const dd = Math.hypot(b.x - H.px, b.z - H.D); if (dd < dm) { dm = dd; b.near = [b.x, b.z]; } }
  return b;
}

function shoot(S, i) {
  const P = S.P[i], s = surf(S.H, P.x, P.z), p = clamp(S.hold / GF.FULL, 0.01, GF.OVER), k = club(S, i), put = k === 7;
  // l'erreur : selon le terrain, et bien plus forte quand on force au-delà de 100 %
  const lie = put ? 0.3 : s === 'rough' ? 2.2 : s === 'sand' ? 3 : 1.1, over = Math.max(0, p - 1) * 10;
  const g = () => rnd(S) + rnd(S) - 1;
  const da = g() * lie * (1 + over * 2.5) * Math.PI / 180, dp = 1 + g() * (put ? 0.03 : s === 'rough' ? 0.07 : s === 'sand' ? 0.12 : 0.03) + (s === 'rough' && !put ? -0.08 : 0);
  S.ball = launch(S, i, S.aim + da, p * dp); S.last = [P.x, P.z]; P.sh++;
  S.phase = 'flight'; S.t = 0; S.ev.push({ t: 'shot', i, k, p, put });
}
function settle(S) {
  const i = S.turn, P = S.P[i], b = S.ball;
  if (b.ob) { P.sh++; S.ev.push({ t: 'ob', i, wet: b.wet ? 1 : 0 }); }   // hors-limites : un coup de pénalité, la balle revient
  else { P.x = b.x; P.z = b.z; }
  if (b.cup) { P.in = 1; S.ev.push({ t: 'cup', i, sh: P.sh, par: S.H.par }); }
  else if (P.sh >= GF.MAXS) { P.in = 1; S.ev.push({ t: 'pick', i }); }   // au maximum de coups : la balle est ramassée
  else S.ev.push({ t: 'rest', i, s: surf(S.H, P.x, P.z), d: distPin(S.H, P.x, P.z) });
  S.phase = 'rest'; S.t = b.cup ? 150 : 90;
}

// ——— l'ordinateur : il cherche la visée et la force qui mènent au drapeau (ou au bout de son club), puis se trompe un peu selon son niveau ———
const LV = [{ a: 9, p: 0.25, pa: 9, pp: 0.45 }, { a: 6.5, p: 0.19, pa: 6.5, pp: 0.33 }, { a: 4.5, p: 0.14, pa: 4.5, pp: 0.24 }, { a: 3, p: 0.09, pa: 3, pp: 0.16 }];
function plan(S, i) {
  const P = S.P[i], H = S.H, k = club(S, i), put = k === 7, d = distPin(H, P.x, P.z), L = LV[clamp(S.cfg.lvl[i] | 0, 0, 3)];
  // la cible : le drapeau (un peu derrière pour un putt), ou sur la ligne au bout du club
  let tx = H.px, tz = H.D;
  if (!put && CLUBS[k].c < d * 0.95) { const r = CLUBS[k].c * 0.96, z = P.z + r * (H.D - P.z) / d; tx = cx(H, z); tz = z; }
  let aim = Math.atan2(tx - P.x, tz - P.z), p = put ? clamp(Math.sqrt((d + 0.4) / CLUBS[7].c), 0.01, 1) : clamp(Math.hypot(tx - P.x, tz - P.z) / CLUBS[k].c, 0.05, 1);
  for (let n = 0; n < 7; n++) {   // corrige d'après où la balle s'arrêterait
    const b = predict(S, i, aim, p, true, true), want = Math.hypot(tx - P.x, tz - P.z) + (put ? 0.35 : 0), got = Math.hypot(b.x - P.x, b.z - P.z) || 0.01;
    const [qx, qz] = put ? b.near : [b.x, b.z];   // un putt : le chemin doit passer par le trou (la pente le fait tourner)
    aim += Math.atan2(tx - P.x, tz - P.z) - Math.atan2(qx - P.x, qz - P.z);
    p = clamp(put ? p * Math.sqrt(want / got) : p * want / got, 0.01, 1);
  }
  const g = () => rnd(S) + rnd(S) - 1;
  return { aim: aim + g() * (put ? L.pa : L.a) * Math.PI / 180, p: clamp(p * (1 + g() * (put ? L.pp : L.p)), 0.01, 1) };
}
function bot(S, i) {
  const P = S.P[i], I = { ...NOIN };
  if (S.phase === 'aim' && S.t <= 0) {
    if (!P.bt) { const q = plan(S, i); P.bt = 1; P.ba = q.aim; P.bh = Math.round(q.p * GF.FULL); P.bw = 20 + ((rnd(S) * 30) | 0); }
    const da = P.ba - S.aim;
    if (Math.abs(da) > 0.0008) I.mx = Math.round(clamp(da / AIMSP, -1, 1) * 10) / 10;
    else if (--P.bw <= 0) I.a = 1;
  } else if (S.phase === 'swing') I.a = S.hold < P.bh ? 1 : 0;   // (la phase « down » n'attend rien)
  return I;
}

const AIMSP = 0.012;   // la visée tourne de 0,7° par image, stick à fond
export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const i = S.turn, I = S.cfg.bot[i] ? bot(S, i) : (ins[i] || NOIN);
  if (S.t > 0) S.t--;
  if (S.phase === 'aim') {
    if (S.t <= 0) { S.aim += clamp(I.mx, -1, 1) * AIMSP * (club(S, i) === 7 ? 0.35 : 1);
      if (I.a) { S.phase = 'swing'; S.hold = 0; S.ev.push({ t: 'back', i }); } }
  } else if (S.phase === 'swing') {
    if (I.a && S.hold < GF.FULL * GF.OVER) S.hold++;
    else { S.phase = 'down'; S.t = club(S, i) === 7 ? 8 : 16; S.ev.push({ t: 'down', i }); }   // le club redescend : la balle part au contact
  } else if (S.phase === 'down') {
    if (S.t <= 0) shoot(S, i);
  } else if (S.phase === 'flight') {
    S.t++; ballStep(S.H, S.ball);
    if (S.ball.stop || S.t > 60 * 30) settle(S);
  } else if (S.phase === 'rest') { if (S.t <= 0) next(S); }
  else if (S.phase === 'hole') {
    if (S.t <= 0) {
      const [a, b] = totals(S);
      if (S.hole + 1 >= S.cfg.holes && a !== b) { S.phase = 'over'; S.winner = a < b ? 0 : 1; S.ev.push({ t: 'over', w: S.winner }); }
      else newHole(S);
    }
  }
  return S;
}
