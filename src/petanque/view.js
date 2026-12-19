// La pétanque à l'écran : le joueur dans le cercle, accroupi pour pointer (debout pour la plombée et le tir), le bras qui balance
// d'avant en arrière tant qu'on tient A ; la donnée (l'anneau jaune : où la boule doit finir) et le point de chute (le petit
// disque) ; le panneau du bas montre le coup choisi et l'arc du balancier, avec le bon moment en vert, tout en bas.
// La caméra : derrière le cercle pour viser, à côté de la boule pendant le vol, près du cochonnet quand tout s'arrête.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { clamp, lerp } from '../core.js';
import { P, SHOTS, HAND, jack, holder, swing, swingPh } from './sim.js';

const NAMES = { roulette: 'Roulette', demi: 'Demi-portée', plombee: 'Plombée', tir: 'Tir' };
const TIPS = { roulette: 'roule presque tout le chemin : suit les bosses', demi: 'moitié en l\'air, moitié au sol', plombee: 'tombe et s\'arrête : les bosses comptent peu, mais c\'est moins précis', tir: 'vise une boule pour la chasser' };
export function makePetanqueView(K) {
  const { audio, tr, $, scene } = K, ter = K.boulo;
  const mat = (n, c, a) => { const m = new StandardMaterial(n, scene); m.emissiveColor = new Color3(...c); m.disableLighting = true; m.alpha = a; return m; };
  const don = MeshBuilder.CreateTorus('petDon', { diameter: 0.22, thickness: 0.012, tessellation: 32 }, scene); don.material = mat('petDonM', [1, 0.85, 0.2], 0.9);
  const drop = MeshBuilder.CreateDisc('petDrop', { radius: 0.06, tessellation: 20 }, scene); drop.rotation.x = Math.PI / 2; drop.material = mat('petDropM', [1, 1, 1], 0.55);
  const own = [don, drop];
  const hud = document.createElement('div'); hud.className = 'pdPet';
  hud.innerHTML = `<div class="sh">${SHOTS.map(s => `<span data-s="${s.id}">${tr(NAMES[s.id])}</span>`).join('')}</div><div class="arc"><i class="g"></i><b></b></div><em></em>`;
  $('pdPow').parentNode.appendChild(hud); const shS = [...hud.querySelectorAll('.sh span')], needle = hud.querySelector('.arc b'), tip = hud.querySelector('em');
  let camInit = true, bumpKey = '', thrownT = 0, lastShot = 1, follow = -1;
  const camPos = new Vector3(), camTgt = new Vector3();
  const V = {
    id: 'petanque', look: 'outdoor', ath: { sport: 'petanque' }, pad: 'abc',
    show(on) { ter.show(on); for (const m of own) m.setEnabled(on); hud.classList.remove('on'); },
    snap: S => ({ b: S.balls.map(b => ({ x: b.x, y: b.y, z: b.z })) }),
    hint: pad => pad ? tr('Stick : la donnée · B : le coup · maintiens A, le bras balance : lâche quand il passe en bas')
      : `${tr('Flèches')} : ${tr('la donnée')} · <kbd>K</kbd> ${tr('le coup')} · ${tr('maintiens')} <kbd>Espace</kbd>, ${tr('lâche quand le bras passe en bas')}`,
    score(S) { const dots = i => '●'.repeat(S.P[i].left) + '<s>' + '●'.repeat(3 - S.P[i].left) + '</s>';
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}${S.cur === i && S.phase !== 'over' ? ' ●' : ''}</th><td class="pdBoules b${i}">${dots(i)}</td><td class="tot">${S.P[i].pts}</td></tr>`;
      return `<table class="pdBowl pdPt">${row(0)}${row(1)}<tr><td colspan="3" class="pdGoal">${tr('Mène')} ${S.mene + 1} · ${tr('en')} ${S.cfg.n}</td></tr></table>`; },
    begin() { camInit = true; },
    end: S => ({ line: `${S.P[0].pts} – ${S.P[1].pts}`, rows: [[tr('Points'), S.P.map(p => p.pts)], [tr('Carreaux'), S.P.map(p => p.carreau)]] }),
    tuto: [['<div class="btn">◎</div>', 'Le stick (ou les flèches) place la donnée : l\'anneau jaune, où ta boule doit finir. Pour tirer, pose-le sur la boule à chasser.'],
      ['<div class="btn">B</div>', 'B (ou K) change le coup : roulette (elle roule tout le long et suit les bosses), demi-portée, plombée (elle tombe et s\'arrête, mais c\'est moins précis), tir.'],
      ['<div class="btn">A</div>', 'Maintiens A (ou Espace) : le bras balance. Lâche quand il repasse en bas en allant vers l\'avant (le vert). Trop tôt : court. Trop tard : long.']],
    help: 'Trois boules chacun. Celui qui n\'a pas le point rejoue. Quand toutes les boules sont jouées, celui qui a la plus près du cochonnet marque un point par boule mieux placée que la meilleure de l\'autre. Le terrain a des bosses : regarde le sol avant de jouer.',
  };
  V.event = (S, e) => {
    const who = i => K.names[i]?.split(' ·')[0];
    if (e.t === 'throw') { audio.whoosh(0.8); thrownT = 0; lastShot = SHOTS.findIndex(s => s.id === e.shot); follow = S.balls.length - 1; if (e.q < 0.08) K.feel(tr('Beau lâcher'), '', 'top'); }
    else if (e.t === 'land') { audio.gravel(e.k); K.puffs.burst('dust', new Vector3(e.x, 0.03, e.z), 6 + Math.round(e.k * 22), null, 0.5 + e.k); }   // la poussière du gravier
    else if (e.t === 'hit') audio.boule(e.k);
    else if (e.t === 'carreau') { K.feel(tr('Carreau !'), '', 'top'); audio.applause(1.2, 2.6); ter.cheer(0.8); }
    else if (e.t === 'out') K.feel(e.o < 0 ? tr('Le cochonnet est sorti') : tr('Boule morte'), '', 'bad');
    else if (e.t === 'hold') { if (e.i >= 0) K.call(who(e.i), tr('a le point') + (e.d < 0.1 ? ' · ' + Math.round(e.d * 100) + ' cm' : ''), 1200); follow = -1; camInit = false; K.refresh(); }
    else if (e.t === 'void') K.call(tr('Mène nulle'), tr('le cochonnet est sorti du terrain'), 1600);
    else if (e.t === 'mene') { K.call(who(e.i), `${tr('marque')} ${e.n} ${e.n > 1 ? tr('points') : tr('point')}`, 2000); audio.applause(0.6 + e.n * 0.25, 2.4); ter.cheer(0.4 + e.n * 0.15); K.refresh(); }
    else if (e.t === 'jack') { camInit = true; K.refresh(); }
    else if (e.t === 'over') { K.call(who(e.w), tr('remporte la partie'), 2400); audio.applause(1.6, 5); ter.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => ter.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; ter.update(dt); for (const m of own) m.setEnabled(false); hud.classList.remove('on');
    K.cam.fov = 0.8; K.cam.position.set(2.4 + Math.sin(t * 0.1), 1.5, -1.6); K.cam.setTarget(new Vector3(0, 0.6, 3));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.lift = 0; A.set(i ? 0.7 : -0.3, i ? 0.9 : 0.4, i ? -2.4 : 0.3); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  V.draw = (S, prev, al, dt) => {
    const key = S.mene + ':' + S.bumps[0].x; if (key !== bumpKey) { bumpKey = key; ter.setBumps(S); }
    const live = S.balls.map((b, k) => { const q = prev?.b?.[k]; return q ? { ...b, x: lerp(q.x, b.x, al), y: lerp(q.y, b.y, al), z: lerp(q.z, b.z, al) } : b; });
    const mine = !S.cfg.bot[S.cur] && (S.cur === K.me || !S.cfg.bot[0] && !S.cfg.bot[1]), aiming = S.phase === 'aim';
    thrownT += dt;
    // les joueurs
    let hand = null;
    for (const i of [0, 1]) {
      const A = K.ath[i]; A.gesture(null, 0, 0); A.look = 0; A.lift = 0; A.emo = null; A.feet = null;
      if (S.phase === 'over') { A.hands = null; A.act(null); A.set(i ? 1.2 : -1.2, -0.6, 0); A.loco(0, 0, false, dt); A.emo = i === S.winner ? 'MX_bw_cheer' : 'MX_bw_sad'; continue; }
      if (i !== S.cur || S.phase === 'res' || S.phase === 'jack') {   // il attend au bord, à côté du cercle, et regarde le jeu
        const J = jack(S), x = i ? 2.35 : -2.35; A.hands = null; A.act(null); A.set(x, -0.9, Math.atan2(J.x - x, J.z + 0.9)); A.loco(0, 0, false, dt); continue; }
      const sh = SHOTS[aiming ? S.shot : lastShot], crouch = sh.f < 0.7, yaw = Math.atan2(S.tx - HAND[0], S.tz - HAND[2]);
      A.set(-0.12 * Math.cos(yaw), 0.35 + 0.12 * Math.sin(yaw), yaw); A.loco(0, 0, false, dt); A.act(crouch ? 'Crouch_Idle_Loop' : null, 0, 1);
      // le bras : un balancier autour de l'épaule droite ; après le lâcher, il finit devant, vers le haut
      const a = aiming ? (S.hold ? 1.25 * swing(S) : 0.1) : -1.25 * clamp(1 - thrownT * 1.2, 0.55, 1), f = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const sho = A.root.position.add(side.scale(0.17)).add(new Vector3(0, crouch ? 0.92 : 1.38, 0)), Lr = 0.6;
      const tgt = sho.add(f.scale(-Lr * Math.sin(a))).add(new Vector3(0, -Lr * Math.cos(a), 0));
      A.hands = [[tgt, 1, [0.6, -0.2, -1]], null];
      if (aiming) hand = tgt;
    }
    // les boules ; celle qu'on tient est dans la main
    const list = live.slice(); if (hand && S.P[S.cur].left) list.push({ o: S.cur, x: hand.x, y: hand.y - P.R * 1.2, z: hand.z, air: 1 });
    ter.setBalls(S, list);
    // la donnée et le point de chute
    const show = mine && aiming; for (const m of own) m.setEnabled(show);
    if (show) { const sh = SHOTS[S.shot], h = ter.height(S, S.tx, S.tz); don.position.set(S.tx, h + 0.01, S.tz);
      const lx = lerp(HAND[0], S.tx, sh.f), lz = lerp(HAND[2], S.tz, sh.f); drop.position.set(lx, ter.height(S, lx, lz) + 0.012, lz); drop.setEnabled(sh.f < 0.99); }
    ter.update(dt);
    // le panneau
    hud.classList.toggle('on', show);
    if (show) { shS.forEach((s, k) => s.classList.toggle('on', k === S.shot)); const sh = SHOTS[S.shot];
      needle.style.transform = `rotate(${S.hold ? -swing(S) * 70 : 0}deg)`; needle.classList.toggle('back', S.hold > 0 && swingPh(S) < 0.25 || swingPh(S) > 0.75);
      tip.textContent = S.hold ? tr('Lâche quand le bras passe en bas !') : tr(TIPS[sh.id]); }
    // le regard : la boule qui vole ou roule, sinon le cochonnet
    { const b = S.phase === 'roll' && follow >= 0 && live[follow] && !live[follow].dead ? live[follow] : live[0], at = new Vector3(b.x, (b.air ? b.y : 0) + 0.05, b.z);
      K.ath.forEach(A => { A.gaze = at; A.gazeW = S.phase === 'over' ? 0 : 0.85; }); }
    cam(dt, S, live, mine);
  };
  function cam(dt, S, live, mine) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const J = live[0]; let want, tgt, fov = 0.75, sp = 3;
    if (S.phase === 'aim' || S.phase === 'jack') { const tz = S.phase === 'jack' ? J.z : S.tz, tx = S.phase === 'jack' ? J.x : S.tx;
      want = new Vector3(HAND[0] + 0.55, 1.75, -1.9); tgt = new Vector3(tx * 0.8, 0, tz * 0.85); fov = clamp(0.32 + 3 / (tz + 2), 0.45, 0.8); sp = mine ? 5 : 3; }
    else if (S.phase === 'roll' && follow >= 0 && live[follow] && !live[follow].dead && (live[follow].air || Math.hypot(live[follow].x - J.x, live[follow].z - J.z) > 0.8)) {
      const b = live[follow]; want = new Vector3(b.x + 1.2, 0.7 + b.y * 0.65, b.z - 2.6); tgt = new Vector3(lerp(b.x, J.x, 0.2), b.y * 0.9, lerp(b.z, J.z, 0.2) + 0.4); fov = 0.82; sp = 9; }   // la boule reste dans l'image, même haute en l'air
    else { want = new Vector3(J.x + 0.8, 0.95, J.z - 1.3); tgt = new Vector3(J.x, 0, J.z + 0.05); fov = 0.62; sp = 3; }   // près du cochonnet : on voit qui a le point
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); K.cam.fov = fov; camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.4)));
    K.cam.fov += (fov - K.cam.fov) * k; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
