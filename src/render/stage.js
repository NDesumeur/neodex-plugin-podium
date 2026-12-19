// La scène de base : moteur Babylon, ciel, lumière du soleil et du ciel (éclairage par l'environnement, comme une photo HDR),
// ombres douces en cascades, et le rendu final (anticrénelage, éclat léger, ton cinéma, occlusion ambiante, grain).
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Vector2, Vector3, Color3, Color4, Plane } from '@babylonjs/core/Maths/math.js';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture.js';
import { HDRFiltering } from '@babylonjs/core/Materials/Textures/Filtering/hdrFiltering.js';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent.js';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent.js';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { Constants } from '@babylonjs/core/Engines/constants.js';
import { Effect } from '@babylonjs/core/Materials/effect.js';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture.js';

// un sol qui reflète (parquet, eau) : un miroir à plat, qui ne rend que les petits objets proches (athlètes, ballons, plots…)
export function shine(scene, qual, floor, level, blur) {
  const m = new MirrorTexture(floor.name + 'Mir', { ratio: qual.ssao ? 0.5 : 0.3 }, scene, false);
  m.mirrorPlane = new Plane(0, -1, 0, floor.position.y); m.adaptiveBlurKernel = blur; m.level = level;
  m.renderListPredicate = M => M !== floor && M.isEnabled() && M.isVisible && !M.infiniteDistance && !M.hasThinInstances && (!!M.skeleton || M.getBoundingInfo().boundingSphere.radiusWorld < 4);   // le corps des athlètes (avec squelette) a une boîte trop grande
  return m;
}
export const QUAL = {
  bas: { scale: 0.8, shadow: 1024, cascades: 2, ssao: false, samples: 1, fxaa: true, bloom: false, crowd: { n: 900, near: 120 } },
  moyen: { scale: 1, shadow: 2048, cascades: 3, ssao: true, samples: 4, fxaa: false, bloom: true, crowd: { n: 2200, near: 450 } },
  haut: { scale: 1, shadow: 4096, cascades: 4, ssao: true, samples: 8, fxaa: false, bloom: true, crowd: { n: 4200, near: 900 }, hiAO: true },
};

// le ciel : bleu profond au zénith, plus clair et un peu laiteux à l'horizon, le soleil et son halo, quelques nuages hauts
const SUN = new Vector3(-0.42, 0.62, -0.66).normalize();
const SKY_GLSL = `
vec3 skyCol(vec3 d, vec3 sun) {
  float h = max(d.y, 0.0);
  vec3 zen = vec3(0.16, 0.34, 0.78), hor = vec3(0.70, 0.80, 0.92);
  vec3 c = mix(hor, zen, pow(h, 0.55));
  float s = max(dot(d, sun), 0.0);
  c += vec3(1.0, 0.86, 0.66) * (pow(s, 8.0) * 0.35 + pow(s, 64.0) * 0.7);
  c += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, s) * 40.0;
  if (d.y < 0.0) c = mix(hor * 0.85, vec3(0.32, 0.33, 0.30), clamp(-d.y * 6.0, 0.0, 1.0));
  return c;
}`;
function skyCPU(d) {   // la même formule pour l'éclairage d'environnement (sans le disque du soleil, déjà donné par la lumière)
  const h = Math.max(d[1], 0), m = Math.pow(h, 0.55), zen = [0.16, 0.34, 0.78], hor = [0.70, 0.80, 0.92];
  let c = [0, 1, 2].map(k => hor[k] + (zen[k] - hor[k]) * m);
  const s = Math.max(d[0] * SUN.x + d[1] * SUN.y + d[2] * SUN.z, 0);
  const g = Math.pow(s, 8) * 0.35 + Math.pow(s, 64) * 0.7; c = c.map((v, k) => v + [1, 0.86, 0.66][k] * g);
  if (d[1] < 0) { const t = Math.min(1, -d[1] * 6); c = c.map((v, k) => hor[k] * 0.85 + ([0.32, 0.33, 0.30][k] - hor[k] * 0.85) * t); }
  return c;
}

export function makeStage(canvas, qual) {
  const engine = new Engine(canvas, false, { preserveDrawingBuffer: false, stencil: true, antialias: false, powerPreference: 'high-performance' }, false);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5) / qual.scale);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.7, 0.8, 0.92, 1);
  scene.skipPointerMovePicking = true;
  const cam = new TargetCamera('cam', new Vector3(0, 6, 22), scene);
  cam.fov = 0.82; cam.minZ = 0.1; cam.maxZ = 600; cam.setTarget(new Vector3(0, 0.5, -3));

  // le ciel dessiné
  Effect.ShadersStore.podSkyVertexShader = `precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vD;
    void main(){ vD = position; vec4 p = worldViewProjection * vec4(position, 1.0); gl_Position = p.xyww; }`;
  Effect.ShadersStore.podSkyFragmentShader = `precision highp float; varying vec3 vD; uniform vec3 sun; uniform float time; uniform vec2 mood; ${SKY_GLSL}
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
    void main(){ vec3 d = normalize(vD); vec3 c = skyCol(d, sun);
      if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.08) * 1.6 + vec2(time * 0.004, 0.0); float cl = smoothstep(0.55, 0.85, fbm(uv)) * smoothstep(0.0, 0.25, d.y);
        float lit = 0.85 + 0.25 * max(dot(d, sun), 0.0); c = mix(c, vec3(1.0, 0.98, 0.95) * lit, cl * 0.75); }
      // la pluie : un ciel gris bas, des nuages lourds qui défilent ; la nuit : bleu-noir, quelques étoiles, l'horizon éclairé par la ville
      float h = max(d.y, 0.0); vec2 uw = d.xz / (d.y + 0.1) * 1.3 + vec2(time * 0.012, 0.0);
      vec3 gr = mix(vec3(0.56, 0.58, 0.61), vec3(0.36, 0.38, 0.42), pow(h, 0.6)) * (0.78 + 0.32 * fbm(uw)); if (d.y < 0.0) gr = vec3(0.3, 0.31, 0.32);
      c = mix(c, gr, mood.y);
      vec3 nt = mix(vec3(0.07, 0.07, 0.1), vec3(0.006, 0.01, 0.028), pow(h, 0.45)); vec2 sg = floor(d.xz / (d.y + 0.05) * 140.0);
      nt += vec3(0.8, 0.85, 1.0) * step(0.997, hash(sg)) * smoothstep(0.08, 0.35, d.y) * (0.5 + 0.5 * hash(sg + 7.0)); if (d.y < 0.0) nt = vec3(0.015, 0.016, 0.02);
      c = mix(c, nt, mood.x);
      gl_FragColor = vec4(c, 1.0); }`;
  const skyMat = new ShaderMaterial('sky', scene, { vertex: 'podSky', fragment: 'podSky' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'sun', 'time', 'mood'] });
  skyMat.backFaceCulling = false; skyMat.disableDepthWrite = true; skyMat.setVector3('sun', SUN); skyMat.setVector2('mood', new Vector2(0, 0));
  const sky = MeshBuilder.CreateSphere('sky', { diameter: 1000, segments: 24, sideOrientation: 1 }, scene);
  sky.material = skyMat; sky.infiniteDistance = true; sky.isPickable = false; sky.applyFog = false; sky.renderingGroupId = 0;

  // l'environnement : le même ciel en cube, filtré pour les reflets flous (métal, peau, sol)
  const N = 64, faces = [];
  const dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
  for (let f = 0; f < 6; f++) { const a = new Float32Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, d = dirs[f](u, v), l = Math.hypot(...d), c = skyCPU(d.map(k => k / l)), o = (y * N + x) * 4; a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; a[o + 3] = 1; } faces.push(a); }
  const env = new RawCubeTexture(scene, faces, N, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_FLOAT, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  scene.environmentTexture = env; scene.environmentIntensity = 0.9;
  try { new HDRFiltering(engine, { hdrScale: 1, quality: Constants.TEXTURE_FILTERING_QUALITY_OFFLINE }).prefilter(env); } catch (e) { console.warn('filtrage du ciel', e); }

  // le soleil et ses ombres
  const sun = new DirectionalLight('sun', SUN.scale(-1), scene);
  sun.position = SUN.scale(80); sun.intensity = 3.1; sun.diffuse = new Color3(1, 0.95, 0.86);
  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene); hemi.intensity = 0.12; hemi.groundColor = new Color3(0.25, 0.27, 0.22);
  const shadows = new CascadedShadowGenerator(qual.shadow, sun);
  shadows.numCascades = qual.cascades; shadows.lambda = 0.88; shadows.shadowMaxZ = 70; shadows.stabilizeCascades = true;
  shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = CascadedShadowGenerator.QUALITY_HIGH; shadows.bias = 0.002; shadows.normalBias = 0.02;
  if (qual.ssao) { shadows.useContactHardeningShadow = true; shadows.contactHardeningLightSizeUVRatio = 0.06; }   // ombres douces : nettes au pied, floues plus loin (PCSS)
  shadows.darkness = 0.2; shadows.autoCalcDepthBounds = false; shadows.cascadeBlendPercentage = 0.12;

  // le rendu final
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.05; ip.contrast = 1.12;
  const pipe = new DefaultRenderingPipeline('pipe', true, scene, [cam]);
  pipe.samples = qual.samples; pipe.fxaaEnabled = qual.fxaa;
  pipe.bloomEnabled = qual.bloom; pipe.bloomThreshold = 0.92; pipe.bloomWeight = 0.18; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
  pipe.sharpenEnabled = true; pipe.sharpen.edgeAmount = 0.18;
  pipe.grainEnabled = true; pipe.grain.intensity = 3.5; pipe.grain.animated = true;
  pipe.imageProcessing.vignetteEnabled = true; pipe.imageProcessing.vignetteWeight = 1.6; pipe.imageProcessing.vignetteColor = new Color4(0.05, 0.05, 0.08, 0);
  pipe.chromaticAberrationEnabled = false;
  let ssao = null;
  if (qual.ssao) try {
    ssao = new SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: qual.hiAO ? 0.75 : 0.5, blurRatio: 1 }, [cam], true);
    ssao.radius = 1.2; ssao.totalStrength = 1.1; ssao.base = 0.12; ssao.samples = qual.hiAO ? 24 : 12; ssao.maxZ = 120; ssao.minZAspect = 0.5; ssao.expensiveBlur = !!qual.hiAO;
    scene.geometryBufferRenderer.getGBuffer().renderListPredicate = m => !m.metadata?.flat;
  } catch (e) { console.warn('occlusion ambiante', e); }

  let t = 0;
  scene.onBeforeRenderObservable.add(() => { t += engine.getDeltaTime() / 1000; skyMat.setFloat('time', t); });
  return { engine, scene, cam, sun, shadows, pipe, ssao, sky, SUN };
}
