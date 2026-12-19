// Transfère des animations Mixamo (FBX sans peau, squelette « mixamorig ») sur le squelette des personnages Quaternius
// et les écrit dans assets/mouvements.glb (les mêmes noms d'os que anims.glb : le jeu les relie à chaque sportif par le nom).
// Méthode : pour chaque os, la rotation dans le monde depuis la pose en T de Mixamo est appliquée à la pose en T du personnage
// (après avoir aligné la direction de chaque os dans les deux poses en T). Le bassin suit la hauteur, à l'échelle des jambes.
// node tools/mixamo.mjs <dossier des .fbx> <UAL1_Standard.glb>
// shortcut: three.js est pris dans le dossier de Rupture (outil de développement seulement) ; l'ajouter ici s'il disparaît.
import fs from 'fs';
import path from 'path';
const T = new URL('../../neodex-plugin-rupture/node_modules/three/', import.meta.url).href;
globalThis.self = globalThis; globalThis.window = globalThis;
const THREE = await import(T + 'build/three.module.js');
const { FBXLoader } = await import(T + 'examples/jsm/loaders/FBXLoader.js');
const [, , DIR, UAL, NAME = 'mouvements'] = process.argv;
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, '')), '../assets/' + NAME + '.glb');
const FPS = 30;

const MAP = { Hips: 'pelvis', Spine: 'spine_01', Spine1: 'spine_02', Spine2: 'spine_03', Neck: 'neck_01', Head: 'Head' };
for (const [s, d] of [['Left', 'l'], ['Right', 'r']]) Object.assign(MAP, { [s + 'Shoulder']: 'clavicle_' + d, [s + 'Arm']: 'upperarm_' + d, [s + 'ForeArm']: 'lowerarm_' + d, [s + 'Hand']: 'hand_' + d, [s + 'UpLeg']: 'thigh_' + d, [s + 'Leg']: 'calf_' + d, [s + 'Foot']: 'foot_' + d, [s + 'ToeBase']: 'ball_' + d });
const CHILD = { pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'Head', Head: null };   // l'os suivant, pour la direction
for (const d of ['l', 'r']) Object.assign(CHILD, { ['clavicle_' + d]: 'upperarm_' + d, ['upperarm_' + d]: 'lowerarm_' + d, ['lowerarm_' + d]: 'hand_' + d, ['hand_' + d]: 'middle_01_' + d, ['thigh_' + d]: 'calf_' + d, ['calf_' + d]: 'foot_' + d, ['foot_' + d]: 'ball_' + d, ['ball_' + d]: null });
const SCHILD = n => { const s = Object.keys(MAP).find(k => MAP[k] === n); const c = CHILD[n]; if (!c) return null; const sc = Object.keys(MAP).find(k => MAP[k] === c); return sc || (c.startsWith('middle_01_') ? (n.endsWith('_l') ? 'LeftHandMiddle1' : 'RightHandMiddle1') : null); };

// ——— le squelette cible (glb) ———
const gb = fs.readFileSync(UAL), jl = gb.readUInt32LE(12), J = JSON.parse(gb.slice(20, 20 + jl)), BIN = gb.slice(20 + jl + 8);
const acc = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], o = (v.byteOffset || 0) + (a.byteOffset || 0);
  const f = new Float32Array(a.count * n); for (let k = 0; k < f.length; k++) f[k] = BIN.readFloatLE(o + k * 4); return f; };
const nodes = J.nodes.map(n => { const o = new THREE.Object3D(); o.name = n.name; if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); return o; });
J.nodes.forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
const top = new THREE.Object3D(); for (const i of J.scenes[0].nodes) top.add(nodes[i]);
const byName = new Map(nodes.map(o => [o.name, o]));
// la pose en T du personnage : la première image de l'animation A_TPose
const tp = J.animations.find(a => a.name === 'A_TPose');
for (const c of tp.channels) { const s = tp.samplers[c.sampler], v = acc(s.output), o = nodes[c.target.node];
  if (c.target.path === 'rotation') o.quaternion.fromArray(v, 0); else if (c.target.path === 'translation') o.position.fromArray(v, 0); else if (c.target.path === 'scale') o.scale.fromArray(v, 0); }
top.updateMatrixWorld(true);
const wq = o => o.getWorldQuaternion(new THREE.Quaternion()), wp = o => o.getWorldPosition(new THREE.Vector3());
const tT = {}; for (const n of Object.values(MAP)) tT[n] = { q: wq(byName.get(n)), p: wp(byName.get(n)), lq: byName.get(n).quaternion.clone(), lp: byName.get(n).position.clone() };

// ——— la source (Mixamo) ———
const loadFbx = f => { const b = fs.readFileSync(f); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
const pose = (g, clip, t) => { const m = new THREE.AnimationMixer(g); if (clip) { m.clipAction(clip).play(); m.setTime(t); } g.updateMatrixWorld(true); return m; };
const S0 = loadFbx(path.join(DIR, 'tpose.fbx')); pose(S0, S0.animations[0], 0);
const sb = (g, n) => g.getObjectByName('mixamorig' + n);
const sT = {}; for (const s of Object.keys(MAP)) sT[s] = { q: wq(sb(S0, s)), p: wp(sb(S0, s)) };
// les deux personnages regardent-ils du même côté ? (la main gauche du même côté en x)
const flip = Math.sign(sT.LeftHand.p.x - sT.RightHand.p.x) !== Math.sign(tT.hand_l.p.x - tT.hand_r.p.x);
const F = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), flip ? Math.PI : 0), Fi = F.clone().invert();
// l'alignement de chaque os : la rotation qui amène la direction de l'os (pose en T du personnage) sur celle de Mixamo
const dirT = n => { const c = CHILD[n] && byName.get(CHILD[n]); return c ? wp(c).sub(tT[n].p).normalize() : null; };
const dirS = s => { const c = SCHILD(MAP[s]); return c ? wp(sb(S0, c)).sub(sT[s].p).applyQuaternion(F).normalize() : null; };
const ALIGN = {}; for (const s of Object.keys(MAP)) { const a = dirT(MAP[s]), b = dirS(s); ALIGN[s] = a && b && !/Hips|Spine|Neck|Head/.test(s) ? new THREE.Quaternion().setFromUnitVectors(a, b) : new THREE.Quaternion(); }
const legT = tT.pelvis.p.y - tT.foot_l.p.y, legS = sT.Hips.p.y - sT.LeftFoot.p.y, K = legT / legS;
console.log('regard inversé :', flip, '· jambes', legT.toFixed(3), 'm /', legS.toFixed(1), '→ échelle', K.toFixed(4));
const ORDER = []; byName.get('pelvis').traverse(o => { const s = Object.keys(MAP).find(k => MAP[k] === o.name); if (s) ORDER.push(s); });

// ——— chaque animation ———
const clips = [];
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.fbx') && f !== 'tpose.fbx').sort()) {
  const key = f.replace(/\.fbx$/, ''), g = loadFbx(path.join(DIR, f)), clip = g.animations[0];
  const nF = Math.max(2, Math.round(clip.duration * FPS) + 1), tracks = Object.fromEntries(ORDER.map(s => [s, []])), hipT = [];
  for (let k = 0; k < nF; k++) {
    pose(g, clip, Math.min(clip.duration, k / FPS));
    // remettre la cible en pose en T, puis poser chaque os (les parents d'abord)
    for (const s of ORDER) { const o = byName.get(MAP[s]); o.quaternion.copy(tT[MAP[s]].lq); o.position.copy(tT[MAP[s]].lp); }
    top.updateMatrixWorld(true);
    for (const s of ORDER) {
      const o = byName.get(MAP[s]), D = wq(sb(g, s)).multiply(sT[s].q.clone().invert());   // Δ = Q(t)·Q_T⁻¹, dans le monde
      const want = F.clone().multiply(D).multiply(Fi).multiply(ALIGN[s]).multiply(tT[MAP[s]].q);   // W = F·Δ·F⁻¹ · alignement · W_T
      const pw = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); o.quaternion.copy(pw.multiply(want)); o.updateMatrixWorld(true);
      tracks[s].push(...o.quaternion.toArray());
    }
    if (process.env.TRACE === key && k % 2 === 0) { const r = v => v.toArray().map(x => x.toFixed(2)).join(' '), pl = wp(byName.get('pelvis')); console.log(k, 'D', r(wp(byName.get('hand_r')).sub(pl)), 'G', r(wp(byName.get('hand_l')).sub(pl)), 'tête', r(wp(byName.get('Head')).sub(pl))); }
    hipT.push(wp(sb(g, 'Hips')).sub(sT.Hips.p).applyQuaternion(F).multiplyScalar(K));
  }
  // sur place : le déplacement au sol vient de la simulation, on enlève la dérive (ligne droite de la première à la dernière image)
  const a = hipT[0].clone(), b = hipT[nF - 1].clone(), pel = byName.get('pelvis');
  hipT.splice(0, nF, ...hipT.flatMap((h, k) => { const t = k / (nF - 1); h.x -= a.x + (b.x - a.x) * t; h.z -= a.z + (b.z - a.z) * t;
    const lp = pel.parent.worldToLocal(tT.pelvis.p.clone().add(h)); return [lp.x, lp.y, lp.z]; }));
  clips.push({ name: 'MX_' + key, nF, tracks, hipT });
  console.log(key, (nF / FPS).toFixed(2) + ' s', 'vitesse x/z', ((b.x - a.x) / clip.duration).toFixed(2), ((b.z - a.z) / clip.duration).toFixed(2), 'm/s');
}

// ——— l'écriture du glb : les nœuds du squelette (sans maillage) et les animations ———
const out = { asset: { version: '2.0', generator: 'podium mixamo.mjs' }, scene: 0, scenes: [{ nodes: J.scenes[0].nodes }],
  nodes: J.nodes.map(n => { const o = { name: n.name }; for (const k of ['translation', 'rotation', 'scale', 'children']) if (n[k]) o[k] = n[k]; return o; }),
  accessors: [], bufferViews: [], buffers: [], animations: [] };
const chunks = []; let off = 0;
const put = (arr, type) => { const b = Buffer.from(new Float32Array(arr).buffer); out.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length }); chunks.push(b); off += b.length;
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type], a = { bufferView: out.bufferViews.length - 1, componentType: 5126, count: arr.length / n, type };
  if (type === 'SCALAR') { a.min = [Math.min(...arr)]; a.max = [Math.max(...arr)]; } out.accessors.push(a); return out.accessors.length - 1; };
const idx = n => J.nodes.findIndex(x => x.name === n);
for (const c of clips) {
  const time = put(Array.from({ length: c.nF }, (_, k) => k / FPS), 'SCALAR'), A = { name: c.name, samplers: [], channels: [] };
  for (const s of ORDER) { A.samplers.push({ input: time, output: put(c.tracks[s], 'VEC4'), interpolation: 'LINEAR' }); A.channels.push({ sampler: A.samplers.length - 1, target: { node: idx(MAP[s]), path: 'rotation' } }); }
  A.samplers.push({ input: time, output: put(c.hipT, 'VEC3'), interpolation: 'LINEAR' }); A.channels.push({ sampler: A.samplers.length - 1, target: { node: idx('pelvis'), path: 'translation' } });
  out.animations.push(A);
}
const bin = Buffer.concat(chunks); out.buffers.push({ byteLength: bin.length });
let js = Buffer.from(JSON.stringify(out)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
const binP = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
const hdr = Buffer.alloc(12); hdr.writeUInt32LE(0x46546C67, 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(12 + 8 + js.length + 8 + binP.length, 8);
const ch = (b, t) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(t, 4); return Buffer.concat([h, b]); };
fs.writeFileSync(OUT, Buffer.concat([hdr, ch(js, 0x4E4F534A), ch(binP, 0x004E4942)]));
console.log('écrit', OUT, (fs.statSync(OUT).size / 1024).toFixed(0), 'Ko');
