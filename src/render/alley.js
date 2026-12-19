// La salle de bowling : la piste en érable verni et huilé (lattes, flèches et points de visée aux vraies places), les rigoles,
// le fond où se dressent les quilles (galbe d'une vraie quille, deux bandes rouges au col), l'écran au-dessus, une piste de chaque
// côté, et une salle de finale : des gradins pleins le long des pistes et derrière, des rampes de projecteurs, des lignes de lumière.
import { Vector3, Color3, Color4, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture.js';
import { Plane } from '@babylonjs/core/Maths/math.plane.js';
import { makeCrowd } from './crowd.js';
import { L, PINS } from '../bowling/sim.js';

const PROFILE = [[0, 0], [0.0255, 0], [0.04, 0.03], [0.057, 0.08], [0.0605, 0.114], [0.055, 0.16], [0.038, 0.21], [0.025, 0.25], [0.0225, 0.27], [0.028, 0.3], [0.032, 0.33], [0.029, 0.355], [0.018, 0.373], [0, 0.381]];
export function makePin(scene, name) {
  const pin = MeshBuilder.CreateLathe(name, { shape: PROFILE.map(([r, y]) => new Vector3(r, y, 0)), tessellation: 24, sideOrientation: Mesh.DEFAULTSIDE }, scene);
  const p = pin.getVerticesData(VertexBuffer.PositionKind), col = [];
  for (let i = 0; i < p.length; i += 3) { const y = p[i + 1], red = (y > 0.243 && y < 0.257) || (y > 0.266 && y < 0.28); col.push(...(red ? [0.75, 0.05, 0.06, 1] : [0.96, 0.96, 0.94, 1])); }
  pin.setVerticesData(VertexBuffer.ColorKind, col);
  const m = new PBRMaterial(name + 'M', scene); m.albedoColor = new Color3(1, 1, 1); m.roughness = 0.18; m.metallic = 0; m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.8; m.emissiveColor = new Color3(0.32, 0.32, 0.34); pin.material = m;
  pin.rotationQuaternion = Quaternion.Identity();
  return pin;
}

export function makeAlley(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le bois de la piste : 39 lattes, tons variés, flèches à 4,57 m et points à 2,13 m (en pixels : 1 m = 220)
  const LEN = L.LEN + 0.9, W = L.LW * 2, PX = 220, TW = Math.round(W * PX), TH = 4096;
  const wood = (name, len, marks) => {
    const t = new DynamicTexture(name, { width: TW, height: TH }, scene, true), c = t.getContext(), sy = TH / len;
    for (let k = 0; k < 39; k++) { const tone = 0.86 + ((k * 37) % 11) / 80; c.fillStyle = `rgb(${Math.round(222 * tone)},${Math.round(178 * tone)},${Math.round(122 * tone)})`; c.fillRect(k * TW / 39, 0, TW / 39 + 1, TH); }
    for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(120,70,30,${Math.random() * 0.06})`; c.fillRect(Math.random() * TW, Math.random() * TH, 1, 6 + Math.random() * 30); }
    c.fillStyle = 'rgba(60,30,10,.35)'; for (let k = 1; k < 39; k++) c.fillRect(k * TW / 39, 0, 1, TH);
    marks?.(c, sy); t.update(true); return t;
  };
  const laneT = wood('laneT', LEN, (c, sy) => {
    c.fillStyle = '#7a1414';
    for (let k = 0; k < 7; k++) { const x = (k * 5 + 4.5) / 39 * TW, y = TH - (4.57 + Math.abs(k - 3) * 0.3) * sy; c.beginPath(); c.moveTo(x, y - 40); c.lineTo(x - 9, y + 20); c.lineTo(x + 9, y + 20); c.fill(); }
    for (let k = 0; k < 10; k++) { const x = [2, 5, 8, 11, 14, 24, 27, 30, 33, 36][k] / 39 * TW + TW / 78, y = TH - 2.13 * sy; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
  });
  const laneM = pbr('laneM', [1, 1, 1], 0.12); laneM.albedoTexture = laneT; laneM.clearCoat.isEnabled = true; laneM.clearCoat.intensity = 1; laneM.clearCoat.roughness = 0.04;
  const appT = wood('appT', 5, (c, sy) => { c.fillStyle = '#3a2010'; for (const d of [0.9, 1.9, 3.8]) for (let k = 0; k < 7; k++) { c.beginPath(); c.arc((k * 5 + 4.5) / 39 * TW, TH - d * sy, 4, 0, 7); c.fill(); }
    c.fillStyle = '#111'; c.fillRect(0, 0, TW, 8); });
  const appM = pbr('appM', [1, 1, 1], 0.35); appM.albedoTexture = appT;
  const lanes = [-1, 0, 1];
  // la piste du milieu est huilée : elle reflète pour de vrai les quilles, la boule et l'écran
  const mirror = new MirrorTexture('laneMir', { ratio: qual.ssao ? 0.5 : 0.35 }, scene, false); mirror.mirrorPlane = new Plane(0, -1, 0, 0); mirror.renderList = []; mirror.adaptiveBlurKernel = 14; mirror.level = 1.3;
  const laneMir = laneM.clone('laneMir'); laneMir.albedoTexture = laneT; laneMir.reflectionTexture = mirror;   // clone() copierait le bois dessiné en une image vide
  const gutM = pbr('gutM', [0.18, 0.18, 0.2], 0.25, 0.85), capM = pbr('capM', [0.08, 0.08, 0.1], 0.4, 0.2), pinTpl = makePin(scene, 'pinTpl'); pinTpl.setEnabled(false); all.push(pinTpl);
  for (const k of lanes) {
    const ox = k * 1.83;
    const lane = add(MeshBuilder.CreateGround('lane' + k, { width: W, height: LEN }, scene)); lane.position.set(ox, 0, -LEN / 2); lane.material = k ? laneM : laneMir;
    const app = add(MeshBuilder.CreateGround('app' + k, { width: 1.83, height: 7.4 }, scene)); app.position.set(ox, 0, 3.7); const uv = app.getVerticesData(VertexBuffer.UVKind); for (let i = 0; i < uv.length; i += 2) { uv[i] = 0.5 + (uv[i] - 0.5) * 1.83 / W; uv[i + 1] *= 7.4 / 5; } app.setVerticesData(VertexBuffer.UVKind, uv); app.material = appM;
    for (const s of [-1, 1]) {   // les rigoles en demi-tube et la séparation entre les pistes
      const g = add(MeshBuilder.CreateCylinder('gut', { diameter: 0.235, height: LEN, tessellation: 16, arc: 0.5, enclose: false, sideOrientation: Mesh.DOUBLESIDE }, scene)); g.rotation.y = Math.PI; g.bakeCurrentTransformIntoVertices(); g.rotation.x = Math.PI / 2; g.position.set(ox + s * (L.LW + 0.1175), 0, -LEN / 2); g.material = gutM;
      const cap = add(MeshBuilder.CreateBox('cap', { width: 0.12, height: 0.08, depth: LEN }, scene)); cap.position.set(ox + s * 0.915, 0.04, -LEN / 2); cap.material = capM;
    }
    if (k !== 0) for (const [x, z] of PINS) { const p = pinTpl.clone('pinN'); p.setEnabled(true); p.position.set(ox + x, 0, z); add(p, true); }
  }
  // le fond : le noir de la fosse, et l'écran au-dessus des quilles
  const dark = pbr('pitM', [0.02, 0.02, 0.025], 0.9), box = (n, w, h, d, x, y, z, m, cast) => { const b = add(MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene), cast); b.position.set(x, y, z); b.material = m; return b; };
  const lit = (n, ...c) => { const m = new StandardMaterial(n, scene); m.emissiveColor = new Color3(...c); m.disableLighting = true; return m; };
  box('pit', 18, 1.6, 0.2, 0, 0.8, L.PIT - 0.4, dark);
  const deckY = add(MeshBuilder.CreateGround('pitFloor', { width: 7, height: 1.2 }, scene)); deckY.position.set(0, -0.05, L.PIT - 0.2); deckY.material = dark;
  const nt = new DynamicTexture('mask', { width: 2048, height: 400 }, scene, true), nc = nt.getContext();
  const screen = (big, small = '', col = '#3dd8ff') => {
    const g = nc.createLinearGradient(0, 0, 2048, 400); g.addColorStop(0, '#0a1030'); g.addColorStop(0.5, '#16205a'); g.addColorStop(1, '#0a1030'); nc.fillStyle = g; nc.fillRect(0, 0, 2048, 400);
    nc.strokeStyle = col; for (let k = 0; k < 9; k++) { nc.globalAlpha = 0.5 - k * 0.05; nc.lineWidth = 7 - k * 0.6; for (const sg of [-1, 1]) { const x = 1024 + sg * (620 + k * 46); nc.beginPath(); nc.moveTo(x - sg * 90, 0); nc.lineTo(x + sg * 60, 200); nc.lineTo(x - sg * 90, 400); nc.stroke(); } } nc.globalAlpha = 1;
    nc.textAlign = 'center'; nc.textBaseline = 'middle'; nc.fillStyle = '#fff'; nc.font = '900 ' + Math.min(200, 2300 / Math.max(6, big.length) * 1.1) + 'px "Segoe UI", Arial'; nc.fillText(big, 1024, small ? 165 : 205);
    if (small) { nc.fillStyle = col; nc.font = '700 74px "Segoe UI", Arial'; nc.fillText(small, 1024, 325); } nt.update(true); };
  screen('PODIUM');
  const maskM = new StandardMaterial('maskM', scene); maskM.emissiveTexture = nt; maskM.disableLighting = true; maskM.diffuseColor = new Color3(0, 0, 0);
  const mask = add(MeshBuilder.CreatePlane('mask', { width: 5.6, height: 1.1 }, scene)); mask.position.set(0, 1.55, -L.LEN - 0.55); mask.rotation.y = Math.PI; mask.material = maskM; mirror.renderList.push(mask);
  box('maskB', 5.75, 1.2, 1.6, 0, 1.55, -L.LEN - 1.36, dark);
  for (const s of [-1, 1]) box('kick', 0.06, 0.5, 1.6, s * (L.GW + 0.03), 0.25, -L.LEN - 0.5, capM);
  // la barre qui balaie les quilles tombées (posée par l'écran du jeu)
  const sweep = box('sweep', 1.5, 0.13, 0.05, 0, 3, -L.LEN + 0.5, pbr('sweepM', [0.75, 0.1, 0.12], 0.35), true);
  // les lignes de lumière au bord des pistes : elles changent de couleur quand la salle s'enflamme
  const ledM = lit('ledM', 0.15, 0.55, 1); for (const s of [-1, 1]) mirror.renderList.push(box('led', 0.035, 0.02, LEN, s * 0.915, 0.09, -LEN / 2, ledM));
  for (const s of [-1, 1]) box('led2', 0.035, 0.02, LEN, s * 2.745, 0.09, -LEN / 2, ledM);
  // la zone d'élan en bois, la moquette, les murs et le plafond noirs
  const floor = add(MeshBuilder.CreateGround('alleyFloor', { width: 30, height: 50 }, scene)); floor.position.set(0, -0.02, -5); floor.material = pbr('carpet', [0.05, 0.055, 0.1], 0.95);
  const wallM = pbr('wallAM', [0.05, 0.055, 0.09], 0.85); for (const s of [-1, 1]) box('wallA', 0.2, 8, 50, s * 9.6, 4, -5, wallM); box('backA', 20, 8, 0.2, 0, 4, 16, wallM); box('frontA', 20, 8, 0.2, 0, 4, L.PIT - 1.4, wallM);
  // derrière l'écran : des barres de lumière verticales
  const barM = [lit('barA', 0.1, 0.4, 1), lit('barB', 0.75, 0.12, 0.8)]; for (let k = -6; k <= 6; k++) box('bar', 0.07, 1.3 + 1.7 * (1 - Math.abs(k) / 8), 0.06, k * 1.15, 3.7, L.PIT - 1.2, barM[Math.abs(k) % 2]);
  // les gradins : cinq rangs de chaque côté des pistes, quatre derrière la zone d'élan
  const standM = pbr('standB', [0.1, 0.1, 0.13], 0.85), steps = [], seats = [], RD = 0.85, RH = 0.36;
  const stair = (n, w, d, x, z, h) => { const b = MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene); b.position.set(x, h / 2, z); steps.push(b); };
  for (let r = 0; r < 5; r++) for (const s of [-1, 1]) { const x = 3.75 + r * RD, h = RH * (r + 1); stair('stB', RD, 20, s * (x + RD / 2), -7.5, h);
    for (let z = -17.2; z < 2.3; z += 0.56) if (Math.abs(z + 7.4) > 0.5) seats.push([s * (x + 0.42), h, z, s > 0 ? -Math.PI / 2 : Math.PI / 2]); }
  for (let r = 0; r < 4; r++) { const z = 11 + r * RD, h = RH * (r + 1); stair('stC', 13, RD, 0, z + RD / 2, h); for (let x = -6.1; x < 6.2; x += 0.56) if (Math.abs(x) > 0.5) seats.push([x, h, z + 0.42, Math.PI]); }
  const stand = Mesh.MergeMeshes(steps, true, true); stand.material = standM; add(stand);
  const crowd = makeCrowd(st, seats, qual.crowd, [0.08, 0.16, 0.36], 1.15);
  // une bordure lumineuse au pied des gradins, les rampes de projecteurs au-dessus des pistes
  for (const s of [-1, 1]) { box('fence', 0.08, 0.5, 20, s * 3.62, 0.25, -7.5, capM); box('fenceL', 0.03, 0.03, 20, s * 3.57, 0.5, -7.5, ledM); }
  const truss = pbr('trussB', [0.15, 0.15, 0.17], 0.4, 0.8), lampM = lit('lampB', 1, 0.95, 0.85);
  for (let z = 2; z > -18; z -= 4.6) { box('truss', 11, 0.25, 0.25, 0, 5.3, z, truss); for (let k = -4; k <= 4; k++) { const l = add(MeshBuilder.CreateCylinder('lamp', { diameter: 0.24, height: 0.1, tessellation: 12 }, scene)); l.position.set(k * 1.2, 5.12, z); l.material = lampM; } }
  // le retour de boules, entre deux pistes, avec ses boules de couleur
  box('ret', 0.5, 0.45, 1.5, 1.25, 0.225, 3.6, pbr('retM', [0.07, 0.07, 0.09], 0.3, 0.4), true); box('retT', 0.54, 0.05, 1.54, 1.25, 0.47, 3.6, gutM);
  [[0.6, 0.04, 0.05], [0.03, 0.25, 0.6], [0.75, 0.4, 0.03], [0.04, 0.4, 0.2]].forEach((c, k) => { const b = add(MeshBuilder.CreateSphere('spare', { diameter: 0.217, segments: 16 }, scene), true); b.position.set(1.25 + (k % 2 ? 0.1 : -0.1), 0.6, 3.1 + k * 0.28); const m = b.material = pbr('spareM' + k, c, 0.1); m.clearCoat.isEnabled = true; });
  let glowT = 0, t = 0; const A = new Color3(0.15, 0.55, 1), H = new Color3(1, 0.45, 0.08);
  const show = on => { for (const m of all) m.setEnabled(on && m !== pinTpl); crowd.show(on); };
  show(false);
  return { meshes: all, show, pinTpl, mirror, sweep, screen, cheer: crowd.cheer, glow: s => { glowT = s; },
    update(dt) { crowd.update(dt); t += dt; glowT = Math.max(0, glowT - dt); Color3.LerpToRef(A, H, glowT > 0 ? 0.5 + 0.5 * Math.sin(t * 16) : 0, ledM.emissiveColor); } };
}
