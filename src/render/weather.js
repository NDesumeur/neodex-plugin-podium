// Le temps des sports dehors : plein jour, nuit sous les projecteurs, ou pluie.
// apply() passe après l'éclairage du sport (main.js setLook) et ne change que ce qui diffère du plein jour ;
// update() fait tomber la pluie autour de la caméra.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { Vector2, Vector3, Color3, Color4 } from '@babylonjs/core/Maths/math.js';
import { Scene } from '@babylonjs/core/scene.js';

// les sols dehors : mouillés, ils brillent un peu (moins rugueux)
const WET = ['court', 'outside', 'trackM', 'infieldM', 'petGravelM', 'petOutM', 'fieldM', 'fieldOutM', 'moundM', 'grass', 'pitchOutM', 'rangeG', 'golfG', 'greenM'];
const BOX = 22, TALL = 14, N = 1400;

export function makeWeather(st) {
  const { scene, sun, shadows, pipe, sky, cam } = st, hemi = scene.getLightByName('hemi');
  const flat = m => { m.metadata = { flat: 1 }; m.isPickable = false; return m; };
  // les projecteurs : six mâts autour du terrain, une rampe de lampes qui éblouit (le flou lumineux fait le halo)
  const gt = new DynamicTexture('lampT', { width: 128, height: 128 }, scene, true), gc = gt.getContext(), rg = gc.createRadialGradient(64, 64, 4, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.25, 'rgba(235,242,255,.85)'); rg.addColorStop(1, 'rgba(200,215,255,0)'); gc.fillStyle = rg; gc.fillRect(0, 0, 128, 128); gt.update(); gt.hasAlpha = true;
  const glowM = new StandardMaterial('lampGlow', scene); Object.assign(glowM, { emissiveColor: new Color3(1.6, 1.6, 1.7), disableLighting: true, opacityTexture: gt, backFaceCulling: false, fogEnabled: false }); glowM.alphaMode = 1;
  const poleM = new StandardMaterial('lampPole', scene); poleM.diffuseColor = new Color3(0.12, 0.13, 0.15); poleM.specularColor = new Color3(0, 0, 0);
  const lamps = [];
  for (let k = 0; k < 6; k++) {
    const pole = flat(MeshBuilder.CreateCylinder('lampPole' + k, { diameter: 0.7, height: 24, tessellation: 8 }, scene)); pole.material = poleM;
    const head = flat(MeshBuilder.CreatePlane('lampHead' + k, { width: 9, height: 6 }, scene)); head.material = glowM; head.billboardMode = Mesh.BILLBOARDMODE_ALL;
    lamps.push([pole, head]); pole.setEnabled(false); head.setEnabled(false);
  }
  // la pluie : des traits fins dans une boîte qui suit la caméra, deux étages qui descendent l'un après l'autre
  const pts = [], cols = [];
  for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * BOX, y = Math.random() * TALL, z = (Math.random() - 0.5) * BOX, l = 0.35 + Math.random() * 0.3;
    pts.push([new Vector3(x, y, z), new Vector3(x + 0.04, y - l, z + 0.02)]); const a = 0.18 + Math.random() * 0.22; cols.push([new Color4(0.8, 0.84, 0.92, 0), new Color4(0.8, 0.84, 0.92, a)]); }
  const drops = [0, 1].map(k => { const m = flat(MeshBuilder.CreateLineSystem('rain' + k, { lines: pts, colors: cols, useVertexAlpha: true }, scene)); m.alwaysSelectAsActiveMesh = true; m.setEnabled(false); return m; });
  let mood = 'jour', fall = 0; const base = { dark: shadows.darkness, bloomT: pipe.bloomThreshold, bloomW: pipe.bloomWeight }, rough = new Map();

  function apply(m, out) {
    mood = out ? m : 'jour';
    const night = mood === 'nuit', rain = mood === 'pluie', ip = scene.imageProcessingConfiguration;
    sky.material.setVector2('mood', new Vector2(night ? 1 : 0, rain ? 1 : 0));
    shadows.darkness = rain ? 0.6 : base.dark; pipe.bloomThreshold = night ? 0.75 : base.bloomT; pipe.bloomWeight = night ? 0.3 : base.bloomW;
    // les sols mouillés (et rendus secs sinon)
    for (const n of WET) { const M = scene.getMaterialByName(n); if (!M || M.roughness == null) continue; if (!rough.has(n)) rough.set(n, M.roughness); M.roughness = rain ? rough.get(n) * 0.55 : rough.get(n); }
    const c = cam.getTarget ? cam.getTarget() : Vector3.Zero();
    lamps.forEach(([p, h], k) => { const a = k / 6 * Math.PI * 2 + 0.5, x = c.x + Math.sin(a) * 46, z = c.z + Math.cos(a) * 46;
      p.position.set(x, 12, z); h.position.set(x, 25, z); p.setEnabled(night); h.setEnabled(night); });
    drops.forEach(d => d.setEnabled(rain));
    if (!out || mood === 'jour') return;
    if (night) {   // les projecteurs : une lumière blanche, un peu froide, qui tombe de haut ; le ciel noir
      sun.direction = new Vector3(0.22, -1, 0.3).normalize(); sun.position = sun.direction.scale(-60); sun.intensity = 2.6; sun.diffuse = new Color3(0.93, 0.96, 1);
      hemi.intensity = 0.2; scene.environmentIntensity = 0.22; ip.exposure = 1.9; scene.clearColor = new Color4(0.01, 0.012, 0.025, 1);
      scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.004; scene.fogColor = new Color3(0.015, 0.018, 0.03); pipe.imageProcessing.vignetteWeight = 2.2;
    } else {   // la pluie : un jour gris, des ombres molles, l'air chargé
      sun.intensity = 1.5; sun.diffuse = new Color3(0.86, 0.9, 0.96); hemi.intensity = 0.4; scene.environmentIntensity = 0.75; ip.exposure = 2;
      scene.clearColor = new Color4(0.45, 0.47, 0.5, 1); scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.009; scene.fogColor = new Color3(0.47, 0.49, 0.52);
    }
  }
  function update(dt) {
    if (mood !== 'pluie') return;
    fall = (fall + dt * 16) % TALL; const p = cam.position;
    drops.forEach((d, k) => d.position.set(p.x, p.y - TALL * 0.55 + TALL * k - fall, p.z));
  }
  return { apply, update, get mood() { return mood; } };
}
// le temps d'un match : le réglage, ou au hasard (souvent le plein jour)
export const pickMood = pref => pref && pref !== 'hasard' ? pref : (r => r < 0.6 ? 'jour' : r < 0.82 ? 'nuit' : 'pluie')(Math.random());
