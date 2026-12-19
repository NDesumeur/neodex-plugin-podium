// Le bowling à l'écran : la boule (résine marbrée, trois trous), les dix quilles qui basculent, le joueur qui s'élance et lance,
// la ligne de visée, la caméra qui suit la boule jusqu'aux quilles, la feuille de score et la jauge d'élan.
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { clamp, lerp } from '../core.js';
import { makeFx } from '../boxe/fx.js';
import { L, IDEAL, FOUL, GOLD, speedOf, totals, score, frameRolls } from './sim.js';

export function makeBowlingView(K) {
  const { scene, st, audio, tr, $ } = K, alley = K.alley, fx = makeFx(scene, K.cam, [[0.35, 0.65, 1]]), FOV = 0.82;
  // la boule : un marbre de résine bleu nuit et violet, vernie ; les trous peints sur le dessus
  const T = 512, ballM = {};
  const paint = ([c0, c1, c2, vein, stars]) => ballM[c0] ||= (() => {   // une boule par dessin, faite une seule fois
    const tex = new DynamicTexture('ballT' + c0, T, scene, true), c = tex.getContext();
    const g = c.createLinearGradient(0, 0, T, T); g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2); c.fillStyle = g; c.fillRect(0, 0, T, T);
    const vv = vein.split(',').map(Number);
    for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(${vv.map(v => Math.min(255, v - 50 + Math.random() * 100) | 0)},${0.08 + Math.random() * 0.15})`; c.lineWidth = 2 + Math.random() * 9; c.beginPath();
      let x = Math.random() * T, y = Math.random() * T; c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 160; y += (Math.random() - 0.5) * 160; c.quadraticCurveTo(x + 40, y - 40, x, y); } c.stroke(); }
    if (stars) for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`; c.beginPath(); c.arc(Math.random() * T, Math.random() * T, 0.6 + Math.random() * 2.2, 0, 7); c.fill(); }
    c.fillStyle = '#05050a'; for (const [x, y, r] of [[236, 40, 14], [276, 40, 14], [256, 92, 17]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    tex.update(true);
    const m = new PBRMaterial('bballM' + c0, scene); m.albedoTexture = tex; m.roughness = 0.08; m.metallic = 0; m.clearCoat.isEnabled = true; m.clearCoat.intensity = 1; return m; })();
  const BASE = ['#1b1f6e', '#5a1a8a', '#10144a', '200,150,255'];
  const ball = MeshBuilder.CreateSphere('bball', { diameter: L.BR * 2, segments: 32 }, scene);
  ball.material = paint(BASE);
  ball.rotationQuaternion = Quaternion.Identity(); st.shadows.addShadowCaster(ball);
  const pins = Array.from({ length: 10 }, (_, k) => { const p = alley.pinTpl.clone('pin' + k); st.shadows.addShadowCaster(p); p.receiveShadows = true; return p; });
  alley.mirror.renderList.push(ball, ...pins);
  const pinM = alley.pinTpl.material, goldM = pinM.clone('pinGold'); goldM.albedoColor = new Color3(1, 0.62, 0.12); goldM.metallic = 0.6; goldM.roughness = 0.25; goldM.emissiveColor = new Color3(0.45, 0.24, 0.02);
  const hop = pins.map(() => ({ y: 0, v: 0, s: 0, r: 0 }));   // le saut et la roulade d'une quille bousculée (pour les yeux seulement)
  const up = new Vector3(0, 1, 0), tq = new Quaternion();
  // la ligne de visée (pour soi, avant de s'élancer) : de petits points bleus sur la piste
  const dots = Array.from({ length: 26 }, (_, k) => { const d = MeshBuilder.CreateDisc('aim' + k, { radius: 0.042, tessellation: 12 }, scene); d.rotation.x = Math.PI / 2; d.material = K.glowMat(0, 0.42, 1); d.isPickable = false; return d; });
  const own = [ball, ...pins, ...dots];
  let camInit = true; const camPos = new Vector3(), camTgt = new Vector3(); let rollT = 0, emoT = [0, 0], lastPin = 0, struck = 0, shake = 0, stepN = 0, cut = 0;

  const V = {
    id: 'bowling', look: 'indoor', ath: { sport: 'bowling' },
    show(on) { alley.show(on); for (const m of own) m.setEnabled(on); K.cam.fov = FOV; if (!on) fx.off(); },
    snap: S => ({ P: S.P.map(p => ({ x: p.x, z: p.z })), b: { x: S.ball.x, z: S.ball.z }, pins: S.pins.map(p => ({ x: p.x, z: p.z })) }),
    hint: pad => `${tr('Se placer')} <kbd>←→</kbd> · ${tr('Viser en biais')} <kbd>${tr('Maj')}</kbd>+<kbd>←→</kbd> · ${tr("S'élancer")} : ${tr('maintiens')} <kbd>${tr('Espace')}</kbd>, ${tr('relâche dans le vert')} · ${tr('Effet')} : <kbd>←→</kbd> ${tr('pendant l\'élan')}` + (pad ? `<br>${tr('Manette : stick pour se placer (LB : viser en biais), maintiens A pour s\'élancer, stick pendant l\'élan pour l\'effet')}` : ''),
    score(S) {
      const n = S.cfg.frames, head = Array.from({ length: n }, (_, k) => `<th>${k + 1}</th>`).join('');
      const row = i => { const P = S.P[i], F = frameRolls(P.rolls, n), sc = score(P.rolls, n);
        const cells = Array.from({ length: n }, (_, k) => { const r = F[k] || [], last = k === n - 1;
          const m = r.map((v, j) => { const prev = j > 0 && !(last && (r[j - 1] === 10 || (j === 2 && r[0] + r[1] === 10))) ? r[j - 1] : null;
            return v === 10 && (prev === null) ? 'X' : prev !== null && prev + v === 10 ? '/' : v === 0 ? '–' : v; }).join(' ');
          return `<td class="${S.turn === i && S.fr === k && S.phase !== 'over' ? 'cur' : ''}"><small>${m || '&nbsp;'}</small><b>${sc[k] ?? ''}</b></td>`; }).join('');
        return `<tr><th class="n">${K.esc(K.names[i])}${P.gold ? ` <span class="gd">+${P.gold * GOLD}</span>` : ''}</th>${cells}<td class="tot">${totals(S)[i]}</td></tr>`; };
      return `<table class="pdBowl"><tr><th></th>${head}<th>${tr('Total')}</th></tr>${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; alley.screen(K.names[0].split(' ·')[0] + ' – ' + K.names[1].split(' ·')[0]); },
    end(S) {
      const st = i => { const F = frameRolls(S.P[i].rolls, S.cfg.frames); let x = 0, sp = 0, run = 0, best = 0;
        for (const r of F) for (let j = 0; j < r.length; j++) { const prev = j ? r[j - 1] : null, fresh = j === 0 || prev === 10 || (j === 2 && r[0] + r[1] === 10);
          if (fresh && r[j] === 10) { x++; run++; best = Math.max(best, run); } else { run = 0; if (!fresh && prev + r[j] === 10) sp++; } }
        return { x, sp, best }; };
      const a = st(0), b = st(1), tot = totals(S), off = [0, 1].map(i => { const s = score(S.P[i].rolls, S.cfg.frames); return s[s.length - 1] || 0; });
      const mine = K.me ? b : a;
      try { if (S.cfg.frames === 10) K.ctx.games?.record?.('bowling', off[K.me])?.catch?.(() => {}); if (mine.best >= 3) K.ctx.games?.unlock?.('dinde')?.catch?.(() => {}); } catch {}
      return { line: `${tot[0]} – ${tot[1]}`, rows: [[tr('Abats (strikes)'), [a.x, b.x]], [tr('Réserves (spares)'), [a.sp, b.sp]], [tr('Abats de suite'), [a.best, b.best]], [tr('Quilles dorées'), S.P.map(p => p.gold)]] };
    },
  };
  V.event = (S, e) => {
    const me = K.me;
    if (e.t === 'throw') { struck = 0; audio.block(0); K.rumble(0.3, 90); if (e.q > 0.85 && S.turn === me) audio.chime(); if (e.foul) { K.call(tr('Faute !'), tr('Ligne franchie : ce lancer ne compte pas')); audio.ooh(); }
      else if (S.turn === me) K.feel(e.q > 0.85 ? tr('Parfait !') : e.q > 0.6 ? tr('Bien') : S.P[me].h < IDEAL ? tr('Trop tôt') : tr('Trop tard'), Math.round(e.v * 3.6) + ' km/h', e.q > 0.85 ? 'top' : e.q > 0.6 ? 'ok' : 'bad'); }
    else if (e.t === 'gutter') { audio.block(0); }
    else if (e.t === 'hitpin' && !struck) {   // le premier choc : tout s'arrête presque, les quilles volent
      struck = 1; lastPin = performance.now(); const b = S.ball, v = Math.hypot(b.vx, b.vz); audio.crash(); shake = 0.16; K.slow(0.6); K.rumble(0.6, 260); alley.cheer(0.25);
      fx.hit(new Vector3(b.x, 0.17, b.z - 0.1), 0, -1, clamp(v / 12, 0.2, 0.7), 0); }
    else if (e.t === 'gold') { audio.chime(); fx.hit(new Vector3(e.x, 0.3, e.z), 0, -1, 0.4, 0); K.refresh(); alley.cheer(0.4); if (e.i === me) K.feel(tr('Quille dorée !'), '+' + GOLD + ' ' + tr('points'), 'top'); }
    else if (e.t === 'hitpin') { if (performance.now() - lastPin > 60) { lastPin = performance.now(); if (e.v > 5) audio.crash(); else audio.pins(e.v / 6); } }
    else if (e.t === 'pin') { const h = hop[e.k]; h.v = Math.min(3.4, e.v * 0.42) * (0.45 + Math.random() * 0.75); h.s = (Math.random() - 0.5) * 2; if (performance.now() - lastPin > 45) { lastPin = performance.now(); audio.pins(e.v / 6); } }
    else if (e.t === 'result') {
      const who = K.names[e.i].split(' ·')[0], A = K.ath[e.i], R = S.P[e.i].rolls; let row = 0; while (R[R.length - 1 - row] === 10) row++;
      const big = { strike: row >= 3 ? tr('TRIPLÉ !') : row === 2 ? tr('DOUBLÉ !') : tr('STRIKE !'), spare: tr('SPARE !'), gutter: tr('Rigole'), zero: tr('Raté') }[e.kind] || (e.n + ' ' + tr(e.n > 1 ? 'quilles' : 'quille'));
      if (!e.foul) alley.screen(big, who, e.kind === 'strike' ? '#ff9a2a' : e.kind === 'spare' ? '#8dff6a' : '#3dd8ff');
      K.call(e.foul ? tr('Faute') : big, e.split ? tr('Split !') : who, 1700);
      if (e.kind === 'strike' || e.kind === 'spare') { audio.applause(e.kind === 'strike' ? 1.2 + row * 0.2 : 0.7, 3); alley.cheer(e.kind === 'strike' ? 1 : 0.6); alley.glow(e.kind === 'strike' ? 3 : 1.5); K.rumble(0.8, 300); A.emo = 'MX_bw_cheer'; emoT[e.i] = 3.4; }
      else if (e.kind === 'gutter' || e.kind === 'zero' || e.foul) { A.emo = 'MX_bw_sad'; emoT[e.i] = 2.6; audio.ooh(); } else alley.cheer(e.n / 30);
      K.refresh();
    }
    else if (e.t === 'sweep') { K.refresh(); camInit = true; for (const h of hop) h.y = h.v = h.r = 0; }
    else if (e.t === 'over') { K.call(S.winner < 0 ? tr('Égalité') : K.names[S.winner].split(' ·')[0], tr('remporte la partie'), 2200); audio.applause(1.2, 3); alley.cheer(1); alley.glow(5); K.over(2200); }
  };
  V.tick = () => {};

  function cam(dt, S, P, bx, bz) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    let want, tgt, sp = 3;
    const party = S.phase === 'result' && (S.kind === 'strike' || S.kind === 'spare') && S.t < 105;   // les quilles d'abord, puis le joueur qui fête ça
    if (party) { want = new Vector3(P.x + 1.1, 1.35, P.z - 3); tgt = new Vector3(P.x - 0.1, 1.1, P.z + 0.4); }
    else if (S.phase === 'result' || (S.phase === 'roll' && bz < -11.5)) { want = new Vector3(0.62, 0.8, -16.1); tgt = new Vector3(-0.04, 0.2, -L.LEN - 0.35); sp = 6; }   // au ras des quilles pour le choc
    else if (S.phase === 'roll') { const k2 = clamp((0.2 - bz) / 5, 0, 1); want = new Vector3(lerp(P.x * 0.5 + 0.55, bx * 0.6 + 0.25, k2), lerp(2.15, 0.85, k2), Math.min(P.z + 3.3, bz + 3.4)); tgt = new Vector3(bx * 0.6, 0.15, Math.max(bz - 6, -L.LEN)); sp = 6; }
    else { const r = S.phase === 'run' ? Math.min(1, S.P[S.turn].h / IDEAL) : 0; want = new Vector3(P.x * 0.5 + 0.55, 2.15 - r * 0.35, P.z + 3.3 - r * 0.5); tgt = new Vector3(P.x * 0.3, 0.15, P.z - 11); }
    if (camInit || !!party !== !!cut) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; cut = party; }
    const a = 1 - Math.exp(-dt * sp); camPos.addInPlace(want.subtract(camPos).scale(a)); camTgt.addInPlace(tgt.subtract(camTgt).scale(a));
    shake = Math.max(0, shake - dt * 0.6); const sh = shake * 0.12, f = S.phase === 'roll' && bz > -11.5 ? 0.92 : S.phase === 'roll' || S.phase === 'result' && !party ? 0.7 : FOV; K.cam.fov += (f - K.cam.fov) * Math.min(1, dt * 4);
    K.cam.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z); K.cam.setTarget(camTgt);
  }
  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; fx.off(); alley.sweep.setEnabled(false); K.cam.position.set(Math.sin(t * 0.1) * 1.6, 1.9, -2 - Math.sin(t * 0.07) * 5); K.cam.setTarget(new Vector3(0, 0.6, -L.LEN));
    for (const p of pins) p.setEnabled(false); ball.setEnabled(false); for (const d of dots) d.setEnabled(false);
    ath.forEach((A, i) => { A.hold = null; A.set(i ? 1.4 : 0.3, i ? 4.8 : 4.2, Math.PI); A.loco(0, 0, false, dt); A.gesture(null, 0, 0); }); alley.update(dt); };
  V.resetCam = () => { camInit = true; };

  V.draw = (S, prev, al, dt) => {
    const ath = K.ath, i = S.turn, P = S.P[i], me = K.me;
    ball.material = paint(i === (K.online ? K.me : 0) ? K.myBall || BASE : BASE);   // ta boule du vestiaire ; l'autre garde la boule de base
    // le joueur dont c'est le tour, et l'autre qui attend derrière la caméra, près du banc
    for (let k = 0; k < 2; k++) {
      const A = ath[k], on = k === i && S.phase !== 'over';
      emoT[k] -= dt; if (emoT[k] <= 0 && A.emo && S.phase !== 'over') A.emo = null;
      if (S.phase === 'over') A.emo = S.winner === k ? 'MX_bw_cheer' : S.winner < 0 ? null : 'MX_bw_sad';
      if (!on) { A.set(k ? 1.6 : -1.6, 9, Math.PI + (k ? 0.5 : -0.5)); A.loco(0, 0, false, dt); A.gesture(null, 0, 0); A.hold = null; continue; }
      const x = lerp(prev.P[k].x, P.x, al), z = lerp(prev.P[k].z, P.z, al);
      A.set(x, z, Math.PI - P.ang);
      if (S.phase === 'run') { const n = Math.floor(P.h / 22); if (n !== stepN) { stepN = n; audio.step(); } }
      const walking = S.phase === 'run', ph = S.phase === 'aim' ? 0 : walking ? Math.min(1, P.h / IDEAL) : Math.min(2, 1 + rollT * 1.6);
      A.loco(0, walking && P.h < FOUL ? 2.52 : 0, false, dt);
      A.gesture(A.emo ? null : 'bowl', ph, A.emo ? 0 : S.phase === 'result' ? Math.max(0, 1 - rollT + 0.6) : 1, 0, null, 0);
      A.hold = S.phase === 'aim' || S.phase === 'run' ? ball : null;
    }
    // la boule qui roule, et qui tourne sur elle-même
    rollT = S.phase === 'roll' || S.phase === 'result' ? rollT + dt : 0;
    const b = S.ball, bx = lerp(prev.b.x, b.x, al), bz = lerp(prev.b.z, b.z, al);
    if (!ath[i].hold) { ball.setEnabled(b.live || (S.phase === 'roll' && b.z > L.PIT)); ball.position.set(bx, L.BR + (b.gut ? -0.05 : 0), bz);
      const v = Math.hypot(b.vx, b.vz); if (v > 0.1 && b.live) { ball.rotate(new Vector3(-b.vz / v, 0, b.vx / v), -v * dt / L.BR * 0.9, 1); ball.rotate(up, b.s * dt * 2, 1); } }
    else ball.setEnabled(true);
    // le regard : le lanceur vise les quilles puis suit sa boule ; l'autre regarde la boule qui roule, sinon le lanceur
    const pinsAt = new Vector3(0, 0.35, -L.LEN + 0.6), rolling = !ath[i].hold && ball.isEnabled();
    for (let k = 0; k < 2; k++) { const A = ath[k]; A.gazeW = S.phase === 'over' ? 0 : 0.85;
      A.gaze = k === i ? (rolling ? ball.position : pinsAt) : rolling ? ball.position : ath[i].root.position.add(new Vector3(0, 1.1, 0)); }
    audio.roll(b.live && !b.gut ? clamp(Math.hypot(b.vx, b.vz) / 9, 0, 1) * (bz > -17 ? 1 : 0.3) : b.live ? 0.4 : 0);
    // les quilles : debout, ou basculées dans le sens où elles ont été poussées
    // à la fin du lancer la barre balaie celles qui sont tombées ; un jeu neuf descend du plafond
    const sw = S.phase === 'result' && S.t < 45 ? 1 - S.t / 45 : 0, barZ = -L.LEN + 0.55 - Math.max(0, sw - 0.35) / 0.65 * 1.7, drop = S.phase === 'aim' && (S.roll === 0 || S.fresh) ? clamp(S.t / 45, 0, 1) ** 2 * 0.9 : 0;
    alley.sweep.setEnabled(sw > 0); alley.sweep.position.set(0, sw ? lerp(0.9, 0.1, Math.min(1, sw / 0.35)) : 3, barZ);
    const slow = dt > 0 ? dt : 0;
    S.pins.forEach((p, k) => { const m = pins[k], h = hop[k], dn = !p.up; m.setEnabled(!p.gone || (S.phase === 'roll' && p.z > L.PIT)); const mt = k === S.gold ? goldM : pinM; if (m.material !== mt) m.material = mt;
      let x = lerp(prev.pins?.[k]?.x ?? p.x, p.x, al), z = lerp(prev.pins?.[k]?.z ?? p.z, p.z, al); const a = (p.fall / 12) * (p.fall / 12) * Math.PI / 2 * (dn ? 1 : 0);
      if (dn) { h.v -= 9.8 * slow; h.y += h.v * slow; if (h.y < 0) { h.y = 0; h.v = h.v < -0.8 ? -h.v * 0.35 : 0; } h.r += Math.hypot(p.vx, p.vz) * slow * 9 * Math.sign(h.s); if (sw > 0.35) z = Math.min(z, barZ - 0.06); }
      const az = Math.atan2(p.ax, p.az) + (dn ? h.s * Math.min(1, p.fall / 12) * 0.9 : 0), ax = Math.sin(az), azz = Math.cos(az), aa = a + (h.y > 0.02 ? Math.sin(h.y * 9) * 0.5 : 0);
      Quaternion.FromUnitVectorsToRef(up, new Vector3(Math.sin(aa) * ax, Math.cos(aa), Math.sin(aa) * azz).normalize(), tq); m.rotationQuaternion.copyFrom(tq); if (dn) m.rotate(up, h.r, 0);
      m.position.set(x - Math.sin(aa) * ax * 0.19, Math.sin(a) * 0.055 + (dn ? h.y : drop), z - Math.sin(aa) * azz * 0.19); });
    // la boule de feu et sa traînée ; à l'effet, une traînée bleue plus fine
    fx.trail(0, ball.position, !!b.live && !b.gut, dt); fx.update(dt); alley.update(dt);
    // la ligne de visée, pour soi seulement
    const aim = i === me && (S.phase === 'aim' || S.phase === 'run') && !S.cfg.bot[me];
    if (aim) { let k = 0; const v = speedOf(S.phase === 'run' ? Math.max(P.h, 60) : IDEAL), bb = { x: P.x, z: -0.2, vx: Math.sin(P.ang) * v, vz: -Math.cos(P.ang) * v, s: S.phase === 'run' ? P.spin : 0 };
      for (let n = 0; n < 1200 && k < dots.length; n++) { if (bb.z < L.OIL) bb.vx += -bb.s * 1.15 / 240; bb.x += bb.vx / 240; bb.z += bb.vz / 240; if (n % 12 === 0 && bb.z < -1) { dots[k].setEnabled(true); dots[k].position.set(bb.x, 0.004, bb.z); k++; } }
      for (; k < dots.length; k++) dots[k].setEnabled(false); }
    else for (const d of dots) d.setEnabled(false);
    cam(dt, S, { x: lerp(prev.P[i].x, P.x, al), z: lerp(prev.P[i].z, P.z, al) }, bx, bz);
    // la jauge d'élan (zone verte : le bon moment pour lâcher)
    const pw = $('pdPow');
    if (i === me && (S.phase === 'aim' || S.phase === 'run')) { pw.classList.add('on', 'zone');
      $('pdPowI').style.width = (S.phase === 'run' ? Math.min(100, P.h / 120 * 100) : 0) + '%';
      $('pdPowT').textContent = S.phase === 'aim' ? tr('←→ pour te placer, maintiens pour t\'élancer') : P.h > FOUL ? tr('Faute !') : (Math.abs(P.spin) > 0.2 ? tr('Effet') + (P.spin > 0 ? ' →' : ' ←') + ' · ' : '') + tr('relâche dans le vert'); }
    else pw.classList.remove('on', 'zone');
  };
  V.idle = dt => alley.update(dt);
  return V;
}
