// La salle du concours à trois points : le parquet et ses lignes (la raquette, la ligne à 3 points, le rond central), le panier
// (le pied rembourré, la planche en verre et son carré blanc, le cercle orange, le filet), les cinq chariots de ballons (orange, et
// le dernier tricolore), l'horloge des 60 secondes, et le public des deux côtés. Les ballons volent depuis la main du tireur.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { shine } from './stage.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { makeCrowd } from './crowd.js';
import { B, RACKS, spot } from '../hoops/sim.js';

export const HX = 0, HZ = 1.2;   // le centre du cercle (au sol)
export function makeGym(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast = false) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.6, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le parquet : des lattes de bois clair et les lignes ; le panier en z = 1,2, le terrain vers -z
  const W = 15, L = 17, T = 2048, k = T / W, tex = new DynamicTexture('gymFloor', { width: T, height: Math.round(L * k) }, scene, true), c = tex.getContext(), TH = Math.round(L * k);
  const X = x => (x + W / 2) * k, Z = z => (HZ + 4.6 - z) * k;   // z = 5,8 en haut de l'image (derrière le panier)
  c.fillStyle = '#d9a86a'; c.fillRect(0, 0, T, TH);
  for (let y = 0; y < TH; y += 0.075 * k) { c.fillStyle = `rgba(${150 + Math.random() * 60},${90 + Math.random() * 40},${40 + Math.random() * 30},.25)`; c.fillRect(0, y, T, 0.075 * k); c.fillStyle = 'rgba(80,45,15,.25)'; c.fillRect(0, y, T, 1); }
  for (let n = 0; n < 900; n++) { c.fillStyle = 'rgba(80,45,15,.18)'; c.fillRect(Math.random() * T, Math.floor(Math.random() * TH / (0.075 * k)) * 0.075 * k, 1.5, 0.075 * k); }
  c.fillStyle = 'rgba(30,60,140,.85)'; c.fillRect(X(-2.45), Z(HZ + 1.575), 4.9 * k, 5.8 * k);   // la raquette, peinte en bleu
  c.strokeStyle = '#fff'; c.lineWidth = 0.05 * k;
  c.strokeRect(X(-2.45), Z(HZ + 1.575), 4.9 * k, 5.8 * k);
  c.beginPath(); c.arc(X(0), Z(HZ + 1.575 - 5.8), 1.8 * k, 0, Math.PI); c.stroke();   // le cercle des lancers francs (vers le terrain)
  // la ligne à 3 points : deux droites dans les coins, l'arc de 7,24 m
  const a1 = Math.atan2(Math.sqrt(7.24 ** 2 - 6.6 ** 2), 6.6);
  c.beginPath(); c.moveTo(X(6.6), Z(HZ + 1.575)); c.lineTo(X(6.6), Z(HZ - Math.sqrt(7.24 ** 2 - 6.6 ** 2))); c.arc(X(0), Z(HZ), 7.24 * k, a1, Math.PI - a1, false); c.lineTo(X(-6.6), Z(HZ + 1.575)); c.stroke();
  c.beginPath(); c.arc(X(0), Z(HZ - 12.4), 1.8 * k, 0, Math.PI * 2); c.stroke();   // le rond central, au bout du parquet
  c.fillStyle = 'rgba(255,255,255,.9)'; c.font = `bold ${0.9 * k}px Arial`; c.textAlign = 'center'; c.fillText('PODIUM', X(0), Z(HZ - 9.6));
  tex.update(true); tex.anisotropicFilteringLevel = 16;
  const fm = pbr('gymFloorM', [1, 1, 1], 0.32); fm.albedoTexture = tex; fm.clearCoat.isEnabled = true; fm.clearCoat.intensity = 0.35;
  const floor = add(MeshBuilder.CreateGround('gymFloor', { width: W, height: L }, scene)); floor.position.set(0, 0, HZ + 4.6 - L / 2); floor.material = fm;
  // le parquet vitrifié reflète un peu les joueurs, les ballons et le panier (flou, comme un vrai vernis)
  fm.reflectionTexture = shine(scene, qual, floor, 0.22, 26);
  const out = add(MeshBuilder.CreateGround('gymOut', { width: 60, height: 60 }, scene)); out.position.y = -0.01; out.material = pbr('gymOutM', [0.1, 0.1, 0.13], 0.8);
  // le panier : le pied, le bras, la planche, le cercle, le filet
  const pad = pbr('gymPad', [0.1, 0.2, 0.55], 0.7), metal = pbr('gymMetal', [0.2, 0.2, 0.22], 0.4, 0.8), orange = pbr('gymRim', [0.95, 0.35, 0.05], 0.35, 0.6);
  const base = add(MeshBuilder.CreateBox('gymBase', { width: 1.2, height: 1.0, depth: 2.0 }, scene), true); base.position.set(0, 0.5, HZ + 3.4); base.material = pad;
  const post = add(MeshBuilder.CreateBox('gymPost', { width: 0.3, height: 3.2, depth: 0.3 }, scene), true); post.position.set(0, 2.6, HZ + 3.2); post.material = pad;
  const arm = add(MeshBuilder.CreateBox('gymArm', { width: 0.2, height: 0.25, depth: 1.9 }, scene), true); arm.position.set(0, 3.7, HZ + 2.2); arm.material = metal;
  const glassM = pbr('gymGlass', [0.9, 0.95, 1], 0.05); glassM.alpha = 0.18;
  const board = add(MeshBuilder.CreateBox('gymBoard', { width: 1.8, height: 1.05, depth: 0.03 }, scene)); board.position.set(0, B.HOOP + 0.45, HZ + 0.38); board.material = glassM;
  const frame = []; for (const [w, h, x, y] of [[1.8, 0.05, 0, 0.5], [1.8, 0.05, 0, -0.5], [0.05, 1.05, 0.9, 0], [0.05, 1.05, -0.9, 0], [0.59, 0.04, 0, -0.08], [0.59, 0.04, 0, 0.36], [0.04, 0.45, 0.295, 0.14], [0.04, 0.45, -0.295, 0.14]]) {
    const b = MeshBuilder.CreateBox('bf', { width: w, height: h, depth: 0.035 }, scene); b.position.set(x, B.HOOP + 0.45 + y, HZ + 0.365); frame.push(b); }
  add(Mesh.MergeMeshes(frame, true)).material = pbr('gymBoardLine', [0.95, 0.95, 0.95], 0.4);
  const rim = add(MeshBuilder.CreateTorus('gymRimT', { diameter: B.RIM * 2, thickness: 0.018, tessellation: 40 }, scene), true); rim.position.set(HX, B.HOOP, HZ); rim.material = orange;
  const nt = new DynamicTexture('gymNet', { width: 128, height: 128 }, scene, true), nc = nt.getContext(); nc.clearRect(0, 0, 128, 128); nc.strokeStyle = '#fff'; nc.lineWidth = 3;
  for (let x = -128; x < 256; x += 21) { nc.beginPath(); nc.moveTo(x, 0); nc.lineTo(x + 128, 128); nc.moveTo(x + 128, 0); nc.lineTo(x, 128); nc.stroke(); } nt.hasAlpha = true; nt.update(true);
  const nm = pbr('gymNetM', [1, 1, 1], 0.8); nm.albedoTexture = nt; nm.useAlphaFromAlbedoTexture = true; nm.transparencyMode = 1; nm.alphaCutOff = 0.4; nm.backFaceCulling = false;
  const net = add(MeshBuilder.CreateCylinder('gymNetC', { diameterTop: B.RIM * 2, diameterBottom: B.RIM * 1.25, height: 0.42, tessellation: 24, cap: 0 }, scene)); net.position.set(HX, B.HOOP - 0.21, HZ); net.material = nm;
  // les ballons : orange avec leurs coutures ; le ballon tricolore (rouge, blanc, bleu)
  const ballTex = (n, cols) => { const t = new DynamicTexture(n, { width: 256, height: 128 }, scene, true), x = t.getContext();
    cols.forEach((col, k) => { x.fillStyle = col; x.fillRect(k * 256 / cols.length, 0, 256 / cols.length + 1, 128); });
    for (let n2 = 0; n2 < 2500; n2++) { x.fillStyle = 'rgba(0,0,0,.07)'; x.fillRect(Math.random() * 256, Math.random() * 128, 1.5, 1.5); }
    x.strokeStyle = '#1a1210'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 64); x.lineTo(256, 64); for (const u of [0, 64, 128, 192]) { x.moveTo(u, 0); x.lineTo(u, 128); } x.stroke();
    t.update(true); const m = pbr(n + 'M', [1, 1, 1], 0.6); m.albedoTexture = t; return m; };
  const ballM = ballTex('gymBall', ['#d8661c']), moneyM = ballTex('gymMoney', ['#c8202a', '#f2f2f2', '#1d3f9a', '#f2f2f2']);
  const proto = MeshBuilder.CreateSphere('gymBallP', { diameter: B.BR * 2, segments: 14 }, scene); proto.setEnabled(false);
  const mk = money => { const m = proto.clone('gb'); m.material = money ? moneyM : ballM; m.setEnabled(true); m.receiveShadows = true; shadows.addShadowCaster(m); all.push(m); return m; };
  // les chariots : un bâti de métal, cinq ballons en ligne, posés devant chaque place de tir (un peu en retrait, à l'extérieur)
  const rackM = pbr('gymRack', [0.75, 0.76, 0.8], 0.3, 1), racks = RACKS.map((r, n) => { const [sx, sz] = spot(n), a = r[0], ox = Math.sin(a) * 0.9 - Math.cos(a) * 0.9, oz = -Math.cos(a) * 0.9 - Math.sin(a) * 0.9;
    const cx = sx + ox, cz = sz + oz, fr = add(MeshBuilder.CreateBox('rack', { width: 1.4, height: 0.06, depth: 0.32 }, scene), true); fr.position.set(cx, 0.75, cz); fr.rotation.y = a; fr.material = rackM;
    const legs = []; for (const s of [-0.6, 0.6]) { const l = MeshBuilder.CreateBox('rl', { width: 0.04, height: 0.75, depth: 0.3 }, scene); l.position.set(cx + Math.cos(a) * s, 0.375, cz - Math.sin(a) * s); l.rotation.y = a; legs.push(l); }
    add(Mesh.MergeMeshes(legs, true)).material = rackM;
    return [0, 1, 2, 3, 4].map(b => { const m = mk(b === 4), s = (b - 2) * 0.26; m.position.set(cx + Math.cos(a) * s, 0.9, cz - Math.sin(a) * s); m.home = m.position.clone(); return m; }); });
  const fly = Array.from({ length: 4 }, () => mk(false));
  // l'horloge des 60 secondes, au-dessus du panier, et le score de la manche
  const ct = new DynamicTexture('gymClock', { width: 512, height: 192 }, scene, true), cm = pbr('gymClockM', [0, 0, 0], 0.5); cm.emissiveTexture = ct; cm.emissiveColor = new Color3(1, 1, 1);
  const clock = add(MeshBuilder.CreatePlane('gymClockP', { width: 2.4, height: 0.9 }, scene)); clock.position.set(0, 5.9, HZ + 2.2); clock.rotation.y = Math.PI; clock.material = cm;
  let shown = ''; const setClock = (sec, pts) => { const s = sec + ':' + pts; if (s === shown) return; shown = s; const x = ct.getContext(); x.fillStyle = '#05070a'; x.fillRect(0, 0, 512, 192);
    x.fillStyle = sec <= 10 ? '#ff4a3c' : '#ffd24a'; x.font = 'bold 120px monospace'; x.textAlign = 'center'; x.fillText(sec.toFixed(1).padStart(4, ' '), 180, 140); x.fillStyle = '#9fe0ff'; x.font = 'bold 110px monospace'; x.fillText(String(pts), 420, 140); ct.update(); };
  // le public : deux tribunes le long des lignes de côté
  const standM = pbr('gymStand', [0.12, 0.12, 0.2], 0.8), steps = [], seats = [];
  for (const sx of [-1, 1]) for (let r = 0; r < 9; r++) { const h = 0.42 * (r + 1), x = sx * (W / 2 + 1.4 + r * 0.85);
    const s0 = MeshBuilder.CreateBox('gstep', { width: 0.85, height: h, depth: 16 }, scene); s0.position.set(x + sx * 0.42, h / 2, -4); steps.push(s0);
    for (let q = 0; q < 16 / 0.55 - 1; q++) seats.push([x + sx * 0.42, h, -12 + 0.4 + q * 0.55, sx > 0 ? -Math.PI / 2 : Math.PI / 2]); }
  add(Mesh.MergeMeshes(steps, true)).material = standM;
  const crowd = makeCrowd(st, seats, qual.crowd, [0.85, 0.35, 0.08], 0.9);
  return {
    show(on) { for (const m of all) m.setEnabled(on); crowd.show(on); },
    cheer: crowd.cheer, setClock, racks, fly, moneyM, ballM, net,
    update(dt) { crowd.update(dt); },
  };
}
