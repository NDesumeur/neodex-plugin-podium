// Le court de tennis et le stade autour : surface en résine avec son grain, lignes peintes, filet tressé et ses poteaux,
// panneaux, chaise d'arbitre, tribunes en gradins et le public (des milliers de spectateurs dessinés en une fois).
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { makeCrowd } from './crowd.js';
import { C, netH as netY } from '../tennis/sim.js';

// un bruit doux qu'on peut répéter (pour les grains de surface)
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s, per) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const p = k => ((k % per) + per) % per, a = hash(p(xi), p(yi), s), b = hash(p(xi + 1), p(yi), s), c = hash(p(xi), p(yi + 1), s), d = hash(p(xi + 1), p(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
// une carte de relief (normal map) qui se répète, faite à partir de plusieurs bruits
export function normalTex(scene, name, size, octaves, strength, seed = 1) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let v = 0, a = 1, f = 1, tot = 0; for (let o = 0; o < octaves.length; o++) { const per = octaves[o]; v += vnoise(x / size * per, y / size * per, seed + o, per) * a; tot += a; a *= 0.55; } H[y * size + x] = v / tot; }
  const t = new DynamicTexture(name, size, scene, true), cx = t.getContext(), img = cx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const hx = H[y * size + (x + 1) % size] - H[y * size + (x - 1 + size) % size], hy = H[((y + 1) % size) * size + x] - H[((y - 1 + size) % size) * size + x];
    let nx = -hx * strength, ny = -hy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (y * size + x) * 4; img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  cx.putImageData(img, 0, 0); t.update(false); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
  return t;
}

export function makeCourt(st, qual) {
  const { scene, shadows } = st, add = m => { m.receiveShadows = true; return m; };
  // ——— la surface : 18 m × 36,6 m peints sur une texture, le reste du sol autour ———
  const W = 18, L = 36.6, TW = 2048, TH = 4096;
  const tex = new DynamicTexture('courtTex', { width: TW, height: TH }, scene, true);
  const cx = tex.getContext(), sx = TW / W, sz = TH / L, X = x => (x + W / 2) * sx, Z = z => (z + L / 2) * sz;
  cx.fillStyle = 'rgb(46,92,72)'; cx.fillRect(0, 0, TW, TH);
  cx.fillStyle = 'rgb(44,78,140)'; cx.fillRect(X(-C.WD), Z(-C.L), 2 * C.WD * sx, 2 * C.L * sz);
  // un léger grain de résine et des traces d'usure là où l'on court le plus (derrière les lignes de fond)
  const img = cx.getImageData(0, 0, TW, TH), d = img.data;
  for (let y = 0; y < TH; y++) { const wz = y / sz - L / 2, wear = Math.exp(-Math.pow((Math.abs(wz) - 12.4) / 1.6, 2)) * 0.06;
    for (let x = 0; x < TW; x++) { const o = (y * TW + x) * 4, n = (hash(x, y, 7) - 0.5) * 9 + (vnoise(x / 60, y / 60, 3, 1e9) - 0.5) * 10, wx = x / sx - W / 2, w = wear * Math.exp(-wx * wx / 18) * 255;
      d[o] = Math.min(255, d[o] + n + w * 0.6); d[o + 1] = Math.min(255, d[o + 1] + n + w * 0.6); d[o + 2] = Math.min(255, d[o + 2] + n + w * 0.5); } }
  cx.putImageData(img, 0, 0);
  cx.fillStyle = 'rgb(236,238,240)';
  const line = (x1, z1, x2, z2, w = 0.05) => { if (x1 === x2) cx.fillRect(X(x1) - w / 2 * sx, Z(Math.min(z1, z2)) - w / 2 * sz, w * sx, Math.abs(z2 - z1) * sz + w * sz); else cx.fillRect(X(Math.min(x1, x2)) - w / 2 * sx, Z(z1) - w / 2 * sz, Math.abs(x2 - x1) * sx + w * sx, w * sz); };
  for (const s of [-1, 1]) {
    line(-C.WD, s * C.L, C.WD, s * C.L, 0.1);            // fond
    line(s * C.WD, -C.L, s * C.WD, C.L);                  // couloirs (double)
    line(s * C.W, -C.L, s * C.W, C.L);                    // simple
    line(-C.W, s * C.SVC, C.W, s * C.SVC);                // service
    line(0, s * C.L, 0, s * (C.L - 0.1), 0.05);           // marque centrale
  }
  line(0, -C.SVC, 0, C.SVC);
  tex.update(true); tex.anisotropicFilteringLevel = 16;
  const grain = normalTex(scene, 'grain', 512, [16, 48, 128], 2.2, 3);
  const courtMat = new PBRMaterial('court', scene);
  courtMat.albedoTexture = tex; courtMat.metallic = 0; courtMat.roughness = 0.78;
  courtMat.bumpTexture = grain; grain.uScale = 22; grain.vScale = 44; courtMat.bumpTexture.level = 0.35;
  courtMat.environmentIntensity = 0.7; courtMat.specularIntensity = 0.6;
  const court = add(MeshBuilder.CreateGround('court', { width: W, height: L }, scene)); court.material = courtMat;
  court.rotation.y = Math.PI; court.position.y = 0;   // la texture est peinte avec z vers le haut de l'image
  // le sol autour : du béton peint vert foncé
  const outMat = new PBRMaterial('outside', scene); outMat.albedoColor = new Color3(0.06, 0.12, 0.09); outMat.roughness = 0.85; outMat.metallic = 0;
  const og = normalTex(scene, 'grainO', 256, [8, 32, 96], 1.6, 9); outMat.bumpTexture = og; og.uScale = og.vScale = 30; og.level = 0.4;
  const ground = add(MeshBuilder.CreateGround('ground', { width: 60, height: 80 }, scene)); ground.position.y = -0.005; ground.material = outMat;

  // ——— le filet ———
  const netTex = new DynamicTexture('netTex', 128, scene, true), nc = netTex.getContext();
  nc.clearRect(0, 0, 128, 128); nc.strokeStyle = 'rgba(18,18,20,1)'; nc.lineWidth = 9; nc.strokeRect(0, 0, 128, 128);
  netTex.hasAlpha = true; netTex.update(true); netTex.wrapU = netTex.wrapV = Texture.WRAP_ADDRESSMODE;
  const NP = 6.4, nseg = 64, pos = [], uv = [], idx = [];
  for (let i = 0; i <= nseg; i++) { const x = -NP + 2 * NP * i / nseg, top = netY(x), sag = 0.04 * (1 - Math.pow(x / NP, 2));
    pos.push(x, 0.02, sag * 0.3, x, top - 0.035, sag); uv.push(x / 0.045, 0.02 / 0.045, x / 0.045, (top - 0.035) / 0.045); }
  for (let i = 0; i < nseg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const net = new Mesh('net', scene), vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.uvs = uv; const nr = []; VertexData.ComputeNormals(pos, idx, nr); vd.normals = nr; vd.applyToMesh(net);
  const netMat = new PBRMaterial('netMat', scene); netMat.albedoTexture = netTex; netMat.useAlphaFromAlbedoTexture = true; netMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATESTANDBLEND; netMat.alphaCutOff = 0.25;
  netMat.backFaceCulling = false; netMat.roughness = 0.9; netMat.metallic = 0; netMat.twoSidedLighting = true;
  net.material = netMat; shadows.addShadowCaster(net); add(net);
  // la bande blanche du haut, la sangle du milieu, les poteaux
  const white = new PBRMaterial('tape', scene); white.albedoColor = new Color3(0.92, 0.92, 0.9); white.roughness = 0.6; white.metallic = 0;
  const tapePath = []; for (let i = 0; i <= nseg; i++) { const x = -NP + 2 * NP * i / nseg; tapePath.push(new Vector3(x, netY(x) - 0.02, 0.04 * (1 - Math.pow(x / NP, 2)))); }
  const tape = MeshBuilder.CreateTube('tape', { path: tapePath, radius: 0.028, tessellation: 8 }, scene); tape.scaling.z = 0.5; tape.material = white; shadows.addShadowCaster(tape); add(tape);
  const strap = MeshBuilder.CreateBox('strap', { width: 0.05, height: C.NETC, depth: 0.012 }, scene); strap.position.set(0, C.NETC / 2, 0.012); strap.material = white; add(strap);
  const metal = new PBRMaterial('post', scene); metal.albedoColor = new Color3(0.04, 0.14, 0.09); metal.metallic = 0.85; metal.roughness = 0.32;
  for (const s of [-1, 1]) { const p = MeshBuilder.CreateCylinder('post', { diameter: 0.08, height: C.NETP + 0.04, tessellation: 20 }, scene); p.position.set(s * NP, (C.NETP + 0.04) / 2, 0); p.material = metal; shadows.addShadowCaster(p); add(p);
    const cap = MeshBuilder.CreateSphere('cap', { diameter: 0.09, segments: 10 }, scene); cap.position.set(s * NP, C.NETP + 0.04, 0); cap.material = metal; add(cap); }

  // ——— la chaise d'arbitre ———
  const chairMat = new PBRMaterial('chair', scene); chairMat.albedoColor = new Color3(0.05, 0.16, 0.11); chairMat.metallic = 0.6; chairMat.roughness = 0.45;
  const chair = [];
  for (const [w, h, dd, x, y, z] of [[0.06, 2.1, 0.06, -0.35, 1.05, -0.35], [0.06, 2.1, 0.06, 0.35, 1.05, -0.35], [0.06, 2.1, 0.06, -0.35, 1.05, 0.35], [0.06, 2.1, 0.06, 0.35, 1.05, 0.35],
    [0.8, 0.08, 0.8, 0, 2.1, 0], [0.8, 0.7, 0.06, 0.0, 2.45, -0.38], [0.06, 0.4, 0.8, -0.38, 2.3, 0], [0.06, 0.4, 0.8, 0.38, 2.3, 0], [0.7, 0.05, 0.3, 0, 0.7, 0.5], [0.7, 0.05, 0.3, 0, 1.3, 0.5]]) {
    const b = MeshBuilder.CreateBox('ch', { width: w, height: h, depth: dd }, scene); b.position.set(x, y, z); chair.push(b); }
  const chairM = Mesh.MergeMeshes(chair, true); chairM.material = chairMat; chairM.position.set(-NP - 0.9, 0, 0); chairM.rotation.y = -Math.PI / 2; shadows.addShadowCaster(chairM); add(chairM);

  // ——— les panneaux autour du court ———
  const adTex = new DynamicTexture('ad', { width: 2048, height: 128 }, scene, true), ac = adTex.getContext();
  const grd = ac.createLinearGradient(0, 0, 0, 128); grd.addColorStop(0, '#0d2a52'); grd.addColorStop(1, '#081a36'); ac.fillStyle = grd; ac.fillRect(0, 0, 2048, 128);
  ac.font = 'bold 74px Arial, sans-serif'; ac.textBaseline = 'middle';
  const words = ['PODIUM', 'NeoDex', 'OPEN', 'PODIUM', 'NeoDex', 'OPEN'];
  words.forEach((w, i) => { ac.fillStyle = i % 3 === 1 ? '#ffd24a' : '#ffffff'; ac.fillText(w, 40 + i * 340, 68); });
  adTex.update(true); adTex.wrapU = Texture.WRAP_ADDRESSMODE;
  const adMat = new PBRMaterial('adMat', scene); adMat.albedoTexture = adTex; adMat.roughness = 0.5; adMat.metallic = 0; adMat.emissiveTexture = adTex; adMat.emissiveColor = new Color3(0.25, 0.25, 0.25);
  const walls = [];
  for (const s of [-1, 1]) {
    const b = MeshBuilder.CreateBox('wallB', { width: 22, height: 1.1, depth: 0.15 }, scene); b.position.set(0, 0.55, s * 18.4); if (s < 0) b.rotation.y = Math.PI; walls.push(b);
    const sd = MeshBuilder.CreateBox('wallS', { width: 0.15, height: 1.1, depth: 37 }, scene); sd.position.set(s * 11, 0.55, 0); if (s < 0) sd.rotation.y = Math.PI; walls.push(sd);
  }
  for (const w of walls) { w.material = adMat; add(w); }
  for (const w of walls) { const u = w.getVerticesData('uv'); for (let i = 0; i < u.length; i += 2) u[i] *= (w.name === 'wallB' ? 2 : 3); w.setVerticesData('uv', u); }

  // ——— les tribunes et le public ———
  const standMat = new PBRMaterial('stand', scene); standMat.albedoColor = new Color3(0.28, 0.29, 0.31); standMat.roughness = 0.9; standMat.metallic = 0;
  const sn = normalTex(scene, 'beton', 256, [6, 24, 90], 1.4, 21); standMat.bumpTexture = sn; sn.uScale = sn.vScale = 8; sn.level = 0.5;
  const steps = [], seatsM = [], people = [];
  const ROWS = 16, RD = 0.85, RH = 0.42;
  const blocks = [
    { x0: -13, x1: 13, z: 20.2, dir: [0, 1], len: 26 }, { x0: -13, x1: 13, z: -20.2, dir: [0, -1], len: 26 },
    { x0: -19, x1: 19, z: 12.6, dir: [1, 0], len: 38, side: 1 }, { x0: -19, x1: 19, z: -12.6, dir: [-1, 0], len: 38, side: 1 },
  ];
  for (const B of blocks) for (let r = 0; r < ROWS; r++) {
    const depth = RD, h = RH * (r + 1) + 0.4, off = (B.side ? Math.abs(B.z) : Math.abs(B.z)) + r * RD;
    const st0 = MeshBuilder.CreateBox('step', B.side ? { width: depth, height: h, depth: B.len } : { width: B.len, height: h, depth }, scene);
    if (B.side) st0.position.set(B.dir[0] * (off + depth / 2), h / 2, 0); else st0.position.set(0, h / 2, B.dir[1] * (off + depth / 2));
    steps.push(st0);
    // les places de ce rang
    const n = Math.floor(B.len / 0.55);
    for (let k = 0; k < n; k++) { const a = -B.len / 2 + 0.275 + k * 0.55, px = B.side ? B.dir[0] * (off + 0.42) : a, pz = B.side ? a : B.dir[1] * (off + 0.42);
      if (Math.abs(px) < 8.6 && Math.abs(pz) < 19.2 && B.side) continue;
      seatsM.push([px, h, pz, B.side ? (B.dir[0] > 0 ? -Math.PI / 2 : Math.PI / 2) : (B.dir[1] > 0 ? Math.PI : 0)]); }
  }
  const stand = Mesh.MergeMeshes(steps, true, true); stand.material = standMat; add(stand); shadows.addShadowCaster(stand);
  // un toit léger au-dessus des tribunes du fond : il donne une silhouette de stade
  const roofMat = new PBRMaterial('roof', scene); roofMat.albedoColor = new Color3(0.82, 0.84, 0.86); roofMat.metallic = 0.7; roofMat.roughness = 0.35;
  for (const s of [-1, 1]) { const r = MeshBuilder.CreateBox('roof', { width: 30, height: 0.3, depth: 9 }, scene); r.position.set(0, ROWS * RH + 6, s * (20.2 + ROWS * RD - 4)); r.rotation.x = s * 0.12; r.material = roofMat; shadows.addShadowCaster(r); add(r);
    for (const x of [-13, 0, 13]) { const c = MeshBuilder.CreateCylinder('col', { diameter: 0.4, height: ROWS * RH + 6, tessellation: 12 }, scene); c.position.set(x, (ROWS * RH + 6) / 2, s * (20.2 + ROWS * RD + 0.3)); c.material = roofMat; add(c); } }

  const crowd = makeCrowd(st, seatsM, qual.crowd, [0.06, 0.2, 0.4], 1.25);
  return { cheer: crowd.cheer, update: crowd.update };
}
