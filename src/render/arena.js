// La salle de boxe : un ring surélevé (le tapis en y = 0, la salle 1,2 m plus bas), ses quatre coins (rouge, bleu, deux neutres),
// quatre cordes par côté, le public en gradins tout autour dans le noir, et au-dessus la rampe de projecteurs et l'écran géant.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { normalTex } from './court.js';
import { makeCrowd } from './crowd.js';

export const FLOOR = -1.2, ROPE = 3.05;
export function makeArena(st, qual) {
  const { scene, shadows } = st, all = [], add = (m, cast) => { m.receiveShadows = true; all.push(m); if (cast) shadows.addShadowCaster(m); return m; };
  const pbr = (n, c, r = 0.7, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // le tapis : une toile claire, le logo au centre, un peu de saleté et de traces de pas
  const T = 1024, tex = new DynamicTexture('canvasTex', T, scene, true), c = tex.getContext();
  c.fillStyle = '#d9dde2'; c.fillRect(0, 0, T, T);
  for (let i = 0; i < 2600; i++) { const x = Math.random() * T, y = Math.random() * T, r = 2 + Math.random() * 10; c.fillStyle = `rgba(80,70,60,${Math.random() * 0.025})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.save(); c.translate(T / 2, T / 2); c.fillStyle = 'rgba(18,40,90,.85)'; c.beginPath(); c.arc(0, 0, 150, 0, 7); c.fill();
  c.strokeStyle = '#ffd24a'; c.lineWidth = 10; c.stroke(); c.fillStyle = '#fff'; c.font = 'bold 64px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PODIUM', 0, 0); c.restore();
  c.fillStyle = 'rgba(160,20,20,.85)'; c.fillRect(0, 0, 70, 70); c.fillStyle = 'rgba(20,50,160,.85)'; c.fillRect(T - 70, T - 70, 70, 70);
  tex.update(true);
  const cm = pbr('canvasM', [1, 1, 1], 0.85); cm.albedoTexture = tex; const gn = normalTex(scene, 'toile', 256, [24, 96], 0.8, 5); cm.bumpTexture = gn; gn.uScale = gn.vScale = 6; gn.level = 0.25;
  const mat = add(MeshBuilder.CreateGround('ringMat', { width: 7.3, height: 7.3 }, scene)); mat.material = cm; mat.position.y = 0; mat.rotation.y = Math.PI;   // le logo se lit depuis le coin du joueur
  // la plateforme et sa jupe
  const sk = new DynamicTexture('skirt', { width: 2048, height: 256 }, scene, true), sc = sk.getContext();
  sc.fillStyle = '#0b1530'; sc.fillRect(0, 0, 2048, 256); sc.fillStyle = '#ffd24a'; sc.font = 'bold 120px Arial'; sc.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) sc.fillText('PODIUM  BOXE', 40 + i * 700, 130); sk.update(true);
  const skm = pbr('skirtM', [1, 1, 1], 0.6); skm.albedoTexture = sk; skm.emissiveTexture = sk; skm.emissiveColor = new Color3(0.15, 0.15, 0.15);
  const box = add(MeshBuilder.CreateBox('ringBase', { width: 7.3, height: -FLOOR - 0.02, depth: 7.3 }, scene)); box.position.y = FLOOR / 2 - 0.01; box.material = skm;
  // les coins : poteaux métal, coussins aux couleurs du coin, et les cordes entre eux
  const post = pbr('postM', [0.75, 0.76, 0.78], 0.3, 0.9), padCol = [[0.75, 0.06, 0.06], [0.9, 0.9, 0.92], [0.1, 0.2, 0.75], [0.9, 0.9, 0.92]];
  const corners = [[ROPE, ROPE], [-ROPE, ROPE], [-ROPE, -ROPE], [ROPE, -ROPE]];
  const posts = [], ropes = [];
  corners.forEach(([x, z], k) => {
    const p = add(MeshBuilder.CreateCylinder('post', { diameter: 0.09, height: 1.55, tessellation: 14 }, scene), true); p.position.set(x * 1.02, 0.77, z * 1.02); p.material = post;
    const pad = add(MeshBuilder.CreateBox('pad', { width: 0.22, height: 1.25, depth: 0.22 }, scene), true); pad.position.set(x * 0.99, 0.82, z * 0.99); pad.rotation.y = Math.PI / 4; pad.material = pbr('padM' + k, padCol[k], 0.45); posts.push([x, z, p, pad]);
  });
  const ropeM = pbr('ropeM', [0.92, 0.92, 0.92], 0.35); ropeM.clearCoat.isEnabled = true;
  for (const h of [0.45, 0.78, 1.1, 1.38]) for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4], path = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16, sag = Math.sin(t * Math.PI) * 0.04; path.push(new Vector3(ax + (bx - ax) * t, h - sag, az + (bz - az) * t)); }
    const r = add(MeshBuilder.CreateTube('rope', { path, radius: 0.022, tessellation: 8 }, scene), true); r.material = ropeM; ropes.push([(ax + bx) / 2, (az + bz) / 2, r]);
  }
  // la salle : sol sombre, gradins tout autour qui montent dans le noir, murs lointains
  const floor = add(MeshBuilder.CreateGround('hall', { width: 70, height: 70 }, scene)); floor.position.y = FLOOR; floor.material = pbr('hallM', [0.05, 0.05, 0.06], 0.6);
  const standM = pbr('standA', [0.12, 0.12, 0.14], 0.9), steps = [], seats = [];
  const ROWS = 14, RD = 0.85, RH = 0.38, IN = 6.5;
  for (let r = 0; r < ROWS; r++) { const off = IN + r * RD, h = RH * (r + 1);
    for (let s = 0; s < 4; s++) { const len = 2 * (off + RD), side = s % 2, sg = s < 2 ? 1 : -1;
      const b = MeshBuilder.CreateBox('stepA', side ? { width: RD, height: h, depth: len } : { width: len, height: h, depth: RD }, scene);
      if (side) b.position.set(sg * (off + RD / 2), FLOOR + h / 2, 0); else b.position.set(0, FLOOR + h / 2, sg * (off + RD / 2)); steps.push(b);
      const n = Math.floor((len - 1.2) / 0.55);
      for (let k = 0; k < n; k++) { const a = -len / 2 + 0.6 + 0.275 + k * 0.55; if (Math.abs(a) > off - 0.2 && Math.abs(a) < off + RD) continue;
        seats.push(side ? [sg * (off + 0.42), FLOOR + h, a, sg > 0 ? -Math.PI / 2 : Math.PI / 2] : [a, FLOOR + h, sg * (off + 0.42), sg > 0 ? Math.PI : 0]); } } }
  const stand = Mesh.MergeMeshes(steps, true, true); stand.material = standM; add(stand);
  const crowd = makeCrowd(st, seats, qual.crowd, [0.3, 0.05, 0.06], 1.25);
  // au-dessus : la rampe des projecteurs (on voit les lampes) et l'écran géant à quatre faces
  const truss = pbr('truss', [0.15, 0.15, 0.17], 0.4, 0.8), lampM = new StandardMaterial('lampM', scene); lampM.emissiveColor = new Color3(1, 0.95, 0.85); lampM.disableLighting = true;
  for (let s = -1; s <= 1; s += 2) { for (const rot of [0, 1]) { const b = add(MeshBuilder.CreateBox('truss', { width: 9, height: 0.35, depth: 0.35 }, scene)); b.position.set(rot ? s * 4.5 : 0, 7.2, rot ? 0 : s * 4.5); if (rot) b.rotation.y = Math.PI / 2; b.material = truss; }
    for (let k = -3; k <= 3; k++) for (const rot of [0, 1]) { const l = add(MeshBuilder.CreateCylinder('lamp', { diameter: 0.28, height: 0.12, tessellation: 12 }, scene)); l.position.set(rot ? s * 4.5 : k * 1.2, 6.95, rot ? k * 1.2 : s * 4.5); l.material = lampM; } }
  const scr = new DynamicTexture('jumbo', { width: 1024, height: 512 }, scene, true);
  const sm = new StandardMaterial('jumboM', scene); sm.emissiveTexture = scr; sm.disableLighting = true; sm.diffuseColor = new Color3(0, 0, 0);
  const jumbo = add(MeshBuilder.CreateBox('jumbo', { width: 3.2, height: 1.6, depth: 3.2 }, scene)); jumbo.position.y = 9.2; jumbo.material = sm;
  const frame = add(MeshBuilder.CreateBox('jumboF', { width: 3.4, height: 0.15, depth: 3.4 }, scene)); frame.position.y = 8.32; frame.material = truss;
  const screen = (a, b, rnd) => { const g = scr.getContext(); g.fillStyle = '#05070d'; g.fillRect(0, 0, 1024, 512); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd24a'; g.font = 'bold 90px Arial'; g.fillText(rnd, 512, 120); g.fillStyle = '#fff'; g.font = 'bold 70px Arial'; g.fillText(a, 512, 280); g.fillStyle = '#9fb6ff'; g.font = '56px Arial'; g.fillText(b, 512, 400); scr.update(true); };
  screen('PODIUM', '', 'BOXE');
  const show = on => { for (const m of all) m.setEnabled(on); crowd.show(on); };
  show(false);
  // les cordes et le poteau entre la caméra et les boxeurs ne sont pas dessinés (leur ombre reste)
  const clear = p => { const hide = (m, h) => { m.visibility = h ? 0 : 1; };
    for (const [x, z, m] of ropes) hide(m, p.x * Math.sign(x) * (Math.abs(x) > 1) + p.z * Math.sign(z) * (Math.abs(z) > 1) > ROPE - 0.15);
    for (const [x, z, ...ms] of posts) for (const m of ms) hide(m, Math.hypot(p.x - x, p.z - z) < 2.6); };
  return { clear, meshes: all, show, screen, cheer: crowd.cheer, update: crowd.update };
}
