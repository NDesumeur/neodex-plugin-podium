// Les sportifs : les corps 3D de Quaternius (CC0) avec leur squelette, habillés par le jeu (maillot, short, chaussettes, chaussures
// peints sur le corps selon les os), animés par les animations de la bibliothèque (attente, course, sprint) mélangées selon la vitesse,
// et par des gestes faits ici (coup droit, revers, service, smash) qui orientent le buste et les bras après les animations.
import { Vector3, Color3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import '@babylonjs/core/Animations/animatable.js';

// les vêtements : une couleur par sommet (rvb) et un masque (a) ; le masque remplace la peau par le tissu
class Cloth extends MaterialPluginBase {
  constructor(mat) { super(mat, 'PodCloth', 200, { PODCLOTH: false }); this._enable(true); }
  prepareDefines(defines) { defines.PODCLOTH = true; }
  getClassName() { return 'PodCloth'; }
  getAttributes(attributes) { attributes.push('cloth'); }
  getCustomCode(type) {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'attribute vec4 cloth; varying vec4 vCloth; varying vec3 vClothP;', CUSTOM_VERTEX_MAIN_END: 'vCloth = cloth; vClothP = position;' };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec4 vCloth; varying vec3 vClothP;',
      // le tissu : sa couleur, un fin tissage, et des plis doux ; la peau garde la texture du modèle
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{ float m = smoothstep(0.35, 0.65, vCloth.a);
        float weave = 0.94 + 0.06 * sin(vClothP.x * 900.0) * sin(vClothP.y * 900.0);
        vec3 c = vCloth.rgb * weave;
        surfaceAlbedo = mix(surfaceAlbedo, toLinearSpace(c), m);
        normalW = normalize(mix(normalW, normalize(vNormalW), m * 0.75)); }`,
    };
  }
}

import { KITS as KIT } from '../gear.js';   // les tenues : maillot, short, chaussures, chaussettes, liseré
export { KIT };

let shared = null;
// read(nom) : les octets d'un fichier du plugin (ctx.files.read dans NeoDex)
export async function loadAthletes(scene, read) {
  if (shared) return shared;
  const load = async n => LoadAssetContainerAsync(await read('assets/' + n), scene, { pluginExtension: '.glb' });
  const H = ['hair_simpleparted', 'hair_buzzed', 'hair_long', 'hair_beard', 'eyebrows_regular', 'eyebrows_female'];
  const [homme, femme, anims, mx, bx, jx, sx, ...hair] = await Promise.all([load('homme.glb'), load('femme.glb'), load('anims.glb'), load('mouvements.glb'), load('boxe.glb'), load('jeux.glb'), load('sports.glb'), ...H.map(h => load(h + '.glb'))]);
  shared = { homme, femme, anims, mx, bx, jx, sx, hair: Object.fromEntries(H.map((h, i) => [h, hair[i]])) };
  return shared;
}

// la raquette (68 cm) : cadre en tube autour d'un tamis ovale, gorge ouverte en V, manche octogonal gainé, cordage tressé.
// Repère : origine au point de prise, y le long du manche vers le tamis, z la normale du tamis, tout dans le plan x-y.
function makeRacket(scene, col) {
  const HC = 0.43, RX = 0.128, RY = 0.165, path = [];
  for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; path.push(new Vector3(Math.sin(a) * RX, HC + Math.cos(a) * RY, 0)); }
  const ring = MeshBuilder.CreateTube('rh', { path, radius: 0.0095, tessellation: 10, cap: 0 }, scene); ring.scaling.z = 1.6; ring.bakeCurrentTransformIntoVertices();
  const parts = [ring];
  for (const sx of [-1, 1]) {   // la gorge : deux bras du haut du manche jusqu'au bas du tamis
    const t = MeshBuilder.CreateTube('rt', { path: [new Vector3(0, 0.17, 0), new Vector3(sx * 0.03, 0.22, 0), new Vector3(sx * 0.072, HC - RY * 0.82, 0)], radius: 0.0085, tessellation: 8, cap: 3 }, scene);
    t.scaling.z = 1.5; t.bakeCurrentTransformIntoVertices(); parts.push(t);
  }
  const bridge = MeshBuilder.CreateTube('rb', { path: [new Vector3(-0.07, HC - RY * 0.84, 0), new Vector3(0, HC - RY * 0.9, 0), new Vector3(0.07, HC - RY * 0.84, 0)], radius: 0.006, tessellation: 8, cap: 3 }, scene); parts.push(bridge);
  const neck = MeshBuilder.CreateCylinder('rs', { diameterTop: 0.02, diameterBottom: 0.028, height: 0.08, tessellation: 10 }, scene); neck.position.y = 0.14; neck.bakeCurrentTransformIntoVertices(); parts.push(neck);
  const frame = Mesh.MergeMeshes(parts, true); frame.name = 'racket';
  const fm = new PBRMaterial('racketMat', scene); fm.albedoColor = new Color3(...col); fm.metallic = 0.35; fm.roughness = 0.3; fm.clearCoat.isEnabled = true; fm.clearCoat.intensity = 0.9; frame.material = fm;
  const grip = MeshBuilder.CreateCylinder('grip', { diameterTop: 0.03, diameterBottom: 0.034, height: 0.2, tessellation: 8 }, scene); grip.position.y = 0.0;
  const gm = new PBRMaterial('gripMat', scene); gm.albedoColor = new Color3(0.92, 0.92, 0.9); gm.roughness = 0.9; gm.metallic = 0; grip.material = gm; grip.parent = frame;
  const cap = MeshBuilder.CreateCylinder('cap', { diameter: 0.037, height: 0.012, tessellation: 8 }, scene); cap.position.y = -0.104; cap.material = fm; cap.parent = frame;
  const st = new DynamicTexture('strings', 256, scene, true), c = st.getContext(); c.clearRect(0, 0, 256, 256); c.strokeStyle = 'rgba(240,240,228,1)'; c.lineWidth = 2.2;
  for (let i = 8; i < 256; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
  st.hasAlpha = true; st.update(true); st.wrapU = st.wrapV = Texture.WRAP_ADDRESSMODE; st.uScale = 1.1; st.vScale = 1.4;
  const sp = MeshBuilder.CreateDisc('sp', { radius: 1, tessellation: 48, sideOrientation: Mesh.DOUBLESIDE }, scene); sp.scaling.set(RX - 0.006, RY - 0.006, 1); sp.position.y = HC;
  const sm = new PBRMaterial('stringsMat', scene); sm.albedoTexture = st; sm.useAlphaFromAlbedoTexture = true; sm.transparencyMode = 1; sm.alphaCutOff = 0.4; sm.roughness = 0.5; sm.metallic = 0; sm.backFaceCulling = false;
  sp.material = sm; sp.parent = frame;
  frame.rotationQuaternion = Quaternion.Identity();
  return frame;
}
export const RACKET_C = 0.43;   // du point de prise au centre du tamis

// une chaussure de tennis : semelle claire un peu plus large, dessus arrondi de la couleur de la tenue, bout relevé
function makeShoe(scene, kit, id, L = 0.29) {
  const sole = MeshBuilder.CreateCapsule('sole', { radius: 0.054, height: L, tessellation: 14, capSubdivisions: 3, orientation: new Vector3(0, 0, 1) }, scene); sole.scaling.set(1.05, 0.3, 1); sole.position.set(0, -0.03, 0.01);
  const up = MeshBuilder.CreateCapsule('upper', { radius: 0.05, height: L - 0.015, tessellation: 14, capSubdivisions: 4, orientation: new Vector3(0, 0, 1) }, scene); up.scaling.set(1, 0.9, 1); up.position.set(0, 0.005, 0.01);
  const heel = MeshBuilder.CreateCylinder('heel', { diameter: 0.085, height: 0.1, tessellation: 14 }, scene); heel.position.set(0, 0.035, -L / 2 + 0.06);
  const shoe = Mesh.MergeMeshes([up, heel], true); shoe.name = 'shoe' + id;
  const m = new PBRMaterial('shoeM' + id, scene); m.albedoColor = new Color3(...kit.shoe); m.roughness = 0.55; m.metallic = 0; shoe.material = m;
  const sm = new PBRMaterial('soleM' + id, scene); sm.albedoColor = new Color3(0.93, 0.93, 0.9); sm.roughness = 0.8; sm.metallic = 0; sole.material = sm; sole.parent = shoe;
  return shoe;
}

// un gant de boxe (cuir brillant) : le poing gonflé au bout de l'avant-bras, le pouce collé, le poignet lacé. y le long de l'avant-bras.
function makeGlove(scene, col, id) {
  const fist = MeshBuilder.CreateSphere('fist', { diameter: 1, segments: 16 }, scene); fist.scaling.set(0.115, 0.15, 0.125); fist.position.y = 0.075;
  const thumb = MeshBuilder.CreateCapsule('thumb', { radius: 0.024, height: 0.11, tessellation: 10 }, scene); thumb.position.set(0.05, 0.06, 0.035); thumb.rotation.z = 0.35;
  const cuff = MeshBuilder.CreateCylinder('cuff', { diameterTop: 0.09, diameterBottom: 0.082, height: 0.1, tessellation: 16 }, scene); cuff.position.y = -0.03;
  const g = Mesh.MergeMeshes([fist, thumb], true); g.name = 'glove' + id;
  const m = new PBRMaterial('gloveM' + id, scene); m.albedoColor = new Color3(...col); m.roughness = 0.38; m.metallic = 0; m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.6; g.material = m;
  const cm = new PBRMaterial('cuffM' + id, scene); cm.albedoColor = new Color3(0.92, 0.92, 0.9); cm.roughness = 0.6; cm.metallic = 0; cuff.material = cm; cuff.parent = g;
  g.rotationQuaternion = Quaternion.Identity();
  return g;
}
// les jeux de boucles de chaque sport : attente, en match, et la course dans les quatre directions
const SETS = {
  tennis: { idle: 'Idle_Loop', ready: 'MX_ready', f: 'MX_jog_f', b: 'MX_jog_b', l: 'MX_jog_l', r: 'MX_jog_r', sl: 'MX_side_l', sr: 'MX_side_r', sprint: 'MX_sprint', v: 3.2, emo: ['MX_win', 'MX_lose'] },
  boxe: { idle: 'MX_bx_idle', ready: 'MX_bx_idle', f: 'MX_bx_fwd', b: 'MX_bx_back', l: 'MX_bx_left', r: 'MX_bx_right', v: 1.1, emo: ['MX_bx_win', 'MX_bx_lose'],
    acts: ['MX_bx_jab', 'MX_bx_cross', 'MX_bx_hook', 'MX_bx_upper', 'MX_bx_block', 'MX_bx_slip_l', 'MX_bx_slip_r', 'MX_bx_hit_head', 'MX_bx_hit_body', 'MX_bx_hit_big', 'MX_bx_ko', 'MX_bx_getup'] },
  bowling: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_bw_cheer', 'MX_bw_sad'] },
  penalty: { idle: 'Idle_Loop', ready: 'MX_gk_idle', f: 'Jog_Fwd_Loop', b: 'Jog_Fwd_Loop', l: 'Jog_Fwd_Loop', r: 'Jog_Fwd_Loop', v: 3.2, emo: ['MX_bw_cheer', 'MX_bw_sad'],
    acts: ['MX_pk_kick', 'MX_gk_dive_r', 'MX_gk_dive_l', 'MX_gk_catch', 'MX_gk_jump'] },
  sprint: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Jog_Fwd_Loop', b: 'Jog_Fwd_Loop', l: 'Jog_Fwd_Loop', r: 'Jog_Fwd_Loop', sprint: 'MX_sp_run', sprMax: 1.75, v: 3.2, emo: ['MX_sp_win', 'MX_bw_sad'], acts: ['MX_sp_start'] },
  golf: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_gf_win', 'MX_gf_fail'], acts: ['MX_gf_drive', 'MX_gf_putt', 'MX_gf_setup', 'MX_gf_bad'] },
  baseball: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Jog_Fwd_Loop', b: 'Jog_Fwd_Loop', l: 'Jog_Fwd_Loop', r: 'Jog_Fwd_Loop', v: 3.2, emo: ['MX_sp_win', 'MX_bw_sad'], acts: ['MX_bb_hit', 'MX_bb_strike', 'MX_bb_pitch', 'MX_bb_catch'] },
  swim: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_sp_win', 'MX_bw_sad'], acts: ['Swim_Fwd_Loop', 'Swim_Idle_Loop', 'Jump_Start', 'Jump_Loop', 'Crouch_Idle_Loop'] },
  trap: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_bw_cheer', 'MX_bw_sad'], acts: ['Pistol_Aim_Neutral', 'Pistol_Aim_Up', 'Pistol_Shoot', 'Pistol_Idle_Loop'] },
  hoops: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Jog_Fwd_Loop', b: 'Jog_Fwd_Loop', l: 'Jog_Fwd_Loop', r: 'Jog_Fwd_Loop', v: 3, emo: ['MX_bw_cheer', 'MX_bw_sad'], acts: ['Crouch_Idle_Loop'] },
  pool: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_bw_cheer', 'MX_bw_sad'], acts: ['PickUp_Table'] },
  petanque: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_bw_cheer', 'MX_bw_sad'], acts: ['Crouch_Idle_Loop'] },
  archery: { idle: 'Idle_Loop', ready: 'Idle_Loop', f: 'Walk_Loop', b: 'Walk_Loop', l: 'Walk_Loop', r: 'Walk_Loop', v: 1.5, emo: ['MX_bw_cheer', 'MX_bw_sad'], acts: ['MX_ar_draw', 'MX_ar_aim', 'MX_ar_shoot'] },
};

// direction d'un os vers son enfant, dans le monde
const tmpQ = new Quaternion(), tmpV = new Vector3();
// place une animation à une image précise. goToFrame laisse l'os et l'animation partager le même quaternion : le mélange avec les autres
// animations écrivait alors dans l'animation elle-même et effaçait le geste (seul le bassin se déplaçait). On rend à chaque os le sien.
function goTo(g, frame) {
  g.goToFrame(Math.min(g.to - 0.5, Math.max(g.from, frame)));   // juste avant la fin : l'image « to » repasse au début de la boucle
  for (const { target: t } of g.targetedAnimations) if (t.rotationQuaternion) t.rotationQuaternion = t.rotationQuaternion.clone();
}
function worldDir(a, b) { return b.getAbsolutePosition().subtract(a.getAbsolutePosition()).normalize(); }
// tourne un os d'une rotation donnée dans le monde. Le squelette importé contient un miroir (le passage du glTF à Babylon),
// donc on passe par les matrices : L' = L · PW · R · PW⁻¹ (vecteurs en ligne, comme Babylon), sans la translation
const _pw = new Matrix(), _pwi = new Matrix(), _l = new Matrix(), _t = new Matrix();
function worldRot(n, R) {
  const pw = n.parent ? n.parent.getWorldMatrix() : Matrix.IdentityReadOnly;
  _pw.copyFrom(pw); _pw.setTranslationFromFloats(0, 0, 0); _pw.invertToRef(_pwi);
  const q = n.rotationQuaternion || Quaternion.FromEulerVector(n.rotation); q.toRotationMatrix(_l);
  _l.multiplyToRef(_pw, _t); _t.multiplyToRef(R, _l); _l.multiplyToRef(_pwi, _t);
  // enlever l'échelle qui reste (uniforme) avant d'en tirer la rotation
  const m = _t.m, sx = Math.hypot(m[0], m[1], m[2]), sy = Math.hypot(m[4], m[5], m[6]), sz = Math.hypot(m[8], m[9], m[10]);
  const M3 = Matrix.FromValues(m[0] / sx, m[1] / sx, m[2] / sx, 0, m[4] / sy, m[5] / sy, m[6] / sy, 0, m[8] / sz, m[9] / sz, m[10] / sz, 0, 0, 0, 0, 1);
  n.rotationQuaternion = Quaternion.FromRotationMatrix(M3);
}
// la rotation (dans le monde) qui amène la direction u sur v
function rotBetween(u, v) {
  const axis = Vector3.Cross(u, v), s = axis.length(); if (s < 1e-6) return null;
  const ang = Math.atan2(s, Vector3.Dot(u, v)); axis.scaleInPlace(1 / s);
  let R = Matrix.RotationAxis(axis, ang); if (Vector3.Dot(Vector3.TransformNormal(u, R), v) < 0.999) R = Matrix.RotationAxis(axis, -ang);   // le sens de rotation dépend du repère
  return R;
}
// tourne l'os a pour que la direction a → b devienne d (mélangé selon w)
function aimBone(a, b, d, w) {
  if (w <= 0.001) return;
  const cur = worldDir(a, b), dd = Vector3.Lerp(cur, d, w).normalize(), R = rotBetween(cur, dd); if (!R) return;
  worldRot(a, R);
}
function refresh(n) { n.computeWorldMatrix(true); for (const c of n.getDescendants(false)) c.computeWorldMatrix?.(true); }
function twist(n, yaw) {   // tourne un os du buste autour de la verticale du monde
  if (Math.abs(yaw) < 1e-4) return;
  worldRot(n, Matrix.RotationY(yaw));
}

// les gestes, image par image : phase p (0 armé, 1 contact, 2 fin), position du poignet h (repère du joueur, mètres pour 1,83 m :
// x vers sa droite, y vers le haut, z vers le filet), direction du manche rk, normale du tamis rn, rotation des épaules tw (> 0 : épaule
// droite vers l'avant), flexion des jambes c (0 à 1), main gauche lh ('T' sur la gorge, 'G' sur le manche, ou une position)
const K = (p, h, rk, rn, tw, c, lh) => ({ p, h, rk, rn, tw, c, lh });
const READY = K(0, [0.1, 0.98, 0.36], [-0.3, 0.5, 0.81], [0.94, 0.3, 0.15], 0.05, 0.45, 'T');
const STROKES = {
  fore: [
    K(0, [0.3, 1.02, 0.2], [0.1, 0.75, 0.6], [0.9, 0.1, -0.4], -0.65, 0.5, 'T'),                // le pas d'épaule, raquette encore devant
    K(0.35, [0.62, 1.2, -0.35], [0.25, 0.8, -0.55], [0.75, -0.2, 0.6], -1.15, 0.6, [-0.2, 1.3, 0.55]),   // armé : raquette haute derrière, bras gauche vers la balle
    K(0.7, [0.66, 0.82, -0.25], [0.45, -0.35, -0.82], [0.2, -0.3, 0.93], -0.85, 0.65, [-0.25, 1.15, 0.45]),   // la boucle : la tête tombe sous la balle
    K(1, [0.5, 0.95, 0.42], [0.96, 0.12, 0.25], [-0.2, -0.12, 0.97], -0.05, 0.55, [-0.35, 1.05, 0.2]),   // contact devant soi, tamis vers le filet
    K(1.35, [0.05, 1.35, 0.6], [-0.15, 0.85, 0.5], [-0.95, 0.1, 0.25], 0.65, 0.4, [-0.15, 1.05, 0.25]),
    K(2, [-0.32, 1.5, 0.12], [0.05, -0.35, -0.93], [-0.85, -0.3, 0.42], 1.05, 0.3, 'T'),          // fini au-dessus de l'épaule gauche
  ],
  back: [   // revers à deux mains
    K(0, [-0.15, 1.0, 0.25], [-0.35, 0.7, 0.6], [-0.9, 0.1, -0.4], 0.7, 0.5, 'G'),
    K(0.35, [-0.45, 1.12, -0.28], [-0.3, 0.75, -0.6], [-0.75, -0.2, 0.6], 1.25, 0.6, 'G'),
    K(0.7, [-0.5, 0.82, -0.12], [-0.5, -0.35, -0.78], [-0.2, -0.3, 0.93], 0.95, 0.65, 'G'),
    K(1, [-0.32, 0.95, 0.45], [-0.95, 0.12, 0.28], [0.2, -0.12, 0.97], 0.1, 0.55, 'G'),
    K(1.35, [0.0, 1.35, 0.55], [0.2, 0.85, 0.48], [0.95, 0.1, 0.25], -0.6, 0.4, 'G'),
    K(2, [0.32, 1.5, 0.1], [-0.05, -0.35, -0.93], [0.85, -0.3, 0.42], -1.0, 0.3, 'G'),
  ],
  // le lancer de bowling (droitier) : boule tenue devant la poitrine, poussée en avant, descente le long de la jambe, montée derrière,
  // puis le bras redescend en pendule et lâche la boule au ras du sol devant le pied qui glisse ; la main finit en l'air
  bowl: [
    K(0, [0.1, 1.2, 0.2], [0, -0.3, 0.95], [0, 0.95, 0.3], 0, 0.1, [-0.03, 1.15, 0.3]),
    K(0.25, [0.22, 1.02, 0.52], [0, -0.5, 0.86], [0, 0.86, 0.5], 0, 0.15, [0.08, 0.98, 0.6]),
    K(0.5, [0.26, 0.52, 0.08], [0, -1, 0.05], [0, 0.05, 1], -0.1, 0.25, [-0.42, 0.98, 0.2]),
    K(0.75, [0.27, 1.12, -0.6], [0, 0.2, -0.98], [0, 0.98, 0.2], -0.35, 0.45, [-0.62, 1.05, 0.28]),
    K(1, [0.22, 0.22, 0.48], [0, -0.7, 0.7], [0, 0.7, 0.7], 0, 1, [-0.78, 0.95, 0.05]),
    K(1.4, [0.14, 1.15, 0.72], [0, 0.6, 0.8], [0, 0.8, -0.6], 0.15, 0.9, [-0.7, 1.0, 0.05]),
    K(2, [0.08, 1.55, 0.42], [0, 0.95, 0.3], [0, 0.3, -0.95], 0.1, 0.6, [-0.55, 1.0, 0.1]),
  ],
  serve: [
    K(0, [0.25, 1.0, 0.3], [-0.2, 0.6, 0.77], [0.9, 0.2, 0.3], -0.3, 0.2, 'T'),
    K(0.3, [0.5, 1.15, -0.1], [0.3, 0.3, -0.9], [0.9, -0.2, 0.35], -0.8, 0.35, [-0.1, 1.9, 0.3]),
    K(0.55, [0.45, 1.6, -0.22], [0.1, 0.9, -0.42], [0.95, 0.1, 0.25], -1.0, 0.75, [-0.1, 2.05, 0.3]),   // le trophée : genoux pliés, bras gauche tendu vers la balle
    K(0.8, [0.3, 1.75, -0.18], [0.05, -0.92, -0.38], [0.9, -0.3, 0.3], -0.7, 0.4, [-0.15, 1.5, 0.35]),     // la raquette tombe dans le dos
    K(1, [0.18, 2.12, 0.2], [0.02, 0.97, 0.25], [0, -0.25, 0.97], 0.1, 0.0, [-0.2, 1.2, 0.3]),        // frappe bras tendu, tout en haut
    K(1.4, [-0.1, 1.3, 0.55], [-0.2, -0.6, 0.78], [-0.6, 0.6, 0.5], 0.7, 0.3, [-0.1, 1.05, 0.2]),
    K(2, [-0.38, 0.95, 0.25], [-0.15, -0.95, -0.25], [-0.95, 0.15, 0.25], 0.9, 0.35, [-0.25, 1.0, 0.2]),
  ],
};

export function makeAthlete(st, assets, opt) {
  const { scene, shadows } = st;
  const src = opt.femme ? assets.femme : assets.homme;
  const inst = src.instantiateModelsToScene(n => n, false, { doNotInstantiate: true });
  const root = new TransformNode('athlete' + opt.i, scene);
  for (const r of inst.rootNodes) r.parent = root;
  // les cheveux et les sourcils : posés comme le corps (même origine), puis accrochés à la tête
  const swimK = opt.sport === 'swim';   // le nageur : bonnet à la place des cheveux
  const L = opt.look, brow = opt.femme ? 'eyebrows_female' : 'eyebrows_regular';   // L : ton apparence choisie au vestiaire
  const HAIRS = L ? [brow, ...(swimK || !L.hair.m ? [] : [L.hair.m]), ...(L.beard && !opt.femme ? ['hair_beard'] : [])] : swimK ? [brow] : opt.femme ? ['hair_long', 'eyebrows_female'] : [['hair_simpleparted', 'hair_buzzed'][opt.kit % 2], 'eyebrows_regular', ...(opt.kit === 2 ? ['hair_beard'] : [])];
  const hairRoots = HAIRS.map(h => { const hi = assets.hair[h].instantiateModelsToScene(n => n, false, { doNotInstantiate: true }); for (const r of hi.rootNodes) r.parent = root; return hi.rootNodes; }).flat();
  const nodes = new Map(); for (const r of inst.rootNodes) { nodes.set(r.name, r); for (const d of r.getDescendants(false)) if (!nodes.has(d.name)) nodes.set(d.name, d); }
  const N = n => nodes.get(n);
  const meshes = root.getChildMeshes(false);
  const kit = KIT[opt.kit % KIT.length], sport = opt.sport || 'tennis', boxe = sport === 'boxe', SET = SETS[sport];
  // la taille : 1,83 m pour lui, 1,72 m pour elle
  root.computeWorldMatrix(true); for (const m of meshes) m.computeWorldMatrix(true);
  let minY = 1e9, maxY = -1e9; for (const m of meshes) { const b = m.getBoundingInfo().boundingBox; minY = Math.min(minY, b.minimumWorld.y); maxY = Math.max(maxY, b.maximumWorld.y); }
  const scale = (opt.femme ? 1.72 : 1.83) / Math.max(0.1, maxY - minY); root.scaling.setAll(scale);
  if (sport === 'sumo') { root.scaling.x *= 1.32; root.scaling.z *= 1.4; }   // le lutteur : large et épais
  root.computeWorldMatrix(true); for (const n of nodes.values()) n.computeWorldMatrix?.(true);
  const headN = N('Head'), hairCol = L ? L.hairc : [[0.16, 0.1, 0.06], [0.05, 0.04, 0.03], [0.55, 0.38, 0.2], [0.3, 0.18, 0.1]][(opt.kit + (opt.femme ? 1 : 0)) % 4];
  let hairMat = null;   // la matière des cheveux du modèle (texture de mèches teintée) : les coiffures faites ici la reprennent
  for (const r of hairRoots) { for (const m of r.getChildMeshes(false)) { m.computeWorldMatrix(true); m.setParent(headN); m.receiveShadows = true; shadows.addShadowCaster(m);
    if (m.material) { m.material = m.material.clone(m.material.name + opt.i); m.material.albedoColor = new Color3(...hairCol).scale(2.2); m.material.roughness = 0.55; if (/Hair_/.test(m.name)) hairMat ||= m.material; } } r.dispose(true); }
  if (L?.hair.x && !swimK && headN && hairMat) {
    // les coiffures faites ici, dans le style des cheveux du modèle : mêmes mèches texturées, formes bosselées en touffes.
    // Posées au repos puis accrochées à la tête ; le crâne : centre C ≈ tête + (0, 0.124, 0.006), rayons (0.085, 0.11, 0.117), l'arrière vers -z
    const hp = headN.getAbsolutePosition(), C = new Vector3(0, 0.124, 0.006), k = L.hair.x, parts = [];
    // les UV vont dans la zone de mèches de l'atlas (celle des cheveux ras) ; les bosses font des touffes
    const finish = (m, amp, fq, uvAlong) => {
      const P = m.getVerticesData('position'), U = m.getVerticesData('uv'), c = m.getBoundingInfo().boundingBox.center;
      if (amp) for (let v = 0; v < P.length; v += 3) { const x = P[v], y = P[v + 1], z = P[v + 2], d = new Vector3(x - c.x, y - c.y, z - c.z), l = d.length() || 1;
        const n = Math.sin(x * fq + 1.3) * Math.sin(y * fq * 1.3 + 0.7) * Math.sin(z * fq * 0.9 + 2.1) + 0.5 * Math.sin((x + z) * fq * 2.3);
        const k2 = 1 + amp * n / l; P[v] = c.x + d.x * k2; P[v + 1] = c.y + d.y * k2; P[v + 2] = c.z + d.z * k2; }
      if (U) for (let v = 0; v < U.length; v += 2) { const [a, b] = uvAlong ? [U[v + 1], U[v]] : [U[v], U[v + 1]]; U[v] = 0.345 + a * 0.17; U[v + 1] = 0.44 + b * 0.25; }
      const N = []; VertexData.ComputeNormals(P, m.getIndices(), N);
      m.setVerticesData('position', P, false); m.setVerticesData('normal', N, false); if (U) m.setVerticesData('uv', U, false); return m; };
    const put = (m, at, mat = hairMat) => { m.position.set(hp.x + at.x, hp.y + at.y, hp.z + at.z); m.material = mat; m.computeWorldMatrix(true); m.setParent(headN); shadows.addShadowCaster(m); m.receiveShadows = true; parts.push(m); return m; };
    const tieM = new PBRMaterial('hairTie' + opt.i, scene); tieM.albedoColor = new Color3(...kit.trim).scale(0.8); tieM.roughness = 0.5;
    if (k === 'afro') {   // une grosse touffe ronde posée en arrière du front
      const a = MeshBuilder.CreateSphere('afro' + opt.i, { diameter: 2, segments: 28 }, scene); a.scaling.set(0.138, 0.112, 0.142); a.bakeCurrentTransformIntoVertices();
      put(finish(a, 0.012, 38), C.add(new Vector3(0, 0.074, -0.05)));
    }
    if (k === 'bun') {   // le chignon : une touffe sur le haut de la nuque, et son élastique
      const b = MeshBuilder.CreateSphere('bun' + opt.i, { diameter: 2, segments: 18 }, scene); b.scaling.set(0.05, 0.045, 0.048); b.bakeCurrentTransformIntoVertices();
      put(finish(b, 0.006, 70), C.add(new Vector3(0, 0.066, -0.1)));
      const t = MeshBuilder.CreateTorus('bunTie' + opt.i, { diameter: 0.07, thickness: 0.011, tessellation: 18 }, scene); t.rotation.x = 1.0; put(t, C.add(new Vector3(0, 0.048, -0.082)), tieM);
    }
    if (k === 'tail') {   // la queue de cheval : une mèche qui part de l'arrière du crâne, tombe sur la nuque et s'affine
      const path = [[0.0, 0.04, -0.105], [0, 0.005, -0.15], [0, -0.06, -0.165], [0, -0.13, -0.155], [0, -0.19, -0.135]].map(([x, y, z]) => C.add(new Vector3(x, y, z)));
      const tb = MeshBuilder.CreateTube('tail' + opt.i, { path, tessellation: 9, cap: Mesh.CAP_ALL, radiusFunction: (i, d) => [0.026, 0.034, 0.03, 0.022, 0.01][i] }, scene);
      tb.position.set(hp.x, hp.y, hp.z); tb.bakeCurrentTransformIntoVertices(); finish(tb, 0.004, 90, true);
      tb.position.set(0, 0, 0); tb.material = hairMat; tb.computeWorldMatrix(true); tb.setParent(headN); shadows.addShadowCaster(tb); tb.receiveShadows = true; parts.push(tb);
      const t = MeshBuilder.CreateTorus('tailTie' + opt.i, { diameter: 0.05, thickness: 0.011, tessellation: 18 }, scene); t.rotation.x = 1.25; put(t, C.add(new Vector3(0, 0.03, -0.112)), tieM);
    }
    if (k === 'crest') {   // la crête : des pointes de mèches le long du milieu du crâne, penchées vers l'arrière
      for (let n = 0; n < 8; n++) { const th = 0.75 - n * 0.27, h = 0.075 - Math.abs(n - 2.5) * 0.006;
        const sp = MeshBuilder.CreateCylinder('crest' + opt.i + n, { diameterTop: 0.004, diameterBottom: 0.05, height: h, tessellation: 7 }, scene);
        sp.scaling.x = 0.55; sp.rotation.x = th - 0.45; sp.bakeCurrentTransformIntoVertices(); finish(sp, 0, 0, true);
        const nrm = new Vector3(0, Math.cos(th), Math.sin(th));
        put(sp, C.add(new Vector3(0, 0.104 * Math.cos(th), 0.112 * Math.sin(th))).add(nrm.scale(h * 0.32))); }
    }
  }
  const bare = sport === 'swim' || sport === 'sumo' || sport === 'diving', fence = sport === 'fencing';   // pieds nus pour la natation et le sumo
  if (sport === 'sumo' && headN) {   // le chignon du lutteur
    const bun = MeshBuilder.CreateSphere('bun' + opt.i, { diameterX: 0.06, diameterY: 0.05, diameterZ: 0.1, segments: 10 }, scene);
    const hp = headN.getAbsolutePosition(); bun.position.set(hp.x, hp.y + 0.14, hp.z - 0.01);
    const bm = new PBRMaterial('bunM' + opt.i, scene); bm.albedoColor = new Color3(...hairCol); bm.roughness = 0.5; bun.material = bm; bun.computeWorldMatrix(true); bun.setParent(headN); shadows.addShadowCaster(bun); }
  if (swimK && headN) {   // le bonnet de bain, aux couleurs de la tenue
    const cap = MeshBuilder.CreateSphere('cap' + opt.i, { diameterX: 0.215, diameterY: 0.2, diameterZ: 0.24, segments: 16, slice: 0.55 }, scene);
    const hp = headN.getAbsolutePosition(); cap.position.set(hp.x, hp.y + 0.075, hp.z + 0.005);
    const cm = new PBRMaterial('capM' + opt.i, scene); cm.albedoColor = new Color3(...kit.shorts).scale(1.3); cm.roughness = 0.35; cap.material = cm; cap.computeWorldMatrix(true); cap.setParent(headN); shadows.addShadowCaster(cap); }
  // les chaussures : une semelle et un dessus, posés sur le pied au repos puis accrochés à l'os du pied
  for (const s of bare ? [] : ['l', 'r']) {
    const foot = N('foot_' + s), ball = N('ball_' + s), tip = N('ball_leaf_' + s) || ball; if (!foot || !ball) continue;
    const fp = foot.getAbsolutePosition(), tp = tip.getAbsolutePosition(), fwd = tp.subtract(fp); fwd.y = 0; const len = fwd.length(); fwd.normalize();
    // du talon (un peu derrière la cheville) au bout des orteils
    const heelP = fp.subtract(fwd.scale(0.06)), L = len + 0.08, mid = heelP.add(fwd.scale(L / 2 - 0.01));
    const shoe = makeShoe(scene, kit, opt.i + s, L);
    shoe.position.set(mid.x, 0.045, mid.z); shoe.rotation.y = Math.atan2(fwd.x, fwd.z);
    shoe.computeWorldMatrix(true); shoe.setParent(foot); shadows.addShadowCaster(shoe, true); shoe.receiveShadows = true;
  }
  // habiller le corps : on regarde à quels os tient chaque sommet et à quelle hauteur il est
  for (const m of meshes) {
    m.receiveShadows = true; shadows.addShadowCaster(m, false);
    const mat = m.material; if (!mat || !/Superhero/i.test(mat.name)) continue;
    const sk = m.skeleton, pos = m.getVerticesData(VertexBuffer.PositionKind), mi = m.getVerticesData(VertexBuffer.MatricesIndicesKind), mw = m.getVerticesData(VertexBuffer.MatricesWeightsKind);
    if (!sk || !pos || !mi) continue;
    let y0 = 1e9, y1 = -1e9; for (let i = 1; i < pos.length; i += 3) { y0 = Math.min(y0, pos[i]); y1 = Math.max(y1, pos[i]); }
    const Hh = y1 - y0, n = pos.length / 3, cl = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) {
      let best = -1, bw = 0; for (let k = 0; k < 4; k++) if (mw[v * 4 + k] > bw) { bw = mw[v * 4 + k]; best = mi[v * 4 + k]; }
      const bn = sk.bones[best]?.name || '', h = (pos[v * 3 + 1] - y0) / Hh, x = pos[v * 3];
      let c = null;
      const W = [0.95, 0.95, 0.93], BELT = [0.14, 0.11, 0.1];
      if (/foot|ball/.test(bn) || h < 0.045 || (boxe && h < 0.15 && /calf/.test(bn))) c = boxe ? kit.shorts : kit.shoe;
      else if (h < 0.115 && /calf/.test(bn)) c = kit.sock;
      else if ((/pelvis|thigh/.test(bn) && h > 0.36) || (/spine_01/.test(bn) && h < 0.6)) c = kit.shorts;
      else if (/spine|clavicle/.test(bn) || (/upperarm/.test(bn) && Math.abs(x) < 0.29 * Hh / 1.8) || (/neck/.test(bn) && h < 0.835)) c = h > 0.55 ? (boxe && (!opt.femme || h < 0.64 || h > 0.8) ? null : kit.shirt) : kit.shorts;
      if (kit.band && c === kit.shirt && h > 0.655 && h < 0.705) c = kit.band;   // la bande de poitrine des tenues qui en ont une
      if (boxe && c === kit.shorts) c = kit.shirt;   // le boxeur est torse nu (la boxeuse porte une brassière), son short a la couleur de la tenue
      if (fence) c = /head|hand|thumb|index|middle|ring|pinky/i.test(bn) || (/neck/i.test(bn) && h >= 0.835) ? null : W;   // l'escrimeur : tout en blanc, sauf la tête et les mains
      if (bare) {   // nageur : maillot (et une pièce pour elle) ; sumo : la ceinture seulement
        c = null; if ((/pelvis|thigh/.test(bn) && h > (sport === 'sumo' ? 0.45 : 0.41)) || (/spine_01/.test(bn) && h < 0.6)) c = sport === 'sumo' ? BELT : kit.shorts;
        if ((swimK || sport === 'diving') && opt.femme && /spine|clavicle/.test(bn) && h > 0.5 && h < 0.79) c = kit.shorts; }
      if (c) { cl[v * 4] = c[0]; cl[v * 4 + 1] = c[1]; cl[v * 4 + 2] = c[2]; cl[v * 4 + 3] = 1; }
    }
    m.makeGeometryUnique(); m.setVerticesData('cloth', cl, false, 4);   // la forme est partagée entre athlètes du même modèle : chacun garde ses couleurs
    const nm = mat.clone(mat.name + opt.i); new Cloth(nm); nm.roughness = 0.62; if (L) nm.albedoColor = new Color3(...L.skin); m.material = nm;   // la teinte touche la peau seulement : le tissu remplace la couleur
  }
  for (const m of meshes) if (!m.material && m.getTotalVertices()) m.setEnabled(false);   // les sourcils d'origine n'ont pas de matière (ils sortaient blancs)
  for (const m of meshes) if (m.material && /Eye/i.test(m.material.name)) { m.material = m.material.clone('eyes' + opt.i); m.material.albedoColor = new Color3(0.62, 0.62, 0.62); m.material.roughness = 0.15; }
  // les animations de la bibliothèque, reliées aux os de ce sportif
  const G = {};
  const need = new Set([...Object.values(SET).filter(v => typeof v === 'string'), ...SET.emo, ...(SET.acts || []), ...(sport === 'tennis' ? ['MX_fore', 'MX_back', 'MX_serve'] : [])]);
  for (const g of [...assets.anims.animationGroups, ...assets.mx.animationGroups, ...assets.bx.animationGroups, ...assets.jx.animationGroups, ...assets.sx.animationGroups]) {
    if (!need.has(g.name)) continue;
    const c = g.clone(g.name + opt.i, t => nodes.get(t.name) || null, true);
    // pas de déplacement venant de l'animation : la simulation place le joueur
    for (const ta of c.targetedAnimations.slice()) if (ta.target && (ta.target.name === 'root' || ta.target.name === 'Armature') && ta.animation.targetProperty === 'position') c.targetedAnimations.splice(c.targetedAnimations.indexOf(ta), 1);
    G[g.name] = c;
  }
  // la course : les animations Mixamo (pas chassés, course dans les 4 directions, sprint), l'attente fléchie en match
  const loops = [...new Set([SET.idle, SET.ready, SET.f, SET.b, SET.l, SET.r, SET.sl, SET.sr, SET.sprint, ...SET.emo])].filter(k => k && G[k]);
  for (const k of loops) { G[k].play(true); G[k].setWeightForAllAnimatables(k === SET.idle ? 1 : 0); }
  const racket = opt.racket ? makeRacket(scene, opt.gear?.racket || kit.trim) : null;
  const hand = N('hand_r');
  if (racket) { shadows.addShadowCaster(racket, true); racket.getChildMeshes().forEach(m => shadows.addShadowCaster(m)); }
  const gc = opt.gear?.glove || (opt.i ? [0.1, 0.22, 0.72] : [0.72, 0.07, 0.07]), gloves = boxe ? [makeGlove(scene, gc, opt.i + 'r'), makeGlove(scene, gc, opt.i + 'l')] : [];
  for (const g of gloves) { shadows.addShadowCaster(g, true); g.receiveShadows = true; }

  // l'état visible (mis à jour à chaque image depuis la simulation)
  const A = { root, nodes, G, racket, gloves, kit, scale, yaw: 0, spd: 0, gest: null, gT: 0, prepK: 0, toss: 0 };
  const W = {};
  A.set = (x, z, yaw, pitch = 0) => { root.position.set(x, 0, z); A.yaw = yaw; root.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, pitch, 0); };   // pitch : le corps penché (plongeon, nage)
  // les poids des boucles selon la vitesse (lissés pour ne pas sauter d'une animation à l'autre)
  // lx, lz : la vitesse (m/s) dans le repère du corps (x à droite, z devant) ; ready : en match (attente fléchie)
  A.loco = (lx, lz, ready, dt) => {
    const sp = Math.hypot(lx, lz); A.spd = sp;
    if (A.reactT > 0) { A.reactT -= dt; if (!A.emo && sp < 0.4) A.emo = A.reactN; }   // une réaction courte en cours de match, par-dessus ce que la vue demande
    const tw = Object.fromEntries(loops.map(k => [k, 0])), k = Math.min(1, Math.max(0, (sp - 0.15) / (boxe ? 0.5 : 1.2)));
    if (A.emo && !G[A.emo]) A.emo = null;   // une joie dont l'animation n'est pas chargée
    if (A.emo !== A.emoOn) { A.emoOn = A.emo; if (A.emo) goTo(G[A.emo], G[A.emo].from); }   // la joie ou la déception en fin de match, depuis le début
    if (A.emo) tw[A.emo] = 1;
    else tw[ready ? SET.ready : SET.idle] += 1 - k;
    if (k > 0 && !A.emo) {
      const f = Math.max(0, lz) / sp, b = Math.max(0, -lz) / sp, r = Math.max(0, lx) / sp, l = Math.max(0, -lx) / sp, n = f + b + r + l;
      const sprint = SET.sprint ? Math.min(1, Math.max(0, (lz - 4.8) / 1.5)) : 0, shuffle = SET.sl ? Math.min(1, Math.max(0, (3.2 - sp) / 1.2)) : 0;   // petits pas chassés de côté, course au-delà
      tw[SET.f] += k * f / n * (1 - sprint); if (SET.sprint) tw[SET.sprint] += k * f / n * sprint; tw[SET.b] += k * b / n;
      for (const [s, w] of [['r', r], ['l', l]]) { tw[SET[s]] += k * w / n * (1 - shuffle); if (SET.sl) tw[SET['s' + s]] += k * w / n * shuffle; }
    }
    for (const q of loops) { W[q] = (W[q] ?? (q === SET.idle ? 1 : 0)) + (tw[q] - (W[q] ?? 0)) * Math.min(1, dt * 10); G[q].setWeightForAllAnimatables(W[q] * (1 - A.aw)); }
    // la cadence suit la vitesse (course de l'animation : ~3,2 m/s en petite foulée, ~6,5 m/s en sprint, 2 m/s en pas chassés)
    const jr = Math.min(1.6, Math.max(0.7, sp / SET.v));
    const per = q => G[q].to - G[q].from;   // même durée de foulée pour toutes les directions : les pieds restent en phase dans les mélanges
    for (const q of new Set([SET.f, SET.b, SET.l, SET.r])) G[q].speedRatio = jr * per(q) / per(SET.f);
    if (SET.sprint) G[SET.sprint].speedRatio = Math.min(SET.sprMax || 1.3, Math.max(0.8, sp / 6.5));
    if (SET.sl) G[SET.sl].speedRatio = G[SET.sr].speedRatio = Math.min(1.8, Math.max(0.8, sp / 2));
  };
  // le geste par-dessus les animations : kind (fore, back, serve ; null = position d'attente), phase 0 → 1 → 2, w poids,
  // hit = l'endroit (monde) où la balle sera frappée : la main y amène le centre du tamis au moment du contact
  // le corps des coups (jambes, bassin, buste) : les animations Mixamo, arrêtées à l'image qui correspond à la phase du geste
  // [phase, image à 30 i/s] : 0 départ, 0,35 armé, 1 frappe, 2 fin (service : 0,55 bras armé en l'air, 0,8 raquette dans le dos)
  const BODY = { fore: ['MX_fore', [[0, 12], [0.35, 21], [1, 25], [2, 31]]], back: ['MX_back', [[0, 15], [0.35, 26], [1, 34], [2, 40]]],
    serve: ['MX_serve', [[0, 9], [0.3, 24], [0.55, 36], [0.8, 40], [1, 43], [1.4, 49], [2, 56]]] };
  for (const [n] of Object.values(BODY)) if (G[n]) { G[n].play(true); G[n].speedRatio = 0.001; G[n].setWeightForAllAnimatables(0); }   // en marche (une animation en pause ne compte pas dans le mélange), placée à chaque image
  const frameAt = (keys, ph) => { let i = 0; while (i < keys.length - 2 && ph > keys[i + 1][0]) i++;
    const [p0, f0] = keys[i], [p1, f1] = keys[i + 1], t = Math.max(0, Math.min(1, (ph - p0) / (p1 - p0))); return (f0 + (f1 - f0) * t) * 2; };   // 60 images/s chez Babylon
  A.bw = 0;
  // un geste joué depuis une animation (boxe : coups, garde, esquives, coups reçus, chute) : name à l'image fr (30 par seconde), poids w ;
  // l'ancien geste s'efface en douceur
  A.aw = 0; let actN = null, actOld = null, oldW = 0;
  for (const n of SET.acts || []) if (G[n]) { G[n].play(true); G[n].speedRatio = 0.001; G[n].setWeightForAllAnimatables(0); }
  A.act = (name, fr = 0, w = 1) => {
    if (name !== actN) { if (actN && G[actN]) { if (actOld && actOld !== name) G[actOld].setWeightForAllAnimatables(0); actOld = actN; oldW = A.aw; A.aw = 0; } actN = name; }
    if (actOld === name) actOld = null;
    oldW *= 0.72; if (actOld) { G[actOld].setWeightForAllAnimatables(oldW); if (oldW < 0.01) { G[actOld].setWeightForAllAnimatables(0); actOld = null; } }
    const tw = name && G[name] ? w : 0; A.aw += (tw - A.aw) * 0.45;
    if (name && G[name]) { G[name].setWeightForAllAnimatables(A.aw); goTo(G[name], fr * 2); }
    for (const q of loops) G[q].setWeightForAllAnimatables((W[q] ?? 0) * (1 - A.aw - (actOld ? oldW : 0)));
  };
  A.gesture = (kind, ph, w, toss = 0, hit = null, ready = 0) => {
    A.gest = kind; A.gPh = ph; A.gW = w; A.toss = toss; A.hit = hit; A.ready = ready;
    // pendant la course vers la balle les jambes courent ; le corps du coup prend tout dès la frappe
    const b = kind && BODY[kind] && G[BODY[kind][0]] ? w * (ph >= 0.9 || kind === 'serve' ? 1 : Math.max(0.3, 1 - (A.spd || 0) / 3)) : 0;
    A.bw += (b - A.bw) * 0.35;
    for (const [n, keys] of Object.values(BODY)) { const g = G[n]; if (!g) continue; const on = kind && BODY[kind][0] === n;
      g.setWeightForAllAnimatables(on ? A.bw : 0); if (on) goTo(g, frameAt(keys, ph)); }
    if (!SET.acts) for (const q of loops) G[q].setWeightForAllAnimatables((W[q] ?? 0) * (1 - A.bw));
  };
  A.look = 0;   // les épaules tournées en plus (rad) : le joueur court de côté en regardant le filet
  const sp = [N('spine_01'), N('spine_02'), N('spine_03')], ua = N('upperarm_r'), la = N('lowerarm_r'), hd = N('hand_r'), ual = N('upperarm_l'), lal = N('lowerarm_l'), hdl = N('hand_l');
  const legs = ['l', 'r'].map(s => [N('thigh_' + s), N('calf_' + s), N('foot_' + s)]), mid = N('middle_01_r'), midl = N('middle_01_l');
  const ixL = N('index_01_l'), pkL = N('pinky_01_l');
  const openH = [['r', hd], ['l', hdl]].map(([sd, h]) => [h, ['index', 'middle', 'ring', 'pinky'].map(f => [1, 2, 3].map(k => N(`${f}_0${k}_${sd}`)).filter(Boolean)), N('middle_01_' + sd)]);
  const fingers = ['index', 'middle', 'ring', 'pinky'].map(f => [1, 2, 3].map(k => N(`${f}_0${k}_r`)).filter(Boolean));
  const HS = (opt.femme ? 1.72 : 1.83) / 1.83;
  const toWorld = v => Vector3.TransformNormal(new Vector3(v[0], v[1], v[2]), Matrix.RotationY(A.yaw)).normalize();
  const toWorldP = v => root.position.add(Vector3.TransformNormal(new Vector3(v[0] * HS, v[1] * HS, v[2] * HS), Matrix.RotationY(A.yaw)));
  // la pose à la phase ph : courbe douce (Catmull-Rom) entre les images
  function sample(keys, ph) {
    let i = 0; while (i < keys.length - 2 && ph > keys[i + 1].p) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
    const t = Math.max(0, Math.min(1, (ph - k1.p) / Math.max(1e-3, k2.p - k1.p)));
    const cr = (a, b, c, d) => [0, 1, 2].map(j => 0.5 * ((2 * b[j]) + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t * t * t));
    const ln = (a, b) => [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t);
    return { h: cr(k0.h, k1.h, k2.h, k3.h), rk: ln(k1.rk, k2.rk), rn: ln(k1.rn, k2.rn), tw: k1.tw + (k2.tw - k1.tw) * t, c: k1.c + (k2.c - k1.c) * t, lh1: k1.lh, lh2: k2.lh, lt: t };
  }
  // le bras à deux os : l'épaule et le coude tournés pour que le poignet arrive en T, le coude du côté de pole
  function ik(a, b, c, T, pole, w) {
    if (w <= 0.001) return;
    const S0 = a.getAbsolutePosition(), E0 = b.getAbsolutePosition(), W0 = c.getAbsolutePosition();
    const l1 = E0.subtract(S0).length(), l2 = W0.subtract(E0).length();
    let D = T.subtract(S0); const d = Math.min(Math.max(D.length(), Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-3); D.normalize();
    const ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    let pp = pole.subtract(D.scale(Vector3.Dot(pole, D))); if (pp.length() < 1e-4) pp = toWorld([0, -1, 0]); pp.normalize();
    const E = S0.add(D.scale(l1 * ca)).add(pp.scale(l1 * sa)), Tc = S0.add(D.scale(d));
    aimBone(a, b, E.subtract(S0).normalize(), w); refresh(a);
    aimBone(b, c, Tc.subtract(b.getAbsolutePosition()).normalize(), w); refresh(b);
  }
  const frameOf = (rk, rn) => { const y = toWorld(rk); let z = toWorld(rn); z = z.subtract(y.scale(Vector3.Dot(z, y))).normalize(); return { y, z, x: Vector3.Cross(y, z).normalize() }; };
  let curl = 0;
  // le regard : A.gaze (un point du monde) ; le cou et la tête s'y tournent, en douceur, sans dépasser ce qu'un cou peut faire
  A.react = (good, sec = 1.8) => { const n = SET.emo?.[good ? 0 : 1]; if (n && G[n]) { A.reactN = n; A.reactT = sec; } };   // joie (good) ou déception, pendant sec secondes
  A.gaze = null; A.gazeW = 1; let gz = null, gzw = 0;
  const faceL = headN ? Vector3.TransformNormal(new Vector3(0, 0, 1), headN.getWorldMatrix().clone().invert()).normalize() : null;   // l'avant du visage, au repos (on regarde vers +z)
  function lookAt() {
    gzw += ((A.gaze && !A.emo ? A.gazeW : 0) - gzw) * 0.12; if (A.gaze) { if (!gz) gz = A.gaze.clone(); else gz.addInPlace(A.gaze.subtract(gz).scale(0.25)); }
    if (gzw < 0.02 || !gz || !faceL) return;
    refresh(headN); const F = Vector3.TransformNormal(faceL, headN.getWorldMatrix()).normalize(), D = gz.subtract(headN.getAbsolutePosition()).normalize();
    const ang = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(F, D)))); if (ang < 0.01) return;
    const t = Math.min(1, 1.15 / ang) * gzw, Dp = Vector3.Lerp(F, D, t).normalize();   // au plus ~65° de rotation
    const Dn = Vector3.Lerp(F, Dp, 0.4).normalize(), Rn = neck && rotBetween(F, Dn); if (Rn) { worldRot(neck, Rn); refresh(neck); }
    const F2 = Vector3.TransformNormal(faceL, headN.getWorldMatrix()).normalize(), Rh = rotBetween(F2, Dp); if (Rh) { worldRot(headN, Rh); refresh(headN); }
  }
  A.after = () => { after0(); lookAt(); };
  const after0 = () => {
    root.position.y = A.lift || 0; refresh(root);   // les os viennent d'être posés par les animations ; lift : hauteur du corps (ring, plongeoir, eau)
    if (boxe) { twistAll(A.look); reach(); fists(); placeGloves(); return; }
    if (!racket && !A.gest) { bend(); plantFeet(); twistAll(A.look); turnHead(); reach(); holdBall(); return; }
    const w = A.gW || 0, rw = A.gest ? w : A.ready;   // geste, ou position d'attente
    const pose = A.gest ? sample(STROKES[A.gest], A.gPh) : null;
    const P = pose && w > 0 ? { ...pose } : { ...READY, lh1: 'T', lh2: 'T', lt: 0 };
    if (pose && w < 1) {   // du geste vers l'attente
      const r = READY; P.h = P.h.map((v, j) => r.h[j] + (v - r.h[j]) * w); P.rk = P.rk.map((v, j) => r.rk[j] + (v - r.rk[j]) * w); P.rn = P.rn.map((v, j) => r.rn[j] + (v - r.rn[j]) * w); P.tw = r.tw + (P.tw - r.tw) * w; P.c = r.c + (P.c - r.c) * w;
    }
    const W = Math.max(rw, w);
    // les jambes : on plie en gardant les pieds au sol
    const bk = 1 - 0.7 * A.bw;   // l'animation du coup plie déjà les jambes et tourne déjà le buste
    const crouch = P.c * W * bk;
    if (crouch > 0.01) {
      const feet = legs.map(l => l[2].getAbsolutePosition().clone());
      root.position.y -= crouch * 0.14 * HS; refresh(root);
      legs.forEach((l, k) => ik(l[0], l[1], l[2], feet[k], toWorld([k ? 0.25 : -0.25, 0, 1]), 1));
      worldRot(sp[0], Matrix.RotationAxis(toWorld([1, 0, 0]), -0.18 * crouch)); refresh(sp[0]);   // le buste penché vers l'avant
    }
    // les épaules
    const tw = P.tw * W * bk + A.look;
    for (const s of sp) { twist(s, -tw / 3); refresh(s); }
    if (W <= 0.01) { holdRacket(toWorld(READY.rk), toWorld(READY.rn), 0); holdBall(); return; }
    // le poignet droit : la pose, déplacée pour que le tamis rencontre la balle au contact
    let H = toWorldP(P.h);
    if (A.hit && A.gest) {
      const bump = Math.max(0, 1 - Math.abs(A.gPh - 1) / 0.55), keys = STROKES[A.gest], kc = keys.find(k => k.p === 1);
      const sc = toWorldP(kc.h).add(toWorld(kc.rk).scale(RACKET_C + 0.07));
      let dlt = A.hit.subtract(sc); const L = dlt.length(); if (L > 0.75) dlt.scaleInPlace(0.75 / L);
      H = H.add(dlt.scale(bump * bump * (3 - 2 * bump) * w));
    }
    const anim = hd.getAbsolutePosition(); H = Vector3.Lerp(anim, H, W);
    const pole = A.gest === 'serve' ? toWorld([1, -0.4, -0.5]) : toWorld([0.5, -1, -0.45]);
    ik(ua, la, hd, H, pole, 1);
    const F = frameOf(P.rk, P.rn);
    // la main suit le manche : les doigts entourent la poignée
    if (mid) { aimBone(hd, mid, F.y.add(worldDir(la, hd)).normalize(), W); refresh(hd); }
    curl += (W - curl) * 0.3;
    for (const f of fingers) for (const b of f) { worldRot(b, Matrix.RotationAxis(F.z, 0.9 * curl)); refresh(b); }
    holdRacket(F.y, F.z, W);
    // la main gauche
    const g = racket ? racket.getAbsolutePosition() : H;
    const spot = m => m === 'T' ? g.add(F.y.scale(0.24)).add(F.z.scale(-0.02)) : m === 'G' ? g.add(F.y.scale(-0.075)) : m === 'B' ? H.add(toWorld([-0.2, 0.02, 0.06])) : null;
    const at = m => typeof m === 'string' ? spot(m) : toWorldP(m);
    let L = Vector3.Lerp(at(P.lh1), at(P.lh2), P.lt * P.lt * (3 - 2 * P.lt));
    if (A.gest && w < 1) L = Vector3.Lerp(spot('T'), L, w);
    if (A.gest === 'serve' && A.toss > 0 && A.gPh < 0.8) L = Vector3.Lerp(L, toWorldP([-0.12, 2.05, 0.32]), A.toss);
    ik(ual, lal, hdl, Vector3.Lerp(hdl.getAbsolutePosition(), L, W), toWorld([-0.5, -1, -0.4]), 1);
    const grip = (P.lt < 0.5 ? P.lh1 : P.lh2); if (racket && midl && typeof grip === 'string') { aimBone(hdl, midl, F.x.scale(-1), W * 0.8); refresh(hdl); }
    holdBall();
  };
  // la tête tournée en plus (rad, autour de la verticale) : l'archer de profil regarde sa cible
  const neck = N('neck_01');
  function turnHead() { const y = A.headYaw || 0; if (Math.abs(y) < 1e-3) return; if (neck) { twist(neck, y * 0.4); refresh(neck); } twist(headN, neck ? y * 0.6 : y); refresh(headN); }
  // A.feet = [[cible, poids, genou] pied gauche, [cible, poids, genou] pied droit] : les pieds posés où on veut (escrime)
  // le pied garde l'orientation que lui donnait l'animation (à plat), tourné en plus de f[3] radians autour de la verticale
  function plantFeet() { if (!A.feet) return; A.feet.forEach((f, k) => { const l = legs[k]; if (!f || !l[2] || f[1] <= 0) return;
    const R0 = l[2].getWorldMatrix().getRotationMatrix();
    ik(l[0], l[1], l[2], Vector3.Lerp(l[2].getAbsolutePosition(), f[0], f[1]), f[2], 1);
    const R1 = l[2].getWorldMatrix().getRotationMatrix(); R1.invert(); worldRot(l[2], R1.multiply(R0).multiply(Matrix.RotationY(f[3] || 0))); refresh(l[2]); }); }
  // A.bend (rad) : le buste penché en avant depuis les hanches (le billard), la tête qui se relève pour regarder devant
  function bend() { const b = A.bend || 0; if (b < 0.01 || !neck) return; const f = new Vector3(Math.sin(A.yaw), 0, Math.cos(A.yaw)), dir = a => new Vector3(f.x * Math.sin(a), Math.cos(a), f.z * Math.sin(a));
    aimBone(sp[0], sp[2], dir(b * 0.75), 1); refresh(sp[0]); aimBone(sp[2], neck, dir(b), 1); refresh(sp[2]); aimBone(neck, headN, dir(b * 0.35), 1); refresh(neck); }
  function twistAll(t) { if (Math.abs(t) < 1e-3) return; for (const s of sp) { twist(s, -t / 3); refresh(s); } }
  // boxe : chaque main peut être menée vers un point (le visage de l'autre pour un coup, son propre visage pour la garde) ;
  // A.hands = [[cible, poids, coude] main droite, [cible, poids, coude] main gauche], coude : direction du coude dans le repère du boxeur
  A.head = () => { refresh(headN); return headN.getAbsolutePosition().clone(); };
  function reach() {
    if (!A.hands) return;
    [[ua, la, hd], [ual, lal, hdl]].forEach(([a, b, c], k) => { const h = A.hands[k]; if (!h || h[1] <= 0.01) return; refresh(c);
      ik(a, b, c, Vector3.Lerp(c.getAbsolutePosition(), h[0], h[1]), toWorld(h[2]), 1); refresh(c); });
  }
  // la main disparaît dans le gant : l'os de la main (et donc les doigts) réduit à presque rien, le gant prend sa place
  function fists() { for (const h of [hd, hdl]) { h.scaling.setAll(0.05); refresh(h); } }
  // les gants : posés dans le monde au bout de chaque avant-bras
  function placeGloves() {
    [[hd, la], [hdl, lal]].forEach(([h, l], k) => { const g = gloves[k]; if (!g) return; refresh(h);
      const y = worldDir(l, h), x = Vector3.Cross(y, toWorld([0, 1, 0])).normalize(), z = Vector3.Cross(x, y).normalize();
      Quaternion.FromRotationMatrixToRef(Matrix.FromValues(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1), g.rotationQuaternion);
      g.position.copyFrom(h.getAbsolutePosition().add(y.scale(0.01))); g.scaling.setAll(HS); });
  }
  // la boule de bowling dans la main droite (A.hold : son maillage, posé par le jeu tant qu'elle n'est pas lâchée)
  function holdBall() {
    // A.fistL (archer) : la main gauche serrée autour de la poignée de l'arc ; A.palmL reçoit le centre de la paume, où poser la poignée
    if (A.fistL && midl && ixL && pkL) { refresh(hdl); const ax = ixL.getAbsolutePosition().subtract(pkL.getAbsolutePosition()).normalize();
      openH[1][1].forEach((f, k) => f.forEach(bn => { worldRot(bn, Matrix.RotationAxis(ax, A.fistL * (k === 0 ? 1.25 : 1.35))); refresh(bn); }));
      const m2 = openH[1][1][1][1]; A.palmL = midl.getAbsolutePosition().scale(0.6).add((m2 || midl).getAbsolutePosition().scale(0.4)); }   // le creux du poing, entre la paume et les doigts repliés
    // un ballon tenu à deux mains (basket) : entre les deux paumes, décalé de A.ballOff ; il suit donc toujours les mains
    // un basketteur tient le ballon doigts écartés : chaque phalange prolonge la paume, à peine courbée vers le ballon
    if (A.openHands) for (const [h, ch, m] of openH) { if (!m) continue; refresh(h); const y = m.getAbsolutePosition().subtract(h.getAbsolutePosition()).normalize();
      for (const f of ch) for (let k = 0; k + 1 < f.length; k++) { refresh(f[k]); aimBone(f[k], f[k + 1], y, 1); refresh(f[k]); refresh(f[k + 1]); } }
    if (A.ball && mid && midl) { refresh(hd); refresh(hdl); A.ball.position.copyFrom(mid.getAbsolutePosition().add(midl.getAbsolutePosition()).scale(0.5).add(A.ballOff || Vector3.Zero())); }
    if (!A.hold) return; refresh(hd);
    const y = worldDir(la, hd), m = mid ? mid.getAbsolutePosition() : hd.getAbsolutePosition().add(y.scale(0.08));
    A.hold.position.copyFrom(m.add(y.scale(0.03)).add(toWorld([0, 0, 1]).scale(0.05)));
  }
  // la raquette : posée dans le monde à chaque image (pas d'enfant d'un os : le squelette importé a un miroir)
  function holdRacket(y, z, w) {
    if (!racket) return;
    refresh(hd);
    const x = Vector3.Cross(y, z).normalize(), M = Matrix.FromValues(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1);
    Quaternion.FromRotationMatrixToRef(M, racket.rotationQuaternion);
    const wr = hd.getAbsolutePosition(), md = mid ? mid.getAbsolutePosition() : wr.add(y.scale(0.08));
    racket.position.copyFrom(wr.add(md.subtract(wr).scale(0.75)));   // la poignée au creux de la main
  }
  A.racketTip = () => racket ? Vector3.TransformCoordinates(new Vector3(0, RACKET_C, 0), racket.getWorldMatrix()) : root.position;
  A.dispose = () => { racket?.dispose(false, true); for (const g of gloves) g.dispose(false, true); root.dispose(false, true); for (const g of Object.values(G)) g.dispose(); };
  return A;
}
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
