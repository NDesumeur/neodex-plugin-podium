// Le public : des milliers de vraies personnes (assets/public.bin, fait par tools/public.py), chacune avec sa peau, ses cheveux et ses
// habits. Trois poses par personne (assise, mains jointes, debout bras levés) mélangées par la carte graphique : il applaudit et se lève.
import { Vector3, Color3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';

const PAL = (n, l) => `const vec3 ${n}[${l.length}] = vec3[${l.length}](${l.map(c => `vec3(${c.map(v => v.toFixed(3)).join(',')})`).join(',')});`;
const SKINS = [[0.9, 0.72, 0.6], [0.83, 0.63, 0.5], [0.7, 0.5, 0.37], [0.5, 0.34, 0.24], [0.34, 0.23, 0.17]];
const HAIRS = [[0.07, 0.055, 0.05], [0.16, 0.1, 0.065], [0.3, 0.2, 0.12], [0.55, 0.42, 0.26], [0.5, 0.49, 0.48]];
const PANTS = [[0.13, 0.17, 0.27], [0.22, 0.28, 0.38], [0.09, 0.09, 0.1], [0.42, 0.37, 0.3], [0.25, 0.25, 0.27]];
// des habits de tous les jours : beaucoup de sombre, de gris et de blanc, peu de couleurs vives
const SHIRTS = [[0.1, 0.1, 0.115], [0.82, 0.82, 0.8], [0.14, 0.19, 0.32], [0.34, 0.35, 0.37], [0.55, 0.56, 0.57], [0.07, 0.07, 0.08], [0.48, 0.12, 0.12], [0.66, 0.58, 0.46], [0.2, 0.29, 0.22], [0.36, 0.47, 0.6], [0.88, 0.87, 0.84], [0.3, 0.2, 0.15], [0.72, 0.16, 0.14], [0.2, 0.3, 0.58]];

class Fans extends MaterialPluginBase {
  constructor(mat, u) { super(mat, 'PodFans', 200, { PODFANS: false }); this.u = u; this._enable(true); }
  prepareDefines(defines) { defines.PODFANS = true; }
  getClassName() { return 'PodFans'; }
  getAttributes(a) { a.push('pos1', 'pos2', 'nrm2', 'zone', 'fanA', 'fanB'); }
  getUniforms() { return { ubo: [{ name: 'fanU', size: 4, type: 'vec4' }], vertex: 'uniform vec4 fanU;' }; }
  bindForSubMesh(ub) { const u = this.u; ub.updateFloat4('fanU', u.t, u.ex, u.dim, 0); }
  getCustomCode(type) {
    if (type === 'vertex') return {
      // zone : partie du corps, ombre peinte ; fanA : maillot et phase ; fanB : peau, cheveux, pantalon, style
      CUSTOM_VERTEX_DEFINITIONS: `attribute vec3 pos1; attribute vec3 pos2; attribute vec3 nrm2; attribute vec2 zone; attribute vec4 fanA; attribute vec4 fanB; varying vec3 vFan; varying vec2 vFanS;
        ${PAL('SK', SKINS)} ${PAL('HR', HAIRS)} ${PAL('PT', PANTS)}`,
      CUSTOM_VERTEX_UPDATE_POSITION: `float fr = fract(fanA.w * 7.31), fst = smoothstep(0.0, 0.2, fanU.y - 0.28 - fr * 0.6);
        float fcl = smoothstep(0.0, 0.1, fanU.y - 0.04 - fr * 0.25) * (0.84 + 0.16 * sin(fanU.x * (19.0 + fr * 6.0) + fanA.w));
        fst *= 0.94 + 0.06 * sin(fanU.x * (7.0 + fr * 3.0) + fanA.w);
        positionUpdated = mix(mix(positionUpdated, pos1, fcl), pos2, fst);
        positionUpdated.x += sin(fanU.x * 0.7 + fanA.w) * 0.016 * positionUpdated.y; positionUpdated.z += sin(fanU.x * 0.43 + fanA.w * 3.0) * 0.025 * positionUpdated.y;`,
      CUSTOM_VERTEX_UPDATE_NORMAL: 'normalUpdated = mix(normalUpdated, nrm2, fst);',
      CUSTOM_VERTEX_MAIN_END: `int fz = int(zone.x + 0.5); float lng = step(0.55, fanB.w);
        vec3 sk = SK[int(fanB.x)], top = fanA.rgb;
        vFan = fz == 0 ? sk * zone.y : fz == 1 ? top : fz == 2 ? PT[int(fanB.z)] : fz == 3 ? HR[int(fanB.y)] : fz == 4 ? vec3(fr > 0.5 ? 0.7 : 0.08) : fz == 5 ? vec3(0.12) : mix(sk, top, lng);
        vFan *= mix(0.3, 1.0, smoothstep(0.0, 0.95, positionUpdated.y)) * fanU.z;   // plus sombre entre les rangs
        vFanS = vec2((fz == 1 || (fz == 6 && lng > 0.5)) && fract(fanB.w * 9.7) > 0.82 ? 1.0 : 0.0, position.y);`,
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying vec3 vFan; varying vec2 vFanS;',
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{ float st = step(0.9, vFanS.x) * step(0.55, fract(vFanS.y * 11.0)); surfaceAlbedo = toLinearSpace(mix(vFan, vec3(0.75) * max(vFan.r, 0.35), st)); }`,
    };
  }
}

// les personnes du fichier : [{ sex, lod, données de sommets }]
function people(bytes) {
  const b = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), n = new DataView(b).getUint32(0, true), o = 4 + n;
  return JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))).map(({ lod, nv, ni, at }) => {
    let p = o + at; const f = (A, len, k) => { const a = Float32Array.from(new A(b, p, len), v => v / k); p += a.length * A.BYTES_PER_ELEMENT; return a; };
    const pos = [0, 1, 2].map(() => f(Int16Array, nv * 3, 10000)), ind = new Uint16Array(b, p, ni); p += ni * 2;
    const nrm = [0, 1, 2].map(() => f(Int8Array, nv * 3, 127)), z = f(Uint8Array, nv, 1), s = f(Uint8Array, nv, 150), zone = new Float32Array(nv * 2);
    for (let i = 0; i < nv; i++) { zone[i * 2] = z[i]; zone[i * 2 + 1] = s[i]; }
    return { lod, pos, nrm, ind, zone };
  });
}

// seats : [x, y, z, rotation] (le milieu du bord avant de la marche) ; n : combien de spectateurs au plus, near : combien en détail
// (les plus proches du terrain) ; seatCol : la couleur des sièges ; dim : la lumière sur le public (1 en plein jour)
export function makeCrowd(st, seats, { n, near }, seatCol, dim = 1) {
  const { scene } = st, u = { t: 0, ex: 0, dim }, meshes = [], BACK = 0.2;   // reculé sur la marche : les pieds tiennent devant
  const add = m => { m.receiveShadows = true; m.metadata = { flat: 1 }; meshes.push(m); return m; };   // flat : pas dans l'occlusion ambiante, qui ne connaît que la pose assise
  let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // le siège : assise, dossier un peu penché, pied
  const part = (w, h, d, y, z, rx = 0) => { const b = MeshBuilder.CreateBox('s', { width: w, height: h, depth: d }, scene); b.position.set(0, y, z); b.rotation.x = rx; return b; };
  const seat = Mesh.MergeMeshes([part(0.46, 0.05, 0.42, 0.41, 0.04), part(0.46, 0.44, 0.04, 0.66, -0.19, -0.14), part(0.08, 0.4, 0.2, 0.2, -0.05)], true); seat.name = 'seat';
  const seatMat = new PBRMaterial('seatMat', scene); seatMat.albedoColor = Color3.White().scale(dim); seatMat.roughness = 0.5; seatMat.metallic = 0; seat.material = seatMat;
  const sm = new Float32Array(seats.length * 16), sc = new Float32Array(seats.length * 4), fans = [], One = new Vector3(1, 1, 1);
  seats.forEach(([x, y, z, ry], i) => { const px = x - Math.sin(ry) * BACK, pz = z - Math.cos(ry) * BACK;
    Matrix.Compose(One, Quaternion.FromEulerAngles(0, ry, 0), new Vector3(px, y, pz)).copyToArray(sm, i * 16);
    const k = 0.85 + R() * 0.2; sc.set([seatCol[0] * k, seatCol[1] * k, seatCol[2] * k, 1], i * 4);
    if (R() < Math.min(0.93, n / seats.length)) fans.push({ x: px, y, z: pz, ry: ry + (R() - 0.5) * 0.4 }); });
  seat.thinInstanceSetBuffer('matrix', sm, 16, true); seat.thinInstanceSetBuffer('color', sc, 4, true); add(seat);

  const mat = new PBRMaterial('fanMat', scene); mat.roughness = 0.8; mat.metallic = 0; mat.backFaceCulling = false; new Fans(mat, u);   // les cheveux longs sont des mèches sans épaisseur
  const P = people(st.people), lods = [0, 1].map(l => P.filter(p => p.lod === l)), groups = new Map(P.map(p => [p, []]));
  fans.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).forEach((F, i) => { const L = lods[i < near ? 0 : 1]; groups.get(L[(R() * L.length) | 0]).push(F); });
  const pick = l => l[(R() * l.length) | 0];
  for (const [p, list] of groups) if (list.length) {
    const m = new Mesh('fan', scene), vd = new VertexData(); vd.positions = p.pos[0]; vd.normals = p.nrm[0]; vd.indices = p.ind; vd.applyToMesh(m);
    m.setVerticesData('pos1', p.pos[1], false, 3); m.setVerticesData('pos2', p.pos[2], false, 3); m.setVerticesData('nrm2', p.nrm[2], false, 3); m.setVerticesData('zone', p.zone, false, 2);
    const M = new Float32Array(list.length * 16), A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4);
    list.forEach((F, i) => { const s = 0.93 + R() * 0.13, w = s * (0.84 + R() * 0.16);
      Matrix.Compose(new Vector3(w, s, w), Quaternion.FromEulerAngles(0, F.ry, 0), new Vector3(F.x, F.y, F.z)).copyToArray(M, i * 16);
      A.set([...pick(SHIRTS).map(c => c * (0.85 + R() * 0.25)), R() * 6.28], i * 4); B.set([(R() ** 1.4 * 5) | 0, (R() ** 1.3 * 5) | 0, (R() * 5) | 0, R()], i * 4); });
    m.thinInstanceSetBuffer('matrix', M, 16, true); m.thinInstanceSetBuffer('fanA', A, 4, true); m.thinInstanceSetBuffer('fanB', B, 4, true); m.material = mat; add(m);
  }
  let goal = 0;
  return {
    cheer(k) { goal = Math.max(goal, k); },
    update(dt) { u.t = (u.t + dt) % 3600; goal = Math.max(0, goal - dt * 0.28); u.ex += (goal - u.ex) * Math.min(1, dt * 5); },   // il se lève en un instant et se rassoit peu à peu
    show(on) { for (const m of meshes) m.setEnabled(on); },
  };
}
