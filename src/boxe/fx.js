// Ce qui rend un coup lisible : la traînée de lumière derrière le gant, et au contact l'éclat et les gouttes de sueur qui partent
// dans le sens du coup.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import '@babylonjs/core/Meshes/instancedMesh.js';

const LEN = 12, DROPS = 36;
export function makeFx(scene, cam, cols = [[1, 0.5, 0.4], [0.45, 0.65, 1]]) {
  const glow = (n, c) => { const m = new StandardMaterial(n, scene); m.emissiveColor = new Color3(...c); m.disableLighting = true; m.backFaceCulling = false; m.alphaMode = 1; m.fogEnabled = false; return m; };
  const own = m => { m.metadata = { flat: 1 }; m.isPickable = false; return m; };
  // une traînée par boxeur, de la couleur de ses gants
  const trails = cols.map((c, k) => { const m = own(new Mesh('trail' + k, scene)), ind = [], col = new Float32Array(LEN * 8).fill(1);
    for (let i = 0; i < LEN - 1; i++) ind.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const vd = new VertexData(); vd.positions = new Float32Array(LEN * 6); vd.normals = new Float32Array(LEN * 6).fill(0.577); vd.indices = ind; vd.colors = col; vd.applyToMesh(m, true);
    m.hasVertexAlpha = true; m.renderingGroupId = 1; m.alwaysSelectAsActiveMesh = true; m.material = glow('trailM' + k, c); m.setEnabled(false); return { m, pts: [], a: 0, pos: vd.positions, col, c: new Color3(...c) }; }), HOT = new Color3(1, 0.42, 0.06);
  // l'éclat : un disque flou et des rayons, face à la caméra
  const tx = new DynamicTexture('impact', 256, scene, true), g = tx.getContext(), gr = g.createRadialGradient(128, 128, 0, 128, 128, 122);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,236,190,.8)'); gr.addColorStop(0.4, 'rgba(255,190,100,.22)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.clearRect(0, 0, 256, 256); g.fillStyle = gr;
  g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); for (let i = 0; i < 11; i++) { const a = i * 0.571 + (i % 3) * 0.12, l = 78 + (i * 37) % 42; g.beginPath(); g.moveTo(128 + Math.cos(a + 0.09) * 18, 128 + Math.sin(a + 0.09) * 18); g.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); g.lineTo(128 + Math.cos(a - 0.09) * 18, 128 + Math.sin(a - 0.09) * 18); g.fill(); }
  tx.hasAlpha = true; tx.update(true);
  const im = glow('impactM', [0, 0, 0]); im.emissiveTexture = tx; im.opacityTexture = tx; im.disableDepthWrite = true;
  const flash = own(MeshBuilder.CreatePlane('impact', { size: 1 }, scene)); flash.billboardMode = Mesh.BILLBOARDMODE_ALL; flash.material = im; flash.renderingGroupId = 1; flash.setEnabled(false); let fT = 9, fS = 1;
  const dm = glow('sweatM', [0.85, 0.9, 0.95]); dm.alpha = 0.75; const d0 = own(MeshBuilder.CreateSphere('sweat', { diameter: 0.016, segments: 4 }, scene)); d0.material = dm;
  const drops = [d0]; for (let i = 1; i < DROPS; i++) drops.push(own(d0.createInstance('sweat' + i))); const D = drops.map(m => { m.setEnabled(false); return { m, v: new Vector3(), t: 0 }; }); let nd = 0;
  return {
    // p : le point touché, (ux, uz) : le sens du coup, q : la force (0 à 1), blocked : dans les gants
    hit(p, ux, uz, q, blocked) {
      flash.position.copyFrom(p); fT = 0; fS = blocked ? 0.28 : 0.65 + q * 0.5; flash.rotation.z = Math.random() * 6.28;
      for (let i = blocked ? 6 : Math.round(12 + q * 22); i--;) { const d = D[nd = (nd + 1) % DROPS], s = (0.6 + Math.random() * 2.6) * (0.7 + q * 0.6); d.t = 0.35 + Math.random() * 0.3; d.m.position.copyFrom(p);
        d.v.set(ux * s + (Math.random() - 0.5) * 2.2, 0.5 + Math.random() * 2, uz * s + (Math.random() - 0.5) * 2.2); d.m.setEnabled(true); }
    },
    // k : le boxeur, p : son gant, on : le coup est en train de partir, hot : un coup de feu (large et orange)
    trail(k, p, on, dt, hot) {
      const T = trails[k]; if (on) { T.hot = hot; T.m.material.emissiveColor = hot ? HOT : T.c; } if (on && !T.on) { T.pts.length = 0; T.a = 1; } T.on = on; if (!on) T.a = Math.max(0, T.a - dt * 5);
      if (on) { T.pts.unshift(p.clone()); if (T.pts.length > LEN) T.pts.pop(); } else if (T.a > 0 && T.pts.length > 2) T.pts.pop();
      const n = T.pts.length, vis = T.a > 0.01 && n > 2; T.m.setEnabled(vis); if (!vis) return;
      for (let i = 0; i < LEN; i++) { const j = Math.min(i, n - 1), c = T.pts[j], a = T.pts[Math.max(0, j - 1)], b = T.pts[Math.min(n - 1, j + 1)];
        const w = Vector3.Cross(a.subtract(b), cam.position.subtract(c)); const l = w.length(); w.scaleInPlace(l > 1e-6 ? (T.hot ? 0.14 : 0.075) * (1 - j / n) / l : 0);
        T.pos.set([c.x + w.x, c.y + w.y, c.z + w.z, c.x - w.x, c.y - w.y, c.z - w.z], i * 6); T.col[i * 8 + 3] = T.col[i * 8 + 7] = T.a * 0.9 * (1 - j / (n - 1)); }
      T.m.updateVerticesData('position', T.pos); T.m.updateVerticesData('color', T.col);
    },
    update(dt) {
      fT += dt; const k = fT / 0.18; flash.setEnabled(k < 1); if (k < 1) { flash.scaling.setAll(fS * (0.55 + 0.6 * Math.sqrt(k))); im.alpha = (1 - k) ** 1.3; }
      for (const d of D) if (d.t > 0) { d.t -= dt; d.v.y -= 9.8 * dt; d.m.position.addInPlace(d.v.scale(dt)); if (d.t <= 0 || d.m.position.y < 0) { d.t = 0; d.m.setEnabled(false); } }
    },
    off() { for (const T of trails) { T.m.setEnabled(false); T.a = 0; } for (const d of D) { d.t = 0; d.m.setEnabled(false); } flash.setEnabled(false); fT = 9; },
  };
}
