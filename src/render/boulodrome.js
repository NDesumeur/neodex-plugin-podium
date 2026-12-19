// Le terrain de pétanque, sur une place de village : le gravier clair entre quatre planches, ses bosses (la donne change à chaque
// mène : le sol se soulève vraiment là où la boule va dévier), le cercle rouge, les platanes, les bancs et le public de chaque côté.
// Les boules d'acier sont striées (lisses et claires pour l'un, noires « carbone » pour l'autre), le cochonnet est en buis peint.
import { Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { P, ground } from '../petanque/sim.js';

export const VIS = 2;   // les bosses dessinées deux fois plus hautes que dans le calcul : on les voit, et les boules suivent le même sol
export function makeBoulodrome(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, sh = false) => { m.receiveShadows = true; all.push(m); if (sh) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le gravier : beige, des cailloux de toutes les tailles, plus clair là où l'on joue le plus
  const gt = new DynamicTexture('petGravel', 1024, scene, true), g = gt.getContext();
  g.fillStyle = '#b9a586'; g.fillRect(0, 0, 1024, 1024);
  for (let k = 0; k < 26000; k++) { const r = Math.random() ** 3 * 5 + 0.6, l = 120 + Math.random() * 110; g.fillStyle = `rgba(${l + 20},${l + 6},${l - 18},${0.35 + Math.random() * 0.5})`; g.beginPath(); g.ellipse(Math.random() * 1024, Math.random() * 1024, r, r * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, 7); g.fill(); }
  for (let k = 0; k < 4000; k++) { g.fillStyle = `rgba(60,48,32,${0.15 + Math.random() * 0.2})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 1.5, 1.5); }
  gt.update(true); gt.wrapU = gt.wrapV = 1; gt.uScale = 2; gt.vScale = 7.5; gt.anisotropicFilteringLevel = 16;
  const gm = pbr('petGravelM', [1, 1, 1], 0.97); gm.albedoTexture = gt; const gn = normalTex(scene, 'petGravelN', 256, [30, 90, 200], 2.4, 41); gm.bumpTexture = gn; gn.uScale = 2; gn.vScale = 7.5; gn.level = 0.8;
  const NX = 40, NZ = 150;
  const terr = add(MeshBuilder.CreateGround('petTerrain', { width: P.W, height: P.L, subdivisionsX: NX, subdivisionsY: NZ, updatable: true }, scene)); terr.position.z = P.L / 2; terr.material = gm;
  const base = terr.getVerticesData(VertexBuffer.PositionKind).slice();
  function setBumps(S) {
    const pos = base.slice();
    for (let k = 0; k < pos.length; k += 3) pos[k + 1] = ground(S, pos[k], pos[k + 2] + P.L / 2)[0] * VIS;
    terr.updateVerticesData(VertexBuffer.PositionKind, pos);
    const nrm = []; VertexData.ComputeNormals(pos, terr.getIndices(), nrm); terr.updateVerticesData(VertexBuffer.NormalKind, nrm);
  }
  // le sol de la place autour : la terre battue et l'herbe usée
  const dt = new DynamicTexture('petDirt', 512, scene, true), d = dt.getContext(); d.fillStyle = '#8d7a5c'; d.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 6000; k++) { d.fillStyle = Math.random() < 0.3 ? `rgba(70,90,40,${Math.random() * 0.5})` : `rgba(${100 + Math.random() * 60},${85 + Math.random() * 50},${60 + Math.random() * 40},.5)`; d.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
  dt.update(true); dt.wrapU = dt.wrapV = 1; dt.uScale = dt.vScale = 12;
  const out = add(MeshBuilder.CreateGround('petOut', { width: 60, height: 80 }, scene)); out.position.set(0, -0.06, 8); const om = pbr('petOutM', [1, 1, 1], 0.95); om.albedoTexture = dt; out.material = om;
  // les planches autour du terrain
  const wood = pbr('petPlank', [0.42, 0.3, 0.18], 0.8), planks = [];
  for (const sx of [-1, 1]) { const b = MeshBuilder.CreateBox('pl', { width: 0.06, height: 0.12, depth: P.L + 0.12 }, scene); b.position.set(sx * (P.W / 2 + 0.03), 0.04, P.L / 2); planks.push(b); }
  for (const z of [-0.53, P.L + 0.03]) { const b = MeshBuilder.CreateBox('pl', { width: P.W + 0.12, height: 0.12, depth: 0.06 }, scene); b.position.set(0, 0.04, z); planks.push(b); }
  add(Mesh.MergeMeshes(planks, true), true).material = wood;
  // le cercle de lancer, en plastique rouge
  const ring = add(MeshBuilder.CreateTorus('petCircle', { diameter: 0.5, thickness: 0.018, tessellation: 40 }, scene)); ring.position.set(0, 0.006, 0.35); ring.material = pbr('petCircleM', [0.75, 0.08, 0.06], 0.4);
  // les platanes : un tronc tacheté (l'écorce qui pèle), un houppier en plusieurs boules
  const bt = new DynamicTexture('petBark', 256, scene, true), bc = bt.getContext(); bc.fillStyle = '#a49a7a'; bc.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 90; k++) { bc.fillStyle = ['#d8d2b4', '#7d7458', '#b7b28e', '#6f6a50'][k % 4]; bc.beginPath(); bc.ellipse(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 22, 6 + Math.random() * 14, Math.random() * 3, 0, 7); bc.fill(); }
  bt.update(true); const barkM = pbr('petBarkM', [1, 1, 1], 0.85); barkM.albedoTexture = bt;
  const leafM = pbr('petLeaf', [0.2, 0.33, 0.11], 0.9), ln = normalTex(scene, 'petLeafN', 256, [8, 30, 120], 3.5, 17); leafM.bumpTexture = ln; ln.uScale = ln.vScale = 4;
  const trunk = MeshBuilder.CreateCylinder('petTrunk', { diameterTop: 0.32, diameterBottom: 0.5, height: 5.5, tessellation: 9 }, scene); trunk.position.y = 2.75; trunk.bakeCurrentTransformIntoVertices(); trunk.material = barkM;
  const cp = []; for (const [x, y, z, r] of [[0, 6.8, 0, 2.6], [1.5, 6.2, 0.6, 2], [-1.4, 6.3, -0.5, 2.1], [0.3, 7.6, -1.2, 1.8], [-0.5, 7.4, 1.3, 1.9]]) { const s = MeshBuilder.CreateSphere('pc', { diameter: 2 * r, segments: 7 }, scene); s.position.set(x, y, z); cp.push(s); }
  const crown = Mesh.MergeMeshes(cp, true); crown.name = 'petCrown'; crown.material = leafM;
  add(trunk); add(crown);   // pas d'ombre des platanes sur le terrain : elle cacherait les bosses (et le gravier la rendait en stries)
  const spots = []; for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) spots.push([sx * (P.W / 2 + 4.6), -2 + k * 5.4 + (sx > 0 ? 2.2 : 0)]);
  spots.forEach(([x, z], k) => { const T = k ? trunk.createInstance('pt' + k) : trunk, C = k ? crown.createInstance('pcr' + k) : crown; const s = 0.85 + (k % 3) * 0.12;
    for (const m of [T, C]) { m.position.set(x, 0, z); m.scaling.setAll(s); m.rotation.y = k * 1.7; if (k) all.push(m); } });
  // les maisons de la place : des façades crépies, des volets, des toits de tuiles
  const facade = (col, sh) => { const t = new DynamicTexture('petHouse' + col, { width: 256, height: 256 }, scene, true), c = t.getContext(); c.fillStyle = col; c.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 600; k++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; c.fillRect(Math.random() * 256, Math.random() * 256, 6, 6); }
    for (const y of [40, 140]) for (const x of [30, 110, 190]) { c.fillStyle = '#2b2b30'; c.fillRect(x, y, 36, 56); c.fillStyle = sh; c.fillRect(x - 16, y, 15, 56); c.fillRect(x + 37, y, 15, 56); }
    c.fillStyle = '#5a3a22'; c.fillRect(104, 196, 48, 60); t.update(true); const m = pbr('petHouseM' + col, [1, 1, 1], 0.9); m.albedoTexture = t; return m; };
  const roofM = pbr('petRoof', [0.62, 0.3, 0.18], 0.85), hm = [facade('#e8d3a8', '#3d6e8a'), facade('#d9a77c', '#6b8a3d'), facade('#efe6d2', '#8a3d3d'), facade('#e0c08f', '#3d5f8a')];
  [[0, 24, 0], [-11, 24, 0], [11, 24, 0], [-15, 10, Math.PI / 2], [15, 10, -Math.PI / 2], [-15, -1, Math.PI / 2], [15, -1, -Math.PI / 2], [0, -9, Math.PI]].forEach(([x, z, ry], k) => {
    const h = 7 + (k % 3) * 1.5, w = 10.5, body = add(MeshBuilder.CreateBox('petHouse', { width: w, height: h, depth: 7, faceUV: undefined }, scene)); body.position.set(x, h / 2, z); body.rotation.y = ry; body.material = hm[k % 4];
    const roof = add(MeshBuilder.CreateCylinder('petRoofP', { diameter: 7.6, height: w + 0.4, tessellation: 3 }, scene)); roof.rotation.z = Math.PI / 2; roof.rotation.y = ry; roof.scaling.set(1, 1, 0.45); roof.position.set(x, h + 0.85, z); roof.material = roofM; });
  // les bancs et le public, le long des deux côtés
  const benchM = pbr('petBench', [0.25, 0.32, 0.2], 0.6), benches = [], seats = [];
  for (const sx of [-1, 1]) for (let r = 0; r < 2; r++) { const x = sx * (P.W / 2 + 1.1 + r * 0.9), h = r * 0.35;
    if (r) { const st0 = MeshBuilder.CreateBox('pst', { width: 0.9, height: h, depth: 11 }, scene); st0.position.set(x, h / 2, 7.5); benches.push(st0); }
    for (let q = 0; q < 19; q++) seats.push([x, h, 2.6 + q * 0.55, sx > 0 ? -Math.PI / 2 : Math.PI / 2]); }
  add(Mesh.MergeMeshes(benches, true)).material = benchM;
  const crowd = makeCrowd(st, seats, qual.crowd, [0.3, 0.42, 0.25], 1);
  // les boules : l'acier strié (deux finitions), le cochonnet
  const steel = (n, c, r) => { const t = new DynamicTexture(n + 'T', { width: 256, height: 128 }, scene, true), x = t.getContext(); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128);
    x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 1.5; for (const v of [40, 52, 76, 88]) { x.beginPath(); x.moveTo(0, v); x.lineTo(256, v); x.stroke(); }
    for (const u of [64, 192]) { x.beginPath(); x.moveTo(u, 0); x.lineTo(u, 128); x.stroke(); }
    t.update(true); const m = pbr(n, c, r, 1); m.albedoTexture = t; return m; };
  const bm = [steel('petSteel0', [0.82, 0.83, 0.85], 0.28), steel('petSteel1', [0.12, 0.12, 0.13], 0.35)];
  const proto = MeshBuilder.CreateSphere('petBall', { diameter: P.R * 2, segments: 18 }, scene);
  const balls = [], jackM = pbr('petJack', [0.95, 0.55, 0.08], 0.5);
  const jack = add(MeshBuilder.CreateSphere('petJack', { diameter: P.RJ * 2, segments: 12 }, scene), true); jack.material = jackM; jackM.emissiveColor = new Color3(0.35, 0.18, 0.02); jack.scaling.setAll(1.4);   // un peu lumineux : on le voit à 10 m
  proto.setEnabled(false);
  function setBalls(S, list) {   // list : [{o, x, y, z, dead}], le cochonnet en premier
    while (balls.length < list.length - 1) { const m = proto.clone('pb' + balls.length); m.setEnabled(true); m.receiveShadows = true; shadows.addShadowCaster(m); all.push(m); m.rotationQuaternion = null; balls.push(m); }
    list.forEach((b, k) => { const m = k ? balls[k - 1] : jack, r = b.o < 0 ? P.RJ * 1.4 : P.R; if (k) m.material = bm[b.o];
      m.isVisible = !b.dead; m.position.set(b.x, (b.air ? b.y : ground(S, b.x, b.z)[0] * VIS) + r, b.z);
      if (m.last) { const dz = b.z - m.last[1], dx = b.x - m.last[0]; m.rotation.x += dz / r; m.rotation.z -= dx / r; } m.last = [b.x, b.z]; });
    for (let k = list.length - 1; k < balls.length; k++) balls[k].isVisible = false;
  }
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer, setBalls, setBumps, height: (S, x, z) => ground(S, x, z)[0] * VIS,
    update(dt) { crowd.update(dt); },
  };
}
