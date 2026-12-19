// Les tirs au but à l'écran : le ballon (cuir blanc et pentagones noirs), le tireur qui prend son élan et frappe, le gardien qui plonge,
// la mire du tireur et la direction du gardien (pour soi seulement), le filet qui se gonfle, les caméras (derrière le tireur quand on tire,
// derrière le but quand on garde), et la feuille des tirs.
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { clamp, lerp } from '../core.js';
import { makeFx } from '../boxe/fx.js';
import { G, PWOK, goals, keeper, ext } from './sim.js';

// le chemin du tireur : de son départ en biais jusqu'au pied d'appui, à côté du ballon
// PLANT : le bassin au moment de la frappe ; dans l'animation Mixamo le pied droit arrive alors 0,5 m à sa droite et 0,2 m devant
const START = [-1.0, G.SPOT + 2.6], PLANT = [0.48, G.SPOT + 0.22];
export function makePenaltyView(K) {
  const { scene, st, audio, tr, $ } = K, pitch = K.pitch, fx = makeFx(scene, K.cam, [[1, 1, 1]]), FOV = 0.78;
  // le ballon : une sphère lisse, peinte sommet par sommet (noir près des 12 centres de pentagones, fine couture grise aux bords)
  const ball = MeshBuilder.CreateSphere('pball', { diameter: G.BR * 2, segments: 40 }, scene), ph = (1 + Math.sqrt(5)) / 2;
  const PC = [[0, 1, ph], [0, -1, ph], [0, 1, -ph], [0, -1, -ph], [1, ph, 0], [-1, ph, 0], [1, -ph, 0], [-1, -ph, 0], [ph, 0, 1], [-ph, 0, 1], [ph, 0, -1], [-ph, 0, -1]].map(v => new Vector3(...v).normalize());
  const pos = ball.getVerticesData(VertexBuffer.PositionKind), col = [];
  for (let i = 0; i < pos.length; i += 3) { const v = new Vector3(pos[i], pos[i + 1], pos[i + 2]).normalize(); let m = -1; for (const p of PC) m = Math.max(m, Vector3.Dot(v, p));
    const a = Math.acos(Math.min(1, m)), k = a < 0.3 ? 0.06 : a > 0.31 && a < 0.335 ? 0.55 : 0.97; col.push(k, k, k * 0.98, 1); }
  ball.setVerticesData(VertexBuffer.ColorKind, col);
  const bm = new PBRMaterial('pballM', scene); bm.albedoColor = new Color3(1, 1, 1); bm.roughness = 0.42; bm.metallic = 0; bm.clearCoat.isEnabled = true; bm.clearCoat.intensity = 0.35; ball.material = bm;
  ball.rotationQuaternion = Quaternion.Identity(); st.shadows.addShadowCaster(ball);
  // la mire (où l'on vise) et la marque du gardien (où l'on plongera)
  const ring = MeshBuilder.CreateTorus('pAim', { diameter: 0.42, thickness: 0.035, tessellation: 32 }, scene); ring.rotation.x = Math.PI / 2; ring.material = K.glowMat(1, 0.85, 0.2); ring.isPickable = false;
  const dot = MeshBuilder.CreateDisc('pAimD', { radius: 0.05, tessellation: 16 }, scene); dot.material = K.glowMat(1, 0.85, 0.2); dot.isPickable = false;
  const glove = MeshBuilder.CreateDisc('pKeep', { radius: 0.2, tessellation: 24 }, scene); glove.material = K.glowMat(0.25, 0.75, 1); glove.isPickable = false; glove.visibility = 0.7;
  const own = [ball, ring, dot, glove];
  let camInit = true; const camPos = new Vector3(), camTgt = new Vector3(); let shake = 0, emoT = [0, 0], emoQ = [null, null], emoW = [0, 0], spin = 0, kicked = 0, lastStep = 0;

  const V = {
    id: 'penalty', look: 'outdoor', ath: { sport: 'penalty' },
    show(on) { pitch.show(on); for (const m of own) m.setEnabled(on); K.cam.fov = FOV; if (!on) fx.off(); },
    snap: S => ({ b: { x: S.ball.x, y: S.ball.y, z: S.ball.z } }),
    hint: pad => pad ? tr('Tireur : stick pour viser, maintiens A pour t\'élancer, relâche dans le vert. Gardien : stick pour choisir le côté, A pour plonger')
      : `${tr('Tireur')} : ${tr('viser')} <kbd>ZQSD</kbd>/<kbd>↑↓←→</kbd> · ${tr('maintiens')} <kbd>${tr('Espace')}</kbd>, ${tr('relâche dans le vert')} · ${tr('Gardien')} : ${tr('côté')} <kbd>↑↓←→</kbd> + <kbd>${tr('Espace')}</kbd> ${tr('pour plonger')}`,
    score(S) {
      const N = Math.max(S.cfg.shots, ...S.P.map(p => p.shots.length)), g = goals(S);
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => { const v = S.P[i].shots[k];
        return `<td class="${S.kick === i && S.P[i].shots.length === k && S.phase !== 'over' ? 'cur' : ''}"><i class="pk ${v === 1 ? 'in' : v === 0 ? 'out' : ''}"></i></td>`; }).join('')}<td class="tot">${g[i]}</td></tr>`;
      return `<table class="pdBowl pdPk">${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; kicked = 0; },
    end(S) {
      const g = goals(S), n = S.P.map(p => p.shots.length), sv = S.P.map((p, i) => S.P[1 - i].shots.filter(v => !v).length);
      return { line: `${g[0]} – ${g[1]}`, rows: [[tr('Tirs au but'), g.map((v, i) => v + ' / ' + n[i])], [tr('Tirs manqués par l\'autre'), sv]] };
    },
  };
  V.event = (S, e) => {
    const me = K.me, kicker = K.names[e.i]?.split(' ·')[0];
    if (e.t === 'kick') { kicked = 1; audio.kick(e.v / 32); K.rumble(e.i === me ? 0.5 : 0.2, 110); spin = 0; fx.hit(new Vector3(0, 0.15, G.SPOT), 0, -1, 0.35, 0); K.puffs.burst('grass', new Vector3(0, 0.03, G.SPOT), 14, new Vector3(0, 0.3, -1.6));
      if (e.i === me) K.feel(e.q ? tr('Parfait !') : e.pw > PWOK[1] ? tr('Trop fort') : tr('Trop doux'), Math.round(e.v * 3.6) + ' km/h', e.q ? 'top' : 'bad'); }
    else if (e.t === 'dive') { audio.whoosh(1.2); }
    else if (e.t === 'res') {
      const A = K.ath[e.i], B = K.ath[1 - e.i];
      if (e.kind === 'but') { K.call(tr('BUT !'), kicker, 1800); audio.applause(1.4, 4); pitch.cheer(1); pitch.shake(e.x, e.y, 1); audio.net(); K.slow(0.5); shake = 0.25; A.emo = 'MX_bw_cheer'; emoT[e.i] = 3; }
      else if (e.kind === 'arret') { K.call(tr('ARRÊT !'), K.names[1 - e.i]?.split(' ·')[0], 1800); audio.punch(0.8, 1); audio.applause(1.1, 3); pitch.cheer(0.8); K.slow(0.7); shake = 0.2; K.rumble(1 - e.i === me ? 0.9 : 0.3, 250); emoQ[1 - e.i] = 'MX_bw_cheer'; emoW[1 - e.i] = 1.2; /* la joie du gardien après sa chute */ A.emo = 'MX_bw_sad'; emoT[e.i] = 2.6; }
      else if (e.kind === 'poteau') { K.call(tr('Poteau !'), kicker, 1700); audio.post(); pitch.cheer(0.5); shake = 0.15; A.emo = 'MX_bw_sad'; emoT[e.i] = 2.6; }
      else { K.call(tr('À côté !'), kicker, 1700); pitch.cheer(0.3); A.emo = 'MX_bw_sad'; emoT[e.i] = 2.6; }
      K.refresh();
    }
    else if (e.t === 'next') { emoQ = [null, null]; camInit = true; kicked = 0; K.refresh(); if (e.sudden) K.call(tr('Mort subite'), K.names[e.i].split(' ·')[0], 1600); else K.call(K.names[e.i].split(' ·')[0], tr('au tir'), 1200); }
    else if (e.t === 'run') audio.whistle();
    else if (e.t === 'over') { K.call(K.names[S.winner].split(' ·')[0], tr('remporte la séance'), 2400); audio.applause(1.6, 5); pitch.cheer(1); K.over(2400); }
  };
  V.tick = () => {};

  function cam(dt, S, bx, by, bz) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const keeperMe = S.kick !== K.me && !S.cfg.bot[K.me], party = S.phase === 'result' && S.t < 120;
    let want, tgt, sp = 3;
    if (party) { const w = S.res === 'arret' ? 1 - S.kick : S.kick, A = K.ath[w].root.position; want = new Vector3(A.x + 2.6, 1.5, A.z + (w === S.kick ? -3 : 3.2)); tgt = new Vector3(A.x, 1.1, A.z); sp = 2; }
    else if (keeperMe) { want = new Vector3(0.0, 1.85, -3.4); tgt = new Vector3(0, 0.9, G.SPOT); if (S.phase === 'flight') { want = new Vector3(bx * 0.15, 1.7, -3.1); sp = 4; } }
    else { want = new Vector3(0.9, 2.05, G.SPOT + 6.4); tgt = new Vector3(0, 1.0, 0);
      if (S.phase === 'flight' || S.phase === 'result') { want = new Vector3(bx * 0.25 + 0.6, 1.8, Math.max(6, G.SPOT + 6.4 - (G.SPOT - bz) * 0.45)); tgt = new Vector3(bx * 0.6, Math.min(by, 2) * 0.6 + 0.4, 0); sp = 5; } }
    if (camInit || !!party !== !!cam.party) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; cam.party = party; }
    const a = 1 - Math.exp(-dt * sp); camPos.addInPlace(want.subtract(camPos).scale(a)); camTgt.addInPlace(tgt.subtract(camTgt).scale(a));
    shake = Math.max(0, shake - dt * 0.6); const sh = shake * 0.1;
    K.cam.fov += ((party ? 0.6 : FOV) - K.cam.fov) * Math.min(1, dt * 3);
    K.cam.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z); K.cam.setTarget(camTgt);
  }
  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; fx.off(); for (const m of own) m.setEnabled(false); pitch.update(dt);
    K.cam.position.set(Math.sin(t * 0.08) * 5, 2.2, G.SPOT + 6 + Math.sin(t * 0.06) * 2); K.cam.setTarget(new Vector3(0, 1.2, 0));
    ath.forEach((A, i) => { A.emo = null; A.set(i ? 0 : -0.9, i ? 0.4 : G.SPOT + 1.2, i ? 0 : Math.PI); A.loco(0, 0, !!i, dt); A.act(null); A.gesture(null, 0, 0); }); };
  V.resetCam = () => { camInit = true; };

  V.draw = (S, prev, al, dt) => {
    ball.setEnabled(true);   // le menu l'a caché
    const ath = K.ath, i = S.kick, k = 1 - i, me = K.me, A = ath[i], B = ath[k];
    for (const n of [0, 1]) { if (emoQ[n] && (emoW[n] -= dt) <= 0) { ath[n].emo = emoQ[n]; emoT[n] = 2.4; emoQ[n] = null; }
      emoT[n] -= dt; if (emoT[n] <= 0 && ath[n].emo && S.phase !== 'over') ath[n].emo = null;
      if (S.phase === 'over') ath[n].emo = S.winner === n ? 'MX_bw_cheer' : 'MX_bw_sad'; }
    // le tireur : il attend en retrait, court en biais vers le ballon, pose le pied d'appui et frappe
    const run = S.phase === 'run' ? (S.r + al) / G.RUN : S.phase === 'aim' ? 0 : 1, rk = clamp(run, 0, 1), e2 = rk * rk * (3 - 2 * rk);
    const x = lerp(START[0], PLANT[0], e2), z = lerp(START[1], PLANT[1], e2), yaw = Math.PI + Math.atan2(PLANT[0] - START[0], START[1] - PLANT[1]) * (1 - rk);
    A.set(x, z, yaw);
    if (S.phase === 'run' && !kicked) { const n = Math.floor(S.r / 9); if (n !== lastStep) { lastStep = n; audio.step(); } }
    const kf = A.G.MX_pk_kick ? kickFrame(S, al) : -1;
    A.look = S.cfg.bot[i] && S.phase === 'run' ? (S.P[i].tell || 0) * 0.35 * rk : 0;   // l'ordi montre (ou fait semblant de montrer) son côté en courant
    if (A.emo) { A.act(null); A.loco(0, 0, false, dt); }
    else if (kf >= 0) { A.loco(0, 0, false, dt); A.act('MX_pk_kick', kf, 1); }
    else { A.act(null); A.loco(0, S.phase === 'run' ? 3.4 : 0, false, dt); }
    A.gesture(null, 0, 0);
    // le gardien : sur sa ligne, fléchi ; quand il plonge, le corps part vers sa main
    const e = S.K.f >= 0 ? ext(S, S.f + al) : 0, C = keeper(S.K, e), side = Math.abs(S.K.dx) > 0.25;
    const bx0 = S.phase === 'aim' ? Math.sin(performance.now() / 600) * 0.25 : 0;   // il se dandine sur sa ligne en attendant
    B.set(bx0 + (C.A[0] + C.B[0]) * 0.5 * (side ? 1 : 0), 0.25, 0);
    const dv = side ? (S.K.dx > 0 ? 'MX_gk_dive_r' : 'MX_gk_dive_l') : S.K.dy > 0.3 ? 'MX_gk_jump' : 'MX_gk_catch';
    if (B.emo) { B.act(null); B.loco(0, 0, false, dt); }
    else if (S.K.f >= 0 && B.G[dv]) { B.loco(0, 0, true, dt); B.act(dv, diveFrame(dv, e, S), 1); }
    else { B.act(null); B.loco(0, 0, true, dt);
      if (S.K.f >= 0 && side) { B.root.position.y = 0; B.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(0, 0, -Math.sign(S.K.dx) * e * 1.35); B.root.position.y = Math.sin(e * Math.PI) * 0.4; } }
    B.gesture(null, 0, 0);
    // le ballon
    const b = S.ball, bx = lerp(prev.b.x, b.x, al), by = lerp(prev.b.y, b.y, al), bz = lerp(prev.b.z, b.z, al);
    ball.position.set(bx, by, bz);
    const v = Math.hypot(b.vx, b.vy, b.vz); if (b.live && v > 0.2) { ball.rotate(new Vector3(-b.vz / v, 0, b.vx / v), v * dt / G.BR * 0.8, 1); spin += dt; }
    A.gaze = ball.position; B.gaze = ball.position; A.gazeW = B.gazeW = S.phase === 'over' ? 0 : 0.9;   // le tireur et le gardien ne quittent pas le ballon des yeux
    fx.trail(0, ball.position, b.live && v > 14 && S.phase === 'flight', dt); fx.update(dt); pitch.update(dt);
    // la mire du tireur (pour soi) et la marque du gardien (pour soi)
    const P = S.P[i], aimMe = i === me && !S.cfg.bot[me] && (S.phase === 'aim' || S.phase === 'run');
    ring.setEnabled(aimMe); dot.setEnabled(aimMe); if (aimMe) { ring.position.set(P.ax, P.ay, -0.02); dot.position.set(P.ax, P.ay, -0.02); dot.rotation.y = Math.PI; ring.scaling.setAll(S.phase === 'run' ? 0.8 : 1 + Math.sin(performance.now() / 220) * 0.06); }
    const keepMe = k === me && !S.cfg.bot[me] && S.K.f < 0 && (S.phase === 'aim' || S.phase === 'run' || S.phase === 'flight');
    glove.setEnabled(keepMe); if (keepMe) { const F = keeper(S.K, 1); glove.position.set(F.B[0], F.B[1], 0.3); glove.rotation.y = Math.PI; }
    cam(dt, S, bx, by, bz);
    // la jauge de force (zone verte : le bon moment pour relâcher)
    const pw = $('pdPow'), zs = pw.querySelector('s');
    if (i === me && !S.cfg.bot[me] && (S.phase === 'aim' || S.phase === 'run')) { pw.classList.add('on', 'zone'); zs.style.left = PWOK[0] / 1.2 * 100 + '%'; zs.style.width = (PWOK[1] - PWOK[0]) / 1.2 * 100 + '%';
      const f = P.rel ? P.pw : P.h / 48; $('pdPowI').style.width = (S.phase === 'run' ? Math.min(100, f / 1.2 * 100) : 0) + '%';
      $('pdPowT').textContent = S.phase === 'aim' ? tr('Vise, puis maintiens pour t\'élancer') : P.rel ? '' : tr('relâche dans le vert'); }
    else if (k === me && !S.cfg.bot[me] && (S.phase === 'aim' || S.phase === 'run')) { pw.classList.remove('zone'); pw.classList.add('on'); $('pdPowI').style.width = '0%';
      $('pdPowT').textContent = S.K.f >= 0 ? tr('Plongé !') : tr('Choisis ton côté, plonge au bon moment'); }
    else pw.classList.remove('on', 'zone');
  };
  // l'animation de frappe : l'élan de la course suit l'image de la simulation, le contact tombe au moment de la frappe
  const KICK = { start: 0, contact: 21, end: 44 };   // images (30/s) de l'animation Mixamo : départ, contact, fin
  function kickFrame(S, al) {
    if (S.phase === 'aim' || S.phase === 'over') return -1;
    const toK = S.phase === 'run' ? (G.RUN - S.r - al) / 2 : -(S.f - S.kf + al) / 2;   // en images à 30/s
    const f = KICK.contact - toK; return f < KICK.start ? -1 : Math.min(KICK.end, f);
  }
  // [départ du plongeon, bras le plus loin, au sol] (images à 30/s, mesurées sur les animations) : la simulation mène jusqu'à l'extension, la chute suit à vitesse réelle
  const DV = { MX_gk_dive_r: [14, 36, 50], MX_gk_dive_l: [14, 36, 50], MX_gk_jump: [10, 24, 42], MX_gk_catch: [2, 12, 30] };
  function diveFrame(n, e, S) { const [a, b, c] = DV[n], after = S.f - S.K.f - G.DIVE; return e < 1 ? a + (b - a) * e : Math.min(c, b + after / 2); }
  V.idle = dt => pitch.update(dt);
  return V;
}
