// Le baseball à l'écran : vue de derrière la plaque, le batteur et sa batte, le lanceur sur le monticule, la balle et sa traînée,
// la zone de prise, la cible du lanceur (seulement pour un lanceur humain), la hauteur de l'élan (seulement pour un batteur humain),
// la caméra qui suit les balles frappées, et le tableau des manches avec balles, prises, retraits et bases occupées.
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { clamp, lerp } from '../core.js';
import { BB, PITCH, bat, runs, fly } from './sim.js';

const FOV = 0.72;
// les images (30/s) des animations Mixamo
const HIT = { stance: 30, start: 34, hit: 38, end: 56 }, PI = { start: 28, rel: 46, end: 70 };
const BX = -0.8;   // le batteur, à gauche de la plaque (vu du receveur)
const NAMES = { single: 'Simple !', double: 'Double !', triple: 'Triple !', hr: 'Circuit !', out: 'Retiré', k: 'Retiré sur prises', walk: 'But sur balles', foul: 'Fausse balle', strike: 'Prise', ball: 'Balle' };
export function makeBaseballView(K) {
  const { audio, tr, $, st } = K, scene = st.scene, field = K.field;
  const pbr = (n, c, r, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // la batte : la poignée à l'origine, le bout vers +y
  const batM = pbr('batM', [0.72, 0.52, 0.3], 0.45), batP = [MeshBuilder.CreateCylinder('bat1', { diameterTop: 0.066, diameterBottom: 0.028, height: 0.84, tessellation: 12 }, scene)];
  batP[0].position.y = 0.42; const knob = MeshBuilder.CreateCylinder('knob', { diameter: 0.045, height: 0.02, tessellation: 12 }, scene); knob.position.y = 0; batP.push(knob);
  const batMesh = Mesh.MergeMeshes(batP, true); batMesh.material = batM; batMesh.rotationQuaternion = new Quaternion(); st.shadows.addShadowCaster(batMesh);
  const ball = MeshBuilder.CreateSphere('bball', { diameter: 0.09, segments: 12 }, scene); ball.material = pbr('bballM', [1, 1, 0.97], 0.5); st.shadows.addShadowCaster(ball);
  const NT = 70, trail = MeshBuilder.CreateLines('btrail', { points: Array.from({ length: NT }, () => new Vector3()), updatable: true }, scene); trail.color = new Color3(1, 1, 1); trail.alpha = 0.6;
  const reticle = MeshBuilder.CreateTorus('reticle', { diameter: 0.16, thickness: 0.012, tessellation: 32 }, scene); reticle.rotation.x = Math.PI / 2; const rm = pbr('retM', [1, 0.3, 0.2], 0.5); rm.emissiveColor = new Color3(1, 0.3, 0.2); reticle.material = rm;
  // l'aide au bon moment : un cercle autour de la balle, vert quand une frappe maintenant la toucherait
  const ring = MeshBuilder.CreateTorus('bbRing', { diameter: 0.3, thickness: 0.018, tessellation: 32 }, scene); ring.rotation.x = Math.PI / 2; const ringM = pbr('ringM', [1, 1, 1], 0.5); ringM.emissiveColor = new Color3(1, 1, 1); ring.material = ringM;
  const own = [batMesh, ball, trail, reticle, ring];
  let pts = [], camInit = true, swingAt = 0, pitchAt = 0, hitAt = 0, last = null, emo = [0, 0], emoT = 0;
  const camPos = new Vector3(), camTgt = new Vector3();

  // la batte suit un vrai élan de droitier (repère du terrain : le batteur regarde la plaque, +x ; le lanceur est vers +z) :
  // [image, position des mains, direction de la batte]. Les deux mains tiennent le manche (IK), la gauche en bas.
  const KEYS = [[HIT.stance, [-0.66, 1.38, -0.22], [0.12, 0.82, -0.55]], [HIT.start, [-0.7, 1.32, -0.32], [0.3, 0.45, -0.85]],
    [HIT.hit - 1, [-0.5, 1.05, -0.12], [0.55, -0.05, -0.85]], [HIT.hit, [-0.42, 1.0, 0.02], [1, -0.04, 0.12]], [HIT.hit + 4, [-0.38, 1.1, 0.28], [0.25, 0.05, 1]],
    [HIT.end, [-0.74, 1.42, 0.12], [-0.45, 0.35, -0.82]]];
  function placeBat(A, f, dy) {
    let k = 0; while (k < KEYS.length - 2 && f > KEYS[k + 1][0]) k++;
    const [f0, a, da] = KEYS[k], [f1, b, db] = KEYS[k + 1], t = clamp((f - f0) / (f1 - f0), 0, 1), e = t * t * (3 - 2 * t);
    const h = new Vector3(...a.map((v, i) => lerp(v, b[i], e))), d = new Vector3(...da.map((v, i) => lerp(v, db[i], e))).normalize();
    h.y += dy * clamp(1 - Math.abs(f - HIT.hit) / 6, 0, 1);   // au contact, les mains descendent ou montent vers la balle
    batMesh.position.copyFrom(h.subtract(d.scale(0.05)));   // le pommeau juste sous la main gauche
    Quaternion.FromUnitVectorsToRef(new Vector3(0, 1, 0), d, batMesh.rotationQuaternion);
    A.hands = [[h.add(d.scale(0.1)), 1, [0.6, -1, -0.4]], [h, 1, [-0.4, -1, -0.6]]];
  }
  const dots = (n, on) => Array.from({ length: n }, (_, k) => `<i class="${k < on ? 'on' : ''}"></i>`).join('');
  const V = {
    id: 'baseball', look: 'outdoor', ath: { sport: 'baseball' },
    show(on) { field.show(on); for (const m of own) m.setEnabled(on); K.cam.fov = FOV; },
    snap: S => ({ b: S.ball ? [S.ball.x, S.ball.y, S.ball.z] : null }),
    hint: pad => pad ? tr('Au bâton : A quand le cercle est vert, stick haut en l\'air, bas au sol. Au monticule : vise au stick, A rapide, B courbe, X lente')
      : `${tr('Au bâton')} : <kbd>${tr('Espace')}</kbd> ${tr('frapper quand le cercle est vert')}, <kbd>↑</kbd> ${tr('en l\'air')} <kbd>↓</kbd> ${tr('au sol')} · ${tr('Au monticule')} : ${tr('flèches pour viser')}, <kbd>J</kbd> ${tr('rapide')} <kbd>K</kbd> ${tr('courbe')} <kbd>L</kbd> ${tr('lente')}`,
    score(S) {
      const N = Math.max(S.cfg.inn, S.inn + 1), r = runs(S);
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => `<td class="${k === S.inn && S.half === i && S.phase !== 'over' ? 'cur' : ''}"><b>${S.P[i].runs[k] ?? ''}</b></td>`).join('')}<td class="tot">${r[i]}</td></tr>`;
      const B = S.bases;
      return `<table class="pdBowl pdBb">${row(0)}${row(1)}</table><div class="pdCount"><span>B ${dots(3, S.balls)}</span><span>P ${dots(2, S.strikes)}</span><span>R ${dots(2, S.outs)}</span>`
        + `<span class="dia"><b class="${B[1] ? 'on' : ''}"></b><b class="${B[2] ? 'on' : ''}"></b><b class="${B[0] ? 'on' : ''}"></b></span></div>`;
    },
    begin() { camInit = true; pts = []; emo = [0, 0]; },
    end(S) { return { line: runs(S).join(' – '), rows: [[tr('Coups sûrs'), S.P.map(p => p.hits)], [tr('Circuits'), S.P.map(p => p.hr)], [tr('Retraits sur prises'), S.P.map(p => p.k)]] }; },
  };
  const who = i => K.names[i]?.split(' ·')[0];
  V.event = (S, e) => {
    if (e.t === 'half') { camInit = true; K.call(`${tr('Manche')} ${e.inn + 1}`, `${who(e.half)} ${tr('au bâton')}`, 1800); K.refresh(); }
    else if (e.t === 'windup') { pitchAt = performance.now(); pts = []; }
    else if (e.t === 'pitch') audio.whoosh(0.5);
    else if (e.t === 'swing') { swingAt = performance.now(); audio.whoosh(0.8); }
    else if (e.t === 'mitt') { audio.block(); if (ball.isEnabled()) K.puffs.burst('dust', ball.position, 7, null, 0.5); }   // le cuir du gant claque, un peu de poussière
    else if (e.t === 'miss' && !S.cfg.bot[e.i]) K.feel(e.e < 0 ? tr('Trop tôt') : tr('Trop tard'), '', 'bad');
    else if (e.t === 'hit') { hitAt = performance.now(); pts = []; last = e; const big = e.r === 'hr';
      audio.hit(14 + e.q * 30, 1); K.rumble(e.i === K.me ? 0.4 : 0.1, 80); if (e.r !== 'foul' && e.r !== 'out') audio.applause(big ? 1.2 : 0.5, big ? 4 : 2); field.cheer(big ? 1 : e.r === 'out' ? 0.2 : 0.5); }
    else if (e.t === 'res') { const n = NAMES[e.r]; if (e.r === 'ball' || e.r === 'strike' || e.r === 'foul') K.feel(tr(n), `${S.balls}-${S.strikes}`, e.r === 'strike' ? 'bad' : '');
      else { K.call(tr(n), e.r === 'hr' ? who(e.i) : '', 1500); if (e.r === 'hr') { emo[e.i] = 1; emoT = performance.now(); } } K.refresh(); }
    else if (e.t === 'runs') { K.feel('+' + e.n, tr(e.n > 1 ? 'points' : 'point'), 'top'); K.refresh(); }
    else if (e.t === 'over') { K.call(who(S.winner), tr('remporte le match'), 2400); audio.applause(1.6, 5); field.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => field.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; field.update(dt); for (const m of own) m.setEnabled(false);
    K.cam.position.set(Math.sin(t * 0.06) * 6, 2.2, -6); K.cam.setTarget(new Vector3(0, 1, 6));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.set(-1.5 + i * 3, 1.5, 0); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  V.draw = (S, prev, al, dt) => {
    const ath = K.ath, now = performance.now(), bi = bat(S), pi = 1 - bi, mineB = !S.cfg.bot[bi] && (bi === K.me || S.cfg.bot[K.me]), mineP = !S.cfg.bot[pi] && (pi === K.me || S.cfg.bot[K.me]);
    for (const m of own) m.setEnabled(true);
    // la balle : dans la main du lanceur, en vol, ou cachée
    const B = S.ball; let bp = null;
    if (B && (S.phase === 'pitch' || S.phase === 'play' || (S.phase === 'result' && B.hit))) { const Q = prev?.b || [B.x, B.y, B.z]; bp = new Vector3(lerp(Q[0], B.x, al), Math.max(0.045, lerp(Q[1], B.y, al)), lerp(Q[2], B.z, al)); }
    // le batteur
    const Ab = ath[bi], Ap = ath[pi], tS = (now - swingAt) / 1000 * 30;
    Ab.hands = null; Ab.gesture(null, 0, 0); Ab.look = 0; Ab.emo = S.phase === 'over' ? (S.winner === bi ? 'MX_sp_win' : 'MX_bw_sad') : null;
    Ab.set(BX, 0, 0); Ab.loco(0, 0, false, dt);
    let fB = HIT.stance;
    if (S.swing >= 0 && (S.phase === 'pitch' || S.phase === 'play' || S.phase === 'result') && tS < 60) fB = Math.min(HIT.end, HIT.start + tS);
    if (!Ab.emo) Ab.act(B?.hit || fB === HIT.stance ? 'MX_bb_hit' : 'MX_bb_strike', fB === HIT.stance ? HIT.stance : B?.hit ? fB : Math.min(fB, 52), 1);
    placeBat(Ab, fB, S.ball && S.phase === 'pitch' ? clamp(S.sh - 0.8, -0.35, 0.3) : 0); batMesh.setEnabled(!Ab.emo); if (Ab.emo) Ab.hands = null;
    // le lanceur
    Ap.hands = null; Ap.gesture(null, 0, 0); Ap.look = 0; Ap.emo = S.phase === 'over' ? (S.winner === pi ? 'MX_sp_win' : 'MX_bw_sad') : null;
    Ap.set(0.3, BB.REL + 0.85, Math.PI); Ap.loco(0, 0, false, dt);
    const tP = (now - pitchAt) / 1000 * 30;
    if (!Ap.emo) { if (S.phase === 'windup' || (S.phase === 'pitch' && tP < 40)) Ap.act('MX_bb_pitch', Math.min(PI.end, PI.start + tP), 1); else Ap.act(null); }
    if (!bp && (S.phase === 'ready' || S.phase === 'windup')) { const h = Ap.nodes.get('hand_r'); if (h) bp = h.getAbsolutePosition().add(new Vector3(0, -0.03, 0)); }
    ball.setEnabled(!!bp); if (bp) ball.position.copyFrom(bp);
    // le batteur fixe le lanceur puis la balle ; le lanceur regarde le marbre puis suit la frappe
    Ab.gaze = bp ? ball.position : Ap.root.position.add(new Vector3(0, 1.6, 0)); Ap.gaze = bp && S.phase !== 'pitch' ? ball.position : Ab.root.position.add(new Vector3(0, 0.9, 0)); Ab.gazeW = Ap.gazeW = S.phase === 'over' ? 0 : 0.85;
    // la traînée de la balle frappée
    if (S.phase === 'play' && bp) { if (!pts.length || Vector3.Distance(bp, pts[pts.length - 1]) > 0.6) pts.push(bp.clone()); if (pts.length > NT) pts.shift(); }
    MeshBuilder.CreateLines('btrail', { points: Array.from({ length: NT }, (_, k) => pts[Math.min(k, pts.length - 1)] || new Vector3(0, -5, 0)), instance: trail }); trail.setEnabled(pts.length > 1);
    // la zone, la cible du lanceur humain, la hauteur de l'élan du batteur humain
    const aimNow = S.phase === 'ready' || S.phase === 'windup';
    field.zone.setEnabled(mineP || mineB);
    reticle.setEnabled(mineP && aimNow); reticle.position.set(S.aim[0], S.aim[1], 0);
    const showR = mineB && S.phase === 'pitch' && S.swing < 0 && bp && bp.z > -0.5; ring.setEnabled(!!showR);
    if (showR) { const e = Math.abs(S.f + BB.SWING - S.plateF); ring.position.copyFrom(bp); ring.scaling.setAll(1 + Math.min(3, bp.z / 6));
      ringM.emissiveColor = e <= 3 ? new Color3(0.2, 1, 0.3) : e <= 7 ? new Color3(1, 0.85, 0.2) : new Color3(0.9, 0.9, 0.9); }
    field.update(dt);
    cam(dt, S, bp);
    const pw = $('pdPow');
    if (mineP && aimNow && S.phase === 'ready' && S.t <= 0) { pw.classList.add('on'); pw.classList.remove('zone'); $('pdPowI').style.width = '0'; $('pdPowT').textContent = tr('Vise, puis A rapide · B courbe · X lente'); }
    else pw.classList.remove('on', 'zone');
  };

  function cam(dt, S, bp) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    let want, tgt, sp = 4;
    const t = (performance.now() - hitAt) / 1000;
    if ((S.phase === 'play' || (S.phase === 'result' && S.ball?.hit)) && bp && last) {   // la balle frappée : on monte derrière la plaque et on la suit
      const far = Math.hypot(bp.x, bp.z), k = clamp(far / 90, 0, 1);
      want = new Vector3(bp.x * 0.25, 4 + k * 10, -6 - k * 6); tgt = Vector3.Lerp(new Vector3(0, 1, 15), bp, Math.min(1, t * 2)); sp = 3;
    } else if (S.phase === 'over' || (S.phase === 'ready' && S.t > 60)) { want = new Vector3(6, 3, -7); tgt = new Vector3(0, 1.2, 6); sp = 1.5; }
    else { want = new Vector3(0.3, 1.65, -4.4); tgt = new Vector3(0, 1.05, 10); sp = 4; }   // derrière le receveur
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.5)));
    K.cam.fov = FOV; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
