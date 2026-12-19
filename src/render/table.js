// La salle de billard, comme une finale à la télévision : la table 9 pieds (tapis bleu, bandes, cadre en noyer, mouches nacrées,
// six poches), la grande lampe au-dessus, la salle sombre et le public sur deux côtés. Les 16 billes, numérotées et peintes une
// par une (pleines, rayées, la noire, la blanche), qui roulent vraiment (elles tournent selon leur chemin).
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { normalTex } from './court.js';
import { B, POCKETS } from '../pool/sim.js';

export const TY = 0.79;   // la hauteur du tapis
const COL = ['#f4f1e6', '#f2c418', '#1d4fb8', '#d3261c', '#5a2c8c', '#f07a12', '#17803d', '#7a1b1b', '#111111'];
export function makeTable(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, sh = false) => { m.receiveShadows = true; all.push(m); if (sh) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  const L = B.L, W = B.W, RAIL = 0.05, FR = 0.14;
  // le tapis : bleu de tournoi, un grain très fin, les mouches de casse et de placement
  const ct = new DynamicTexture('poolCloth', { width: 1024, height: 512 }, scene, true), cc = ct.getContext();
  cc.fillStyle = '#1b5aa6'; cc.fillRect(0, 0, 1024, 512);
  for (let k = 0; k < 9000; k++) { cc.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,40'},${0.02 + Math.random() * 0.03})`; cc.fillRect(Math.random() * 1024, Math.random() * 512, 2, 1); }
  cc.fillStyle = 'rgba(255,255,255,.55)'; for (const x of [256, 768]) { cc.beginPath(); cc.arc(x, 256, 4, 0, 7); cc.fill(); }
  cc.strokeStyle = 'rgba(255,255,255,.18)'; cc.lineWidth = 2; cc.beginPath(); cc.moveTo(256, 0); cc.lineTo(256, 512); cc.stroke();   // la ligne de casse, à peine visible
  ct.update(true); ct.anisotropicFilteringLevel = 16;
  const cm = pbr('poolClothM', [1, 1, 1], 0.95); cm.albedoTexture = ct; const cn = normalTex(scene, 'poolClothN', 256, [40, 160], 0.6, 7); cm.bumpTexture = cn; cn.uScale = 6; cn.vScale = 3; cn.level = 0.35;
  const cloth = add(MeshBuilder.CreateGround('poolBed', { width: L + 2 * RAIL, height: W + 2 * RAIL }, scene)); cloth.position.y = TY; cloth.material = cm;
  // les bandes (coussins) recouvertes de tapis, coupées aux poches
  const clothSide = pbr('poolRail', [0.1, 0.33, 0.62], 0.9), rails = [];
  const seg = (x0, x1, z, along) => { const len = Math.abs(x1 - x0), b = MeshBuilder.CreateBox('rail', along ? { width: len, height: 0.04, depth: RAIL } : { width: RAIL, height: 0.04, depth: len }, scene);
    if (along) b.position.set((x0 + x1) / 2, TY + 0.02, z); else b.position.set(z, TY + 0.02, (x0 + x1) / 2); rails.push(b); };
  const g = 0.075;   // l'ouverture des poches
  for (const z of [-W / 2 - RAIL / 2, W / 2 + RAIL / 2]) { seg(-L / 2 + g, -g * 0.8, z, true); seg(g * 0.8, L / 2 - g, z, true); }
  for (const x of [-L / 2 - RAIL / 2, L / 2 + RAIL / 2]) seg(-W / 2 + g, W / 2 - g, x, false);
  add(Mesh.MergeMeshes(rails, true), true).material = clothSide;
  // le cadre en noyer verni, les pieds, la jupe
  const wt = new DynamicTexture('poolWood', { width: 512, height: 64 }, scene, true), wc = wt.getContext(); wc.fillStyle = '#4a2511'; wc.fillRect(0, 0, 512, 64);
  for (let k = 0; k < 70; k++) { wc.strokeStyle = `rgba(20,6,0,${0.2 + Math.random() * 0.4})`; wc.lineWidth = 0.6 + Math.random() * 1.5; wc.beginPath(); const y = Math.random() * 64; wc.moveTo(0, y); for (let x = 0; x <= 512; x += 32) wc.lineTo(x, y + Math.sin(x / 40 + k) * 3); wc.stroke(); }
  wt.update(true); const wood = pbr('poolWoodM', [1, 1, 1], 0.3); wood.albedoTexture = wt; wood.clearCoat.isEnabled = true; wood.clearCoat.intensity = 0.7;
  const frame = [], OX = L / 2 + RAIL + FR / 2, OZ = W / 2 + RAIL + FR / 2;
  for (const z of [-OZ, OZ]) { const b = MeshBuilder.CreateBox('fr', { width: L + 2 * RAIL + 2 * FR, height: 0.07, depth: FR }, scene); b.position.set(0, TY + 0.015, z); frame.push(b); }
  for (const x of [-OX, OX]) { const b = MeshBuilder.CreateBox('fr', { width: FR, height: 0.07, depth: W + 2 * RAIL }, scene); b.position.set(x, TY + 0.015, 0); frame.push(b); }
  const skirt = MeshBuilder.CreateBox('skirt', { width: L + 0.3, height: 0.22, depth: W + 0.3 }, scene); skirt.position.y = TY - 0.13; frame.push(skirt);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = MeshBuilder.CreateBox('leg', { width: 0.16, height: TY - 0.24, depth: 0.16 }, scene); l.position.set(sx * (L / 2 - 0.1), (TY - 0.24) / 2, sz * (W / 2 - 0.05)); frame.push(l); }
  add(Mesh.MergeMeshes(frame, true), true).material = wood;
  // les mouches nacrées sur le cadre
  const pearl = pbr('poolPearl', [0.95, 0.93, 0.88], 0.25), dia = [];
  for (let k = 1; k < 8; k++) if (k !== 4) for (const z of [-OZ, OZ]) { const d = MeshBuilder.CreateDisc('dia', { radius: 0.009, tessellation: 8 }, scene); d.rotation.x = Math.PI / 2; d.position.set(-L / 2 + k * L / 8, TY + 0.051, z); dia.push(d); }
  for (let k = 1; k < 4; k++) for (const x of [-OX, OX]) { const d = MeshBuilder.CreateDisc('dia', { radius: 0.009, tessellation: 8 }, scene); d.rotation.x = Math.PI / 2; d.position.set(x, TY + 0.051, -W / 2 + k * W / 4); dia.push(d); }
  add(Mesh.MergeMeshes(dia, true)).material = pearl;
  // les poches : un trou noir et un rebord chromé
  const holeM = pbr('poolHole', [0.01, 0.01, 0.01], 1), rimM = pbr('poolRim', [0.05, 0.04, 0.035], 0.55), holes = [], rims = [];
  for (const [px, pz] of POCKETS) { const r = px === 0 ? B.PRM : B.PR;
    const h = MeshBuilder.CreateCylinder('hole', { diameter: r * 2 + 0.03, height: 0.012, tessellation: 20 }, scene); h.position.set(px, TY + 0.004, pz); holes.push(h);
    const t = MeshBuilder.CreateTorus('prim', { diameter: r * 2 + 0.02, thickness: 0.012, tessellation: 24 }, scene); t.position.set(px, TY + 0.044, pz); rims.push(t); }
  add(Mesh.MergeMeshes(holes, true)).material = holeM; add(Mesh.MergeMeshes(rims, true)).material = rimM;
  // la lampe : un long caisson noir, sa face lumineuse
  const lampM = pbr('poolLampM', [0.05, 0.05, 0.06], 0.4, 0.6), lamp = add(MeshBuilder.CreateBox('poolLamp', { width: L * 0.9, height: 0.12, depth: 0.5 }, scene)); lamp.position.set(0, TY + 1.15, 0); lamp.material = lampM;
  const glowM = pbr('poolGlow', [0, 0, 0], 0.5); glowM.emissiveColor = new Color3(1, 0.95, 0.82); const glow = add(MeshBuilder.CreatePlane('poolLampG', { width: L * 0.86, height: 0.42 }, scene)); glow.rotation.x = Math.PI / 2; glow.position.set(0, TY + 1.088, 0); glow.material = glowM;
  const cables = []; for (const x of [-L * 0.35, L * 0.35]) { const c = MeshBuilder.CreateCylinder('cab', { diameter: 0.01, height: 3 }, scene); c.position.set(x, TY + 2.7, 0); cables.push(c); }
  const cab = add(Mesh.MergeMeshes(cables, true)); cab.material = lampM;
  // le sol (moquette sombre) et les gradins sur les deux longs côtés
  const floor = add(MeshBuilder.CreateGround('poolFloor', { width: 40, height: 40 }, scene)); floor.material = pbr('poolFloorM', [0.08, 0.05, 0.06], 0.95);
  const standM = pbr('poolStand', [0.06, 0.05, 0.07], 0.8), steps = [], seats = [];
  for (const sd of [-1, 1]) for (let r = 0; r < 7; r++) { const h = 0.4 * (r + 1), z = sd * (3.2 + r * 0.85), w = 10;
    const s0 = MeshBuilder.CreateBox('pstep', { width: w, height: h, depth: 0.85 }, scene); s0.position.set(0, h / 2, z + sd * 0.42); steps.push(s0);
    for (let q = 0; q < w / 0.55 - 1; q++) seats.push([-w / 2 + 0.4 + q * 0.55, h, z + sd * 0.42, sd > 0 ? Math.PI : 0]); }
  add(Mesh.MergeMeshes(steps, true)).material = standM;
  const crowd = makeCrowd(st, seats, qual.crowd, [0.12, 0.25, 0.5], 0.8);

  // les billes : la texture d'une sphère va de u = 0 à 1 autour, v du bas en haut ; le numéro est peint deux fois, face à face
  const balls = Array.from({ length: 16 }, (_, n) => {
    const t = new DynamicTexture('ball' + n, { width: 256, height: 128 }, scene, true), c = t.getContext(), col = COL[n % 8 === 0 && n ? 8 : n > 8 ? n - 8 : n];
    c.fillStyle = n > 8 ? '#f4f1e6' : col; c.fillRect(0, 0, 256, 128);
    if (n > 8) { c.fillStyle = col; c.fillRect(0, 36, 256, 56); }
    if (n) for (const u of [64, 192]) { c.fillStyle = '#f7f5ee'; c.beginPath(); c.ellipse(u, 64, 22, 20, 0, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), u, 65); }
    else { c.fillStyle = '#d8231a'; for (const u of [40, 168]) { c.beginPath(); c.arc(u, 64, 5, 0, 7); c.fill(); } }   // la blanche : deux points rouges, comme les billes de tournoi
    t.update(true);
    const m = pbr('ballM' + n, [1, 1, 1], 0.12); m.albedoTexture = t; m.clearCoat.isEnabled = true; m.clearCoat.intensity = 1; m.clearCoat.roughness = 0.05;
    const s = MeshBuilder.CreateSphere('ball' + n, { diameter: B.R * 2, segments: 20 }, scene); s.material = m; s.rotationQuaternion = Quaternion.RotationYawPitchRoll(n * 1.3, n * 0.7, n * 0.4);
    shadows.addShadowCaster(s); s.receiveShadows = true; all.push(s); return s;
  });
  const last = balls.map(() => null), UP = new Vector3(0, 1, 0);
  // place les billes (x, z, empochée ou non) ; leur rotation suit le chemin parcouru depuis l'image d'avant
  function setBalls(list) {
    list.forEach(b => { const m = balls[b.n]; m.isVisible = !b.in; if (b.in) { last[b.n] = null; return; }
      const p = last[b.n]; m.position.set(b.x, TY + B.R, b.z);
      if (p) { const dx = b.x - p[0], dz = b.z - p[1], d = Math.hypot(dx, dz); if (d > 1e-5 && d < 0.5) { const ax = Vector3.Cross(UP, new Vector3(dx, 0, dz)).normalize(); m.rotationQuaternion = Quaternion.RotationAxis(ax, d / B.R).multiply(m.rotationQuaternion); } }
      last[b.n] = [b.x, b.z]; });
  }
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer, setBalls, balls,
    setLamp(on) { for (const m of [lamp, glow, cab]) m.isVisible = on; },   // cachée quand on regarde la table d'en haut
    update(dt) { crowd.update(dt); },
  };
}
