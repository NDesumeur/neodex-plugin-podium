// Le tir au pigeon à l'écran : le tireur sur son poste, le fusil épaulé qui suit le viseur (les mains posées dessus), l'autre tireur
// qui attend derrière, fusil baissé. À son tour, la caméra est juste derrière l'épaule et regarde où vise le fusil ; le cercle du
// viseur a la taille réelle de la gerbe de plombs à 25 m. Les plateaux orange, leurs éclats, la flamme au bout du canon.
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { clamp, lerp } from '../core.js';
import { T, dirOf, isDouble } from './sim.js';

const RD = 25;   // la distance où le cercle du viseur est dessiné
export function makeTrapView(K) {
  const { audio, tr, $, scene } = K, range = K.clays;
  const pbr = (n, c, r = 0.5, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le fusil superposé, façon fusil de parcours : deux canons bronzés qui s'affinent, bande ventilée et guidon, bascule argentée,
  // détente et pontet, fût et crosse en noyer veiné (profils extrudés le long du fusil). z vers l'avant, l'origine au creux de l'épaule.
  const steel = pbr('gunSteel', [0.06, 0.06, 0.065], 0.38, 0.55), nickel = pbr('gunNickel', [0.5, 0.5, 0.48], 0.3, 0.9);
  const gt = new DynamicTexture('gunWoodT', { width: 256, height: 64 }, scene, true), gc = gt.getContext();
  gc.fillStyle = '#7a4019'; gc.fillRect(0, 0, 256, 64);
  for (let k = 0; k < 60; k++) { gc.strokeStyle = `rgba(${20 + Math.random() * 30},${8 + Math.random() * 10},0,${0.25 + Math.random() * 0.35})`; gc.lineWidth = 0.6 + Math.random() * 1.6; gc.beginPath(); const y = Math.random() * 64; gc.moveTo(0, y); for (let x = 0; x <= 256; x += 16) gc.lineTo(x, y + Math.sin(x / 30 + k) * 3 + Math.random()); gc.stroke(); }
  gt.update(true); const walnut = pbr('gunWood', [1, 1, 1], 0.32); walnut.albedoTexture = gt; walnut.clearCoat.isEnabled = true; walnut.clearCoat.intensity = 0.6; walnut.clearCoat.roughness = 0.15;
  const oval = (w, h, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return new Vector3(Math.cos(a) * w / 2, Math.sin(a) * h / 2, 0); });
  const mkGun = k => {
    const parts = [], nick = [], wood = [];
    for (const y of [0.074, 0.046]) { const b = MeshBuilder.CreateCylinder('barrel', { diameterTop: 0.0185, diameterBottom: 0.026, height: 0.76, tessellation: 16 }, scene); b.rotation.x = Math.PI / 2; b.position.set(0, y, 0.56); parts.push(b);
      const mz = MeshBuilder.CreateCylinder('muzzle', { diameter: 0.021, height: 0.025, tessellation: 16 }, scene); mz.rotation.x = Math.PI / 2; mz.position.set(0, y, 0.93); parts.push(mz); }
    const web = MeshBuilder.CreateBox('web', { width: 0.006, height: 0.03, depth: 0.7 }, scene); web.position.set(0, 0.06, 0.56); parts.push(web);
    const rib = MeshBuilder.CreateBox('rib', { width: 0.011, height: 0.004, depth: 0.74 }, scene); rib.position.set(0, 0.093, 0.56); parts.push(rib);
    for (let z = 0.22; z < 0.92; z += 0.045) { const p = MeshBuilder.CreateBox('post', { width: 0.004, height: 0.006, depth: 0.008 }, scene); p.position.set(0, 0.0895, z); parts.push(p); }
    const bead = MeshBuilder.CreateSphere('bead', { diameter: 0.006, segments: 6 }, scene); bead.position.set(0, 0.098, 0.925); nick.push(bead);
    const rec = MeshBuilder.CreateBox('receiver', { width: 0.044, height: 0.07, depth: 0.105 }, scene); rec.position.set(0, 0.058, 0.13); nick.push(rec);
    const top = MeshBuilder.CreateCylinder('recTop', { diameter: 0.044, height: 0.105, tessellation: 16 }, scene); top.rotation.x = Math.PI / 2; top.scaling.y = 0.5; top.position.set(0, 0.093, 0.13); nick.push(top);
    const lever = MeshBuilder.CreateBox('lever', { width: 0.012, height: 0.006, depth: 0.04 }, scene); lever.position.set(0.006, 0.1, 0.09); lever.rotation.y = 0.4; parts.push(lever);
    const tg = MeshBuilder.CreateTorus('guard', { diameter: 0.055, thickness: 0.005, tessellation: 16 }, scene); tg.rotation.z = Math.PI / 2; tg.scaling.y = 0.75; tg.position.set(0, 0.012, 0.115); parts.push(tg);
    const trig = MeshBuilder.CreateBox('trigger', { width: 0.005, height: 0.026, depth: 0.006 }, scene); trig.position.set(0, 0.018, 0.12); trig.rotation.x = 0.3; parts.push(trig);
    // le fût sous les canons, arrondi, et la crosse : poignée pistolet, busc, plaque de couche
    const fore = MeshBuilder.ExtrudeShapeCustom('fore', { shape: oval(1.15, 0.8), path: [new Vector3(0, 0.03, 0.19), new Vector3(0, 0.03, 0.46)], scaleFunction: i => 0.042 - i * 0.006, closeShape: true, cap: Mesh.CAP_ALL }, scene); wood.push(fore);
    const path = [new Vector3(0, 0.045, 0.075), new Vector3(0, 0.03, 0.02), new Vector3(0, 0.02, -0.06), new Vector3(0, 0.0, -0.18), new Vector3(0, -0.02, -0.29)];
    const stock = MeshBuilder.ExtrudeShapeCustom('stock', { shape: oval(0.36, 1), path, scaleFunction: i => [0.055, 0.05, 0.075, 0.11, 0.135][i] || 0.135, closeShape: true, cap: Mesh.CAP_ALL }, scene); wood.push(stock);
    const grip = MeshBuilder.ExtrudeShapeCustom('grip', { shape: oval(0.7, 1), path: [new Vector3(0, 0.035, 0.05), new Vector3(0, -0.035, 0.035)], scaleFunction: i => 0.04 - i * 0.004, closeShape: true, cap: Mesh.CAP_ALL }, scene); wood.push(grip);
    const pad = MeshBuilder.CreateBox('pad', { width: 0.045, height: 0.14, depth: 0.018 }, scene); pad.position.set(0, -0.02, -0.297); pad.rotation.x = -0.1; parts.push(pad);
    const g = Mesh.MergeMeshes(parts, true); g.material = steel; const n = Mesh.MergeMeshes(nick, true); n.material = nickel; n.parent = g;
    const w = Mesh.MergeMeshes(wood.filter(m => m !== fore), true); w.material = walnut; w.parent = g; fore.material = walnut; fore.parent = g;
    g.name = 'gun' + k; g.metadata = { stock: w, nick: n }; g.rotationQuaternion = new Quaternion(); for (const m of [g, n, w, fore]) K.st?.shadows?.addShadowCaster(m); return g;
  };
  const guns = [mkGun(0), mkGun(1)];
  // la flamme au bout du canon
  const flashM = new StandardMaterial('mzM', scene); flashM.emissiveColor = new Color3(1, 0.75, 0.35); flashM.disableLighting = true; flashM.alpha = 0.9;
  const flash = MeshBuilder.CreateSphere('mz', { diameter: 0.16, segments: 6 }, scene); flash.material = flashM; flash.isVisible = false; let flashT = 0;
  // le viseur : un anneau (la gerbe) et un point, toujours tournés vers la caméra, dessinés par-dessus le décor
  const retM = new StandardMaterial('trapRet', scene); retM.emissiveColor = new Color3(1, 1, 1); retM.disableLighting = true; retM.alpha = 0.85; retM.disableDepthWrite = true;
  const ring = MeshBuilder.CreateTorus('trapRing', { diameter: 2 * T.PAT * RD, thickness: 0.05, tessellation: 48 }, scene); ring.bakeCurrentTransformIntoVertices(); ring.rotation.x = Math.PI / 2; ring.bakeCurrentTransformIntoVertices();
  const dot = MeshBuilder.CreateSphere('trapDot', { diameter: 0.07, segments: 6 }, scene); dot.parent = ring;
  const edgeM = new StandardMaterial('trapRetE', scene); edgeM.emissiveColor = new Color3(0, 0, 0); edgeM.disableLighting = true; edgeM.alpha = 0.55; edgeM.disableDepthWrite = true;
  const edge = MeshBuilder.CreateTorus('trapEdge', { diameter: 2 * T.PAT * RD, thickness: 0.11, tessellation: 48 }, scene); edge.rotation.x = Math.PI / 2; edge.position.z = 0.02; edge.parent = ring; edge.material = edgeM; edge.renderingGroupId = 1;   // un liseré sombre : le cercle reste lisible sur le ciel clair
  ring.material = dot.material = retM; ring.billboardMode = Mesh.BILLBOARDMODE_ALL; ring.renderingGroupId = 1; dot.renderingGroupId = 1;
  const own = [...guns, flash, ring];
  let camInit = true, emo = [0, 0];
  const camPos = new Vector3(), camTgt = new Vector3(), UP = new Vector3(0, 1, 0);
  const SPOT = [[0, 0], [-2.2, -1.6]];   // le poste, et la place de celui qui attend

  const V = {
    id: 'trap', look: 'outdoor', ath: { sport: 'trap' },
    show(on) { range.show(on); for (const m of own) m.setEnabled(on); flash.isVisible = false; if (!on) K.ath?.forEach(A => A.root.setEnabled(true)); },
    snap: S => ({ ay: S.ay, ap: S.ap, clays: S.clays.map(c => ({ ...c })) }),
    hint: pad => pad ? tr('A pour appeler le plateau, puis vise au stick et tire avec A. Vise devant le plateau : les plombs mettent du temps à arriver')
      : `<kbd>Espace</kbd> ${tr('appeler le plateau, puis tirer')} · ${tr('flèches pour viser')} · ${tr('vise devant le plateau')}`,
    score(S) {
      const N = Math.max(S.cfg.n, S.P[0].sc.length, S.P[1].sc.length + (S.cur === 1 ? 1 : 0));
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => { const v = S.P[i].sc[k];
        return `<td class="${k === S.k && S.cur === i && S.phase !== 'over' ? 'cur' : ''}${k >= S.cfg.n ? ' sd' : isDouble(S, k) ? ' dbl' : ''}"><b class="${v >= 2 ? 'x' : ''}">${v == null ? '' : v ? v : '·'}</b></td>`; }).join('')}<td class="tot">${S.P[i].tot}</td></tr>`;
      return `<table class="pdBowl pdArc">${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; emo = [0, 0]; },
    end(S) { return { line: `${S.P[0].tot} – ${S.P[1].tot}`, rows: [[tr('Plateaux cassés'), S.P.map(p => p.hits)], [tr('Cartouches'), S.P.map(p => p.shots)], [tr('Réussite'), S.P.map(p => p.shots ? Math.round(p.hits / p.shots * 100) + ' %' : '–')]] }; },
  };
  V.event = (S, e) => {
    const who = i => K.names[i]?.split(' ·')[0];
    if (e.t === 'pull') { audio.say(tr('Pull !')); setTimeout(() => audio.thud(0.6), 120); }
    else if (e.t === 'launch') { audio.whoosh(1.4); }
    else if (e.t === 'fire') { audio.gun(); audio.thud(1.3); flashT = 0.06; K.rumble?.(0.6, 80); }
    else if (e.t === 'break') { const c = S.clays.find(c => c.br && Math.abs(c.x - e.x) < 0.01) || {}; range.burst(e.x, e.y, e.z, c.vx, c.vy, c.vz); audio.crash?.(); range.cheer(0.25);
      if (e.i === K.me || S.cfg.bot[K.me]) K.feel(e.pts >= 2 && e.n === 1 ? tr('Premier coup !') : tr('Cassé'), '+' + e.pts, e.pts >= 2 ? 'top' : ''); }
    else if (e.t === 'turn') { if (e.pts === 0) K.call(tr('Manqué'), who(e.i), 900); else if (e.n > 1 && e.all) { K.call(tr('Doublé !'), '+' + e.pts, 1200); audio.applause(0.7, 2); } K.refresh(); }
    else if (e.t === 'next') { camInit = true; K.refresh(); if (isDouble(S) && e.i === 0 && e.k === Math.ceil(S.cfg.n * 0.6)) K.call(tr('Les doublés'), tr('deux plateaux à la fois'), 1500); }
    else if (e.t === 'barrage') K.call(tr('Barrage !'), tr('un plateau chacun, le premier qui manque perd'), 1800);
    else if (e.t === 'over') { K.call(who(S.winner), tr('remporte le tir au pigeon'), 2400); audio.applause(1.5, 5); range.cheer(1); emo[S.winner] = 1; emo[1 - S.winner] = -1; K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => range.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; range.update(dt); for (const m of own) m.setEnabled(false);
    K.cam.fov = 0.8; K.cam.position.set(3 + Math.sin(t * 0.1) * 1.5, 1.8, -4); K.cam.setTarget(new Vector3(-0.5, 1.1, 1));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.lift = 0; A.set(i ? -1.3 : 0.5, i ? -0.8 : 0, 0.2); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  // l'épaule du tireur (dans le monde), d'où part le fusil
  const shoulder = (yaw) => new Vector3(Math.cos(yaw) * 0.16 + Math.sin(yaw) * 0.12, 1.43, -Math.sin(yaw) * 0.16 + Math.cos(yaw) * 0.12);
  function holdGun(A, g, base, dir, up) {
    g.position.copyFrom(base);
    Quaternion.FromLookDirectionLHToRef(dir.negate(), up, g.rotationQuaternion);   // ce calcul de Babylon renvoie le dos tourné : on lui donne la direction inverse
    const rt = base.add(dir.scale(0.06)).add(up.scale(-0.0)), lf = base.add(dir.scale(0.34)).add(up.scale(0.01));
    A.hands = [[rt, 1, [1, -1, -0.3]], [lf, 1, [-0.6, -1, 0.2]]];
  }

  V.draw = (S, prev, al, dt) => {
    const cur = S.cur, ay = prev ? lerp(prev.ay, S.ay, al) : S.ay, ap = prev ? lerp(prev.ap, S.ap, al) : S.ap;
    const dir = new Vector3(...dirOf(ay, ap));
    const mineNow = !S.cfg.bot[cur] && (cur === K.me || !S.cfg.bot[0] && !S.cfg.bot[1]) && (S.phase === 'ready' || S.phase === 'pull' || S.phase === 'fly');
    for (const i of [0, 1]) {
      const A = K.ath[i], g = guns[i], active = i === cur && S.phase !== 'over';
      A.gesture(null, 0, 0); A.look = 0; A.lift = 0;
      if (S.phase === 'over') { A.hands = null; A.act(null); A.set(SPOT[i === S.winner ? 0 : 1][0], SPOT[i === S.winner ? 0 : 1][1], 0.3); A.loco(0, 0, false, dt); A.emo = emo[i] > 0 ? 'MX_bw_cheer' : 'MX_bw_sad'; g.setEnabled(false); continue; }
      A.emo = null; g.setEnabled(true);
      if (active) { A.set(0, 0, ay * 0.85); A.loco(0, 0, false, dt); A.act('Pistol_Aim_Neutral', 2, 1);
        const side = Vector3.Cross(UP, dir).normalize(), up = Vector3.Cross(dir, side).normalize();
        const sh = mineNow ? new Vector3(0, T.EYE, 0).add(side.scale(0.17)).add(up.scale(-0.25)).add(dir.scale(0.12)) : shoulder(ay * 0.85);   // vu par les yeux : le fusil un peu plus bas, sinon la crosse cache tout
        holdGun(A, g, sh, dir, up); g.metadata.stock.isVisible = !mineNow; }   // la crosse, collée à la joue, ne ferait qu'un gros pavé à l'écran
      else { g.metadata.stock.isVisible = g.metadata.nick.isVisible = true; A.set(SPOT[1][0], SPOT[1][1], 0.25); A.loco(0, 0, false, dt); A.act('Pistol_Idle_Loop', (performance.now() / 33) % 60, 1); A.hands = null;
        const h = A.nodes.get('hand_r'); if (h) { g.position.copyFrom(h.getAbsolutePosition()); Quaternion.FromLookDirectionLHToRef(new Vector3(-0.15, 0.85, -0.5).normalize(), UP, g.rotationQuaternion); } }
    }
    // les plateaux, lissés entre deux images de la simulation
    range.setClays(S.clays.map((c, k) => { const q = prev?.clays?.[k]; return q && c.on && !c.br ? { ...c, x: lerp(q.x, c.x, al), y: lerp(q.y, c.y, al), z: lerp(q.z, c.z, al) } : c; }));
    range.update(dt);
    // le regard : le plateau en vol ; sinon la fosse d'où il sort (le tireur garde la tête sur le fusil, regard plus léger)
    { const c = S.clays.find(c => c.on && !c.br), at = c ? new Vector3(c.x, c.y, c.z) : new Vector3(0, 1.2, 18);
      K.ath.forEach((A, k) => { A.gaze = at; A.gazeW = S.phase === 'over' ? 0 : k === cur ? 0.45 : 0.9; }); }
    flashT -= dt; flash.isVisible = flashT > 0; if (flashT > 0) { const g = guns[cur]; flash.position.copyFrom(g.position.add(dir.scale(0.95))); flash.scaling.setAll(mineNow ? 0.35 : 1); }
    // le viseur : seulement pour un humain, à son tour
    const mine = !S.cfg.bot[cur] && (cur === K.me || !S.cfg.bot[0] && !S.cfg.bot[1]) && (S.phase === 'ready' || S.phase === 'pull' || S.phase === 'fly');
    K.ath.forEach((A, i) => A.root.setEnabled(!(mine && i === cur)));   // à son tour on voit par les yeux du tireur : seul le fusil reste
    const eye = new Vector3(0, T.EYE, 0);
    ring.setEnabled(mine); if (mine) ring.position.copyFrom(eye.add(dir.scale(RD)));
    retM.emissiveColor.set(S.shells === 2 ? 1 : 1, S.shells === 2 ? 1 : 0.75, S.shells === 2 ? 1 : 0.35);
    cam(dt, S, dir, mine);
    const pw = $('pdPow');
    if (mine) { pw.classList.add('on'); pw.classList.remove('zone'); $('pdPowI').style.width = S.shells * 50 + '%';
      $('pdPowT').textContent = S.phase === 'ready' ? (isDouble(S) ? tr('Doublé : appelle avec A / Espace') : tr('Appelle le plateau : A / Espace')) : S.phase === 'pull' ? tr('Pull !') : S.shells === 2 ? tr('Feu !') : S.shells === 1 ? tr('Encore une cartouche') : ''; }
    else pw.classList.remove('on');
  };

  function cam(dt, S, dir, mine) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    let want, tgt, sp = 6, fov = 0.72;
    if (mine) {   // juste derrière l'épaule : ce que voit le tireur, le fusil en bas à droite
      const side = Vector3.Cross(UP, dir).normalize(), eye = new Vector3(0, T.EYE, 0);
      want = eye.subtract(dir.scale(0.05)).add(side.scale(0.09)).add(UP.scale(-0.035)); tgt = eye.add(dir.scale(30)); sp = 30; fov = 0.62;
    } else {   // de côté, derrière : le tireur et la trajectoire des plateaux
      const live = S.clays.filter(c => c.on && !c.br), c = live.length ? live.reduce((a, b) => a.add(new Vector3(b.x, b.y, b.z).scale(1 / live.length)), Vector3.Zero()) : new Vector3(0, 3, 22);
      want = new Vector3(1.2, 2.1, -5.2); tgt = Vector3.Lerp(new Vector3(-0.2, 2.0, 14), c, 0.5); sp = 4; fov = 0.78;
      if (S.phase === 'over') { want = new Vector3(1.8, 1.6, 4.2); tgt = new Vector3(-0.8, 1.1, -0.6); sp = 2; }
    }
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(k));
    K.cam.fov += (fov - K.cam.fov) * Math.min(1, dt * 4); K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
