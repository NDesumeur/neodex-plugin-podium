// Les petits effets : poussière, sciure, brins d'herbe, gerbes d'eau, confettis.
// Deux maillages (un petit cube, une petite sphère) dessinés en milliers d'exemplaires ; chaque grain vit, tombe, freine et rétrécit.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Matrix, Quaternion, Vector3, Color3 } from '@babylonjs/core/Maths/math.js';

const MAX = 500;
// le genre : forme, taille, couleurs, vitesse, gravité, frein (par seconde), durée de vie
const KIND = {
  dust: { sph: 1, s: 0.06, c: [[0.58, 0.5, 0.38], [0.5, 0.43, 0.32]], v: 1, up: 0.6, g: 0.4, drag: 3, life: 1.2, grow: 3.2 },
  straw: { s: 0.035, c: [[0.55, 0.43, 0.2], [0.45, 0.34, 0.15]], v: 1.6, up: 1, g: 6, drag: 1.2, life: 1.2, grow: 1 },
  grass: { s: 0.02, c: [[0.14, 0.3, 0.1], [0.2, 0.36, 0.12], [0.24, 0.18, 0.1]], v: 2.2, up: 2.2, g: 9.8, drag: 0.6, life: 1.3, grow: 1 },
  water: { sph: 1, s: 0.05, c: [[0.75, 0.86, 0.95], [0.6, 0.78, 0.9]], v: 1.6, up: 3.4, g: 9.8, drag: 0.4, life: 0.9, grow: 0.7, a: 0.75 },
  confetti: { s: 0.045, flat: 1, c: [[1, 0.82, 0.2], [0.25, 0.65, 1], [1, 0.3, 0.45], [0.35, 0.9, 0.5], [1, 1, 1]], v: 1.2, up: 0, g: 1.4, drag: 1.8, life: 5, grow: 1, spin: 9 },
};

export function makePuffs(scene) {
  const mk = (sph, a) => { const m = sph ? MeshBuilder.CreateSphere('puffS', { diameter: 1, segments: 4 }, scene) : MeshBuilder.CreateBox('puffB', { size: 1 }, scene);
    const M = new PBRMaterial(m.name + 'M', scene); M.albedoColor = new Color3(1, 1, 1); M.roughness = 0.8; M.metallic = 0; if (a) { M.alpha = a; } m.material = M;
    m.metadata = { flat: 1 }; m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    const mat = new Float32Array(MAX * 16), col = new Float32Array(MAX * 4).fill(1); m.thinInstanceSetBuffer('matrix', mat, 16, false); m.thinInstanceSetBuffer('color', col, 4, false); m.thinInstanceCount = 1; m.isVisible = false;   // jamais 0 : la matière serait préparée sans les copies et ne se referait pas (le grain 0, tout à zéro, est invisible)
    return { m, mat, col, P: [] }; };
  const pools = { box: mk(0), sph: mk(1, 0.45) }, q = new Quaternion(), S = new Vector3(), T = new Vector3(), M = new Matrix();
  // n grains de genre k au point at ; dir (facultatif) pousse le jet dans une direction
  function burst(k, at, n = 12, dir = null, f = 1) {
    const K = KIND[k], pool = K.sph ? pools.sph : pools.box;
    for (let i = 0; i < n && pool.P.length < MAX; i++) {
      const a = Math.random() * Math.PI * 2, r = (0.3 + Math.random() * 0.7) * K.v * f;
      const v = new Vector3(Math.cos(a) * r + (dir?.x || 0) * f, (K.up * (0.5 + Math.random() * 0.7) + (dir?.y || 0)) * f, Math.sin(a) * r + (dir?.z || 0) * f);
      pool.P.push({ K, p: at.clone().addInPlaceFromFloats((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1), v, t: 0, life: K.life * (0.7 + Math.random() * 0.6), c: K.c[(Math.random() * K.c.length) | 0], r: Math.random() * 6, w: (Math.random() - 0.5) * (K.spin || 4) });
    }
  }
  // les confettis : une pluie de papiers au-dessus d'un point (la victoire)
  function confetti(at, n = 220) { for (let i = 0; i < n; i++) burst('confetti', at.add(new Vector3((Math.random() - 0.5) * 7, 3 + Math.random() * 3, (Math.random() - 0.5) * 7)), 1); }
  function update(dt) {
    if (!dt) return;
    for (const pool of Object.values(pools)) {
      let j = 0;
      for (const g of pool.P) {
        g.t += dt; if (g.t >= g.life) continue;
        const K = g.K, d = Math.exp(-K.drag * dt); g.v.x *= d; g.v.z *= d; g.v.y = g.v.y * d - K.g * dt;
        if (K.flat) { g.v.x += Math.sin(g.t * 3 + g.r) * dt * 1.5; g.v.y = Math.max(g.v.y, -1.1); }   // le papier flotte en tombant
        g.p.addInPlace(g.v.scale(dt)); if (g.p.y < 0.005) { g.p.y = 0.005; g.v.set(g.v.x * 0.3, 0, g.v.z * 0.3); }
        g.r += g.w * dt; const u = g.t / g.life, s = K.s * (1 + (K.grow - 1) * u) * (u > 0.7 ? (1 - u) / 0.3 : 1);
        S.set(s, K.flat ? s * 0.08 : s, K.flat ? s * 0.7 : s); Quaternion.RotationYawPitchRollToRef(g.r, g.r * 0.7, 0, q); T.copyFrom(g.p);
        Matrix.ComposeToRef(S, q, T, M); M.copyToArray(pool.mat, j * 16); pool.col.set([...g.c, 1], j * 4);
        pool.P[j++] = g;
      }
      pool.P.length = j; pool.m.thinInstanceCount = Math.max(1, j); pool.m.isVisible = j > 0; if (j) { pool.m.thinInstanceBufferUpdated('matrix'); pool.m.thinInstanceBufferUpdated('color'); }
    }
  }
  return { burst, confetti, update };
}
