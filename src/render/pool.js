// La piscine olympique : un bassin de 50 m sur 8 couloirs de 2,5 m (l'eau en y = 0, le fond à -2 m), le fond carrelé avec ses lignes
// noires, l'eau qui bouge, les lignes d'eau en flotteurs rouges, blancs et bleus, les plots de départ, les fanions du dos à 5 m de
// chaque mur, la plage carrelée, une tribune pleine le long du bassin, le plafond et ses rampes de lumière, le chrono géant.
import { Vector3, Color3, Matrix } from '@babylonjs/core/Maths/math.js';
import { shine } from './stage.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';

export const LW = 2.5, laneZ = n => (n - 4.5) * LW;   // les couloirs 1 à 8
export function makePool(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  const L = 50, Wd = 8 * LW + 1, D = 2;
  // le fond : carreaux bleu clair, une ligne noire au milieu de chaque couloir avec son T aux deux bouts
  const ft = new DynamicTexture('poolFloor', { width: 2048, height: 512 }, scene, true), c = ft.getContext(), kx = 2048 / L, kz = 512 / Wd;
  c.fillStyle = '#7fc6d8'; c.fillRect(0, 0, 2048, 512);
  c.strokeStyle = 'rgba(40,90,110,.35)'; c.lineWidth = 1; for (let x = 0; x < 2048; x += 2048 / 200) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 512); c.stroke(); } for (let z = 0; z < 512; z += 512 / 84) { c.beginPath(); c.moveTo(0, z); c.lineTo(2048, z); c.stroke(); }
  c.fillStyle = '#16232e';
  for (let n = 1; n <= 8; n++) { const z = (laneZ(n) + Wd / 2) * kz; c.fillRect(2 * kx, z - 0.13 * kz, (L - 4) * kx, 0.26 * kz); for (const x of [2, L - 2]) c.fillRect(x * kx - 0.13 * kx, z - 0.5 * kz, 0.26 * kx, kz); }
  ft.update(true); ft.anisotropicFilteringLevel = 16;
  const floorM = pbr('poolFloorM', [1, 1, 1], 0.5); floorM.albedoTexture = ft;
  const floor = add(MeshBuilder.CreateGround('poolFloor', { width: L, height: Wd }, scene)); floor.position.set(L / 2, -D, 0); floor.material = floorM;
  const tileM = pbr('poolWall', [0.62, 0.82, 0.9], 0.4), walls = [];
  for (const [w, h, x, z] of [[L, D, L / 2, Wd / 2], [L, D, L / 2, -Wd / 2], [Wd, D, 0, 0], [Wd, D, L, 0]]) {
    const p = MeshBuilder.CreatePlane('pw', { width: w, height: h }, scene); p.position.set(x, -D / 2, z); p.rotation.y = z > 0 ? 0 : z < 0 ? Math.PI : x > 0 ? Math.PI / 2 : -Math.PI / 2; p.material = tileM; walls.push(p); }
  walls.forEach(w => add(w));
  // l'eau : presque transparente, des vaguelettes qui bougent
  const water = add(MeshBuilder.CreateGround('water', { width: L, height: Wd, subdivisions: 1 }, scene)); water.position.set(L / 2, 0, 0);
  const wm = pbr('waterM', [0.12, 0.42, 0.55], 0.04, 0.05); wm.alpha = 0.55; wm.backFaceCulling = false;
  const wn = normalTex(scene, 'waterN', 256, [16, 48, 120], 1.6, 77); wm.bumpTexture = wn; wn.uScale = 18; wn.vScale = 8; wn.level = 0.35; water.material = wm; water.receiveShadows = false;
  wm.reflectionTexture = shine(scene, qual, water, 0.45, 6);   // l'eau reflète les nageurs, les plots et le chrono, troublée par les vagues
  // la plage autour du bassin et le sol de la salle
  const deckT = new DynamicTexture('deckT', 256, scene, true), dc = deckT.getContext(); dc.fillStyle = '#b9b6ad'; dc.fillRect(0, 0, 256, 256); dc.strokeStyle = 'rgba(0,0,0,.12)';
  for (let k = 0; k <= 256; k += 32) { dc.beginPath(); dc.moveTo(k, 0); dc.lineTo(k, 256); dc.moveTo(0, k); dc.lineTo(256, k); dc.stroke(); } deckT.update(true);
  const deckM = pbr('deckM', [1, 1, 1], 0.35); deckM.albedoTexture = deckT; deckT.wrapU = deckT.wrapV = 1; deckT.uScale = 40; deckT.vScale = 22;
  const deck = []; for (const [w, h, x, z] of [[L + 16, 8, L / 2, Wd / 2 + 4], [L + 16, 7, L / 2, -Wd / 2 - 3.5], [8, Wd, -4, 0], [8, Wd, L + 4, 0]]) { const g = MeshBuilder.CreateGround('deck', { width: w, height: h }, scene); g.position.set(x, 0.3, z); deck.push(g); }
  const dm = add(Mesh.MergeMeshes(deck, true)); dm.material = deckM;
  const lip = []; for (const [w, d, x, z] of [[L, 0.3, L / 2, Wd / 2 + 0.15], [L, 0.3, L / 2, -Wd / 2 - 0.15], [0.3, Wd + 0.6, -0.15, 0], [0.3, Wd + 0.6, L + 0.15, 0]]) { const b = MeshBuilder.CreateBox('lip', { width: w, height: 0.6, depth: d }, scene); b.position.set(x, 0, z); lip.push(b); }
  add(Mesh.MergeMeshes(lip, true)).material = pbr('lipM', [0.9, 0.9, 0.88], 0.3);
  // les lignes d'eau : des flotteurs de 10 cm, rouges aux bouts, blancs et bleus au milieu
  const fl = add(MeshBuilder.CreateCylinder('float', { diameter: 0.12, height: 0.11, tessellation: 10 }, scene)); fl.rotation.z = Math.PI / 2; fl.bakeCurrentTransformIntoVertices(); fl.material = pbr('floatM', [1, 1, 1], 0.4);
  const ropes = []; for (let n = 0; n <= 8; n++) for (let x = 0.1; x < L; x += 0.12) ropes.push([x, laneZ(n + 0.5)]);
  const RM = new Float32Array(ropes.length * 16), RC = new Float32Array(ropes.length * 4);
  ropes.forEach(([x, z], i) => { Matrix.Translation(x, 0.02, z).copyToArray(RM, i * 16); const end = x < 5 || x > L - 5, k = Math.floor(x / 0.6) % 2;
    RC.set(end ? [0.85, 0.1, 0.08, 1] : k ? [0.95, 0.95, 0.95, 1] : [0.08, 0.25, 0.8, 1], i * 4); });
  fl.thinInstanceSetBuffer('matrix', RM, 16, true); fl.thinInstanceSetBuffer('color', RC, 4, true);
  // les plots de départ, numérotés, et les fanions à 5 m des murs
  const blockM = pbr('blockM', [0.92, 0.92, 0.94], 0.35), blocks = [];
  for (let n = 1; n <= 8; n++) { const b = MeshBuilder.CreateBox('blk', { width: 0.55, height: 0.45, depth: 0.55 }, scene); b.position.set(-0.3, 0.52, laneZ(n)); b.rotation.z = -0.17; blocks.push(b); }
  add(Mesh.MergeMeshes(blocks, true), true).material = blockM;
  const flagM = pbr('pflag', [1, 1, 1], 0.7); flagM.backFaceCulling = false; const fq = [];
  for (const x of [5, L - 5]) { for (let z = -Wd / 2; z < Wd / 2; z += 0.5) { const t = MeshBuilder.CreateDisc('pf', { radius: 0.18, tessellation: 3 }, scene); t.position.set(x, 1.7, z + 0.25); t.rotation.set(0, Math.PI / 2, Math.PI / 2); fq.push(t); } }
  const fqm = add(Mesh.MergeMeshes(fq, true)); fqm.material = flagM;
  // la tribune le long du bassin (côté z < 0), face à l'eau
  const standM = pbr('poolStand', [0.2, 0.28, 0.45], 0.8), steps = [], seats = [];
  for (let r = 0; r < 14; r++) { const h = 0.45 * (r + 1) + 0.8, z = -Wd / 2 - 7.2 - r * 0.85;
    const s0 = MeshBuilder.CreateBox('pstep', { width: L + 10, height: h, depth: 0.85 }, scene); s0.position.set(L / 2, h / 2, z - 0.42); steps.push(s0);
    for (let k = 0; k < (L + 9) / 0.55; k++) seats.push([-4.5 + k * 0.55, h, z - 0.42, 0]); }
  add(Mesh.MergeMeshes(steps, true), true).material = standM;
  const crowd = makeCrowd(st, seats, { n: qual.crowd.n, near: qual.crowd.near }, [0.1, 0.3, 0.6], 1);
  // la salle : murs, plafond, rampes de lumière
  const hallM = pbr('hallM', [0.55, 0.58, 0.62], 0.8), hall = [];
  for (const [w, h, x, y, z, ry] of [[L + 40, 22, L / 2, 11, Wd / 2 + 9, 0], [L + 40, 22, L / 2, 11, -Wd / 2 - 22, Math.PI], [50, 22, -14, 11, -6, -Math.PI / 2], [50, 22, L + 14, 11, -6, Math.PI / 2]]) {
    const p = MeshBuilder.CreatePlane('hw', { width: w, height: h }, scene); p.position.set(x, y, z); p.rotation.y = ry; hall.push(p); }
  const roof = MeshBuilder.CreatePlane('roof', { width: L + 40, height: 50 }, scene); roof.position.set(L / 2, 20, -6); roof.rotation.x = -Math.PI / 2; hall.push(roof);
  add(Mesh.MergeMeshes(hall, true)).material = hallM;
  const lampM = pbr('lampM', [1, 1, 1], 0.5); lampM.emissiveColor = new Color3(1, 0.97, 0.9); const lamps = [];
  for (let x = 0; x <= L; x += 10) { const b = MeshBuilder.CreateBox('lamp', { width: 1.2, height: 0.2, depth: Wd + 10 }, scene); b.position.set(x, 19.6, -4); lamps.push(b); }
  add(Mesh.MergeMeshes(lamps, true)).material = lampM;
  // le chrono géant au-dessus du mur d'arrivée
  const clk = new DynamicTexture('poolClock', { width: 512, height: 128 }, scene, true), cm = pbr('poolClockM', [0, 0, 0], 0.6); cm.emissiveTexture = clk; cm.emissiveColor = new Color3(1, 1, 1);
  const board = add(MeshBuilder.CreatePlane('poolClockP', { width: 6, height: 1.5 }, scene)); board.position.set(L + 7.5, 5, 0); board.rotation.y = Math.PI / 2; board.material = cm;
  let shown = '';
  const setClock = s => { if (s === shown) return; shown = s; const x = clk.getContext(); x.fillStyle = '#05070a'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#ffd24a'; x.font = 'bold 96px monospace'; x.textAlign = 'center'; x.fillText(s, 256, 100); clk.update(); };
  setClock('0.00');
  let t = 0;
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer, setClock,
    update(dt) { crowd.update(dt); t += dt; wn.uOffset = t * 0.02; wn.vOffset = t * 0.013; },
  };
}
