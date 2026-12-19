// Le billard à l'écran : le joueur penché sur la table, la main gauche posée en pont sur le tapis, la queue qui recule quand on
// tient A et part d'un coup ; l'autre attend debout, sa queue à la main. Le guide : la ligne de la blanche jusqu'à la bille touchée,
// la bille fantôme, puis la direction que prendra la bille touchée (et celle de la blanche). La caméra est derrière la blanche
// pour viser, puis au-dessus de la table pendant que ça roule.
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { clamp, lerp } from '../core.js';
import { B, firstHit, group, onTable } from './sim.js';
import { TY } from '../render/table.js';

const CUE = 1.47, UP = new Vector3(0, 1, 0);
export function makePoolView(K) {
  const { audio, tr, $, scene } = K, table = K.table;
  const pbr = (n, c, r = 0.5, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // la queue : procédé bleu, virole blanche, flèche en érable clair, talon foncé avec sa poignée ; z vers la pointe, l'origine au bout
  const maple = pbr('cueMaple', [0.86, 0.7, 0.46], 0.3), butt = pbr('cueButt', [0.16, 0.05, 0.03], 0.25), wrap = pbr('cueWrap', [0.04, 0.04, 0.045], 0.7), white = pbr('cueFer', [0.95, 0.95, 0.92], 0.3), tipM = pbr('cueTip', [0.15, 0.3, 0.6], 0.9);
  const part = (d0, d1, z0, z1, m) => { const c = MeshBuilder.CreateCylinder('cue', { diameterTop: d1, diameterBottom: d0, height: z1 - z0, tessellation: 14 }, scene); c.rotation.x = Math.PI / 2; c.position.z = -(z0 + z1) / 2; c.bakeCurrentTransformIntoVertices(); c.material = m; return c; };
  const mkCue = k => { const parts = [part(0.0125, 0.0125, 0, 0.008, tipM), part(0.013, 0.0128, 0.008, 0.03, white), part(0.021, 0.013, 0.03, 0.74, maple), part(0.028, 0.021, 0.74, 1.0, butt), part(0.03, 0.028, 1.0, 1.3, wrap), part(0.031, 0.03, 1.3, CUE, butt)];
    const m = Mesh.MergeMeshes(parts, true, true, undefined, false, true); m.name = 'cue' + k; m.rotationQuaternion = new Quaternion(); K.st.shadows.addShadowCaster(m); return m; };
  const cues = [mkCue(0), mkCue(1)];
  // le guide
  const gm = new StandardMaterial('poolGuide', scene); gm.emissiveColor = new Color3(1, 1, 1); gm.disableLighting = true; gm.alpha = 0.75;
  const gm2 = new StandardMaterial('poolGuide2', scene); gm2.emissiveColor = new Color3(1, 0.85, 0.3); gm2.disableLighting = true; gm2.alpha = 0.8;
  const strip = (n, m) => { const s = MeshBuilder.CreateGround(n, { width: 1, height: 0.004 }, scene); s.material = m; s.isPickable = false; return s; };
  const g1 = strip('pg1', gm), g2 = strip('pg2', gm2), g3 = strip('pg3', gm);
  const ghost = MeshBuilder.CreateTorus('pGhost', { diameter: B.R * 2, thickness: 0.003, tessellation: 24 }, scene); ghost.material = gm;
  const setStrip = (s, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); s.setEnabled(L > 0.005); s.position.set((x0 + x1) / 2, TY + 0.002, (z0 + z1) / 2); s.scaling.x = L; s.rotation.y = -Math.atan2(dz, dx); };
  const own = [...cues, g1, g2, g3, ghost];
  // le panneau : la force (la queue qui recule), l'effet (où la queue touche la blanche), la famille à rentrer
  const hud = document.createElement('div'); hud.className = 'pdPool';
  hud.innerHTML = '<div class="pw"><i></i></div><div class="sp"><b></b></div><em></em>';
  $('pdPow').parentNode.appendChild(hud); const pwI = hud.querySelector('.pw i'), spB = hud.querySelector('.sp b'), hT = hud.querySelector('em');
  let camInit = true, thrust = 0, lastAim = 0;
  const camPos = new Vector3(), camTgt = new Vector3();
  const COLS = ['', '#f2c418', '#1d4fb8', '#d3261c', '#5a2c8c', '#f07a12', '#17803d', '#7a1b1b'];
  const dot = n => `<i class="${n > 8 ? 'st' : ''}" style="--c:${n === 8 ? '#111' : COLS[n > 8 ? n - 8 : n]}">${n}</i>`;

  const V = {
    id: 'pool', look: 'pool', ath: { sport: 'pool' },
    show(on) { table.show(on); for (const m of own) m.setEnabled(on); hud.classList.remove('on'); if (!on) K.ath?.forEach(A => A.root.setEnabled(true)); },
    snap: S => ({ b: S.balls.map(b => ({ x: b.x, z: b.z })), aim: S.aim }),
    hint: pad => pad ? tr('Stick : viser (LB pour finement) · maintiens A pour reculer la queue, relâche pour jouer · B : effet · X/Y : toute la table')
      : `←→ ${tr('viser')} (<kbd>Maj</kbd> ${tr('finement')}) · ${tr('maintiens')} <kbd>Espace</kbd> ${tr('pour la force, relâche pour jouer')} · <kbd>K</kbd> ${tr('effet')} · <kbd>C</kbd> ${tr('toute la table')}`,
    score(S) {
      const row = i => { const g = S.grp[i], left = g < 0 ? [] : S.balls.filter(b => !b.in && group(b.n) === g).map(b => b.n).sort((a, c) => a - c);
        return `<tr><th class="n">${K.esc(K.names[i])}${S.cur === i && S.phase !== 'over' ? ' ●' : ''}</th><td class="pdBalls">${g < 0 ? `<span>${S.open ? tr('table ouverte') : ''}</span>` : left.length ? left.map(dot).join('') : dot(8)}</td><td class="tot">${S.P[i].wins}</td></tr>`; };
      return `<table class="pdBowl pdPl">${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; },
    end: S => ({ line: `${S.P[0].wins} – ${S.P[1].wins}`, rows: [[tr('Manches'), S.P.map(p => p.wins)], [tr('Billes rentrées'), S.P.map(p => p.pots)], [tr('Coups joués'), S.P.map(p => p.shots)], [tr('Fautes'), S.P.map(p => p.fouls)]] }),
  };
  V.pad = 'abc';
  V.tuto = [['<div class="btn">←→</div>', 'Vise avec le stick (ou les flèches). Maintiens LB (ou Maj) pour viser finement. Le guide montre la bille touchée et où elle partira.'],
    ['<div class="btn">A</div>', 'Maintiens A (ou Espace) : la queue recule, la force monte. Relâche pour jouer. Doucement pour placer, fort pour la casse.'],
    ['<div class="btn">B</div>', 'B (ou K) change l\'effet : coulé (la blanche suit), rétro (elle revient), ou rien. Le point sur la bille blanche le montre.'],
    ['<div class="btn">X</div>', 'X ou Y (ou C) : la table entière vue d\'en haut, pour voir tout le jeu. Encore une fois pour revenir derrière la queue.']];
  V.help = 'La première bille rentrée donne ta famille : pleines (1 à 7) ou rayées (9 à 15). Rentre-les toutes, puis la noire. Tant que tu rentres une de tes billes, tu rejoues. Faute (blanche rentrée, aucune bille touchée, mauvaise bille touchée en premier) : l\'autre place la blanche où il veut. La noire trop tôt : manche perdue.';
  V.event = (S, e) => {
    const who = i => K.names[i]?.split(' ·')[0];
    if (e.t === 'shot') { thrust = 1; audio.cue(e.p); }
    else if (e.t === 'clack') audio.clack(e.k);
    else if (e.t === 'rail') audio.cushion(e.k);
    else if (e.t === 'pot') { audio.pocket(); if (e.n === 0) K.feel(tr('La blanche est rentrée'), '', 'bad'); else if (e.n !== 8) K.feel(String(e.n), '', 'top'); }
    else if (e.t === 'group') { K.call(who(e.i), e.g ? tr('joue les rayées') : tr('joue les pleines'), 1500); K.refresh(); }
    else if (e.t === 'foul') { K.call(tr('Faute'), e.why === 'scratch' ? tr('blanche rentrée : bille en main') : e.why === 'none' ? tr('aucune bille touchée : bille en main') : tr('mauvaise bille touchée : bille en main'), 1700); camInit = true; K.refresh(); }
    else if (e.t === 'again') { if (e.n > 1) K.feel(tr('Deux d\'un coup !'), '', 'top'); K.refresh(); }
    else if (e.t === 'turn') { camInit = true; K.refresh(); }
    else if (e.t === 'frame') { K.call(who(e.i), e.how === 'black' ? tr('rentre la noire') : e.how === 'black-early' ? tr('gagne : la noire est tombée trop tôt') : tr('gagne : la blanche a suivi la noire'), 2200); audio.applause(1.1, 3); table.cheer(0.8); K.refresh(); }
    else if (e.t === 'next') { camInit = true; K.refresh(); K.call(tr('Manche') + ' ' + (e.frame + 1), who(e.i) + ' ' + tr('casse'), 1500); }
    else if (e.t === 'over') { K.call(who(e.w), tr('remporte la partie'), 2400); audio.applause(1.6, 5); table.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => table.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; table.update(dt); for (const m of own) m.setEnabled(false); hud.classList.remove('on');
    K.cam.fov = 0.8; K.cam.position.set(Math.sin(t * 0.1) * 3.2, TY + 1.6, -Math.cos(t * 0.1) * 2.4); K.cam.setTarget(new Vector3(0, TY, 0));
    ath.forEach((A, i) => { A.root.setEnabled(true); A.bend = 0; A.emo = null; A.hands = null; A.feet = null; A.lift = 0; A.set(i ? 1.7 : -1.7, i ? 0.9 : -0.9, i ? -2.2 : 0.9); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  // où se tient le tireur : derrière la blanche, sur la ligne de visée, hors de la table
  function stance(c, dx, dz) {
    const X = B.L / 2 + 0.33, Z = B.W / 2 + 0.33; let t = 0.95;
    for (let k = 0; k < 40 && Math.abs(c.x - dx * t) < X && Math.abs(c.z - dz * t) < Z; k++) t += 0.05;
    return t;
  }
  V.draw = (S, prev, al, dt) => {
    const live = S.balls.map((b, k) => { const q = prev?.b?.[k]; return q && S.phase === 'roll' ? { ...b, x: lerp(q.x, b.x, al), z: lerp(q.z, b.z, al) } : b; });
    table.setBalls(live);
    const c = live[0], aim = S.phase === 'roll' ? lastAim : (prev ? prev.aim + (S.aim - prev.aim) * al : S.aim); if (S.phase !== 'roll') lastAim = aim;
    const dx = Math.cos(aim), dz = Math.sin(aim), side = new Vector3(-dz, 0, dx);
    thrust = Math.max(0, thrust - dt * 3);
    // le regard : le tireur vise le long de sa queue ; quand ça roule, tout le monde suit la bille la plus rapide
    { const fast = S.phase === 'roll' ? live.filter(b => !b.in).reduce((m, b) => Math.hypot(b.vx || 0, b.vz || 0) > Math.hypot(m.vx || 0, m.vz || 0) ? b : m, c) : null;
      const at = fast ? new Vector3(fast.x, TY, fast.z) : new Vector3(c.x + dx * 0.5, TY, c.z + dz * 0.5);
      K.ath.forEach(A => { A.gaze = at; A.gazeW = S.phase === 'over' ? 0 : 0.85; }); }
    for (const i of [0, 1]) {
      const A = K.ath[i], q = cues[i]; A.gesture(null, 0, 0); A.look = 0; A.lift = 0; A.emo = null; A.feet = null; A.bend = 0;
      if (S.phase === 'over') { A.hands = null; A.act(null); A.set(i ? 1.6 : -1.6, -1.2, 0); A.loco(0, 0, false, dt); A.emo = i === S.winner ? 'MX_bw_cheer' : 'MX_bw_sad'; q.setEnabled(false); continue; }
      q.setEnabled(true);
      const shooting = i === S.cur && (S.phase === 'aim' || (S.phase === 'roll' && thrust > 0.2));
      if (!shooting) {   // il attend, la queue debout à côté de lui
        const px = i === S.cur ? -B.L / 2 - 0.9 : (i ? 1 : -1) * (B.L / 2 + 0.7), pz = i === S.cur ? 1.1 : -1.05;
        A.hands = null; A.act(null); A.set(px, pz, Math.atan2(-px, -pz) * 0.7); A.loco(0, 0, false, dt);
        const h = A.nodes.get('hand_r'); if (h) { const p = h.getAbsolutePosition(); q.position.set(p.x, Math.max(1.32, p.y + 0.35), p.z); Quaternion.FromLookDirectionLHToRef(new Vector3(0.05, -1, 0.04).normalize().negate(), new Vector3(1, 0, 0), q.rotationQuaternion); }
        continue;
      }
      // penché sur la table : le corps derrière la blanche, la tête au-dessus de la queue
      const t = stance(c, dx, dz), base = new Vector3(c.x - dx * t, 0, c.z - dz * t).add(side.scale(-0.16));
      A.set(base.x, base.z, Math.atan2(dx, dz) + 0.25, 0); A.loco(0, 0, false, dt); A.act(null); A.bend = 1.25;
      const pull = S.phase === 'aim' ? S.hold / B.POW * 0.24 + Math.sin(performance.now() / 160) * (S.hold ? 0.004 : 0.012) : -0.04 * thrust;
      const tip = new Vector3(c.x - dx * (0.03 + pull), TY + 0.04, c.z - dz * (0.03 + pull)), dir = new Vector3(dx, -0.06, dz).normalize();
      q.position.copyFrom(tip); Quaternion.FromLookDirectionLHToRef(dir.negate(), UP, q.rotationQuaternion);
      const bridge = new Vector3(c.x - dx * 0.24, TY + 0.03, c.z - dz * 0.24).add(side.scale(0.02)), grip = tip.subtract(dir.scale(1.15));
      A.hands = [[grip, 1, [1, -1, -0.5]], [bridge, 1, [-1, 0.2, 0]]];
    }
    // le guide : pour un humain qui vise
    const mine = !S.cfg.bot[S.cur] && (S.cur === K.me || !S.cfg.bot[0] && !S.cfg.bot[1]);
    const showG = mine && S.phase === 'aim';
    for (const m of [g1, g2, g3, ghost]) m.setEnabled(showG);
    if (showG) { const h = firstHit(S, aim);
      setStrip(g1, c.x, c.z, h.x, h.z); ghost.position.set(h.x, TY + 0.003, h.z);
      if (h.b) { const L2 = 0.32; setStrip(g2, h.b.x, h.b.z, h.b.x + h.nx * L2, h.b.z + h.nz * L2);
        // la blanche repart à angle droit de la ligne des centres (sans effet), du côté où elle allait
        let tx = -h.nz, tz = h.nx; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; } const cut = Math.abs(tx * dx + tz * dz);
        setStrip(g3, h.x, h.z, h.x + tx * 0.25 * cut, h.z + tz * 0.25 * cut); }
      else { g2.setEnabled(false); g3.setEnabled(false); } }
    if (S.phase === 'hand') { ghost.setEnabled(mine); ghost.position.set(c.x, TY + 0.003, c.z); }
    table.update(dt);
    // le panneau
    hud.classList.toggle('on', mine && (S.phase === 'aim' || S.phase === 'hand'));
    if (mine) { pwI.style.width = S.hold / B.POW * 100 + '%'; spB.style.top = (50 - S.spin * 32) + '%';
      const g = S.grp[S.cur], left = g < 0 ? 0 : S.balls.filter(b => !b.in && group(b.n) === g).length;
      hT.textContent = S.phase === 'hand' ? tr('Bille en main : place la blanche (stick), A pour la poser') : S.brk ? tr('La casse : tape fort dans le triangle') : S.open ? tr('Table ouverte : rentre n\'importe quelle bille (sauf la noire)') : left ? (g ? tr('Tes billes : les rayées') : tr('Tes billes : les pleines')) : tr('À toi la noire !'); }
    K.ath.forEach((A, i) => A.root.setEnabled(!(mine && i === S.cur && S.phase === 'aim' && !S.top)));   // on vise par les yeux du joueur : seule la queue reste
    table.setLamp(!(S.top && (S.phase === 'aim' || S.phase === 'hand')));
    cam(dt, S, c, dx, dz, mine);
  };
  function cam(dt, S, c, dx, dz, mine) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    let want, tgt, fov = 0.8, sp = 4;
    if (S.top && (S.phase === 'aim' || S.phase === 'hand')) { const k = clamp(1.3 / K.scene.getEngine().getAspectRatio(K.cam), 1, 2.6); want = new Vector3(0, TY + 3.2 * k, -0.55 * k); tgt = new Vector3(0, TY, 0); fov = 0.8; sp = 5; }   // la table entière, vue de dessus
    else if (S.phase === 'aim' && mine) { want = new Vector3(c.x - dx * 0.95, TY + 0.42, c.z - dz * 0.95); tgt = new Vector3(c.x + dx * 0.9, TY, c.z + dz * 0.9); fov = 0.85; sp = 8; }   // derrière la blanche, dans l'axe de la queue
    else if (S.phase === 'aim') { want = new Vector3(c.x - dx * 1.6 + dz * 1.0, TY + 1.3, c.z - dz * 1.6 - dx * 1.0); tgt = new Vector3(c.x + dx * 0.5, TY, c.z + dz * 0.5); fov = 0.8; sp = 3; }
    else { const k = clamp(1.75 / K.scene.getEngine().getAspectRatio(K.cam), 1, 2.6); want = new Vector3(0, TY + 2.9 * k, -1.75 * k); tgt = new Vector3(0, TY, 0.05); fov = 0.78; sp = 2.5; }   // au-dessus de la table, de trois quarts : tout le jeu
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); K.cam.fov = fov; camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.3)));
    K.cam.fov += (fov - K.cam.fov) * k; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
