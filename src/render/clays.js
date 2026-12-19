// Le stand de tir au pigeon : un grand pré en pente douce vers des collines boisées, la fosse en béton à 15 m (son toit au ras de
// l'herbe), le poste de tir en dalle avec son abri en bois et son râtelier, une tribune derrière, les plateaux orange et leurs éclats
// quand ils cassent (morceaux qui tournent et nuage de poussière orange).
import { Vector3, Color3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { T } from '../trap/sim.js';

export function makeClays(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.8, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // le pré : herbe tondue en bandes près du poste, plus haute et plus sombre au loin
  const gt = new DynamicTexture('clayGrass', { width: 1024, height: 1024 }, scene, true), g = gt.getContext();
  g.fillStyle = 'rgb(84,120,52)'; g.fillRect(0, 0, 1024, 1024);
  for (let k = 0; k < 12; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'; g.fillRect(0, k * 1024 / 12, 1024, 1024 / 12); }
  for (let k = 0; k < 9000; k++) { const x = R() * 1024, y = R() * 1024; g.fillStyle = `rgba(${40 + R() * 60},${70 + R() * 60},${20 + R() * 30},.35)`; g.fillRect(x, y, 2, 2 + R() * 4); }
  gt.update(true); gt.anisotropicFilteringLevel = 16;
  const gm = pbr('clayGrassM', [1, 1, 1], 0.95); gm.albedoTexture = gt; gt.wrapU = gt.wrapV = 1; gt.uScale = gt.vScale = 6;
  const gn = normalTex(scene, 'clayGrassN', 256, [16, 64, 200], 2.4, 41); gm.bumpTexture = gn; gn.uScale = gn.vScale = 30; gn.level = 0.5;
  const ground = add(MeshBuilder.CreateGround('clayGround', { width: 400, height: 400, subdivisions: 1 }, scene)); ground.position.set(0, 0, 150); ground.material = gm;
  // les collines boisées au fond et sur les côtés
  const hillM = pbr('clayHill', [0.16, 0.26, 0.11], 0.95), hills = [];
  for (let k = 0; k < 11; k++) { const a = -1.25 + k * 0.25, d = 210 + R() * 60, h = MeshBuilder.CreateSphere('hill', { diameter: 120 + R() * 80, segments: 10 }, scene);
    h.scaling.y = 0.22 + R() * 0.12; h.position.set(Math.sin(a) * d, -4, Math.cos(a) * d); hills.push(h); }
  add(Mesh.MergeMeshes(hills, true)).material = hillM;
  const leaf = pbr('clayLeaf', [0.12, 0.25, 0.09], 0.9), ln = normalTex(scene, 'clayLeafN', 256, [8, 30, 120], 3.5, 17); leaf.bumpTexture = ln; ln.uScale = ln.vScale = 4;
  const wood = pbr('clayWood', [0.36, 0.25, 0.15], 0.85);
  const cr = [[0, 0, 0, 5], [1.3, -0.6, 0.4, 3.6], [-1.2, -0.4, -0.5, 3.8], [0.2, 1.3, -0.3, 3.2], [-0.3, -0.9, 1.2, 3.4]].map(([x, y, z, d]) => { const s = MeshBuilder.CreateSphere('cc', { diameter: d, segments: 6 }, scene); s.position.set(x, y, z); return s; });
  const crown = add(Mesh.MergeMeshes(cr, true), true); crown.name = 'ccrown'; crown.material = leaf;   // un houppier fait de plusieurs boules : moins « sucette »
  const trunk = add(MeshBuilder.CreateCylinder('ctrunk', { diameter: 0.45, height: 4, tessellation: 6 }, scene), true); trunk.material = wood;
  const TM = [], CM = [], CC = [];
  for (let k = 0; k < 140; k++) { const side = k % 3, x = side === 0 ? -90 + R() * 180 : (side === 1 ? -1 : 1) * (42 + R() * 40), z = side === 0 ? 95 + R() * 40 : 5 + R() * 110, s = 0.8 + R() * 0.8;
    TM.push(Matrix.Compose(new Vector3(1, s, 1), Quaternion.Identity(), new Vector3(x, 2 * s, z)));
    CM.push(Matrix.Compose(new Vector3(s * (0.9 + R() * 0.3), s * (1 + R() * 0.4), s * (0.9 + R() * 0.3)), Quaternion.FromEulerAngles(0, R() * 6, 0), new Vector3(x, 4.6 * s + 1, z)));
    const t = R(); CC.push(0.11 + t * 0.06, 0.22 + t * 0.08, 0.07 + t * 0.03, 1); }
  const buf = ms => { const a = new Float32Array(ms.length * 16); ms.forEach((m, i) => m.copyToArray(a, i * 16)); return a; };
  trunk.thinInstanceSetBuffer('matrix', buf(TM), 16, true); crown.thinInstanceSetBuffer('matrix', buf(CM), 16, true); crown.thinInstanceSetBuffer('color', new Float32Array(CC), 4, true);
  // la fosse : un long bloc de béton enterré, son toit au ras de l'herbe, la fente noire devant
  const conc = pbr('clayConc', [0.62, 0.61, 0.58], 0.9), cn = normalTex(scene, 'clayConcN', 128, [12, 40], 1.5, 3); conc.bumpTexture = cn;
  const bunk = add(MeshBuilder.CreateBox('bunker', { width: 5, height: 0.9, depth: 2.2 }, scene), true); bunk.position.set(0, 0.1, T.TRAP + 0.6); bunk.material = conc;
  const slot = add(MeshBuilder.CreateBox('slot', { width: 3.6, height: 0.18, depth: 0.05 }, scene)); slot.position.set(0, 0.38, T.TRAP - 0.52); slot.material = pbr('slotM', [0.02, 0.02, 0.02], 1);
  // le poste : dalle, abri en bois (toit, montants), râtelier, numéro
  const pad = add(MeshBuilder.CreateBox('pad', { width: 3, height: 0.08, depth: 3 }, scene)); pad.position.set(0, 0.04, 0); pad.material = conc;
  const shed = []; for (const [w, h, d, x, y, z] of [[3.2, 0.08, 3.6, 0, 2.75, -1.1], [0.1, 2.7, 0.1, -1.5, 1.35, -2.7], [0.1, 2.7, 0.1, 1.5, 1.35, -2.7], [0.1, 2.7, 0.1, -1.5, 1.35, 0.4], [0.1, 2.7, 0.1, 1.5, 1.35, 0.4]]) {
    const b = MeshBuilder.CreateBox('shed', { width: w, height: h, depth: d }, scene); b.position.set(x, y, z); shed.push(b); }
  add(Mesh.MergeMeshes(shed, true), true).material = wood;
  // la tribune derrière le poste
  const standM = pbr('clayStand', [0.25, 0.32, 0.25], 0.85), steps = [], seats = [];
  for (let r = 0; r < 8; r++) { const h = 0.42 * (r + 1), z = -6 - r * 0.85, w = 22;
    const s0 = MeshBuilder.CreateBox('cstep', { width: w, height: h, depth: 0.85 }, scene); s0.position.set(0, h / 2, z - 0.42); steps.push(s0);
    for (let k = 0; k < w / 0.55 - 1; k++) seats.push([-w / 2 + 0.4 + k * 0.55, h, z - 0.42, 0]); }
  add(Mesh.MergeMeshes(steps, true), true).material = standM;
  const crowd = makeCrowd(st, seats, { n: qual.crowd.n * 0.6, near: qual.crowd.near }, [0.2, 0.35, 0.2], 1.1);
  // les plateaux : disque bombé orange, dessous noir
  const clayM = pbr('clayM', [0.95, 0.38, 0.05], 0.55); clayM.emissiveColor = new Color3(0.95, 0.4, 0.04); /* orange fluo : visible devant les arbres sombres */ const clayB = pbr('clayB', [0.05, 0.05, 0.05], 0.8);
  // 2,7 fois la vraie taille (11 cm) : bien visible à 30 m même sur un petit écran ; la simulation compte la même taille
  const mkClay = () => { const top = MeshBuilder.CreateCylinder('clay', { diameterTop: 0.2, diameterBottom: 0.3, height: 0.06, tessellation: 24 }, scene); top.material = clayM;
    const bot = MeshBuilder.CreateCylinder('clayb', { diameter: 0.3, height: 0.012, tessellation: 18 }, scene); bot.position.y = -0.015; bot.material = clayB; bot.parent = top; top.isVisible = false; bot.isVisible = false; all.push(top, bot); return top; };
  const clays = [mkClay(), mkClay()];
  // les éclats : 10 morceaux par plateau et un nuage de poussière
  const chipM = clayM, chips = [];
  for (let k = 0; k < 20; k++) { const c = MeshBuilder.CreateBox('chip', { width: 0.05, height: 0.012, depth: 0.03 }, scene); c.material = chipM; c.isVisible = false; all.push(c); chips.push({ m: c, v: new Vector3(), w: new Vector3(), t: 0 }); }
  const dustM = new StandardMaterial('dustM', scene); dustM.diffuseColor = new Color3(0.95, 0.5, 0.15); dustM.emissiveColor = new Color3(0.5, 0.25, 0.08); dustM.specularColor = new Color3(0, 0, 0); dustM.alpha = 0.6;
  const dust = [0, 1].map(() => { const d = MeshBuilder.CreateSphere('dust', { diameter: 0.4, segments: 6 }, scene); d.material = dustM; d.isVisible = false; all.push(d); return { m: d, t: 0 }; });
  let chipN = 0, dustN = 0;
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); if (!on) for (const c of clays) c.isVisible = c.getChildMeshes()[0].isVisible = false; },
    cheer: crowd.cheer,
    // place les plateaux de la simulation (positions déjà lissées)
    setClays(list) { clays.forEach((m, k) => { const c = list[k], on = !!c && c.on && !c.br; m.isVisible = on; m.getChildMeshes()[0].isVisible = on; if (on) { m.position.set(c.x, c.y, c.z); m.rotation.set(c.sp, 0, -c.sp * 0.6); } }); },
    burst(x, y, z, vx = 0, vy = 0, vz = 0) {
      for (let k = 0; k < 10; k++) { const c = chips[chipN++ % chips.length]; c.m.isVisible = true; c.m.position.set(x, y, z); c.t = 1.6;
        c.v.set(vx * 0.5 + (R() - 0.5) * 9, vy * 0.4 + R() * 5, vz * 0.5 + (R() - 0.5) * 9); c.w.set(R() * 20, R() * 20, R() * 20); }
      const d = dust[dustN++ % 2]; d.m.isVisible = true; d.m.position.set(x, y, z); d.t = 1; d.v = new Vector3(vx * 0.3, vy * 0.2, vz * 0.3);
    },
    update(dt) {
      crowd.update(dt);
      for (const c of chips) { if (c.t <= 0) continue; c.t -= dt; c.v.y -= 9.81 * dt; c.m.position.addInPlace(c.v.scale(dt)); c.m.rotation.addInPlace(c.w.scale(dt));
        if (c.m.position.y < 0.01) { c.m.position.y = 0.01; c.v.scaleInPlace(0.3); c.w.scaleInPlace(0.5); } if (c.t <= 0) c.m.isVisible = false; }
      for (const d of dust) { if (d.t <= 0) continue; d.t -= dt * 0.9; const s = 1 + (1 - d.t) * 5; d.m.scaling.setAll(s); d.m.visibility = Math.max(0, d.t) * 0.7; d.m.position.addInPlace(d.v.scale(dt)); if (d.t <= 0) d.m.isVisible = false; }
    },
  };
}
