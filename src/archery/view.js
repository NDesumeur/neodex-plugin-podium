// Le tir à l'arc à l'écran : l'archer de profil (bras d'arc tendu vers la cible, main de corde qui recule jusque sous le menton), l'arc
// classique (poignée, branches, corde, stabilisateur, viseur), la vue dans le viseur pendant qu'on bande (le monde bouge avec le
// tremblement, la croix reste au centre), la flèche suivie en vol, le gros plan sur la cible, et la feuille des points.
import { Vector3, Color3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { clamp, lerp } from '../core.js';
import { A as AR, sway, windAt, total, score } from './sim.js';

// une rotation qui tourne +z vers la direction d
const look = d => Quaternion.RotationYawPitchRoll(Math.atan2(d.x, d.z), -Math.asin(clamp(d.y, -1, 1)), 0);
const YAW = -3.06;   // dans l'animation Mixamo, l'arc pointe à 0,08 rad de l'axe du corps : ainsi il vise la cible (vers -z), l'archer de profil
const FOV = 0.8, SCOPE = 0.032, LINE = AR.D;
export function makeArcheryView(K) {
  const { scene, st, audio, tr, $ } = K, range = K.range;
  const pbr = (n, c, r = 0.5, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // l'arc, dans son repère : y vers le haut, z vers la cible, la poignée à l'origine
  const riserM = pbr('bowR', [0.08, 0.09, 0.12], 0.3, 0.8), limbM = pbr('bowL', [0.06, 0.06, 0.07], 0.35, 0.2), strM = pbr('bowS', [0.9, 0.9, 0.85], 0.6);
  const bow = new Mesh('bow', scene), parts = [];
  const riser = MeshBuilder.CreateBox('riser', { width: 0.035, height: 0.62, depth: 0.05 }, scene); riser.material = riserM; parts.push(riser);
  const stab = MeshBuilder.CreateCylinder('stab', { diameter: 0.014, height: 0.72, tessellation: 8 }, scene); stab.rotation.x = Math.PI / 2; stab.position.set(0, -0.08, 0.38); stab.material = riserM; parts.push(stab);
  const sight = MeshBuilder.CreateBox('sight', { width: 0.01, height: 0.01, depth: 0.2 }, scene); sight.position.set(-0.02, 0.12, 0.1); sight.material = riserM; parts.push(sight);
  for (const p of parts) p.parent = bow;
  const limbPath = (s, bend) => [[0.3, 0], [0.42, -0.02], [0.58, -0.07], [0.72, -0.13], [0.8, -0.11]].map(([y, z]) => new Vector3(0, s * y, z * (1 + bend * 0.8) - bend * 0.04 * (y - 0.3) / 0.5));
  const limbs = [1, -1].map(s => { const m = MeshBuilder.CreateTube('limb', { path: limbPath(s, 0), radius: 0.012, tessellation: 6, updatable: true }, scene); m.material = limbM; m.parent = bow; return m; });
  const string = MeshBuilder.CreateTube('string', { path: [new Vector3(0, 0.8, -0.11), new Vector3(0, 0, -0.22), new Vector3(0, -0.8, -0.11)], radius: 0.0018, tessellation: 4, updatable: true }, scene); string.material = strM;
  // les flèches : tube de carbone, pointe, trois plumes (la couleur de chaque joueur)
  const shaftM = pbr('arrS', [0.12, 0.12, 0.13], 0.35, 0.5), tipM = pbr('arrT', [0.75, 0.75, 0.78], 0.25, 1);
  const vaneM = [pbr('arrV0', [0.85, 0.12, 0.12], 0.6), pbr('arrV1', [0.12, 0.35, 0.9], 0.6)];
  function makeArrow(i) {
    const a = new Mesh('arrow' + i, scene);
    const s = MeshBuilder.CreateCylinder('shaft', { diameter: 0.0065, height: 0.74, tessellation: 6 }, scene); s.rotation.x = Math.PI / 2; s.position.z = 0.37; s.material = shaftM; s.parent = a;
    const t = MeshBuilder.CreateCylinder('tip', { diameterTop: 0, diameterBottom: 0.008, height: 0.03, tessellation: 6 }, scene); t.rotation.x = Math.PI / 2; t.position.z = 0.755; t.material = tipM; t.parent = a;
    for (let k = 0; k < 3; k++) { const v = MeshBuilder.CreatePlane('vane', { width: 0.016, height: 0.06 }, scene); v.rotation.x = Math.PI / 2; v.rotation.z = k * 2.094; v.position.z = 0.08; v.material = vaneM[i]; v.parent = a; v.material.backFaceCulling = false;
      const off = new Vector3(Math.cos(k * 2.094) * 0.008, Math.sin(k * 2.094) * 0.008, 0); v.position.addInPlace(off); }
    a.rotationQuaternion = Quaternion.Identity(); return a;
  }
  const nocked = [makeArrow(0), makeArrow(1)], fly = [makeArrow(0), makeArrow(1)], stuck = [];
  for (const m of [bow, ...nocked, ...fly]) for (const c of [m, ...m.getChildMeshes()]) st.shadows.addShadowCaster(c);
  const own = [bow, string, ...nocked, ...fly];
  // la croix du viseur (au centre de l'écran : c'est le monde qui tremble)
  const cross = document.createElement('div'); cross.className = 'pdCross'; $('pdPow').parentNode.appendChild(cross);
  let on = false, raise = [0, 0], shotT = 0, camInit = true, shotFrom = null, lastHit = null;
  const camPos = new Vector3(), camTgt = new Vector3();
  const toW = (x, y, z = 0) => new Vector3(-x, AR.CY + y, z);
  const faceZ = y => 0.148 - y * 0.2 + 0.74 - 0.07;   // où mettre l'arrière d'une flèche plantée de 7 cm dans le blason penché   // la simulation compte x vers la droite du tireur (vers -x du monde)

  const V = {
    id: 'archery', look: 'outdoor', ath: { sport: 'archery' },
    show(v) { on = v; for (const B of K.ath) B.fistL = 0; range.show(v); for (const m of own) m.setEnabled(v); for (const m of stuck) m.setEnabled(v); K.cam.fov = FOV; cross.classList.remove('on'); },
    snap: S => ({ t: S.t }),
    hint: pad => pad ? tr('Maintiens A pour bander l\'arc, vise au stick contre le vent, relâche quand la croix passe au centre')
      : `${tr('maintiens')} <kbd>${tr('Espace')}</kbd> ${tr('pour bander')} · ${tr('viser')} <kbd>ZQSD</kbd>/<kbd>↑↓←→</kbd> ${tr('contre le vent')} · ${tr('relâche pour tirer')}`,
    score(S) {
      const N = Math.max(S.cfg.arrows, ...S.P.map(p => p.sc.length)), t = total(S);
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => { const v = S.P[i].sc[k];
        return `<td class="${S.turn === i && S.P[i].sc.length === k && !S.so && S.phase !== 'over' ? 'cur' : ''}"><b class="${v === 10 ? 'x' : ''}">${v ?? ''}</b></td>`; }).join('')}<td class="tot">${t[i]}</td></tr>`;
      return `<table class="pdBowl pdArc">${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; for (const m of stuck) m.dispose(false, true); stuck.length = 0; lastHit = null; },
    end(S) {
      const t = total(S), tens = S.P.map(p => p.sc.filter(v => v === 10).length), avg = S.P.map(p => p.sc.length ? (p.sc.reduce((a, b) => a + b, 0) / p.sc.length).toFixed(1).replace('.', ',') : '–');
      return { line: `${t[0]} – ${t[1]}`, rows: [[tr('Flèches dans le 10'), tens], [tr('Moyenne par flèche'), avg]] };
    },
  };
  V.event = (S, e) => {
    const who = K.names[e.i]?.split(' ·')[0];
    if (e.t === 'draw') audio.whoosh(0.25);
    else if (e.t === 'shoot') { audio.bow(); K.rumble(e.i === K.me ? 0.35 : 0.1, 90); shotFrom = nocked[e.i].position.clone(); shotT = performance.now(); }
    else if (e.t === 'hit') {
      audio.thud(e.v ? 1 : 0.5);
      const a = makeArrow(e.i); a.position.copyFrom(toW(e.x, e.y, faceZ(e.y))); a.rotationQuaternion = Quaternion.RotationYawPitchRoll(Math.PI, 0.02, Math.random() * 6);
      for (const c of [a, ...a.getChildMeshes()]) st.shadows.addShadowCaster(c); stuck.push(a); lastHit = a; if (e.v) K.puffs.burst('straw', a.position, 22, new Vector3(0, 0.3, 0.9));   // la paille du blason vole vers l'archer
      if (e.so) K.call(tr('Barrage'), `${who} : ${Math.round(e.r * 1000) / 10} cm`, 1600);
      else if (e.v === 10 && e.r < AR.RING / 2) { K.call(tr('Dans le mille !'), who, 1700); audio.applause(1.4, 3.5); range.cheer(1); }
      else if (e.v === 10) { K.call('10 !', who, 1500); audio.applause(1.1, 3); range.cheer(0.8); }
      else if (e.v === 9) { K.call('9', who, 1200); audio.applause(0.6, 2); range.cheer(0.4); }
      else if (e.v === 0) K.call(tr('Hors cible'), who, 1400);
      else K.call(String(e.v), who, 1100);
      K.refresh();
    }
    else if (e.t === 'next') { camInit = true; K.refresh(); K.call(e.so ? tr('Barrage') : who, e.so ? `${who} ${tr('tire')}` : tr('à l\'arc'), 1300); }
    else if (e.t === 'over') { K.call(K.names[S.winner].split(' ·')[0], tr('remporte le duel'), 2400); audio.applause(1.6, 5); range.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };

  // après les animations et les bras : l'arc dans la main gauche, la corde et la flèche dans la main droite
  scene.onAfterAnimationsObservable.add(() => { if (!on || !K.S) return; const S = K.S;
    const i = S.turn, A = K.ath[i]; if (!A) return;
    const hl = A.nodes.get('hand_l'), hr = A.nodes.get('middle_01_r') || A.nodes.get('hand_r'); if (!hl || !hr) return;
    for (const B of K.ath) B.fistL = B === A ? 1 : 0; const g = A.palmL || hl.getAbsolutePosition(), up = raise[i] > 0.5;
    bow.position.copyFrom(A.palmL ? g : up ? g.add(new Vector3(0, -0.02, -0.07)) : g);   // la poignée dans la paume, pas au poignet
    bow.rotationQuaternion = up ? Quaternion.RotationYawPitchRoll(Math.PI, 0, 0.05) : Quaternion.RotationYawPitchRoll(-Math.PI / 2, 0.15, 0);
    bow.computeWorldMatrix(true);
    const d = S.phase === 'aim' ? clamp(S.draw / AR.DRAW, 0, 1) : 0;
    for (const [k, m] of limbs.entries()) MeshBuilder.CreateTube('limb', { path: limbPath(k ? -1 : 1, d), instance: m });
    const W = bow.getWorldMatrix(), tip = s => Vector3.TransformCoordinates(limbPath(s, d)[4], W), rest = Vector3.TransformCoordinates(new Vector3(0, 0, -0.22), W);
    const nock = up && d > 0.05 ? hr.getAbsolutePosition() : rest;
    MeshBuilder.CreateTube('string', { path: [tip(1), nock, tip(-1)], instance: string });
    const ar = nocked[i]; ar.setEnabled(S.phase === 'aim' && up); nocked[1 - i].setEnabled(false);
    if (ar.isEnabled()) { const dir = g.subtract(nock).normalize(); ar.position.copyFrom(nock); ar.rotationQuaternion = look(dir); }
  });

  function cam(dt, S, al) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const i = S.turn, A = K.ath[i], meShoot = i === K.me && !S.cfg.bot[K.me];
    let want, tgt, fov = FOV, sp = 4;
    const H = A.head();
    if (S.phase === 'aim' && meShoot && S.draw > 0) {   // dans le viseur : le monde tremble, la croix reste au centre
      const d = clamp(S.draw / AR.DRAW, 0, 1), sw = sway(S, S.f + al), e = d * d * (3 - 2 * d);
      want = H.add(new Vector3(-0.02, 0.04, -0.1)); tgt = toW(S.ax + sw[0], S.ay + sw[1]); fov = lerp(0.55, SCOPE, e); sp = 30;
      camPos.copyFrom(want); camTgt.copyFrom(tgt); K.cam.fov = fov; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt); return;
    }
    if (S.phase === 'aim' && meShoot) { want = H.add(new Vector3(1.1, 0.25, 2.4)); tgt = new Vector3(0, AR.CY, 0); fov = 0.55; }
    else if (S.phase === 'aim') { want = new Vector3(-2.3, 1.55, LINE - 1.7); tgt = new Vector3(0.15, 1.35, LINE - 0.3); fov = 0.62; sp = 3; }   // l'autre tire : on le regarde de face
    else if (S.phase === 'flight') { const f = fly[i]; const back = f.position.add(new Vector3(0.5, 0.35, 2.2)); want = back; tgt = f.position.add(new Vector3(0, 0, -6)); fov = 0.6; sp = 40;
      if (f.position.z < 9) { want = new Vector3(1.2, AR.CY + 0.3, 6); tgt = toW(0, 0); fov = 0.3; sp = 6; } }
    else if (S.phase === 'result') { const h = lastHit ? lastHit.position : toW(0, 0); want = new Vector3(h.x + 0.15, AR.CY + 0.12, 4.2); tgt = new Vector3(h.x * 0.6, AR.CY + (h.y - AR.CY) * 0.6, 0); fov = 0.36; sp = 5; }
    else { const w = K.ath[S.winner] || A, p = w.root.position; want = new Vector3(p.x - 3, 1.6, p.z - 2.6); tgt = new Vector3(p.x, 1.2, p.z); fov = 0.6; sp = 2; }
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); K.cam.fov = fov; camInit = false; }
    const a = 1 - Math.exp(-dt * sp); camPos.addInPlace(want.subtract(camPos).scale(a)); camTgt.addInPlace(tgt.subtract(camTgt).scale(a));
    K.cam.fov += (fov - K.cam.fov) * Math.min(1, dt * sp);
    K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }

  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; on = false; for (const B of ath) B.fistL = 0; for (const m of own) m.setEnabled(false); cross.classList.remove('on'); range.update(dt, 2);
    K.cam.position.set(4 + Math.sin(t * 0.07) * 2, 2.1, LINE + 5); K.cam.setTarget(new Vector3(0, 1.3, LINE - 20));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.set(i ? 1.6 : -0.6, LINE + 0.8, Math.PI); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  V.draw = (S, prev, al, dt) => {
    const tgt = toW(0, 0, faceZ(0)); for (const A of K.ath) { A.gaze = tgt; A.gazeW = S.phase === 'over' ? 0 : 0.8; }   // les deux archers regardent le blason
    on = true; bow.setEnabled(true); string.setEnabled(true);   // le menu les a cachés
    const ath = K.ath, i = S.turn;
    for (const n of [0, 1]) { const A = ath[n], [x, z] = n === i ? [0.28, LINE] : [-1.8, LINE + 3.2];
      const shooting = n === i && (S.phase === 'aim' || S.phase === 'flight');
      const tr0 = shooting && (S.draw > 0 || S.phase === 'flight' || (S.phase === 'aim' && S.t <= 0)) ? 1 : 0;
      raise[n] += (tr0 - raise[n]) * Math.min(1, dt * (tr0 ? 6 : 3));
      A.set(x, z, shooting || raise[n] > 0.3 ? YAW : Math.PI);
      A.emo = S.phase === 'over' ? (S.winner === n ? 'MX_bw_cheer' : 'MX_bw_sad') : null;
      A.look = 0; A.headYaw = 0;
      A.loco(0, 0, false, dt); A.gesture(null, 0, 0);
      // le corps : l'animation Mixamo (lever l'arc en bandant, tenir en visant, lâcher puis baisser l'arc)
      const dd = clamp(S.draw / AR.DRAW, 0, 1);
      if (n !== i || S.phase === 'over' || raise[n] < 0.02) A.act(null);
      else if (S.phase === 'aim') A.act(dd < 1 ? 'MX_ar_shoot' : 'MX_ar_aim', dd < 1 ? 60 + 16 * dd : (S.f / 2) % 100, raise[n]);
      else A.act('MX_ar_shoot', Math.min(148, 116 + (performance.now() - shotT) / 33), raise[n]);
      A.hands = null;   // la pose Mixamo telle quelle : la forcer vers la cible tordait les bras
    }
    // la flèche en vol : de la corde à la cible, une légère courbe (le viseur est réglé pour 70 m)
    const f = fly[i]; fly[1 - i].setEnabled(false); f.setEnabled(S.phase === 'flight' && !!S.shot);
    if (f.isEnabled()) { const T = AR.FLY + Math.round((1 - S.shot.full) * 30), u = clamp(1 - (S.t - al) / T, 0, 1);
      const a = shotFrom || new Vector3(0, 1.5, LINE), b = toW(S.shot.x, S.shot.y, faceZ(S.shot.y)), h = 1.1 + (1 - S.shot.full) * 1.5;
      const p = Vector3.Lerp(a, b, u); p.y += 4 * h * u * (1 - u); const dy = 4 * h * (1 - 2 * u) / Math.max(1, Vector3.Distance(a, b));
      f.position.copyFrom(p); f.rotationQuaternion = look(b.subtract(a).normalize().add(new Vector3(0, dy, 0)).normalize()); }
    range.update(dt, S.phase === 'aim' ? windAt(S, S.f) : S.wind);
    cam(dt, S, al);
    // le viseur, le vent et la bande
    const meShoot = i === K.me && !S.cfg.bot[K.me], pw = $('pdPow'), d = clamp(S.draw / AR.DRAW, 0, 1);
    cross.classList.toggle('on', meShoot && S.phase === 'aim' && d > 0.7);
    if (S.phase === 'aim' || S.phase === 'flight') {
      const w = S.phase === 'aim' ? windAt(S, S.f) : S.shot?.w ?? S.wind, arrow = Math.abs(w) < 0.3 ? '·' : w > 0 ? '→' : '←';
      pw.classList.add('on'); pw.classList.remove('zone'); $('pdPowI').style.width = (meShoot && S.phase === 'aim' ? d * 100 : 0) + '%';
      $('pdPowT').textContent = `${tr('Vent')} ${arrow} ${Math.abs(w).toFixed(1).replace('.', ',')} m/s` + (meShoot && S.hold > AR.TIRED ? ' · ' + tr('le bras fatigue !') : '');
    } else pw.classList.remove('on', 'zone');
  };
  V.idle = dt => range.update(dt, 1);
  return V;
}
