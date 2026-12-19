// Le concours à trois points à l'écran : le tireur va de chariot en chariot, se penche pour prendre un ballon, saute et tire
// (le ballon au-dessus du front, puis le bras qui reste tendu, poignet cassé). Les ballons volent en cloche vers le cercle :
// dedans (le filet bouge), sur le cercle (il roule et tombe d'un côté), ou à côté. Le panneau : le temps, les 25 ballons
// (vert rentré, rouge raté), et la jauge du saut (le vert : le sommet).
import { Vector3 } from '@babylonjs/core/Maths/math.js';
import { clamp, lerp } from '../core.js';
import { B, RACKS, spot, jumpH } from './sim.js';
import { HX, HZ } from '../render/gym.js';

const HOOP = new Vector3(HX, B.HOOP, HZ);
export function makeHoopsView(K) {
  const { audio, tr, $ } = K, gym = K.gym;
  const hud = document.createElement('div'); hud.className = 'pdHoops';
  hud.innerHTML = `<div class="racks">${[0, 1, 2, 3, 4].map(r => `<span>${[0, 1, 2, 3, 4].map(b => `<i class="${b === 4 ? 'm' : ''}"></i>`).join('')}</span>`).join('')}</div><div class="jump"><i class="g"></i><b></b></div><em></em>`;
  $('pdPow').parentNode.appendChild(hud);
  const dots = [...hud.querySelectorAll('.racks span')].map(s => [...s.querySelectorAll('i')]), jb = hud.querySelector('.jump b'), tip = hud.querySelector('em'); hud.querySelector('.jump .g').style.height = B.WIN / B.APEX * 100 + '%';
  let camInit = true, netK = 0, moveFrom = null, relH = 0;
  const relAt = new WeakMap(), held = new Vector3();   // d'où part chaque tir : là où était le ballon dans les mains
  const camPos = new Vector3(), camTgt = new Vector3();
  const V = {
    id: 'hoops', look: 'hall', ath: { sport: 'hoops' }, pad: 'abc',
    show(on) { gym.show(on); hud.className = 'pdHoops'; },
    snap: S => ({ hold: S.hold, t: S.t }),
    hint: pad => pad ? tr('Maintiens A : il saute ; lâche au sommet du saut (le vert)') : `${tr('Maintiens')} <kbd>Espace</kbd> : ${tr('il saute ; lâche au sommet du saut (le vert)')}`,
    score(S) { const row = i => { const P = S.P[i]; return `<tr><th class="n">${K.esc(K.names[i])}${S.cur === i && S.phase !== 'over' ? ' ●' : ''}</th>${Array.from({ length: S.cfg.n }, (_, k) => `<td>${P.rounds[k] ?? (S.cur === i && k === P.rounds.length && S.phase !== 'over' ? S.pts : '')}</td>`).join('')}<td class="tot">${P.tot + (S.cur === i && S.phase !== 'res' && S.phase !== 'over' ? S.pts : 0)}</td></tr>`; };
      return `<table class="pdBowl">${row(0)}${row(1)}</table>`; },
    begin() { camInit = true; },
    end: S => ({ line: `${S.P[0].tot} – ${S.P[1].tot}`, rows: [[tr('Points'), S.P.map(p => p.tot)], [tr('Paniers'), S.P.map(p => `${p.made} / ${p.shots}`)]] }),
    tuto: [['<div class="btn">A</div>', 'Cinq chariots de cinq ballons, 60 secondes. Maintiens A (ou Espace) : le joueur prend son élan et saute.'],
      ['<div class="ring"><i></i></div>', 'Lâche au sommet du saut, quand la jauge est dans le vert. Trop tôt : le tir est court. Trop tard : il est long.'],
      ['<div class="btn">●</div>', 'Le dernier ballon de chaque chariot (tricolore) vaut 2 points. N\'attends pas trop entre deux tirs : l\'horloge tourne.']],
    help: 'Chacun tire à son tour, une manche ou plus. Un panier vaut 1 point, le ballon tricolore 2 : 30 points au plus par manche. Le plus de points à la fin gagne.',
  };
  V.event = (S, e) => {
    const who = i => K.names[i]?.split(' ·')[0];
    if (e.t === 'start') { audio.whistle(); camInit = true; }
    else if (e.t === 'jump') audio.step();
    else if (e.t === 'shot') { relH = e.h; audio.toss(); if (Math.abs(e.e) < 0.25) K.feel(tr('Au sommet'), '', 'top'); }
    else if (e.t === 'swish') { audio.net(); netK = 1; if (e.money) { K.feel('+2', tr('le tricolore'), 'top'); gym.cheer(0.6); } }
    else if (e.t === 'in') { audio.cord(); audio.net(); netK = 0.7; if (e.money) { K.feel('+2', tr('le tricolore'), 'top'); gym.cheer(0.5); } }
    else if (e.t === 'miss') audio.post();
    else if (e.t === 'buzzer') { audio.buzz(); K.call(tr('Temps !'), '', 1100); }
    else if (e.t === 'round') { K.call(who(e.i), `${e.pts} ${tr('points')}`, 2200); audio.applause(0.5 + e.pts / 25, 2.5 + e.pts / 10); gym.cheer(0.3 + e.pts / 40); K.refresh(); }
    else if (e.t === 'turn') { camInit = true; K.refresh(); }
    else if (e.t === 'over') { K.call(who(e.w), tr('remporte le concours'), 2400); audio.applause(1.6, 5); gym.cheer(1); K.over(2400); }
    if (e.t === 'swish' || e.t === 'in' || e.t === 'miss') K.refresh();
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => gym.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; gym.update(dt); hud.className = 'pdHoops'; gym.racks.flat().forEach(m => { m.isVisible = true; m.position.copyFrom(m.home); }); gym.fly.forEach(m => m.isVisible = false);
    K.cam.fov = 0.8; K.cam.position.set(Math.sin(t * 0.1) * 4, 2.4, -6); K.cam.setTarget(new Vector3(0, 2, HZ - 1));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.feet = null; A.lift = 0; A.set(i ? 1.4 : -1.2, -3.6, i ? Math.PI + 0.4 : Math.PI - 0.3); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  // la place du tireur : derrière la ligne, face au panier
  const stand = r => { const [x, z] = spot(r), d = Math.hypot(HX - x, HZ - z); return [x - (HX - x) / d * 0.25, z - (HZ - z) / d * 0.25]; };
  const faceHoop = (x, z) => Math.atan2(HX - x, HZ - z);
  // le vol d'un ballon : une cloche du lâcher au cercle (avec l'écart du tir), puis il tombe dans le filet ou rebondit
  function ballAt(s, S, from) {
    const t = (S.f - (s.at - B.FLY)) / B.FLY, d = Math.hypot(HX - from.x, HZ - from.z), ux = (HX - from.x) / d, uz = (HZ - from.z) / d;
    const end = new Vector3(HX + ux * s.long - uz * s.lat, B.HOOP + B.BR * 0.6, HZ + uz * s.long + ux * s.lat);
    if (t <= 1) { const p = Vector3.Lerp(from, end, t); p.y = lerp(from.y, end.y, t) + Math.sin(t * Math.PI) * (0.9 + d * 0.1); return p; }
    const u = t - 1;   // après le cercle, en secondes (B.FLY images = 1 s)
    if (s.made) { const y = end.y - 4.9 * u * u - u * 1.2; return new Vector3(lerp(end.x, HX, Math.min(1, u * 5)), Math.max(B.BR, y), lerp(end.z, HZ, Math.min(1, u * 5)) - Math.max(0, -y) * 0.3); }
    const out = new Vector3(ux * (s.long > 0 ? 1 : -0.6) - uz * s.lat * 4, 0, uz * (s.long > 0 ? 1 : -0.6) + ux * s.lat * 4).normalize();
    const y = end.y + (s.rim ? 1.4 : 2.2) * u - 4.9 * u * u; return new Vector3(end.x + out.x * u * 1.8, Math.max(B.BR, y), end.z - Math.abs(out.z) * u * 1.8);
  }
  V.draw = (S, prev, al, dt) => {
    const mine = !S.cfg.bot[S.cur] && (S.cur === K.me || !S.cfg.bot[0] && !S.cfg.bot[1]);
    const hold = S.phase === 'shoot' && prev ? lerp(prev.hold, S.hold, al) : S.hold;
    // les chariots : les ballons déjà pris ont disparu
    gym.racks.forEach((rk, r) => rk.forEach((m, b) => { m.position.copyFrom(m.home); m.isVisible = S.phase === 'ready' || r > S.rack || (r === S.rack && b > S.ball - (S.phase === 'shoot' ? 1 : 0) - (S.phase === 'get' && S.t > B.GET * 0.5 ? 1 : 0)) || (r === S.rack && b >= S.ball && S.phase !== 'shoot' && !(S.phase === 'get' && S.t > B.GET * 0.5)); }));
    // le tireur
    let handBall = null;
    for (const i of [0, 1]) {
      const A = K.ath[i]; A.gesture(null, 0, 0); A.look = 0; A.emo = null; A.feet = null; A.hands = null; A.bend = 0; A.lift = 0; A.ball = null; A.openHands = i === S.cur;
      if (S.phase === 'over') { A.act(null); A.set(i ? 1.2 : -1.2, -3.5, Math.PI); A.loco(0, 0, false, dt); A.emo = i === S.winner ? 'MX_bw_cheer' : 'MX_bw_sad'; continue; }
      if (i !== S.cur) { A.act(null); A.set(-5.6, -6.5, 0.8); A.loco(0, 0, false, dt); continue; }
      const r = Math.min(4, S.rack), [x, z] = stand(r);
      if (S.phase === 'move') {   // il court au chariot suivant
        const [x0, z0] = stand(r - 1), p = clamp(S.t / B.MOVE, 0, 1), px = lerp(x0, x, p), pz = lerp(z0, z, p), mv = p > 0 && p < 1;
        A.set(px, pz, mv ? Math.atan2(x - x0, z - z0) : faceHoop(px, pz)); A.loco(mv ? (x - x0) / (B.MOVE / 60) : 0, mv ? (z - z0) / (B.MOVE / 60) : 0, true, dt); A.act(null); continue; }
      const yaw = faceHoop(x, z); A.set(x, z, yaw); A.loco(0, 0, false, dt);
      if (S.phase === 'ready') { A.act(null); continue; }   // il attend le départ du chrono, les bras le long du corps
      // les jambes fléchies : à la prise du ballon, avant le saut (l'impulsion) et à la réception
      const pD = hold / B.APEX, cw = S.phase === 'shoot' ? (pD < 0.45 ? Math.sin(pD / 0.45 * Math.PI) * 0.8 : 0)
        : S.phase === 'get' && S.t > 0 ? Math.sin(clamp(S.t / B.GET, 0, 1) * Math.PI) * 0.5 : S.phase === 'get' ? Math.max(0, 0.4 - clamp(-S.t / B.LAND, 0, 1)) * 1.4 : 0;
      A.act(cw > 0.02 ? 'Crouch_Idle_Loop' : null, 0, cw);
      const f = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), base = new Vector3(x, 0, z);
      if (S.phase === 'get' && S.t > 0) {   // il se penche vers le chariot (à sa droite) et prend le ballon
        const p = clamp(S.t / B.GET, 0, 1), bend = Math.sin(p * Math.PI) * 0.9; A.bend = bend; A.look = -0.5 * Math.sin(p * Math.PI);
        const rb = gym.racks[r][Math.min(4, S.ball)].home, chest = base.add(f.scale(0.3)).add(new Vector3(0, 1.25, 0)), bp = p < 0.5 ? rb : Vector3.Lerp(rb, chest, (p - 0.5) * 2);
        if (p > 0.5) handBall = { A, off: Vector3.Zero(), money: S.ball === 4 };
        A.hands = [[bp.add(side.scale(0.2)), clamp(p * 3, 0, 1), [1, -0.3, 0]], [bp.add(side.scale(-0.2)), clamp(p * 3, 0, 1), [-1, -0.3, 0]]]; continue; }
      if (S.phase === 'shoot' || (S.phase === 'get' && S.t > 0)) {
        // le tir en suspension d'un pro : 1) il fléchit les jambes, le ballon descend devant la taille ; 2) il remonte le ballon
        // devant le visage jusqu'au-dessus du front, un peu à droite, coude droit sous le ballon, main gauche sur le côté ;
        // 3) il saute, et lâche au sommet. Le ballon est posé entre les deux paumes par l'athlète : il ne quitte pas les mains.
        const p = S.phase === 'shoot' ? hold / B.APEX : 0, up = new Vector3(0, 1, 0);
        const dip = S.phase === 'shoot' ? Math.sin(clamp(p / 0.45, 0, 1) * Math.PI) * (p < 0.45 ? 1 : 0) : 0;
        const q = clamp((p - 0.3) / 0.7, 0, 1), jh = p <= 1 ? Math.sin(q * Math.PI / 2) : jumpH(hold);
        A.lift = (S.phase === 'shoot' && p > 0.3 ? jh : 0) * 0.42; A.bend = 0.12 * dip;
        const g = clamp((p - 0.15) / 0.65, 0, 1), gs = g * g * (3 - 2 * g);   // l'armé du ballon : de la taille au-dessus du front
        const low = base.add(f.scale(0.24)).add(up.scale(lerp(1.15, 0.98, Math.min(1, p / 0.2)))), set = base.add(f.scale(0.22)).add(side.scale(0.08)).add(up.scale(1.72));   // au-dessus du front (la tête est vers 1,5 m)
        const bp = Vector3.Lerp(low, set, gs).add(up.scale(A.lift));
        handBall = { A, off: f.scale(0.05 * gs).add(up.scale(0.03 * gs)).add(side.scale(0.05 * gs)), money: S.ball === 4 };
        A.hands = [[bp.add(side.scale(lerp(0.19, 0.04, gs))).add(f.scale(-0.16 * gs)).add(up.scale(-0.1 * gs)), 1, [lerp(1, 0.25, gs), -0.7, lerp(0, 0.6, gs)]],
          [bp.add(side.scale(-0.19)).add(f.scale(0.02 * gs)), 1, [-1, -0.4, 0]]]; continue; }
      // juste après le lâcher : le bras droit tendu haut vers le panier (le « col de cygne »), la main gauche s'écarte, il retombe
      const fall = S.phase === 'get' || S.phase === 'move' ? clamp(-S.t / B.LAND, 0, 1) : 0; A.lift = relH * 0.42 * fall;
      A.hands = [[base.add(f.scale(0.42)).add(side.scale(0.1)).add(new Vector3(0, A.lift + 1.98, 0)), 1, [0.2, -0.5, 0.7]], [base.add(f.scale(0.3)).add(side.scale(-0.28)).add(new Vector3(0, A.lift + 1.6, 0)), 0.7, [-1, -0.3, 0]]];
    }
    // les ballons en l'air : chaque tir part de la main (là où le tireur était)
    const flying = S.shots.filter(s => S.f - (s.at - B.FLY) < B.FLY * 2.3);
    gym.fly.forEach((m, k) => { const s = flying[flying.length - 1 - k]; m.isVisible = !!s; if (!s) return; const [x, z] = stand(s.rack), yaw = faceHoop(x, z);
      if (!relAt.has(s)) relAt.set(s, held.y > 0.5 ? held.clone() : new Vector3(x + Math.sin(yaw) * 0.2, 2.45, z + Math.cos(yaw) * 0.2));
      m.position.copyFrom(ballAt(s, S, relAt.get(s))); m.material = s.money ? gym.moneyM : gym.ballM; m.rotation.x += dt * 8; });
    if (handBall) { const m = gym.fly[gym.fly.length - 1]; if (!flying.length || flying.length < gym.fly.length) { m.isVisible = true; m.material = handBall.money ? gym.moneyM : gym.ballM;
      handBall.A.ball = m; handBall.A.ballOff = handBall.off; held.copyFrom(m.position); } }   // l'athlète le pose entre ses paumes à la fin de l'image
    // le filet qui bouge après un panier
    netK = Math.max(0, netK - dt * 1.6); gym.net.scaling.set(1 - netK * 0.15 * Math.sin(performance.now() / 40), 1 + netK * 0.25, 1 - netK * 0.15 * Math.cos(performance.now() / 40));
    gym.setClock(Math.ceil(S.clock / 6) / 10, S.pts); gym.update(dt);
    // le panneau
    const show = mine && S.phase !== 'res' && S.phase !== 'over';
    hud.className = 'pdHoops' + (show ? ' on' + (S.phase === 'shoot' ? ' shoot' : '') : '');
    if (show) { dots.forEach((row, r) => row.forEach((d, b) => { const v = S.rackRes[r][b]; d.className = (b === 4 ? 'm ' : '') + (v === undefined ? '' : v ? 'ok' : 'ko'); }));
      jb.style.bottom = (hold <= B.APEX ? hold / B.APEX : Math.max(0, 1 - (hold - B.APEX) / B.APEX)) * 100 + '%'; jb.classList.toggle('down', hold > B.APEX);   // la jauge avance au temps : le vert fait juste la fenêtre
      tip.textContent = S.phase === 'ready' ? tr('A pour lancer le chrono') : S.phase === 'shoot' ? (hold ? (hold < B.APEX - B.WIN ? tr('Il monte…') : hold <= B.APEX + B.WIN ? tr('Lâche !') : tr('Il redescend')) : tr('Maintiens A pour sauter')) : S.phase === 'move' ? tr('Chariot suivant') : ''; }
    // le regard : le tireur fixe le cercle ; l'autre suit le dernier ballon en l'air, sinon le tireur
    { const f = gym.fly.filter(m => m.isVisible).pop(); K.ath.forEach((A, k) => { A.gaze = k === S.cur ? HOOP : f ? f.position : K.ath[S.cur].root.position.add(new Vector3(0, 1.4, 0)); A.gazeW = S.phase === 'over' ? 0 : k === S.cur ? 0.8 : 0.85; }); }
    cam(dt, S);
  };
  function cam(dt, S) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const r = clamp(S.rack, 0, 4), [x, z] = stand(r), d = Math.hypot(HX - x, HZ - z), ux = (HX - x) / d, uz = (HZ - z) / d;
    let want = new Vector3(x - ux * 4.6 + uz * 0.9, 3.6, z - uz * 4.6 - ux * 0.9), tgt = new Vector3(lerp(x, HX, 0.7), 3.3, lerp(z, HZ, 0.7)), fov = 0.78, sp = 2.2;   // haut derrière le tireur : le cercle au milieu, lui en bas à droite
    if (S.phase === 'ready' || S.phase === 'res' || S.phase === 'over') { want = new Vector3(0, 3.2, -9.5); tgt = new Vector3(0, 1.8, HZ - 2.5); fov = 0.8; }
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); K.cam.fov = fov; camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.3)));
    K.cam.fov += (fov - K.cam.fov) * k; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
