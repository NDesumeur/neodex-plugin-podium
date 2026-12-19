// Le pas de tir à l'arc : un pré tondu, cinq cibles en paille sur leurs chevalets à 70 m (la nôtre au milieu, en x = 0), les marques
// de distance, des manches à air qui montrent le vent, une haie d'arbres derrière les cibles et une tribune derrière le pas de tir.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { A } from '../archery/sim.js';

// le blason officiel : 10 anneaux, deux par couleur (jaune, rouge, bleu, noir, blanc), traits fins entre eux, la croix du centre
export function faceTexture(scene) {
  const N = 1024, t = new DynamicTexture('arcFace', N, scene, true), c = t.getContext(), m = N / 2, k = m / A.R * 0.995;
  c.fillStyle = '#d8cdb0'; c.fillRect(0, 0, N, N);
  const col = ['#f4f2ee', '#f4f2ee', '#1c1c1c', '#1c1c1c', '#2a8fd8', '#2a8fd8', '#e0322f', '#e0322f', '#ffd83a', '#ffd83a'];
  for (let r = 0; r < 10; r++) { c.beginPath(); c.arc(m, m, (10 - r) * A.RING * k, 0, 7); c.fillStyle = col[r]; c.fill(); c.lineWidth = 1.6; c.strokeStyle = r === 2 || r === 3 ? '#8a8a8a' : '#222'; c.stroke(); }
  c.beginPath(); c.arc(m, m, A.RING / 2 * k, 0, 7); c.lineWidth = 1; c.strokeStyle = '#333'; c.stroke();
  c.beginPath(); c.moveTo(m - 6, m); c.lineTo(m + 6, m); c.moveTo(m, m - 6); c.lineTo(m, m + 6); c.stroke();
  t.update(true); t.anisotropicFilteringLevel = 16; return t;
}

export function makeRange(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le pré : bandes de tonte dans le sens du tir, un peu d'usure sur le pas de tir
  const tex = new DynamicTexture('rangeT', { width: 512, height: 1024 }, scene, true), c = tex.getContext();
  for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? 'rgb(66,122,48)' : 'rgb(76,136,56)'; c.fillRect(k * 32, 0, 32, 1024); }
  const img = c.getImageData(0, 0, 512, 1024), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 24; d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.5; }
  c.putImageData(img, 0, 0); c.fillStyle = 'rgba(244,244,236,0.9)';
  const Z = z => (90 - z) / 110 * 1024;
  c.fillRect(0, Z(A.D) - 1.5, 512, 3); c.fillRect(0, Z(A.D + 3) - 1, 512, 2);   // la ligne de tir et la ligne d'attente
  for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) c.fillRect((x + 20) / 40 * 512 - 0.6, Z(A.D + 3), 1.2, Z(0) - Z(A.D + 3));   // les couloirs
  tex.update(true); tex.anisotropicFilteringLevel = 16;
  const grass = pbr('rangeG', [1, 1, 1], 0.92); grass.albedoTexture = tex; grass.environmentIntensity = 0.6;
  const gb = normalTex(scene, 'rangeN', 256, [32, 96, 200], 2.6, 43); grass.bumpTexture = gb; gb.uScale = 20; gb.vScale = 55; gb.level = 0.5;
  const ground = add(MeshBuilder.CreateGround('range', { width: 40, height: 110 }, scene)); ground.position.z = 35; ground.material = grass;
  const out = add(MeshBuilder.CreateGround('rangeOut', { width: 200, height: 200 }, scene)); out.position.set(0, -0.01, 35); out.material = pbr('rangeOutM', [0.14, 0.24, 0.1], 0.95);
  // les cibles : un pain de paille rond tressé sur un chevalet en bois, le blason dessus
  const face = faceTexture(scene), faceM = pbr('arcFaceM', [1, 1, 1], 0.85); faceM.albedoTexture = face;
  const straw = pbr('arcStraw', [0.74, 0.62, 0.38], 0.95), sn = normalTex(scene, 'strawN', 256, [10, 40, 160], 3, 17); straw.bumpTexture = sn; sn.uScale = sn.vScale = 3;
  const wood = pbr('arcWood', [0.42, 0.28, 0.16], 0.8), legs = [], bosses = [], faces = [];
  for (const x of [-6, -3, 0, 3, 6]) {
    const b = MeshBuilder.CreateCylinder('boss', { diameter: 1.3, height: 0.3, tessellation: 40 }, scene); b.rotation.x = Math.PI / 2 - 0.2; b.position.set(x, A.CY, 0.0); bosses.push(b);
    const f = MeshBuilder.CreateDisc('face', { radius: A.R, tessellation: 64 }, scene); f.position.set(x, A.CY, 0.0); f.rotation.x = 0.2; f.rotation.y = Math.PI;
    f.position.z += 0.158 * Math.cos(0.2); f.position.y += 0.158 * Math.sin(0.2); faces.push(f);   // sur la face avant du pain, penchée comme lui
    for (const s of [-1, 1]) { const l = MeshBuilder.CreateBox('leg', { width: 0.07, height: 2.3, depth: 0.07 }, scene); l.position.set(x + s * 0.72, 1.05, 0.05); l.rotation.x = -0.2; legs.push(l); }
    const l = MeshBuilder.CreateBox('legB', { width: 0.07, height: 2.1, depth: 0.07 }, scene); l.position.set(x, 1.0, -0.6); l.rotation.x = 0.45; legs.push(l);
  }
  add(Mesh.MergeMeshes(bosses, true), true).material = straw;
  for (const f of faces) { f.material = faceM; add(f); }
  // les numéros des couloirs sous les cibles
  add(Mesh.MergeMeshes(legs, true), true).material = wood;
  // les marques de distance au bord du pré
  const mk = [];
  for (const z of [10, 20, 30, 40, 50, 60]) for (const x of [-19, 19]) { const b = MeshBuilder.CreateBox('mark', { width: 0.3, height: 0.5, depth: 0.05 }, scene); b.position.set(x, 0.25, z); mk.push(b); }
  add(Mesh.MergeMeshes(mk, true)).material = pbr('arcMark', [0.92, 0.92, 0.9], 0.6);
  // la haie d'arbres derrière les cibles (arrêt de flèches) : des houppiers en sphères bosselées, sombres
  const leaf = pbr('arcLeaf', [0.1, 0.2, 0.08], 0.9), ln = normalTex(scene, 'leafN', 256, [8, 30, 120], 3.5, 29); leaf.bumpTexture = ln; ln.uScale = ln.vScale = 4;
  const crowns = [], trunks = [];
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 26; k++) { const x = -32 + k * 2.6 + R() * 1.2, z = -9 - R() * 5, h = 6 + R() * 5;
    const t = MeshBuilder.CreateCylinder('trunk', { diameter: 0.35, height: h * 0.5, tessellation: 8 }, scene); t.position.set(x, h * 0.25, z); trunks.push(t);
    const s = MeshBuilder.CreateSphere('crown', { diameter: 4 + R() * 2.5, segments: 8 }, scene); s.scaling.y = 1.3; s.position.set(x, h * 0.62, z); crowns.push(s); }
  add(Mesh.MergeMeshes(crowns, true)).material = leaf; add(Mesh.MergeMeshes(trunks, true)).material = wood;   // sans ombre : elle noircissait les cibles
  const net = add(MeshBuilder.CreatePlane('arcNet', { width: 40, height: 3.5 }, scene)); net.position.set(0, 1.75, -2.5); net.rotation.y = Math.PI; net.material = pbr('arcNetM', [0.16, 0.22, 0.16], 0.9);
  // les manches à air : un mât, une manche orange et blanche qui se tourne et se gonfle avec le vent
  const sockM = pbr('arcSock', [0.95, 0.42, 0.1], 0.7); sockM.backFaceCulling = false;
  const socks = [[-12, 45], [12, 25], [-12, 8]].map(([x, z]) => {
    const p = MeshBuilder.CreateCylinder('pole', { diameter: 0.06, height: 5, tessellation: 8 }, scene); p.position.set(x, 2.5, z); p.material = wood; add(p, true);
    const s = MeshBuilder.CreateCylinder('sock', { diameterTop: 0.35, diameterBottom: 0.16, height: 1.4, tessellation: 16, cap: Mesh.NO_CAP }, scene);
    s.setPivotPoint(new Vector3(0, 0.7, 0)); s.position.set(x, 4.3, z); s.material = sockM; add(s, true); return s; });
  // la tribune derrière le pas de tir
  const standM = pbr('arcStand', [0.32, 0.33, 0.35], 0.9), steps = [], seats = [];
  for (let r = 0; r < 8; r++) { const h = 0.45 * (r + 1) + 0.3, z = A.D + 7 + r * 0.85;
    const s0 = MeshBuilder.CreateBox('astep', { width: 30, height: h, depth: 0.85 }, scene); s0.position.set(0, h / 2, z + 0.42); steps.push(s0);
    for (let k = 0; k < 52; k++) seats.push([-14.3 + k * 0.55, h, z + 0.42, Math.PI]); }
  add(Mesh.MergeMeshes(steps, true), true).material = standM;
  const crowd = makeCrowd(st, seats, { n: Math.min(qual.crowd.n, 300), near: qual.crowd.near }, [0.1, 0.25, 0.5], 1.15);
  let ws = 0;
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer,
    // w : le vent de la simulation (m/s, > 0 vers la droite du tireur, qui regarde vers -z : vers -x du monde)
    update(dt, w = 0) { crowd.update(dt); ws += dt;
      const a = Math.min(1, Math.abs(w) / 6), dir = w > 0 ? -1 : 1;
      for (const [k, s] of socks.entries()) { s.rotation.z = dir * (0.35 + 1.15 * a) + Math.sin(ws * 7 + k) * 0.05 * (0.3 + a); s.rotation.y = Math.sin(ws * 0.7 + k) * 0.15; } },
  };
}
