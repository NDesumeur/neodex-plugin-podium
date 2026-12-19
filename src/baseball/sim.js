// Le baseball : la simulation, sans dessin. Chacun frappe à son tour (une demi-manche jusqu'à 3 retraits), l'autre lance.
// Le lanceur vise dans la zone au stick et choisit son lancer : A rapide, B courbe (elle tourne en fin de course), X lente (elle
// trompe le batteur qui attend la rapide). Le batteur règle la hauteur de son élan au stick et frappe avec A : trop tôt ou trop
// tard, la balle part en fausse balle ou il la manque ; trop haut ou trop bas, la balle part au sol ou en chandelle. Les coureurs
// avancent tout seuls (simple = 1 base, double = 2, triple = 3, circuit = 4 ; but sur balles = on pousse). Les défenseurs ne sont pas
// joués : la façon dont la balle part (vitesse, angle, distance) décide si elle est attrapée.
import { NOIN, clamp, rnd } from '../core.js';

// la plaque en (0, 0), le lanceur en z = 18,44 ; la balle va vers -z, la frappe part vers +z
export const BB = { MOUND: 18.44, REL: 17.6, RELY: 1.55, SWING: 8, WIND: 36, ZX: 0.25, ZLO: 0.48, ZHI: 1.1, FENCE: [98, 118], G: 9.81, DRAG: 0.0032 };
// les lancers : vitesse (m/s), courbe (m/s² de côté)
export const PITCH = [{ n: 'Rapide', v: 34, ax: 0 }, { n: 'Courbe', v: 27, ax: 7 }, { n: 'Lente', v: 23, ax: 0 }];
export const fence = dir => BB.FENCE[0] + (BB.FENCE[1] - BB.FENCE[0]) * Math.cos(dir * 2);   // plus loin au centre
const inZone = (x, y) => Math.abs(x) < BB.ZX && y > BB.ZLO && y < BB.ZHI;

export function newMatch(cfg) {
  const N = [1, 2, 3].includes(cfg.len) ? cfg.len : 2;
  const S = { sport: 'baseball', f: 0, rng: cfg.seed | 0, cfg: { inn: N, bot: cfg.bot || [0, 0], lvl: cfg.lvl || [1, 1] },
    P: [0, 1].map(() => ({ runs: [], hits: 0, hr: 0, k: 0, b: 0 })), inn: 0, half: 0, outs: 0, balls: 0, strikes: 0, bases: [0, 0, 0],
    phase: 'ready', t: 90, aim: [0, 0.8], pt: 0, ball: null, swing: -1, sh: 0.8, lift: 0, plateF: 0, res: null, winner: -1, ev: [] };
  S.P[0].runs.push(0); S.ev.push({ t: 'half', inn: 0, half: 0 }); return S;
}
export const bat = S => S.half;   // qui frappe : 0 en haut de manche, 1 en bas
export const runs = S => S.P.map(p => p.runs.reduce((a, b) => a + b, 0));

function startPitch(S, type) {
  const [tx, ty] = S.aim, P = PITCH[type], err = () => (rnd(S) + rnd(S) - 1) * 0.06;
  const x1 = tx + err(), y1 = ty + err(), T = (BB.REL) / P.v, side = 1;   // la courbe part vers la droite du batteur
  const ax = -P.ax * side, vx = (x1 - 0 - 0.5 * ax * T * T) / T, vy = (y1 - BB.RELY + 0.5 * BB.G * T * T) / T;
  S.ball = { x: 0, y: BB.RELY, z: BB.REL, vx, vy, vz: -P.v, ax, hit: 0 };
  S.plateF = S.f + Math.round(T * 60); S.pt = type; S.swing = -1;
  S.phase = 'pitch'; S.t = 0; S.ev.push({ t: 'pitch', type, i: 1 - bat(S) });
}
// la frappe : on compare le moment du contact et la hauteur de l'élan à la balle quand elle passe la plaque
function contact(S) {
  const b = S.ball, e = (S.swing + BB.SWING) - S.plateF, hErr = S.sh - b.y, xOut = Math.max(0, Math.abs(b.x) - 0.32);
  const q = clamp(1 - Math.abs(e) / 9, 0, 1) * clamp(1 - Math.abs(hErr) / 0.3, 0, 1) * clamp(1 - xOut / 0.15, 0, 1);
  if (Math.abs(e) > 7 || Math.abs(hErr) > 0.3 || q < 0.05) { S.ev.push({ t: 'miss', e, i: bat(S) }); return false; }   // manqué : trop tôt (e < 0) ou trop tard
  const ev = 16 + 34 * Math.sqrt(q) + PITCH[S.pt].v * 0.12, la = clamp(12 - hErr * 150 + (rnd(S) - 0.5) * 10, -30, 75), dir = (e * 7 + (rnd(S) - 0.5) * 16) * Math.PI / 180;
  const L = la * Math.PI / 180, h = ev * Math.cos(L);
  S.ball = { x: 0, y: S.sh, z: 0.3, vx: Math.sin(dir) * h, vy: ev * Math.sin(L), vz: Math.cos(dir) * h, ax: 0, hit: 1 };
  // où elle retombe (sans rebond) et combien de temps elle reste en l'air
  const c = { ...S.ball }; let n = 0; while (c.y > 0 && n++ < 900) fly(c);
  const d = Math.hypot(c.x, c.z), dg = Math.atan2(c.x, c.z), foul = Math.abs(dg) > Math.PI / 4 || la < -12, air = n / 60;
  let r;
  if (foul) r = 'foul';
  else if (d > fence(dg) && la > 12) r = 'hr';
  else if (la > 50) r = 'out';   // chandelle
  else if (la >= 22) r = d > 80 ? (rnd(S) < 0.18 ? 'double' : 'out') : d > 35 ? (rnd(S) < 0.2 ? 'single' : 'out') : 'out';
  else if (la >= 7) r = d > 65 ? (rnd(S) < 0.5 ? (rnd(S) < 0.15 ? 'triple' : 'double') : 'out') : rnd(S) < 0.45 ? 'single' : 'out';
  else r = ev > 38 && rnd(S) < 0.35 ? 'single' : rnd(S) < 0.1 ? 'single' : 'out';
  S.res = r; S.phase = 'play'; S.t = Math.min(240, Math.max(70, n + 30)); S.ev.push({ t: 'hit', ev, la, dir, d, r, q, air, i: bat(S) });
  return true;
}
export function fly(b, h = 1 / 60) {   // pesanteur et un peu de freinage de l'air
  const v = Math.hypot(b.vx, b.vy, b.vz), k = b.hit ? BB.DRAG * v : 0;
  b.vx += (b.ax - k * b.vx) * h; b.vy += (-BB.G - k * b.vy) * h; b.vz += -k * b.vz * h;
  b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
}

function advance(S, n, walk) {
  const B = S.bases; let sc = 0;
  if (walk) { if (B[0]) { if (B[1]) { if (B[2]) sc++; B[2] = 1; } B[1] = 1; } B[0] = 1; }
  else { for (let k = 2; k >= 0; k--) if (B[k]) { B[k] = 0; if (k + n >= 3) sc++; else B[k + n] = 1; } if (n >= 4) sc++; else B[n - 1] = 1; }
  if (sc) { const P = S.P[bat(S)]; P.runs[P.runs.length - 1] += sc; S.ev.push({ t: 'runs', n: sc, i: bat(S) }); }
}
function result(S, r) {
  const P = S.P[bat(S)];
  S.ev.push({ t: 'res', r, i: bat(S) });
  const nextBatter = () => { S.balls = 0; S.strikes = 0; };
  if (r === 'ball') { if (++S.balls >= 4) { advance(S, 1, true); P.b++; S.ev.push({ t: 'res', r: 'walk', i: bat(S) }); nextBatter(); } }
  else if (r === 'strike') { if (++S.strikes >= 3) { S.outs++; P.k++; S.ev.push({ t: 'res', r: 'k', i: bat(S) }); nextBatter(); } }
  else if (r === 'foul') { if (S.strikes < 2) S.strikes++; }
  else if (r === 'out') { S.outs++; nextBatter(); }
  else { const n = { single: 1, double: 2, triple: 3, hr: 4 }[r]; P.hits++; if (n === 4) P.hr++; advance(S, n); nextBatter(); }
  S.phase = 'result'; S.t = r === 'ball' || r === 'strike' || r === 'foul' ? 40 : 80;
}
function endHalf(S) {
  S.bases = [0, 0, 0]; S.outs = 0; S.balls = 0; S.strikes = 0;
  const [a, b] = runs(S), last = S.inn >= S.cfg.inn - 1;
  if (S.half === 1 && last && a !== b) return over(S, a > b ? 0 : 1);
  if (S.half === 1) { S.inn++; S.half = 0; } else S.half = 1;
  S.P[S.half].runs.push(0); S.phase = 'ready'; S.t = 150; S.ev.push({ t: 'half', inn: S.inn, half: S.half });
}
function over(S, w) { S.phase = 'over'; S.winner = w; S.ev.push({ t: 'over', w }); }

// ——— l'ordinateur ———
const LV = [{ te: 4.2, he: 0.17, sw: 0.7, ch: 0.42, fool: 0.55, pz: 0.6, pe: 0.12 }, { te: 3.2, he: 0.13, sw: 0.8, ch: 0.32, fool: 0.4, pz: 0.65, pe: 0.09 },
  { te: 2.4, he: 0.1, sw: 0.86, ch: 0.22, fool: 0.28, pz: 0.7, pe: 0.07 }, { te: 1.7, he: 0.075, sw: 0.9, ch: 0.14, fool: 0.18, pz: 0.75, pe: 0.05 }];
const lv = (S, i) => LV[clamp(S.cfg.lvl[i] | 0, 0, 3)];
function botPitch(S, i, I) {
  if (S.t > -15) return;   // il prend son temps
  const L = lv(S, i), inz = rnd(S) < L.pz, g = () => rnd(S) + rnd(S) - 1;
  S.aim = inz ? [g() * 0.2, 0.55 + rnd(S) * 0.5] : [(rnd(S) < 0.5 ? -1 : 1) * (0.3 + rnd(S) * 0.15), 0.4 + rnd(S) * 0.85];
  S.aim[0] += g() * L.pe; S.aim[1] += g() * L.pe;
  const k = rnd(S); I[k < 0.5 ? 'a' : k < 0.78 ? 'b' : 'c'] = 1;
}
function botBat(S, i) {
  const b = S.ball, L = lv(S, i);
  if (S.bd == null) {   // il décide en voyant la balle partir : il frappe ou non, et quand
    const T = (b.z) / -b.vz, yP = b.y + b.vy * T - 0.5 * BB.G * T * T, xP = b.x + b.vx * T + 0.5 * b.ax * T * T, g = () => rnd(S) + rnd(S) - 1;
    const go = rnd(S) < (inZone(xP, yP) ? L.sw : L.ch);
    let when = S.plateF - BB.SWING + Math.round(g() * L.te * 1.4);
    if (S.pt && rnd(S) < L.fool) when -= Math.round((S.plateF - S.f) * (1 - PITCH[S.pt].v / PITCH[0].v) * 0.8);   // il attendait la rapide
    S.bd = { go, when, h: yP + g() * L.he * 1.4 };
  }
  return S.bd;
}

export function step(S, ins) {
  S.f++; S.ev.length = 0;
  if (S.phase === 'over') return S;
  const bi = bat(S), pi = 1 - bi, IB = S.cfg.bot[bi] ? NOIN : (ins[bi] || NOIN), IP = S.cfg.bot[pi] ? { ...NOIN } : (ins[pi] || NOIN);
  S.t--;
  if (S.phase === 'ready') {
    if (S.t > 0) return S;
    // le lanceur vise ; le batteur peut déjà régler sa hauteur
    if (!S.cfg.bot[pi]) { S.aim[0] = clamp(S.aim[0] + IP.mx * 0.012, -0.55, 0.55); S.aim[1] = clamp(S.aim[1] - IP.mz * 0.012, 0.3, 1.35); }
    else botPitch(S, pi, IP);
    if (!S.cfg.bot[bi]) S.lift = IB.mz;
    const type = IP.a ? 0 : IP.b ? 1 : IP.c ? 2 : -1;
    if (type >= 0 && !S.prevP) { S.phase = 'windup'; S.t = BB.WIND; S.pt = type; S.bd = null; S.ev.push({ t: 'windup', i: pi }); }
  } else if (S.phase === 'windup') {
    if (!S.cfg.bot[bi]) S.lift = IB.mz;
    if (S.t <= 0) startPitch(S, S.pt);
  } else if (S.phase === 'pitch') {
    const b = S.ball;
    if (S.cfg.bot[bi]) { const d = botBat(S, bi); if (d.go && S.swing < 0 && S.f >= d.when) { S.swing = S.f; S.sh = clamp(d.h, 0.4, 1.25); S.ev.push({ t: 'swing', i: bi }); } }
    else { S.lift = IB.mz; if (IB.a && !S.prevB && S.swing < 0) { S.swing = S.f; S.ev.push({ t: 'swing', i: bi }); } }
    fly(b);
    if (S.swing >= 0 && S.f === S.swing + BB.SWING && Math.abs(b.z) < 2.6) {   // le bâton passe : touché ou pas
      const z0 = b.z; b.z = 0; const y0 = b.y, x0 = b.x;
      const T = z0 / -b.vz; b.y = y0 + b.vy * T; b.x = x0 + b.vx * T;   // la balle au-dessus de la plaque
      if (!S.cfg.bot[bi]) S.sh = b.y + (S.lift || 0) * 0.09;   // le joueur : la batte suit la balle ; stick vers le haut = en l'air, vers le bas = au sol
      if (!contact(S)) { b.z = z0; b.y = y0; b.x = x0; }
    }
    if (S.phase === 'pitch' && b.z < -1.2) {   // dans le gant du receveur
      const T = 0;
      const xP = b.x - b.vx * ((b.z) / b.vz), yP = b.y - b.vy * ((b.z) / b.vz);
      result(S, S.swing >= 0 || inZone(xP, yP) ? 'strike' : 'ball'); S.ev.push({ t: 'mitt', inz: inZone(xP, yP) ? 1 : 0 });
    }
  } else if (S.phase === 'play') {
    if (S.ball.y > 0) fly(S.ball); else { S.ball.vx *= 0.97; S.ball.vz *= 0.97; S.ball.x += S.ball.vx / 60; S.ball.z += S.ball.vz / 60; }
    if (S.t <= 0) result(S, S.res);
  } else if (S.phase === 'result') {
    const [a, b] = runs(S);
    if (S.half === 1 && S.inn >= S.cfg.inn - 1 && b > a) return over(S, 1), S;   // le dernier batteur fait gagner : fini tout de suite
    if (S.t <= 0) { if (S.outs >= 3) endHalf(S); else { S.phase = 'ready'; S.t = 25; S.ball = null; S.aim = [0, 0.8]; } }
  }
  S.prevP = IP.a || IP.b || IP.c; S.prevB = IB.a;
  return S;
}
