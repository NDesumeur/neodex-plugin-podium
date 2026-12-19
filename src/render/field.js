// Le terrain de baseball : la plaque en (0, 0), le monticule en z = 18,44, le champ vers z > 0. Gazon tondu en damier, terre du
// champ intérieur, lignes de fausse balle, bases, rectangle du batteur, monticule en relief, clôture du champ extérieur à la distance
// du circuit, filet derrière la plaque et tribunes pleines derrière lui et au-delà de la clôture.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { BB, fence } from '../baseball/sim.js';

export function makeField(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.8, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le sol : 260 m de côté, de z = -30 à 230, dessiné en mètres
  const S = 260, Z0 = -30, N = 2048, k = N / S, tex = new DynamicTexture('fieldT', N, scene, true), c = tex.getContext(); tex.anisotropicFilteringLevel = 16;
  c.setTransform(k, 0, 0, -k, N / 2, (Z0 + S) * k);
  c.fillStyle = 'rgb(60,112,44)'; c.fillRect(-S / 2, Z0, S, S);
  // le damier de tonte, seulement en territoire bon
  c.save(); c.beginPath(); c.moveTo(0, 0); for (let a = -45; a <= 45; a += 3) { const r = fence(a * Math.PI / 180) + 2; c.lineTo(Math.sin(a * Math.PI / 180) * r, Math.cos(a * Math.PI / 180) * r); } c.closePath(); c.clip();
  for (let u = -140; u < 140; u += 8) for (let v = -10; v < 140; v += 8) if (((u + v) / 8) % 2 === 0) { c.save(); c.translate(0, 0); c.rotate(Math.PI / 4); c.fillStyle = 'rgba(255,255,255,0.055)'; c.fillRect(u, v, 8, 8); c.restore(); }
  c.restore();
  // la terre : l'arc du champ intérieur, les lignes de course, le losange de gazon au milieu, le monticule, le tour de la plaque
  const dirt = 'rgb(168,118,78)';
  c.fillStyle = dirt; c.beginPath(); c.moveTo(0, 0); c.arc(0, 18.4, 29, Math.PI / 4 - 0.02, Math.PI * 3 / 4 + 0.02); c.closePath(); c.fill();
  c.beginPath(); c.arc(0, 18.4, 29, Math.PI / 4, Math.PI * 3 / 4); c.lineTo(0, 0); c.fill();
  c.fillStyle = 'rgb(66,124,48)'; c.beginPath(); c.moveTo(0, 2.5); c.lineTo(16.6, 19.4); c.lineTo(0, 36); c.lineTo(-16.6, 19.4); c.closePath(); c.fill();
  c.fillStyle = dirt; c.beginPath(); c.arc(0, BB.MOUND, 2.7, 0, 7); c.fill(); c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill();
  for (const [x, z] of [[19.4, 19.4], [0, 38.8], [-19.4, 19.4]]) { c.beginPath(); c.arc(x, z, 2.8, 0, 7); c.fill(); }
  // les lignes de craie : fausse balle, rectangles des batteurs
  c.strokeStyle = 'rgba(250,250,245,.95)'; c.lineWidth = 0.1;
  for (const s of [-1, 1]) { const r = fence(s * Math.PI / 4); c.beginPath(); c.moveTo(0, 0); c.lineTo(s * r * Math.SQRT1_2, r * Math.SQRT1_2); c.stroke(); c.strokeRect(s * 0.9 - 0.6, -0.9, 1.2, 1.8); }
  c.setTransform(1, 0, 0, 1, 0, 0);
  const img = c.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 16; d[i] += n; d[i + 1] += n * 1.1; d[i + 2] += n * 0.7; }
  c.putImageData(img, 0, 0); tex.update(true);
  const gm = pbr('fieldM', [1, 1, 1], 0.95); gm.albedoTexture = tex; gm.environmentIntensity = 0.6;
  const gb = normalTex(scene, 'fieldN', 256, [32, 96, 200], 2.6, 41); gm.bumpTexture = gb; gb.uScale = gb.vScale = 70; gb.level = 0.4;
  const ground = add(MeshBuilder.CreateGround('field', { width: S, height: S }, scene)); ground.position.z = Z0 + S / 2; ground.material = gm;
  const out = add(MeshBuilder.CreateGround('fieldOut', { width: 900, height: 900 }, scene)); out.position.set(0, -0.03, 100); out.material = pbr('fieldOutM', [0.12, 0.2, 0.09], 0.95);
  // les bases, la plaque, le monticule et sa plaque
  const white = pbr('bbWhite', [0.96, 0.96, 0.94], 0.6), bases = [];
  for (const [x, z] of [[19.4, 19.4], [0, 38.8], [-19.4, 19.4]]) { const b = MeshBuilder.CreateBox('base', { width: 0.38, height: 0.08, depth: 0.38 }, scene); b.position.set(x, 0.04, z); b.rotation.y = Math.PI / 4; bases.push(b); }
  const plate = MeshBuilder.CreateCylinder('plate', { diameter: 0.6, height: 0.02, tessellation: 5 }, scene); plate.position.y = 0.01; plate.rotation.y = Math.PI / 2 + Math.PI / 5 * 0; bases.push(plate);
  const rubber = MeshBuilder.CreateBox('rubber', { width: 0.6, height: 0.03, depth: 0.15 }, scene); rubber.position.set(0, 0.27, BB.MOUND); bases.push(rubber);
  add(Mesh.MergeMeshes(bases, true), true).material = white;
  const mound = add(MeshBuilder.CreateCylinder('mound', { diameterTop: 1.6, diameterBottom: 5.4, height: 0.26, tessellation: 40 }, scene)); mound.position.set(0, 0.13, BB.MOUND); mound.material = pbr('moundM', [0.6, 0.4, 0.26], 0.95);
  // la clôture : des panneaux verts rembourrés, une bande jaune en haut ; les poteaux de fausse balle
  const wallM = pbr('wallM', [0.08, 0.26, 0.16], 0.7), yel = pbr('wallY', [0.95, 0.8, 0.1], 0.5), wall = [], top = [];
  for (let a = -45; a < 45; a += 2.5) { const a0 = a * Math.PI / 180, a1 = (a + 2.5) * Math.PI / 180, p0 = [Math.sin(a0) * fence(a0), Math.cos(a0) * fence(a0)], p1 = [Math.sin(a1) * fence(a1), Math.cos(a1) * fence(a1)];
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + 0.05, mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2, ry = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) + Math.PI / 2;
    const w = MeshBuilder.CreateBox('wall', { width: L, height: 3, depth: 0.4 }, scene); w.position.set(mx, 1.5, mz); w.rotation.y = ry; wall.push(w);
    const t = MeshBuilder.CreateBox('wallT', { width: L, height: 0.12, depth: 0.45 }, scene); t.position.set(mx, 3.05, mz); t.rotation.y = ry; top.push(t); }
  add(Mesh.MergeMeshes(wall, true), true).material = wallM; add(Mesh.MergeMeshes(top, true)).material = yel;
  for (const s of [-1, 1]) { const r = fence(s * Math.PI / 4), p = add(MeshBuilder.CreateCylinder('foulPole', { diameter: 0.25, height: 14, tessellation: 10 }, scene), true); p.position.set(s * r * Math.SQRT1_2, 7, r * Math.SQRT1_2); p.material = yel; }
  // le filet derrière la plaque
  const netM = pbr('bbNet', [0.15, 0.15, 0.16], 0.6); netM.alpha = 0.35;
  const net = add(MeshBuilder.CreatePlane('backstop', { width: 30, height: 9 }, scene)); net.position.set(0, 4.5, -18); net.material = netM;
  // les tribunes : derrière le filet (face au terrain) et au-delà de la clôture au centre
  const standM = pbr('bbStand', [0.3, 0.31, 0.34], 0.9), steps = [], seats = [];
  const stand = (cx, cz, w, rows, face) => { for (let r = 0; r < rows; r++) { const h = 0.45 * (r + 1) + 0.6, back = r * 0.85;
    const x = cx - Math.sin(face) * back, z = cz - Math.cos(face) * back, s0 = MeshBuilder.CreateBox('bbstep', { width: w, height: h, depth: 0.85 }, scene);
    s0.position.set(x, h / 2, z); s0.rotation.y = face; steps.push(s0);
    for (let k = 0; k < w / 0.55 - 1; k++) { const u = -w / 2 + 0.4 + k * 0.55; seats.push([x + Math.cos(face) * u, h, z - Math.sin(face) * u, face]); } } };
  stand(0, -19.5, 40, 12, 0); stand(-25, -10, 22, 12, Math.PI / 5); stand(25, -10, 22, 12, -Math.PI / 5);
  stand(0, BB.FENCE[1] + 6, 60, 10, Math.PI);
  add(Mesh.MergeMeshes(steps, true), true).material = standM;
  const crowd = makeCrowd(st, seats, { n: qual.crowd.n, near: qual.crowd.near }, [0.12, 0.2, 0.45], 1.1);
  // la zone de prise, en traits fins (seulement pour le lanceur et pour le batteur humain)
  const zone = MeshBuilder.CreateLines('zone', { points: [[-BB.ZX, BB.ZLO], [BB.ZX, BB.ZLO], [BB.ZX, BB.ZHI], [-BB.ZX, BB.ZHI], [-BB.ZX, BB.ZLO]].map(([x, y]) => new Vector3(x, y, 0)) }, scene);
  zone.color = new Color3(1, 1, 1); zone.alpha = 0.55; all.push(zone);
  return {
    zone,
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer, update: dt => crowd.update(dt),
  };
}
