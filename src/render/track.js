// Le stade d'athlétisme pour le 100 m : la ligne droite en tartan rouge (8 couloirs de 1,22 m, lignes blanches, numéros, ligne de départ
// et ligne d'arrivée), les blocs de départ, la pelouse au centre, la grande tribune le long de la ligne droite, le chrono géant et le
// portique de l'arrivée. La course va de x = 0 à x = 100 ; les couloirs sont en z = 1,22 × (n - 0,5), la tribune côté z < 0.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';

export const LANE = 1.22, lane = n => LANE * (n - 0.5);
export function makeTrack(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // ——— le tartan : de x = -20 à 120, de z = -1 à 11 ———
  const X0 = -20, X1 = 120, Z0 = -1, Z1 = 11, TW = 4096, TH = 512, sx = TW / (X1 - X0), sz = TH / (Z1 - Z0), X = x => (x - X0) * sx, Z = z => (z - Z0) * sz;
  const tex = new DynamicTexture('trackT', { width: TW, height: TH }, scene, true), c = tex.getContext();
  c.fillStyle = 'rgb(168,52,38)'; c.fillRect(0, 0, TW, TH);
  const img = c.getImageData(0, 0, TW, TH), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n; d[i + 1] += n * 0.5; d[i + 2] += n * 0.4; }
  c.putImageData(img, 0, 0);
  c.fillStyle = 'rgba(246,246,240,0.95)';
  for (let n = 0; n <= 8; n++) c.fillRect(0, Z(n * LANE) - 1.2, TW, 2.4);   // les lignes des couloirs (5 cm)
  c.fillRect(X(0) - 1.2, Z(0), 2.4, Z(8 * LANE) - Z(0));   // la ligne de départ
  c.fillRect(X(100) - 1.2, Z(0), 2.4, Z(8 * LANE) - Z(0));   // la ligne d'arrivée
  for (let k = 1; k < 10; k++) for (let n = 0; n < 8; n++) c.fillRect(X(k * 10) - 0.6, Z(n * LANE + 0.55), 1.2, 0.12 * sz);   // les repères tous les 10 m
  c.font = `bold ${Math.round(0.7 * sz)}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let n = 1; n <= 8; n++) for (const x of [-1.6, 101.6]) { c.save(); c.translate(X(x), Z(lane(n))); c.rotate(x < 50 ? Math.PI / 2 : -Math.PI / 2); c.scale(sx / sz * 0.25, 1); c.fillText(String(n), 0, 0); c.restore(); }
  tex.update(true); tex.anisotropicFilteringLevel = 16;
  const tm = pbr('trackM', [1, 1, 1], 0.88); tm.albedoTexture = tex;
  const tb = normalTex(scene, 'trackN', 256, [40, 120, 220], 1.6, 61); tm.bumpTexture = tb; tb.uScale = 140; tb.vScale = 12; tb.level = 0.5;
  const track = add(MeshBuilder.CreateGround('track', { width: X1 - X0, height: Z1 - Z0 }, scene)); track.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2); track.material = tm;
  // la pelouse du centre, puis l'herbe sous tout le reste
  const gtex = new DynamicTexture('infieldT', { width: 1024, height: 256 }, scene, true), g = gtex.getContext();
  for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? 'rgb(60,120,46)' : 'rgb(72,138,55)'; g.fillRect(k * 64, 0, 64, 256); }
  gtex.update(true);
  const gm = pbr('infieldM', [1, 1, 1], 0.92); gm.albedoTexture = gtex;
  const inf = add(MeshBuilder.CreateGround('infield', { width: X1 - X0, height: 60 }, scene)); inf.position.set((X0 + X1) / 2, -0.005, Z1 + 30); inf.material = gm;
  const curbM = pbr('curbM', [0.92, 0.92, 0.9], 0.5);
  const curb = add(MeshBuilder.CreateBox('curb', { width: X1 - X0, height: 0.05, depth: 0.05 }, scene)); curb.position.set((X0 + X1) / 2, 0.025, Z1); curb.material = curbM;
  // ——— les blocs de départ de chaque couloir ———
  const blk = [];
  for (let n = 1; n <= 8; n++) for (const [dx, dz] of [[-0.45, -0.15], [-0.75, 0.15]]) { const b = MeshBuilder.CreateBox('blk', { width: 0.12, height: 0.14, depth: 0.16 }, scene); b.position.set(dx, 0.07, lane(n) + dz); b.rotation.z = 0.7; blk.push(b);
    const r = MeshBuilder.CreateBox('rail', { width: 0.5, height: 0.03, depth: 0.04 }, scene); r.position.set(dx - 0.05, 0.015, lane(n) + dz); blk.push(r); }
  add(Mesh.MergeMeshes(blk, true), true).material = pbr('blkM', [0.75, 0.76, 0.8], 0.4, 0.8);
  // ——— le portique de l'arrivée (deux poteaux, une poutre) et le chrono géant ———
  const steel = pbr('gantM', [0.2, 0.21, 0.24], 0.4, 0.8), parts = [];
  for (const z of [-0.6, 8 * LANE + 0.6]) { const p = MeshBuilder.CreateBox('gp', { width: 0.25, height: 4.4, depth: 0.25 }, scene); p.position.set(100, 2.2, z); parts.push(p); }
  const beam = MeshBuilder.CreateBox('gb', { width: 0.4, height: 0.7, depth: 8 * LANE + 1.5 }, scene); beam.position.set(100, 4.4, 4 * LANE); parts.push(beam);
  add(Mesh.MergeMeshes(parts, true), true).material = steel;
  const clockT = new DynamicTexture('clockT', { width: 512, height: 128 }, scene, true), cc = clockT.getContext();
  const clockM = pbr('clockM', [0, 0, 0], 0.5); clockM.emissiveTexture = clockT; clockM.emissiveColor = new Color3(1, 1, 1); clockM.albedoColor = new Color3(0.02, 0.02, 0.02);
  const clock = add(MeshBuilder.CreatePlane('clock', { width: 4, height: 1 }, scene)); clock.position.set(104, 3.2, -2.2); clock.rotation.y = -0.6; clock.material = clockM;
  const post = add(MeshBuilder.CreateBox('clockP', { width: 0.2, height: 2.8, depth: 0.2 }, scene), true); post.position.set(104, 1.4, -2.2); post.material = steel;
  let shown = '';
  const setClock = s => { if (s === shown) return; shown = s; cc.fillStyle = '#050505'; cc.fillRect(0, 0, 512, 128); cc.font = 'bold 96px "Courier New", monospace'; cc.textAlign = 'center'; cc.textBaseline = 'middle'; cc.fillStyle = '#ffcf3a'; cc.fillText(s, 256, 68); clockT.update(true); };
  setClock('0.00');
  // ——— les panneaux au bord de la piste, puis la grande tribune le long de la ligne droite ———
  const adT = new DynamicTexture('trackAd', { width: 2048, height: 128 }, scene, true), ac = adT.getContext();
  ['#0b3a7a', '#141414', '#7a0b1e', '#0b5a33'].forEach((col, k) => { ac.fillStyle = col; ac.fillRect(k * 512, 0, 512, 128); });
  ac.font = 'bold 70px Arial, sans-serif'; ac.textBaseline = 'middle'; ac.textAlign = 'center';
  ['PODIUM', 'NeoDex', '100 m', 'PODIUM'].forEach((w, k) => { ac.fillStyle = k % 2 ? '#ffd24a' : '#ffffff'; ac.fillText(w, k * 512 + 256, 68); });
  adT.update(true);
  const adM = pbr('trackAdM', [1, 1, 1], 0.45); adM.albedoTexture = adT; adM.emissiveTexture = adT; adM.emissiveColor = new Color3(0.5, 0.5, 0.5);
  for (let k = 0; k < 7; k++) { const b = add(MeshBuilder.CreateBox('tad', { width: 16, height: 0.9, depth: 0.1 }, scene), true); b.position.set(-12 + k * 18, 0.45, -1.6); b.rotation.y = Math.PI; b.material = adM; }
  const standM = pbr('trackStand', [0.3, 0.31, 0.33], 0.9), sn = normalTex(scene, 'betonT', 256, [6, 24, 90], 1.4, 31); standM.bumpTexture = sn; sn.uScale = sn.vScale = 8; sn.level = 0.5;
  const steps = [], seats = [], ROWS = 16, RD = 0.85, RH = 0.45, LEN = 130;
  for (let r = 0; r < ROWS; r++) { const h = RH * (r + 1) + 1, z = -3 - r * RD;
    const s0 = MeshBuilder.CreateBox('tstep', { width: LEN, height: h, depth: RD }, scene); s0.position.set(50, h / 2, z - RD / 2); steps.push(s0);
    for (let k = 0; k < LEN / 0.55; k++) seats.push([50 - LEN / 2 + 0.275 + k * 0.55, h, z - 0.42, 0]); }
  add(Mesh.MergeMeshes(steps, true, true), true).material = standM;
  const roof = add(MeshBuilder.CreateBox('troof', { width: LEN, height: 0.3, depth: 10 }, scene), true); roof.position.set(50, ROWS * RH + 8, -3 - ROWS * RD + 3); roof.rotation.x = 0.1; roof.material = pbr('trackRoof', [0.8, 0.82, 0.85], 0.35, 0.7);
  // la tribune d'en face, plus loin, de l'autre côté de la pelouse (le décor derrière les coureurs quand on les filme depuis la tribune)
  const far = add(MeshBuilder.CreateBox('tfar', { width: LEN + 40, height: 9, depth: 14 }, scene)); far.position.set(50, 4.5, 75); far.material = standM;
  const crowd = makeCrowd(st, seats, qual.crowd, [0.1, 0.25, 0.55], 1.2);
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer, setClock,
    update(dt) { crowd.update(dt); },
  };
}
