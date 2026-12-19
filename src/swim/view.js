// La natation à l'écran : les deux nageurs dans les couloirs 4 et 5, debout derrière les plots puis penchés sur le plot, le plongeon en arc,
// la glisse sous l'eau, le crawl (le mouvement des bras suit les appuis), l'écume autour de la tête, le chrono géant, et l'anneau du rythme :
// un cercle qui se resserre sur la cible, appuyer quand il la touche. À côté, les trois allures et la barre d'énergie ; pendant la
// glisse, la jauge de vitesse : remonter quand elle passe dans le vert.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { clamp, lerp } from '../core.js';
import { R, need, NAMES, tempoOf } from './sim.js';
import { laneZ } from '../render/pool.js';

const FOV = 0.8, YAW = Math.PI / 2, CYC = 40;   // CYC : la durée du cycle de crawl (deux bras) dans l'animation, en images à 30/s
export function makeSwimView(K) {
  const { audio, tr, $ } = K, pool = K.pool, scene = K.scene;
  const Z = [laneZ(4), laneZ(5)], ZM = (Z[0] + Z[1]) / 2;
  let camInit = true, emo = [0, 0], goT = [0, 0];
  const anim = [0, 0], camPos = new Vector3(), camTgt = new Vector3();
  const fmt = t => t == null ? '–' : t.toFixed(2).replace('.', ',');
  // l'écume : un disque blanc translucide autour de la tête et une traîne derrière les pieds
  const foamM = new StandardMaterial('foamM', scene); foamM.diffuseColor = new Color3(1, 1, 1); foamM.emissiveColor = new Color3(0.55, 0.6, 0.62); foamM.alpha = 0.32; foamM.specularColor = new Color3(0, 0, 0); foamM.disableLighting = false;
  const foam = Z.map(() => { const d = MeshBuilder.CreateDisc('foam', { radius: 0.45, tessellation: 18 }, scene); d.rotation.x = Math.PI / 2; d.material = foamM; d.isPickable = false;
    const w = MeshBuilder.CreateDisc('wake', { radius: 0.5, tessellation: 18 }, scene); w.rotation.x = Math.PI / 2; w.material = foamM; w.isPickable = false; return { d, w }; });
  const showFoam = on => foam.forEach(f => { f.d.setEnabled(on); f.w.setEnabled(on); });
  // l'anneau du rythme et la bulle d'air
  const hud = document.createElement('div'); hud.className = 'pdSwim'; hud.innerHTML = '<div class="ring"><i></i><b></b></div><div class="air"><i></i></div><div class="tempo">' + NAMES.map(n => `<span>${tr(n)}</span>`).join('') + '</div><em></em>';
  $('pdPow').parentNode.appendChild(hud);
  const tempoS = [...hud.querySelectorAll('.tempo span')], ringI = hud.querySelector('.ring i'), ringB = hud.querySelector('.ring b'), airI = hud.querySelector('.air i'), hudT = hud.querySelector('em');
  let flash = 0, flashK = '';

  const V = {
    id: 'swim', look: 'hall', ath: { sport: 'swim' }, pad: 'abc',
    show(on) { pool.show(on); showFoam(on); hud.classList.remove('on'); K.cam.fov = FOV; },
    snap: S => ({ x: S.P.map(p => p.x) }),
    hint: pad => pad ? tr('Au bip, A pour plonger · A pour remonter (vert) · A quand l\'anneau touche le cercle · stick ↑↓ : l\'allure')
      : `<kbd>Espace</kbd> ${tr('plonger, remonter, puis chaque bras quand l\'anneau touche le cercle')} · ↑↓ ${tr('l\'allure')}`,
    tuto: [['<div class="btn">A</div>', 'Au bip (pas avant !), A pour plonger. Sous l\'eau tu glisses de plus en plus lentement : A pour remonter quand la jauge passe dans le vert.'],
      ['<div class="ring"><i></i></div>', 'Puis un appui sur A à chaque bras, quand l\'anneau bleu touche le cercle blanc. Trop tôt, le bras patine ; trop tard, tu ralentis.'],
      ['<div class="btn">↕</div>', '↑ ↓ change l\'allure : Souple, Rapide, Sprint. Le sprint va le plus vite mais vide l\'énergie. À vide, tu peines. Nage rapide, garde de quoi sprinter à la fin.']],
    help: 'Course de 50 m nage libre. Un faux départ est pardonné, le deuxième fait perdre la course. Le premier qui touche le mur gagne la course ; il faut gagner la majorité des courses.',
    score(S) {
      const N = Math.max(S.race + 1, need(S));
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => { const t = S.P[i].times[k];
        return `<td class="${k === S.race && S.phase !== 'over' && S.phase !== 'done' ? 'cur' : ''}"><b class="${t != null && S.P[1 - i].times[k] != null && t < S.P[1 - i].times[k] ? 'x' : ''}">${k < S.P[i].times.length ? fmt(t) : ''}</b></td>`; }).join('')}<td class="tot">${S.P[i].wins}</td></tr>`;
      return `<table class="pdBowl pdSp">${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; emo = [0, 0]; goT = [0, 0]; setTimeout(() => audio.say(tr('À vos marques')), 700); },
    end(S) {
      const best = S.P.map(p => { const t = p.times.filter(x => x != null); return t.length ? fmt(Math.min(...t)) + ' s' : '–'; });
      return { line: `${S.P[0].wins} – ${S.P[1].wins}`, rows: [[tr('Meilleur temps'), best], [tr('Bras dans le rythme'), S.P.map(p => p.strokes ? Math.round(p.good / p.strokes * 100) + ' %' : '–')], [tr('Faux départs'), S.P.map(p => p.fsT)]] };
    },
  };
  const LBL = { top: 'Parfait !', ok: 'Bien', early: 'Trop tôt', late: 'Trop tard' };
  const splash = (i, n) => { const p = K.ath[i].root.position; K.puffs.burst('water', new Vector3(p.x, 0.05, p.z), n); };   // une gerbe d'eau autour du nageur
  V.event = (S, e) => {
    const who = i => K.names[i]?.split(' ·')[0];
    if (e.t === 'set') audio.say(tr('Prêts'));
    else if (e.t === 'gun') { audio.chime(); pool.cheer(0.3); }
    else if (e.t === 'go') { goT[e.i] = performance.now(); if (e.i === K.me) K.feel(tr('Réaction'), Math.round(e.rt / 60 * 1000) + ' ms', e.rt < 12 ? 'top' : ''); }
    else if (e.t === 'surface') { audio.splash(0.4, e.i ? 0.2 : -0.2); splash(e.i, 16); if (e.i === K.me && !S.cfg.bot[e.i]) K.feel(tr(e.k === 'top' ? 'Belle remontée' : e.k === 'early' ? 'Remonté trop tôt' : 'Remonté trop tard'), '', e.k === 'top' ? 'top' : 'bad'); }
    else if (e.t === 'tempo') { if (e.i === K.me) audio.whoosh?.(0.25); }
    else if (e.t === 'empty') { if (e.i === K.me && !S.cfg.bot[e.i]) K.feel(tr('Plus d\'énergie'), tr('tu peines…'), 'bad'); }
    else if (e.t === 'stroke') { audio.splash(e.k === 'top' ? 0.35 : 0.22, e.arm ? 0.3 : -0.3); if (e.i === K.me) { flash = 1; flashK = e.k; hudT.textContent = tr(LBL[e.k]); } }
    else if (e.t === 'false') { K.call(tr('Faux départ !'), who(e.i), 1600); audio.gun(); camInit = true; if (e.n < 2) setTimeout(() => audio.say(tr('À vos marques')), 1500); }
    else if (e.t === 'finish') { audio.applause(0.9, 2.5); pool.cheer(0.8); audio.splash(0.8); splash(e.i, 26); }
    else if (e.t === 'win') { K.call(who(e.i), e.why === 'fs' ? tr('l\'autre a fait deux faux départs') : fmt(e.ft[e.i]) + ' s', 2200); emo[e.i] = 1; emo[1 - e.i] = -1; K.refresh(); }
    else if (e.t === 'next') { camInit = true; emo = [0, 0]; K.refresh(); K.call(tr('Course') + ' ' + (e.race + 1), '', 1200); setTimeout(() => audio.say(tr('À vos marques')), 400); }
    else if (e.t === 'over') { K.call(who(S.winner), tr('remporte le 50 m'), 2400); audio.applause(1.6, 5); pool.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => pool.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; pool.update(dt); showFoam(false); hud.classList.remove('on');
    K.cam.position.set(5 + Math.sin(t * 0.07) * 2, 2.2, ZM + 7); K.cam.setTarget(new Vector3(0, 0.8, ZM));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.lift = 0.3; A.set(-1.4, Z[i], YAW); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  // la pose de chaque nageur : sur la plage, sur le plot, en vol, sous l'eau, à la surface
  function pose(A, i, S, P, x, dt) {
    A.hands = null; A.gesture(null, 0, 0); A.look = 0; A.emo = null;
    const before = S.phase === 'marks' || S.phase === 'set' || (S.phase === 'race' && !P.go);
    if (before) {   // sur le plage puis penché sur le plot
      const onBlock = !(S.phase === 'marks' && S.t >= R.MARKS - 30);
      A.lift = onBlock ? 0.68 : 0.3; A.set(onBlock ? -0.35 : -1.4, Z[i], YAW, onBlock ? 0.18 : 0); A.loco(0, 0, false, dt); A.act(onBlock ? 'Crouch_Idle_Loop' : null, 10, 1); foam[i].d.isVisible = foam[i].w.isVisible = false; return;
    }
    if (P.ft >= 0 || S.phase === 'done' || S.phase === 'over') {   // au mur : debout dans l'eau, le bras levé ou la tête basse
      const e = S.phase === 'over' ? (S.winner === i ? 1 : -1) : emo[i];
      A.lift = -0.95; A.set(Math.min(x, R.L - 0.4), Z[i], YAW + (P.ft >= 0 ? Math.PI : 0)); A.loco(0, 0, false, dt);
      if (e && A.G.MX_sp_win) { A.act(null); A.emo = e > 0 ? 'MX_sp_win' : 'MX_bw_sad'; } else A.act('Swim_Idle_Loop', (performance.now() / 33) % 100, 1);
      foam[i].d.isVisible = true; foam[i].w.isVisible = false; foam[i].d.position.set(Math.min(x, R.L - 0.4), 0.02, Z[i]); foam[i].d.scaling.setAll(0.8); return;
    }
    const tau = (performance.now() - goT[i]) / 1000;
    if (!P.swim) {   // le vol puis la glisse : la trajectoire suit x, la hauteur est une parabole jusqu'à l'eau (~3,5 m)
      const fly = x < 3.4, u = clamp(x / 3.4, 0, 1);
      if (fly) { A.lift = 0.74 + 0.9 * u - 1.8 * u * u - 0.2; A.set(x - 0.4, Z[i], YAW, 0.35 + u * 1.05); A.loco(0, 0, false, dt); A.act('Jump_Start', 16 + u * 10, 1); }
      else { A.lift = -0.55 + clamp((x - 3.4) / (11 - 3.4), 0, 1) * 0.45; A.set(x - 0.5, Z[i], YAW); A.loco(0, 0, false, dt); A.act('Swim_Fwd_Loop', 12, 1); }
      foam[i].d.isVisible = !fly && tau < 2; foam[i].w.isVisible = false; foam[i].d.position.set(3.6, 0.02, Z[i]); foam[i].d.scaling.setAll(1 + tau);
      return;
    }
    // le crawl : l'animation avance au rythme des bras ; respirer garde la tête dehors (l'image où la tête est la plus haute)
    anim[i] = (anim[i] + dt * CYC / (2 * R.TEMPO[tempoOf(P)].per / 60)) % CYC;   // un cycle (deux bras) = deux temps du rythme
    A.lift = -0.06; A.set(x - 0.55, Z[i], YAW); A.loco(0, 0, false, dt); A.act('Swim_Fwd_Loop', P.br ? 0 : anim[i], 1);
    // les bras du crawl : sous l'eau de l'avant vers la hanche (la traction), puis par-dessus l'eau vers l'avant (le retour), en
    // opposition ; la main suit ce tour, le coude monte pendant le retour
    const th0 = anim[i] / CYC * Math.PI * 2, hands = [];
    for (const [k, nm, sd] of [[0, 'upperarm_r', 1], [1, 'upperarm_l', -1]]) {
      const sh = A.nodes.get(nm); if (!sh) { hands.length = 0; break; }
      const th = (th0 + k * Math.PI) % (Math.PI * 2), pull = th < Math.PI, c = Math.cos(th), sn = Math.sin(th);
      const t = sh.getAbsolutePosition().add(new Vector3(0.62 * c + 0.05, pull ? -0.42 * sn : -0.16 * sn, sd * (pull ? 0.06 + 0.06 * sn : 0.2)));
      t.y = Math.min(t.y, pull ? 0.02 : 0.28); if (pull) t.y = Math.min(t.y, -0.02 - 0.4 * sn);
      hands.push([t, 1, [sd * 1, pull ? -1 : 1.2, 0]]);
    }
    A.hands = hands.length ? hands : null;
    const f = foam[i]; f.d.isVisible = f.w.isVisible = true; f.d.position.set(x + 0.05, 0.02, Z[i]); f.d.scaling.setAll(0.45 + 0.15 * Math.abs(Math.sin(anim[i] / CYC * Math.PI * 2)));
    f.w.position.set(x - 1.6, 0.015, Z[i]); f.w.scaling.x = 2.4 * clamp(P.v / 2.3, 0.3, 1.2); f.w.scaling.y = 0.55;
  }

  V.draw = (S, prev, al, dt) => {
    for (const i of [0, 1]) { const P = S.P[i], Q = prev?.P?.[i] || P; pose(K.ath[i], i, S, P, lerp(Q.x, P.x, al), dt); }
    pool.update(dt);
    pool.setClock(S.phase === 'race' ? ((S.f + al - S.gun) / 60).toFixed(2) : S.phase === 'done' || S.phase === 'over' ? Math.min(...S.P.map(p => p.ft).filter(t => t != null && t >= 0), 99.99).toFixed(2) : '0.00');
    cam(dt, S);
    // l'anneau : il part de 2,6 fois la cible au bras précédent et la touche au bon moment
    const me = K.me, P = S.P[me];
    if (!S.cfg.bot[me] && (S.phase === 'marks' || S.phase === 'set' || S.phase === 'race') && P.ft < 0) {
      hud.classList.add('on');
      if (P.swim && !P.br) { const k = clamp((P.nx - (S.f + al)) / R.TEMPO[tempoOf(P)].per, -0.4, 1), sc = 1 + k * 1.6, near = Math.abs(P.nx - S.f) <= R.WIN;
        ringI.style.transform = `scale(${Math.max(0.4, sc)})`; ringI.style.opacity = k < -0.25 ? 0.2 : 1; ringB.classList.toggle('hot', near); ringB.dataset.arm = 'A'; }
      else { ringI.style.opacity = 0; ringB.classList.remove('hot'); ringB.dataset.arm = !P.go ? 'J' : ''; }
      const glide = P.go && !P.swim, gz = clamp((P.v - 1.2) / (R.DIVE - 1.2), 0, 1);   // pendant la glisse, la barre montre la vitesse (le vert : remonter)
      airI.style.height = (glide ? gz : P.en) * 100 + '%'; hud.classList.toggle('low', !glide && (P.ex || P.en < 0.2)); hud.classList.toggle('glide', glide);
      hud.classList.toggle('surf', glide && Math.abs(P.v - R.SURF) < 0.15); tempoS.forEach((t, k) => t.classList.toggle('on', P.swim && k === tempoOf(P)));
      if (!P.swim) hudT.textContent = S.phase === 'marks' ? tr('À vos marques') : S.phase === 'set' ? tr('Prêts… attends le bip') : !P.go ? tr('PLONGE !') : Math.abs(P.v - R.SURF) < 0.15 ? tr('Remonte !') : tr('Glisse…');
      else if (P.ex && !flash) hudT.textContent = tr('Épuisé : reprends ton souffle');
      flash = Math.max(0, flash - dt * 2.5); hud.dataset.k = flash > 0 ? flashK : '';
    } else hud.classList.remove('on');
  };

  function cam(dt, S) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const xs = S.P.map(p => p.x), lead = Math.max(...xs), mid = (xs[0] + xs[1]) / 2;
    let want, tgt, sp = 3;
    if (S.phase === 'marks' || S.phase === 'set' || (S.phase === 'race' && lead < 1)) { want = new Vector3(4.2, 2.1, ZM + 5.5); tgt = new Vector3(-0.4, 0.6, ZM); sp = 2; }
    else if (lead < R.L - 7) { want = new Vector3(lead + 4.5, 3.4, ZM + 6.5); tgt = new Vector3(mid + 0.8, 0, ZM); sp = 3; }
    else { want = new Vector3(R.L + 1.2, 2.4, ZM + 7); tgt = new Vector3(R.L - 3, 0, ZM); sp = 2; }   // l'arrivée : depuis le coin du mur, on voit qui touche en premier   // de trois quarts devant, en hauteur : l'écart se lit
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.5)));
    K.cam.fov = FOV; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
