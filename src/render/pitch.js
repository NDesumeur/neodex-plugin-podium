// Le stade de football pour les tirs au but : une pelouse tondue en bandes avec ses lignes peintes (surface de réparation, petite surface,
// point de penalty, arc), un but aux vraies mesures (poteaux ronds, filet tendu sur ses tiges), des panneaux publicitaires et des tribunes
// pleines derrière le but et sur les côtés. Le but est en z = 0, le terrain s'étend vers z > 0.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { G } from '../penalty/sim.js';

export function makePitch(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // ——— la pelouse : 64 m × 52 m, bandes de tonte de 5,5 m, lignes de 12 cm ———
  const W = 64, D = 52, Z0 = -8, TW = 2048, TH = 2048, sx = TW / W, sz = TH / D, X = x => (x + W / 2) * sx, Zp = z => (z - Z0) * sz;
  const tex = new DynamicTexture('pitchT', { width: TW, height: TH }, scene, true), c = tex.getContext();
  for (let k = 0; k < 40; k++) { const z = k * 5.5 - 6; c.fillStyle = k % 2 ? 'rgb(58,118,46)' : 'rgb(70,136,54)'; c.fillRect(0, Zp(z), TW, 5.5 * sz + 1); }
  const img = c.getImageData(0, 0, TW, TH), d = img.data;   // le grain de l'herbe, plus usée devant le but et au point de penalty
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const o = (y * TW + x) * 4, wx = x / sx - W / 2, wz = y / sz + Z0, n = (Math.random() - 0.5) * 22;
    const wear = Math.exp(-(wx * wx) / 8 - ((wz - 1.2) ** 2) / 3) * 0.5 + Math.exp(-(wx * wx) / 0.8 - ((wz - G.SPOT) ** 2) / 0.8) * 0.6;
    d[o] = Math.min(255, d[o] + n + wear * 60); d[o + 1] = Math.min(255, d[o + 1] + n * 1.2 + wear * 10); d[o + 2] = Math.min(255, d[o + 2] + n * 0.6 + wear * 30); }
  c.putImageData(img, 0, 0);
  c.strokeStyle = 'rgba(244,246,240,0.95)'; c.lineWidth = 0.12 * sx; c.fillStyle = 'rgba(244,246,240,0.95)';
  const box = (w, dd) => { c.beginPath(); c.moveTo(X(-w / 2), Zp(0)); c.lineTo(X(-w / 2), Zp(dd)); c.lineTo(X(w / 2), Zp(dd)); c.lineTo(X(w / 2), Zp(0)); c.stroke(); };
  c.beginPath(); c.moveTo(X(-W / 2), Zp(0)); c.lineTo(X(W / 2), Zp(0)); c.stroke();   // la ligne de but
  box(18.32, 5.5); box(40.32, 16.5);
  c.beginPath(); c.arc(X(0), Zp(G.SPOT), 0.12 * sx, 0, 7); c.fill();   // le point de penalty
  const a = Math.acos(5.5 / 9.15); c.beginPath(); c.ellipse(X(0), Zp(G.SPOT), 9.15 * sx, 9.15 * sz, 0, Math.PI / 2 - a, Math.PI / 2 + a); c.stroke();   // l'arc
  tex.update(true); tex.anisotropicFilteringLevel = 16;
  const grass = pbr('grass', [1, 1, 1], 0.9); grass.albedoTexture = tex; grass.specularIntensity = 0.3; grass.environmentIntensity = 0.6;
  const gb = normalTex(scene, 'grassN', 256, [32, 96, 200], 2.6, 41); grass.bumpTexture = gb; gb.uScale = gb.vScale = 40; gb.level = 0.5;
  const ground = add(MeshBuilder.CreateGround('pitch', { width: W, height: D }, scene)); ground.material = grass; ground.rotation.y = Math.PI; ground.position.z = Z0 + D / 2;
  const out = add(MeshBuilder.CreateGround('pitchOut', { width: 140, height: 140 }, scene)); out.position.set(0, -0.01, 15); out.material = pbr('pitchOutM', [0.12, 0.22, 0.1], 0.95);

  // ——— le but : poteaux et barre de 12 cm, peints en blanc, tiges arrière, filet ———
  const white = pbr('goalW', [0.95, 0.95, 0.94], 0.35); white.clearCoat.isEnabled = true; white.clearCoat.intensity = 0.5;
  const R = 0.06, gp = [];
  for (const s of [-1, 1]) { const p = MeshBuilder.CreateCylinder('post', { diameter: R * 2, height: G.H + R, tessellation: 24 }, scene); p.position.set(s * (G.W + R), (G.H + R) / 2, 0); gp.push(p); }
  const bar = MeshBuilder.CreateCylinder('bar', { diameter: R * 2, height: 2 * (G.W + 2 * R), tessellation: 24 }, scene); bar.rotation.z = Math.PI / 2; bar.position.set(0, G.H + R, 0); gp.push(bar);
  const goal = add(Mesh.MergeMeshes(gp, true), true); goal.material = white;
  const DEEP = 2, BH = 1.6, steel = pbr('goalS', [0.6, 0.62, 0.64], 0.4, 0.8), rods = [];
  for (const s of [-1, 1]) {
    rods.push(MeshBuilder.CreateTube('rodT', { path: [new Vector3(s * (G.W + R), G.H, -0.05), new Vector3(s * (G.W + 0.2), G.H - 0.1, -0.9), new Vector3(s * (G.W + 0.2), BH, -DEEP)], radius: 0.02, tessellation: 8 }, scene));
    rods.push(MeshBuilder.CreateTube('rodB', { path: [new Vector3(s * (G.W + 0.2), BH, -DEEP), new Vector3(s * (G.W + 0.2), 0.02, -DEEP)], radius: 0.02, tessellation: 8 }, scene));
    rods.push(MeshBuilder.CreateTube('rodG', { path: [new Vector3(s * (G.W + R), 0.02, 0), new Vector3(s * (G.W + 0.2), 0.02, -DEEP)], radius: 0.015, tessellation: 6 }, scene));
  }
  rods.push(MeshBuilder.CreateTube('rodX', { path: [new Vector3(-(G.W + 0.2), BH, -DEEP), new Vector3(G.W + 0.2, BH, -DEEP)], radius: 0.02, tessellation: 8 }, scene));
  const rodM = add(Mesh.MergeMeshes(rods, true), true); rodM.material = steel;
  // le filet : des mailles carrées de 12 cm, toile un peu creusée ; un maillage qui se gonfle quand la balle entre
  const nt = new DynamicTexture('goalNetT', 64, scene, true), nc = nt.getContext(); nc.clearRect(0, 0, 64, 64); nc.strokeStyle = 'rgba(240,240,236,1)'; nc.lineWidth = 3; nc.strokeRect(0, 0, 64, 64);
  nt.hasAlpha = true; nt.update(true); nt.wrapU = nt.wrapV = Texture.WRAP_ADDRESSMODE;
  const netM = new PBRMaterial('goalNet', scene); netM.albedoTexture = nt; netM.useAlphaFromAlbedoTexture = true; netM.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; netM.alphaCutOff = 0.3;
  netM.backFaceCulling = false; netM.twoSidedLighting = true; netM.roughness = 0.9; netM.metallic = 0;
  const M = 0.12, NX = 40, NY = 24;
  // la toile du fond et du toit en une nappe : du haut de la barre jusqu'au sol au fond ; u en travers, v le long
  const prof = v => v < 0.4 ? [G.H - v / 0.4 * (G.H - BH) * 0.3 - 0.05, -v / 0.4 * DEEP] : [BH - (v - 0.4) / 0.6 * BH * 0.98 - 0.0, -DEEP];
  const back = MeshBuilder.CreateRibbon('netBack', { pathArray: Array.from({ length: NY + 1 }, (_, j) => Array.from({ length: NX + 1 }, (_, i) => { const [y, z] = prof(j / NY); return new Vector3(-(G.W + 0.15) + 2 * (G.W + 0.15) * i / NX, y, z); })), updatable: true }, scene);
  const bp = back.getVerticesData('position').slice(), uv = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const p = 3 * (j * (NX + 1) + i); uv.push(bp[p] / M, (bp[p + 1] - bp[p + 2]) / M); }
  back.setVerticesData('uv', uv); back.material = netM; add(back, true);
  const sides = [-1, 1].map(s => { const pts = []; for (let j = 0; j <= 8; j++) { const v = j / 8, row = []; for (let i = 0; i <= 10; i++) { const u = i / 10, z = -u * DEEP, top = u < 0.45 ? G.H - u / 0.45 * (G.H - BH) * 0.3 : BH; row.push(new Vector3(s * (G.W + 0.1 + u * 0.1), top * (1 - v), z)); } pts.push(row); }
    const m = MeshBuilder.CreateRibbon('netSide', { pathArray: pts }, scene); const p = m.getVerticesData('position'), u2 = []; for (let k = 0; k < p.length; k += 3) u2.push(p[k + 2] / M, p[k + 1] / M); m.setVerticesData('uv', u2); m.material = netM; return add(m, true); });
  // le filet bouge : la balle pousse la toile du fond, qui revient en ondulant
  const bulge = { x: 0, y: 1, k: 0, v: 0 };
  function netUpdate(dt) {
    bulge.v += (-bulge.k * 60 - bulge.v * 5) * dt; bulge.k += bulge.v * dt; if (Math.abs(bulge.k) < 1e-4 && Math.abs(bulge.v) < 1e-3) { if (bulge.on) { back.updateVerticesData('position', bp); bulge.on = 0; } return; }
    bulge.on = 1; const p = bp.slice();
    for (let k = 0; k < p.length; k += 3) { const dd = Math.hypot(p[k] - bulge.x, p[k + 1] - bulge.y), f = Math.exp(-dd * dd / 0.6) * bulge.k; p[k + 2] -= f * 0.55 * (p[k + 2] < -1.2 ? 1 : 0.5); }
    back.updateVerticesData('position', p);
  }

  // ——— les panneaux publicitaires, puis les tribunes et le public ———
  const adT = new DynamicTexture('pitchAd', { width: 2048, height: 128 }, scene, true), ac = adT.getContext();
  ['#0b3a7a', '#7a0b1e', '#0b5a33', '#141414'].forEach((col, k) => { ac.fillStyle = col; ac.fillRect(k * 512, 0, 512, 128); });
  ac.font = 'bold 70px Arial, sans-serif'; ac.textBaseline = 'middle'; ac.textAlign = 'center';
  ['PODIUM', 'NeoDex', 'PODIUM CUP', 'NeoDex'].forEach((w, k) => { ac.fillStyle = k % 2 ? '#ffd24a' : '#ffffff'; ac.fillText(w, k * 512 + 256, 68); });
  adT.update(true); adT.wrapU = Texture.WRAP_ADDRESSMODE;
  const adM = pbr('pitchAdM', [1, 1, 1], 0.45); adM.albedoTexture = adT; adM.emissiveTexture = adT; adM.emissiveColor = new Color3(0.55, 0.55, 0.55);
  const boards = [];
  const board = (w, x, z, ry) => { const b = MeshBuilder.CreateBox('board', { width: w, height: 0.9, depth: 0.12 }, scene); b.position.set(x, 0.45, z); b.rotation.y = ry; const u = b.getVerticesData('uv'); for (let i = 0; i < u.length; i += 2) u[i] *= w / 12; b.setVerticesData('uv', u); boards.push(b); };
  board(46, 0, -4.2, Math.PI); board(40, -23.5, 16, -Math.PI / 2); board(40, 23.5, 16, Math.PI / 2);
  for (const b of boards) { b.material = adM; add(b, true); }
  const standM = pbr('pitchStand', [0.3, 0.31, 0.33], 0.9), sn = normalTex(scene, 'betonP', 256, [6, 24, 90], 1.4, 23); standM.bumpTexture = sn; sn.uScale = sn.vScale = 8; sn.level = 0.5;
  const steps = [], seats = [], ROWS = 18, RD = 0.85, RH = 0.45;
  const blocks = [{ c: [0, -7.5], dir: [0, -1], len: 54 }, { c: [-27, 16], dir: [-1, 0], len: 44 }, { c: [27, 16], dir: [1, 0], len: 44 }];
  for (const B of blocks) for (let r = 0; r < ROWS; r++) {
    const h = RH * (r + 1) + 0.6, off = r * RD, side = B.dir[0] !== 0;
    const s0 = MeshBuilder.CreateBox('pstep', side ? { width: RD, height: h, depth: B.len } : { width: B.len, height: h, depth: RD }, scene);
    s0.position.set(B.c[0] + B.dir[0] * (off + RD / 2), h / 2, B.c[1] + B.dir[1] * (off + RD / 2)); steps.push(s0);
    const n = Math.floor(B.len / 0.55);
    for (let k = 0; k < n; k++) { const t = -B.len / 2 + 0.275 + k * 0.55;
      seats.push(side ? [B.c[0] + B.dir[0] * (off + 0.42), h, B.c[1] + t, B.dir[0] > 0 ? -Math.PI / 2 : Math.PI / 2] : [B.c[0] + t, h, B.c[1] + B.dir[1] * (off + 0.42), 0]); }
  }
  const stand = Mesh.MergeMeshes(steps, true, true); stand.material = standM; add(stand, true);
  const roofM = pbr('pitchRoof', [0.8, 0.82, 0.85], 0.35, 0.7);
  for (const B of blocks) { const side = B.dir[0] !== 0, r = MeshBuilder.CreateBox('proof', side ? { width: 10, height: 0.3, depth: B.len } : { width: B.len, height: 0.3, depth: 10 }, scene);
    r.position.set(B.c[0] + B.dir[0] * (ROWS * RD - 3), ROWS * RH + 7, B.c[1] + B.dir[1] * (ROWS * RD - 3)); if (side) r.rotation.z = -B.dir[0] * 0.1; else r.rotation.x = B.dir[1] * -0.1; r.material = roofM; add(r, true); }
  const crowd = makeCrowd(st, seats, qual.crowd, [0.55, 0.08, 0.1], 1.25);
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); if (on) back.updateVerticesData('position', bp); },
    cheer: crowd.cheer,
    shake(x, y, k) { bulge.x = x; bulge.y = y; bulge.v = k * 6; },
    update(dt) { crowd.update(dt); netUpdate(Math.min(dt, 0.05)); },
  };
}
