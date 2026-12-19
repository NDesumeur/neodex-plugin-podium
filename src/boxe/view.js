// La boxe à l'écran : les deux boxeurs face à face, chaque geste joué depuis les animations Mixamo à l'image qui correspond à la
// simulation (le coup touche à l'image où le poing est le plus loin), la caméra par-dessus l'épaule, l'arbitre qui compte,
// les barres de vie et de souffle, la cloche et le public.
import { Vector3 } from '@babylonjs/core/Maths/math.js';
import { clamp, lerp } from '../core.js';
import { makeFx } from './fx.js';
import { PUNCH, SLIP, GETUP, clockText } from './sim.js';

// chaque coup : [image de départ, image du contact (le bras le plus loin), image de fin] dans l'animation (30 par seconde), et l'allonge :
// la distance (m) entre les deux boxeurs à laquelle ce geste touche sans que le bras ait à s'étirer
const CLIP = { jab: ['MX_bx_jab', 3, 13, 34, 1.39], cross: ['MX_bx_cross', 8, 20, 42, 1.52], hook: ['MX_bx_hook', 5, 15, 42, 1.03], upper: ['MX_bx_upper', 8, 21, 44, 1.26], feu: ['MX_bx_cross', 2, 20, 42, 1.52] };
const HOLD = 4;   // le poing reste un instant sur le visage : on voit le choc
const HIT = { head: ['MX_bx_hit_head', 28], body: ['MX_bx_hit_body', 28], big: ['MX_bx_hit_big', 42] };
// la main de chaque coup (0 droite, 1 gauche), en garde classique : jab et crochet du gauche, direct et uppercut du droit
const HAND = { jab: 1, cross: 0, hook: 1, upper: 0, feu: 0 };
const FOV = 0.82;   // celui de la scène
const NUM = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];

export function makeBoxeView(K) {
  const { audio, tr, $ } = K, arena = K.arena, fx = makeFx(K.scene, K.cam);
  const vis = [0, 1].map(() => ({ yaw: 0, stunMax: 1, hitK: 0, gd: 0, blk: 0 }));
  let camInit = true; const camPos = new Vector3(), camTgt = new Vector3(); let shake = 0, hudT = 0, zoom = 0, fxDt = 0; const hits = [];
  const V = {
    id: 'boxe', look: 'indoor', ath: { sport: 'boxe' },
    show(on) { arena.show(on); K.cam.fov = FOV; if (!on) fx.off(); },
    snap: S => ({ P: S.P.map(p => ({ x: p.x, z: p.z })) }),
    hint: pad => `${tr('Bouger')} <kbd>ZQSD</kbd> · ${tr('Jab')} <kbd>J</kbd> · ${tr('Direct')} <kbd>K</kbd> · ${tr('Crochet')} <kbd>L</kbd> · ${tr('Uppercut')} <kbd>I</kbd> · ${tr('Garde')} <kbd>Maj</kbd> (${tr('+ côté : esquive')})` +
      (pad ? `<br>${tr('Manette : A jab, X direct, Y crochet, B uppercut, gâchette garde (+ stick : esquive)')}` : ''),
    score: S => `<div class="pdBox">${[0, 1].map(i => { const P = S.P[i]; return `<div class="pl${i}"><b>${K.esc(K.names[i])}</b><span class="hp"><i style="width:${P.hp.toFixed(0)}%"></i></span><span class="en"><i style="width:${P.en.toFixed(0)}%"></i></span></div>`; }).join('')}
      <div class="rd">${tr('Reprise')} ${S.round}/${S.cfg.rounds}<b>${S.phase === 'rest' ? tr('Repos') : clockText(S)}</b></div></div>`,
    begin(S) { camInit = true; arena.screen(K.names[0].split(' ·')[0] + '  vs  ' + K.names[1].split(' ·')[0], '', tr('Reprise') + ' 1'); },
    end(S) {
      if (S.winner === K.me && S.why === 'ko' && !K.online) try { K.ctx.games?.unlock?.('ko')?.catch?.(() => {}); } catch {}
      const P = S.P;
      return { line: S.why === 'ko' ? tr('Par K.-O.') : tr('Aux points (décision des juges)'),
        rows: [[tr('Coups portés'), P.map(p => p.land + ' / ' + p.thrown)], [tr('Coups bloqués'), P.map(p => p.blocked)], [tr('Chutes'), P.map(p => p.kd)], [tr('Dégâts'), P.map(p => Math.round(p.dmg))]] };
    },
  };
  V.event = (S, e) => {
    const me = K.me, N = n => K.names[n].split(' ·')[0], pan = i => clamp((K.ath[i]?.root.position.x || 0) / 4, -0.7, 0.7) * (me === 0 ? 1 : -1);
    if (e.t === 'hit') { hits.push(e); zoom = Math.max(zoom, e.big || e.counter ? 1 : 0.35); audio.punch(e.q / 8, e.big, pan(1 - e.i)); shake = 1 - e.i === me ? 0.12 + e.big * 0.1 : 0.07 + e.big * 0.06;
      arena.cheer(e.big ? 0.8 : 0.3); K.rumble(1 - e.i === me ? 0.5 + e.big * 0.5 : 0.25 + e.big * 0.3, e.big ? 220 : 110); if (e.fire) { K.slow(0.45); }
      if (e.i === me && e.counter) K.feel(tr('Contre !'), '', 'top'); else if (e.i === me && e.big) K.feel(tr('Touché !'), '', 'ok'); }
    else if (e.t === 'block') { K.rumble(0.2, 70); audio.block(pan(e.i)); vis[e.i].blk = 1; hits.push({ i: 1 - e.i, q: 1, blocked: 1 }); if (e.i === me) K.feel(tr('Bloqué'), '', 'ok'); }
    else if (e.t === 'swing' || e.t === 'miss') { if (e.t === 'swing') audio.whoosh(e.k === 'feu' ? 1.6 : 0.5); }
    else if (e.t === 'slip') { audio.whoosh(0.8); if (e.i === me) { K.feel(tr('Esquivé !'), tr('Contre maintenant !'), 'top'); audio.chime(); } K.slow(0.3); }
    else if (e.t === 'bell') { audio.bell(e.end ? 3 : 1); if (e.end) K.call(tr('Fin de la reprise') + ' ' + e.round); else { K.call(tr('Reprise') + ' ' + e.round, tr('Boxe !'), 1400); arena.screen(N(0) + '  vs  ' + N(1), '', tr('Reprise') + ' ' + e.round); } }
    else if (e.t === 'down') { $('pdFeel').classList.remove('on'); K.slow(0.9); zoom = 1.4; K.call(tr('Au tapis !'), N(e.i)); audio.applause(1.4, 3); arena.cheer(1); audio.ooh(); }
    else if (e.t === 'count') { K.call(String(e.n), '', 900); audio.say(NUM[e.n] || String(e.n)); }
    else if (e.t === 'up') { K.call(tr('Debout !'), N(e.i), 1200); audio.applause(0.8, 2); }
    else if (e.t === 'over') { K.call(e.why === 'ko' ? tr('K.-O. !') : tr('Décision des juges'), e.w < 0 ? tr('Match nul') : N(e.w), 2400); audio.bell(4); audio.applause(1.6, 5); arena.cheer(1); K.over(2600); }
  };
  V.tick = () => {};
  // après la pose des corps : les gants sont à leur place de cette image
  K.scene.onBeforeRenderObservable.add(() => {
    const S = K.S; if (!S || S.sport !== 'boxe') return; const ath = K.ath;
    for (const e of hits.splice(0)) { const a = ath[e.i].root.position, b = ath[1 - e.i].root.position, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
      fx.hit(ath[1 - e.i].head().add(new Vector3(-ux, 0.35, -uz).scale(e.blocked ? 0.26 : 0.15)), ux, uz, Math.min(1, e.q / 12), e.blocked); }
    for (let i = 0; i < 2; i++) { const P = S.P[i], p = P.act && !P.stun && !P.down ? PUNCH[P.act] : null, k = p ? vis[i].hand = HAND[P.act] : vis[i].hand || 0;
      fx.trail(i, ath[i].gloves[k].position, !!p && P.at > p.w * 0.35 && P.at <= p.w + 2, fxDt, P.act === 'feu'); }
    fx.update(fxDt); fxDt = 0;
  });

  function cam(dt, S, al, prev) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const me = K.me, A = S.P[me], B = S.P[1 - me], ax = lerp(prev.P[me].x, A.x, al), az = lerp(prev.P[me].z, A.z, al), bx = lerp(prev.P[1 - me].x, B.x, al), bz = lerp(prev.P[1 - me].z, B.z, al);
    let ux = bx - ax, uz = bz - az; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
    const wide = S.phase === 'down' || S.phase === 'over' || S.phase === 'rest' ? 1 : 0;
    // de trois quarts, à hauteur d'épaules, réglée sur le milieu des deux : on voit les deux corps en entier et le poing arriver
    const far = Math.max(0, d - 1.2) * 0.45 + wide * 1.3, mx = (ax + bx) / 2, mz = (az + bz) / 2, bk = 1.15 + far, sd = 2.6 + far;
    const want = new Vector3(mx - ux * bk + uz * sd, 1.75 + wide * 0.8, mz - uz * bk - ux * sd);
    const r = Math.hypot(want.x, want.z); if (r > 6) { want.x *= 6 / r; want.z *= 6 / r; }
    const tgt = new Vector3(mx + ux * 0.1, 1.05, mz + uz * 0.1);
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    const a = 1 - Math.exp(-dt * 5); camPos.addInPlace(want.subtract(camPos).scale(a)); camTgt.addInPlace(tgt.subtract(camTgt).scale(a));
    shake = Math.max(0, shake - dt * 0.8); const sh = shake * shake * 0.6;
    K.cam.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z + (Math.random() - 0.5) * sh); K.cam.setTarget(camTgt);
    arena.clear(K.cam.position); zoom = Math.max(0, zoom - dt * 2.4); K.cam.fov = FOV - 0.09 * Math.min(1, zoom) ** 2;
  }
  V.menu = (dt, ath) => { K.cam.fov = FOV; fx.off(); const t = performance.now() / 1000 * 0.08; K.cam.position.set(Math.sin(t) * 8, 3.2, Math.cos(t) * 8); K.cam.setTarget(new Vector3(0, 0.9, 0)); arena.clear(Vector3.ZeroReadOnly);
    ath.forEach((A, i) => { A.set(i ? -0.8 : 0.8, 0, i ? Math.PI / 2 : -Math.PI / 2); A.loco(0, 0, true, dt); A.act(null); }); arena.update(dt); };
  V.resetCam = () => { camInit = true; };

  V.draw = (S, prev, al, dt) => {
    const ath = K.ath;
    for (let i = 0; i < 2; i++) {
      const P = S.P[i], Q = S.P[1 - i], A = ath[i], Vv = vis[i], x = lerp(prev.P[i].x, P.x, al), z = lerp(prev.P[i].z, P.z, al);
      const ox = lerp(prev.P[1 - i].x, Q.x, al), oz = lerp(prev.P[1 - i].z, Q.z, al), want = Math.atan2(ox - x, oz - z);
      Vv.yaw += Math.atan2(Math.sin(want - Vv.yaw), Math.cos(want - Vv.yaw)) * Math.min(1, dt * (P.down ? 0 : 10));
      // le coup : c = 0 au départ, 1 au contact (et pendant l'arrêt sur le visage), 0 au retour ; le corps avance de ce qui manque à l'allonge (ou se retient s'il est trop près)
      const dd = Math.hypot(ox - x, oz - z) || 1, ux = (ox - x) / dd, uz = (oz - z) / dd, p = P.act && !P.stun && !P.down ? PUNCH[P.act] : null;
      const at = P.at + (p ? al - 1 : 0), back = p ? clamp((at - p.w - HOLD) / (p.r - HOLD), 0, 1) : 0, c = !p ? 0 : at <= p.w ? clamp(at / p.w, 0, 1) : 1 - back;
      const lu = p ? clamp(dd - CLIP[P.act][4], -0.35, 0.35) * c * c * (3 - 2 * c) : 0;
      const sl = P.slip && !P.stun ? Math.sin(Math.PI * clamp((P.sd + al) / SLIP, 0, 1)) : 0, sx = sl * (P.slip > 0 ? 0.3 : -0.2);   // l'esquive sort la tête de l'axe du coup
      A.set(x + ux * lu + uz * sx, z + uz * lu - ux * sx, Vv.yaw);
      // l'animation fait le geste ; à la fin de la course seulement, la main est amenée sur le visage de l'autre (les coups Mixamo visent la poitrine)
      const hands = [null, null];
      if (p) { const k = HAND[P.act], side = k ? -1 : 1, H = ath[1 - i].head(), tw = clamp((c - 0.25) / 0.6, 0, 1), T = new Vector3(H.x - ux * 0.15, H.y + (P.act === 'upper' ? -0.06 : 0.04), H.z - uz * 0.15);
        if (P.act === 'hook') { T.x += uz * 0.1 * side; T.z -= ux * 0.1 * side; }   // le crochet arrive par le côté
        hands[k] = [T, tw * tw * (3 - 2 * tw) * 0.95, P.act === 'hook' ? [side, 0, -0.4] : P.act === 'upper' ? [side * 0.4, -1, 0.1] : [side * 0.7, -1, -0.3]]; }
      // la garde tenue : les deux gants montent devant son propre visage (sans elle, l'animation d'attente a déjà les poings levés)
      Vv.gd += ((P.guard && !P.stun && !P.down ? 1 : 0) - Vv.gd) * Math.min(1, dt * 16);
      if (Vv.gd > 0.02) { const me2 = A.head(); for (const k of [0, 1]) if (!hands[k]) { const sd = (k ? -1 : 1) * 0.085;
        hands[k] = [new Vector3(me2.x + ux * 0.2 + uz * sd, me2.y + 0.02, me2.z + uz * 0.2 - ux * sd), Vv.gd, [(k ? -1 : 1) * 0.5, -1, -0.2]]; } }
      A.hands = hands; A.gaze = P.down ? null : ath[1 - i].root.position.add(new Vector3(0, 1.55, 0)); A.gazeW = 0.7;   // les yeux dans les yeux de l'autre
      const cy = Math.cos(Vv.yaw), sy = Math.sin(Vv.yaw);
      A.emo = S.phase === 'over' && !P.down ? (S.winner === i ? 'MX_bx_win' : S.winner < 0 ? null : 'MX_bx_lose') : null;
      A.loco(P.vx * cy - P.vz * sy, P.vx * sy + P.vz * cy, true, dt);
      if (P.hitK !== Vv.hitK) { Vv.hitK = P.hitK; Vv.stunMax = Math.max(1, P.stun); }
      // le geste du moment, à l'image qui correspond à la simulation
      let n = null, fr = 0, w = 1;
      const out = t => 1 - (1 - t) ** 1.7;   // part vite, finit doucement
      if (P.down) { n = 'MX_bx_ko'; fr = Math.min(146, 24 + P.down * 0.7); }
      else if (P.getup) { n = 'MX_bx_getup'; fr = (1 - P.getup / GETUP) * 78; }
      else if (P.stun) { const [h, len] = HIT[P.hitT] || HIT.head; n = h; fr = 2 + out(1 - (P.stun - al) / Vv.stunMax) * (len - 2); }
      // les clips d'esquive finissent tournés de côté : on descend jusqu'au plus bas puis on revient par le même chemin
      else if (P.slip) { n = P.slip > 0 ? 'MX_bx_slip_l' : 'MX_bx_slip_r'; fr = (P.slip > 0 ? 20 : 13) * sl; }
      else if (p) { const [h, f0, f1, f2] = CLIP[P.act]; n = h; fr = at <= p.w ? f0 + (f1 - f0) * Math.max(0, at / p.w) ** 1.25 : f1 + (f2 - f1) * back; }
      else if (Vv.blk > 0.02) { n = 'MX_bx_hit_head'; fr = 3 + (1 - Vv.blk) * 22; w = 0.6; }   // le choc dans la garde
      Vv.blk = Math.max(0, Vv.blk - dt * 3);
      A.act(A.emo ? null : n, fr, w);
    }
    cam(dt, S, al, prev); fxDt = dt;
    if ((hudT += dt) > 0.1) { hudT = 0; K.refresh(); }
    const P = S.P[K.me], pw = $('pdPow');
    if (S.phase === 'down' && S.downI === K.me) { pw.classList.add('on'); $('pdPowT').textContent = tr('Reprends ton souffle…'); $('pdPowI').style.width = Math.min(100, S.t / ((4 + 2 * P.kd) * 60) * 100) + '%'; }
    else pw.classList.remove('on');
    arena.update(dt);
  };
  V.idle = dt => arena.update(dt);
  return V;
}
