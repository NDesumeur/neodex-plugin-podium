// Le parcours de golf. Tout est dessiné autour du drapeau, qui reste en (0, 0) d'un trou à l'autre : le départ est en (-px, -D).
// Le sol est une grande image redessinée à chaque trou (rough, fairway tondu en bandes, départ, bunkers, green) ; le green a sa
// propre image, plus fine, avec des chevrons qui montrent la pente ; des arbres bordent le trou, des piquets blancs marquent le
// hors-limites, une petite tribune regarde le green.
import { Vector3, Color3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { GF, cx } from '../golf/sim.js';

// les décors des parcours (dans l'ordre de COURSES) : couleurs du rough, de sa bordure, du fairway et du terrain autour, arbres
export const THEMES = [
  { rough: 'rgb(58,92,34)', cut: 'rgb(70,112,42)', fair: 'rgb(88,156,60)', out: [0.13, 0.22, 0.09], leaf: [[0.11, 0.24, 0.08], [0.15, 0.3, 0.1]], tree: 'round', n: 1 },
  { rough: 'rgb(122,124,66)', cut: 'rgb(108,128,60)', fair: 'rgb(106,158,68)', out: [0.45, 0.42, 0.26], leaf: [[0.2, 0.3, 0.12], [0.26, 0.32, 0.14]], tree: 'shrub', n: 0.45 },
  { rough: 'rgb(72,96,38)', cut: 'rgb(80,112,44)', fair: 'rgb(92,152,58)', out: [0.2, 0.2, 0.08], leaf: [[0.6, 0.2, 0.04], [0.75, 0.45, 0.06], [0.45, 0.1, 0.05], [0.3, 0.35, 0.08]], tree: 'round', n: 1 },
  { rough: 'rgb(50,86,42)', cut: 'rgb(62,104,50)', fair: 'rgb(78,142,64)', out: [0.8, 0.82, 0.86], leaf: [[0.05, 0.16, 0.08], [0.07, 0.2, 0.1]], tree: 'pine', n: 1.3 },
  { rough: 'rgb(196,162,112)', cut: 'rgb(150,140,82)', fair: 'rgb(98,150,64)', out: [0.62, 0.48, 0.3], leaf: [[0.2, 0.36, 0.16], [0.24, 0.4, 0.18]], tree: 'cactus', n: 0.5 },
];
const W = 150, TOP = 45, ZMAX = 440;   // le sol : 150 m de large, de 45 m derrière le drapeau jusqu'à 395 m devant
export function makeCourse(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.9, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le sol du trou
  const tex = new DynamicTexture('golfT', { width: 1024, height: 4096 }, scene, true), c = tex.getContext();
  tex.anisotropicFilteringLevel = 16;
  const gm = pbr('golfG', [1, 1, 1], 0.95); gm.albedoTexture = tex; gm.environmentIntensity = 0.6;
  const gb = normalTex(scene, 'golfN', 256, [32, 96, 200], 2.6, 43); gm.bumpTexture = gb; gb.uScale = 40; gb.vScale = 110; gb.level = 0.45;
  const ground = add(MeshBuilder.CreateGround('golf', { width: W, height: ZMAX }, scene)); ground.position.z = TOP - ZMAX / 2; ground.material = gm;
  const out = add(MeshBuilder.CreateGround('golfOut', { width: 900, height: 1100 }, scene)); out.position.set(0, -0.02, -150); const outM = out.material = pbr('golfOutM', [0.13, 0.22, 0.09], 0.95);
  // le green : une image fine, un peu au-dessus du sol
  const gt = new DynamicTexture('greenT', 1024, scene, true), g = gt.getContext(); gt.anisotropicFilteringLevel = 16;
  const grm = pbr('greenM', [1, 1, 1], 0.8); grm.albedoTexture = gt; grm.environmentIntensity = 0.65;
  const RG = GF.GR + 1.6, green = add(MeshBuilder.CreateDisc('green', { radius: RG, tessellation: 96 }, scene)); green.rotation.x = Math.PI / 2; green.position.y = 0.006; green.material = grm;
  const cup = add(MeshBuilder.CreateDisc('cup', { radius: GF.CUP, tessellation: 32 }, scene)); cup.rotation.x = Math.PI / 2; cup.position.y = 0.009; cup.material = pbr('cupM', [0.02, 0.02, 0.02], 1);
  const white = pbr('golfW', [0.95, 0.95, 0.93], 0.5);
  const pole = add(MeshBuilder.CreateCylinder('pole', { diameter: 0.022, height: 2.3, tessellation: 8 }, scene), true); pole.position.y = 1.15; pole.material = white;
  const flagM = pbr('flagM', [0.92, 0.12, 0.1], 0.7); flagM.backFaceCulling = false;
  const flag = add(MeshBuilder.CreatePlane('flag', { width: 0.55, height: 0.38 }, scene), true); flag.setPivotPoint(new Vector3(-0.275, 0, 0)); flag.position.set(0.275, 2.1, 0); flag.material = flagM;
  // les arbres : un tronc et un houppier, posés en instances à chaque trou
  const wood = pbr('golfWood', [0.36, 0.25, 0.15], 0.85), leaf = pbr('golfLeaf', [0.11, 0.24, 0.08], 0.9), ln = normalTex(scene, 'gLeafN', 256, [8, 30, 120], 3.5, 29); leaf.bumpTexture = ln; ln.uScale = ln.vScale = 4;
  const trunk = add(MeshBuilder.CreateCylinder('gtrunk', { diameterTop: 0.25, diameterBottom: 0.4, height: 4, tessellation: 7 }, scene), true); trunk.material = wood;
  const crown = add(MeshBuilder.CreateSphere('gcrown', { diameter: 5, segments: 7 }, scene), true); crown.material = leaf;
  const pine = add(MeshBuilder.CreateCylinder('gpine', { diameterTop: 0, diameterBottom: 3.4, height: 7, tessellation: 9 }, scene), true); pine.material = leaf;
  const cParts = [MeshBuilder.CreateCylinder('c0', { diameter: 0.55, height: 4, tessellation: 10 }, scene)];
  for (const [x, y, h] of [[-0.6, 1.9, 1.3], [0.6, 2.4, 1.1]]) { const a = MeshBuilder.CreateCylinder('c1', { diameter: 0.38, height: h, tessellation: 8 }, scene); a.position.set(x, y + h / 2, 0); cParts.push(a);
    const b = MeshBuilder.CreateCylinder('c2', { diameter: 0.38, height: 0.6, tessellation: 8 }, scene); b.rotation.z = Math.PI / 2; b.position.set(x / 2, y, 0); cParts.push(b); }
  const cactus = add(Mesh.MergeMeshes(cParts, true), true); cactus.name = 'gcactus'; cactus.material = leaf; cactus.bakeTransformIntoVertices(Matrix.Translation(0, 2, 0));
  const KINDS = { round: crown, shrub: crown, pine, cactus };
  // l'eau : les étangs (deux disques au plus) et la mer, qui longe le trou
  const waterM = pbr('golfWater', [0.06, 0.2, 0.3], 0.06, 0.2); waterM.alpha = 0.92;
  const ponds = [0, 1].map(() => { const d = add(MeshBuilder.CreateDisc('pond', { radius: 1, tessellation: 48 }, scene)); d.rotation.x = Math.PI / 2; d.position.y = 0.03; d.material = waterM; return d; });
  const sea = add(MeshBuilder.CreateGround('sea', { width: 300, height: 1000 }, scene)); sea.material = waterM;
  // les montagnes au loin (parcours de montagne)
  const rock = pbr('gRock', [0.36, 0.36, 0.38], 0.95), snow = pbr('gSnow', [0.95, 0.96, 1], 0.6), mts = [];
  for (const [x, z, r, h] of [[-260, 330, 150, 190], [-60, 420, 190, 250], [170, 360, 160, 210], [330, 200, 130, 160], [-330, 120, 120, 150]]) {
    const m = add(MeshBuilder.CreateCylinder('mt', { diameterTop: 0, diameterBottom: 2 * r, height: h, tessellation: 7 }, scene)); m.position.set(x, h / 2 - 2, z); m.material = rock;
    const c0 = add(MeshBuilder.CreateCylinder('mtS', { diameterTop: 0, diameterBottom: 2 * r * 0.36, height: h * 0.36, tessellation: 7 }, scene)); c0.position.set(x, h - 2 - h * 0.18 + 0.5, z); c0.material = snow; mts.push(m, c0); }
  let act = new Set(all);   // ce qui est allumé pour le décor du trou
  const stake = add(MeshBuilder.CreateBox('stake', { width: 0.07, height: 1, depth: 0.07 }, scene)); stake.material = white;
  const teeM = [0, 1].map(() => { const m = add(MeshBuilder.CreateSphere('teeMark', { diameter: 0.16, segments: 8 }, scene), true); m.material = pbr('teeMarkM', [0.1, 0.3, 0.85], 0.4); return m; });
  // la tribune derrière le green, qui le regarde
  const standM = pbr('gStand', [0.32, 0.33, 0.35], 0.9), steps = [], seats = [];
  for (let r = 0; r < 7; r++) { const h = 0.45 * (r + 1) + 0.3, z = RG + 9 + r * 0.85;
    const s0 = MeshBuilder.CreateBox('gstep', { width: 26, height: h, depth: 0.85 }, scene); s0.position.set(0, h / 2, z + 0.42); steps.push(s0);
    for (let k = 0; k < 46; k++) seats.push([-12.4 + k * 0.55, h, z + 0.42, Math.PI]); }
  add(Mesh.MergeMeshes(steps, true), true).material = standM;
  const crowd = makeCrowd(st, seats, { n: Math.min(qual.crowd.n, 260), near: qual.crowd.near }, [0.1, 0.35, 0.2], 1.15);

  let H = null, ws = 0, on = false;
  // du trou (coordonnées de la simulation) au monde (le drapeau en 0, 0)
  const W3 = (x, z, y = 0) => new Vector3(x - H.px, y, z - H.D);
  function setHole(h) {
    H = h; let seed = h.D * 31 + h.px * 7 + 1000; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const L = W / 1024, sz = 4096 / ZMAX;
    c.setTransform(1024 / W, 0, 0, -sz, 1024 / 2, TOP * sz);   // on dessine en mètres, dans le repère du monde
    const tx = (x, z) => [x - h.px, z - h.D], TH = THEMES[h.th || 0];
    c.fillStyle = TH.rough; c.fillRect(-W / 2, TOP - ZMAX, W, ZMAX);
    // le fairway : un ruban le long de la ligne départ–drapeau, tondu en bandes
    const path = () => { c.beginPath(); c.moveTo(...tx(cx(h, 10), 10)); c.lineTo(...tx(h.px, h.D - 4)); };
    c.lineCap = 'round'; c.strokeStyle = TH.cut; c.lineWidth = h.fw + 5; path(); c.stroke();   // la bordure (premier rough)
    c.strokeStyle = TH.fair; c.lineWidth = h.fw; path(); c.stroke();
    c.save(); c.lineWidth = h.fw; path(); c.strokeStyle = '#000'; c.globalCompositeOperation = 'source-atop';
    for (let z = 20; z < h.D; z += 16) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(-W / 2, z - h.D, W, 8); }
    c.restore();
    // le départ
    c.fillStyle = 'rgb(88,152,60)'; c.fillRect(-h.px - 4, -h.D - 3.5, 8, 9);
    // les bunkers : quelques ronds de sable qui se chevauchent, bord plus sombre
    for (const [bx, bz, r] of h.bunk) { const [x, z] = tx(bx, bz);
      c.fillStyle = 'rgb(150,132,92)'; c.beginPath(); c.arc(x, z, r + 0.35, 0, 7); c.fill();
      c.fillStyle = 'rgb(226,208,164)'; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); }
    c.fillStyle = 'rgb(74,138,52)'; c.beginPath(); c.arc(0, 0, RG + 1, 0, 7); c.fill();   // l'avant-green sous le disque
    // l'eau : bord boueux sous les étangs, plage le long de la mer
    for (const [wx, wz, r] of h.water) { const [x, z] = tx(wx, wz); c.fillStyle = 'rgb(84,90,52)'; c.beginPath(); c.arc(x, z, r + 0.8, 0, 7); c.fill(); }
    if (h.sea) { c.strokeStyle = 'rgb(214,196,150)'; c.lineWidth = 9; c.beginPath(); c.moveTo(...tx(cx(h, -40) + h.sea * 38, -40)); c.lineTo(...tx(cx(h, h.D + 60) + h.sea * 38, h.D + 60)); c.stroke(); }
    // un peu de grain
    c.setTransform(1, 0, 0, 1, 0, 0);
    const img = c.getImageData(0, 0, 1024, 4096), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.5; }
    c.putImageData(img, 0, 0); tex.update(true);
    // le green : bandes de tonte, avant-green autour, chevrons dans le sens de la pente
    const k = 1024 / (2 * RG); g.setTransform(k, 0, 0, -k, 512, 512);
    g.fillStyle = 'rgb(76,140,54)'; g.fillRect(-RG, -RG, 2 * RG, 2 * RG);
    g.save(); g.beginPath(); g.arc(0, 0, GF.GR, 0, 7); g.clip();
    for (let x = -RG; x < RG; x += 2) { g.fillStyle = (x / 2) % 2 ? 'rgb(96,170,66)' : 'rgb(104,180,72)'; g.fillRect(x, -RG, 2, 2 * RG); }
    const sl = Math.hypot(...h.slope), a = Math.atan2(-h.slope[1], -h.slope[0]);   // vers le bas de la pente
    g.strokeStyle = `rgba(255,255,255,${0.1 + Math.min(0.25, sl * 8)})`; g.lineWidth = 0.07;
    for (let u = -GF.GR; u <= GF.GR; u += 2.2) for (let v = -GF.GR; v <= GF.GR; v += 2.2) {
      g.save(); g.translate(u, v); g.rotate(a); g.beginPath(); g.moveTo(-0.25, 0.22); g.lineTo(0.1, 0); g.lineTo(-0.25, -0.22); g.stroke(); g.restore(); }
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); gt.update(true);
    // les arbres : deux haies le long du trou (entre le rough et le hors-limites) et un bois derrière le green
    const T = [];
    for (let z = -10; z < h.D + 30; z += 9 / TH.n) for (const s of [-1, 1]) { if (s === h.sea) continue; const off = 34 + R() * 14; T.push(tx(cx(h, z) + s * off, z + R() * 6)); }
    for (let n = 0; n < 24 * TH.n; n++) T.push(tx(h.px + (R() - 0.5) * 70, h.D + 32 + R() * 14));
    const kind = KINDS[TH.tree], tall = TH.tree === 'round', M1 = new Float32Array(T.length * 16), M2 = new Float32Array(T.length * 16), C2 = new Float32Array(T.length * 4);
    T.forEach(([x, z], i) => { const s = 0.8 + R() * 0.6, hh = 4 * s, col = TH.leaf[(R() * TH.leaf.length) | 0];
      Matrix.Compose(new Vector3(s, s, s), Quaternion.Identity(), new Vector3(x, hh / 2, z)).copyToArray(M1, i * 16);
      const sc = TH.tree === 'shrub' ? new Vector3(s * 0.6, s * 0.35, s * 0.6) : TH.tree === 'pine' ? new Vector3(s, s * (1 + R() * 0.5), s) : TH.tree === 'cactus' ? new Vector3(s * 1.4, s * 1.5, s * 1.4) : new Vector3(s * (0.9 + R() * 0.4), s * (1.1 + R() * 0.4), s * (0.9 + R() * 0.4));
      const y = TH.tree === 'round' ? hh * 1.25 : TH.tree === 'shrub' ? 0.5 : TH.tree === 'pine' ? sc.y * 3.5 + 0.8 : 0;
      Matrix.Compose(sc, Quaternion.FromEulerAngles(0, R() * 6, 0), new Vector3(x, y, z)).copyToArray(M2, i * 16);
      C2.set([...col.map(v => v * (0.85 + R() * 0.3)), 1], i * 4); });
    trunk.thinInstanceSetBuffer('matrix', M1, 16, true); kind.thinInstanceSetBuffer('matrix', M2, 16, true); kind.thinInstanceSetBuffer('color', C2, 4, true);
    leaf.albedoColor = new Color3(1, 1, 1); outM.albedoColor = new Color3(...TH.out);
    // ce qui s'allume pour ce décor : un seul genre d'arbre, les troncs sous les arbres ronds et les sapins, l'eau, les montagnes
    act = new Set(all.filter(m => !Object.values(KINDS).includes(m) && m !== trunk && !ponds.includes(m) && m !== sea && !mts.includes(m)));
    act.add(kind); if (tall || TH.tree === 'pine') act.add(trunk); if (h.th === 3) mts.forEach(m => act.add(m));
    h.water.slice(0, 2).forEach(([wx, wz, r], k) => { const [x, z] = tx(wx, wz); ponds[k].position.x = x; ponds[k].position.z = z; ponds[k].scaling.set(r, r, 1); act.add(ponds[k]); });
    if (h.sea) { const L2 = Math.hypot(h.px, h.D), ax = h.px / L2, az = h.D / L2; sea.rotation.y = Math.atan2(ax, az);
      sea.position.set(-h.px / 2 + h.sea * az * 188, 0.03, -h.D / 2 - h.sea * ax * 188); act.add(sea); }
    if (on) for (const m of all) m.setEnabled(act.has(m));
    // le hors-limites : des piquets blancs tous les 15 m
    const S = [];
    for (let z = -10; z < h.D + 35; z += 15) for (const s of [-1, 1]) S.push(tx(cx(h, z) + s * GF.OB, z));
    const M3 = new Float32Array(S.length * 16); S.forEach(([x, z], i) => Matrix.Translation(x, 0.5, z).copyToArray(M3, i * 16));
    stake.thinInstanceSetBuffer('matrix', M3, 16, true);
    teeM[0].position.set(-h.px - 4, 0.08, -h.D + 1.5); teeM[1].position.set(-h.px + 4, 0.08, -h.D + 1.5);
  }
  return {
    setHole, W3, get H() { return H; },
    show(v) { on = v; for (const m of all) m.setEnabled(v && act.has(m)); crowd.show(v); },
    cheer: crowd.cheer,
    update(dt) { crowd.update(dt); ws += dt; if (!H) return;
      const [wx, wz] = H.wind, w = Math.hypot(wx, wz);
      flag.rotation.y = -Math.atan2(wz, wx) + Math.sin(ws * 5) * 0.12 * (0.3 + Math.min(1, w / 6)); flag.rotation.x = Math.sin(ws * 7.3) * 0.05; },
  };
}
