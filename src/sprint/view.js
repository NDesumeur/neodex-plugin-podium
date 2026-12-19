// Le 100 m à l'écran : les deux coureurs dans les couloirs 4 et 5, accroupis dans les blocs puis lancés, la caméra basse devant les
// blocs au départ, puis le travelling le long de la piste (la tribune derrière les coureurs), l'arrivée vue de la ligne, le chrono géant,
// la voix du starter, le coup de pistolet, et la feuille des temps.
import { Vector3 } from '@babylonjs/core/Maths/math.js';
import { clamp, lerp } from '../core.js';
import { R, need } from './sim.js';
import { lane } from '../render/track.js';

const FOV = 0.75, YAW = Math.PI / 2;   // les coureurs regardent vers +x
// l'animation Mixamo du départ accroupi : la première image est la position « prêts », la course est lancée à l'image END (30/s)
const START = { set: 0, end: 15 };   // l'animation dure 0,53 s
export function makeSprintView(K) {
  const { audio, tr, $ } = K, track = K.track;
  const Z = [lane(4), lane(5)], ZM = (Z[0] + Z[1]) / 2;
  let camInit = true, goT = [0, 0], emo = [0, 0];
  const camPos = new Vector3(), camTgt = new Vector3();
  const fmt = t => t == null ? '–' : t.toFixed(2).replace('.', ',');

  const V = {
    id: 'sprint', look: 'outdoor', ath: { sport: 'sprint' },
    show(on) { track.show(on); K.cam.fov = FOV; },
    snap: S => ({ x: S.P.map(p => p.x) }),
    hint: pad => pad ? tr('Au coup de pistolet, tape A et B l\'un après l\'autre, le plus vite possible. LB pour plonger sur la ligne')
      : `${tr('tape')} <kbd>←</kbd> <kbd>→</kbd> ${tr('l\'un après l\'autre')} (${tr('ou')} <kbd>J</kbd> <kbd>K</kbd>) · <kbd>Maj</kbd> ${tr('pour plonger sur la ligne')} · ${tr('pas avant le coup de pistolet !')}`,
    score(S) {
      const N = Math.max(S.race + 1, need(S));
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => { const t = S.P[i].times[k];
        return `<td class="${k === S.race && S.phase !== 'over' && S.phase !== 'done' ? 'cur' : ''}"><b class="${t != null && S.P[1 - i].times[k] != null && t < S.P[1 - i].times[k] ? 'x' : ''}">${k < S.P[i].times.length ? fmt(t) : ''}</b></td>`; }).join('')}<td class="tot">${S.P[i].wins}</td></tr>`;
      return `<table class="pdBowl pdSp">${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; goT = [0, 0]; emo = [0, 0]; setTimeout(() => audio.say(tr('À vos marques')), 700); },
    end(S) {
      const best = S.P.map(p => { const t = p.times.filter(x => x != null); return t.length ? fmt(Math.min(...t)) + ' s' : '–'; });
      return { line: `${S.P[0].wins} – ${S.P[1].wins}`, rows: [[tr('Meilleur temps'), best], [tr('Faux départs'), S.P.map(p => p.fsT)]] };
    },
  };
  V.event = (S, e) => {
    const who = i => K.names[i]?.split(' ·')[0];
    if (e.t === 'set') audio.say(tr('Prêts'));
    else if (e.t === 'gun') { audio.gun(); track.cheer(0.3); }
    else if (e.t === 'go') { goT[e.i] = performance.now(); if (e.i === K.me) K.feel(tr('Réaction'), Math.round(e.rt / 60 * 1000) + ' ms', e.rt < 12 ? 'top' : ''); }
    else if (e.t === 'tap') { if (e.i === K.me || S.cfg.bot[K.me]) audio.step(); }
    else if (e.t === 'false') { K.call(tr('Faux départ !'), who(e.i), 1600); audio.gun(); setTimeout(() => audio.gun(), 180); camInit = true; if (e.n < 2) setTimeout(() => audio.say(tr('À vos marques')), 1500); }
    else if (e.t === 'dip') { if (e.i === K.me) K.feel(e.ok ? tr('Beau plongeon !') : tr('Trop tôt'), '', e.ok ? 'top' : 'bad'); }
    else if (e.t === 'finish') { audio.applause(0.9, 2.5); track.cheer(0.8); }
    else if (e.t === 'win') { K.call(who(e.i), e.why === 'fs' ? tr('l\'autre a fait deux faux départs') : fmt(e.ft[e.i]) + ' s', 2200); emo[e.i] = 1; emo[1 - e.i] = -1; K.refresh(); }
    else if (e.t === 'next') { camInit = true; emo = [0, 0]; K.refresh(); K.call(tr('Course') + ' ' + (e.race + 1), '', 1200); setTimeout(() => audio.say(tr('À vos marques')), 400); }
    else if (e.t === 'over') { K.call(who(S.winner), tr('remporte le sprint'), 2400); audio.applause(1.6, 5); track.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => track.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; track.update(dt);
    K.cam.position.set(6 + Math.sin(t * 0.07) * 3, 1.6, ZM + 6); K.cam.setTarget(new Vector3(0, 0.8, ZM));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.set(-1.2, Z[i], YAW); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  V.draw = (S, prev, al, dt) => {
    const ath = K.ath;
    for (const i of [0, 1]) { const A = ath[i], P = S.P[i], Q = prev?.P?.[i] || P, x = lerp(Q.x, P.x, al);
      A.hands = null; A.gesture(null, 0, 0); A.look = 0;
      A.emo = S.phase === 'over' ? (S.winner === i ? 'MX_sp_win' : 'MX_bw_sad') : S.phase === 'done' && P.v < 2.5 && emo[i] ? (emo[i] > 0 ? 'MX_sp_win' : 'MX_bw_sad') : null;
      const crouch = (S.phase === 'marks' && S.t < R.MARKS - 30) || S.phase === 'set' || (S.phase === 'race' && !P.go);
      if (crouch || (S.phase === 'marks' && S.t >= R.MARKS - 30)) {   // derrière les blocs, puis accroupi dans les blocs
        A.set(crouch ? -0.55 : -1.6, Z[i], YAW); A.loco(0, 0, false, dt); A.act(crouch && A.G.MX_sp_start ? 'MX_sp_start' : null, START.set, 1); continue;
      }
      A.set(x - (A.G.MX_sp_start ? 0 : 0.3), Z[i], YAW);
      const tau = (performance.now() - goT[i]) / 1000 * 30 * 1.7;   // le départ joué plus vite : sinon le coureur reste accroupi alors qu'il est parti   // images (30/s) depuis le départ de ce coureur
      if (S.phase === 'race' && A.G.MX_sp_start && tau < START.end && P.ft < 0) { A.loco(0, P.v, false, dt); A.act('MX_sp_start', Math.min(START.end, START.set + tau), 1); }
      else { A.act(null); A.loco(0, A.emo ? 0 : P.v, false, dt); }
    }
    track.update(dt);
    const T = S.phase === 'race' ? (S.f + al - S.gun) / 60 : S.phase === 'done' || S.phase === 'over' ? Math.max(...S.P.map(p => p.ft ?? 0), 0) : 0;
    track.setClock(S.phase === 'race' || S.phase === 'done' || S.phase === 'over' ? (S.phase === 'race' ? T : Math.min(...S.P.map(p => p.ft).filter(t => t != null && t >= 0), 99.99)).toFixed(2) : '0.00');
    cam(dt, S, al);
    // la cadence : une barre qui montre sa vitesse (rien à viser, il faut juste taper vite et en rythme)
    const me = K.me, pw = $('pdPow');
    if (!S.cfg.bot[me] && (S.phase === 'marks' || S.phase === 'set' || S.phase === 'race')) {
      const P = S.P[me]; pw.classList.add('on'); pw.classList.remove('zone'); $('pdPowI').style.width = clamp(P.v / R.VMAX, 0, 1) * 100 + '%';
      $('pdPowT').textContent = S.phase === 'marks' ? tr('À vos marques') : S.phase === 'set' ? tr('Prêts… attends le coup de pistolet') : !P.go ? tr('PARTEZ !') : P.ft >= 0 ? fmt(P.ft) + ' s'
        : R.L - P.x < 8 && P.dipX < 0 ? tr('Plonge ! (Maj ou LB)') : Math.round(P.v * 3.6) + ' km/h';
    } else pw.classList.remove('on', 'zone');
  };

  function cam(dt, S, al) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const xs = S.P.map(p => p.x), lead = Math.max(...xs), mid = (xs[0] + xs[1]) / 2;
    // une seule prise de vue, qui glisse sans à-coup des blocs au travelling devant les coureurs (avant, elle sautait à 2,5 m)
    const w = S.phase === 'race' || S.phase === 'done' || S.phase === 'over' ? clamp(lead / 2.5, 0, 1) : 0, sp = 2 + 2 * w;
    const want = new Vector3(Math.max(6.5, lead + 6.2), lerp(1.5, 1.6, w), ZM + lerp(4.2, 3.3, w)), tgt = new Vector3(lerp(-0.2, mid + 0.6, w), lerp(0.6, 0.95, w), ZM);
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    if (w > 0) { camPos.x = want.x; camTgt.x = tgt.x; }   // le travelling suit les coureurs sans retard, seul le cadrage se lisse
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.5)));
    K.cam.fov = FOV; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
