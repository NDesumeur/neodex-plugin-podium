// Le tennis à l'écran : la balle, son ombre et sa traînée, le cercle de timing, les joueurs posés depuis la simulation, la caméra
// derrière son joueur, les sons et les annonces de l'arbitre, le tableau de score, la jauge de frappe.
import { Vector3, Color3 } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TrailMesh } from '@babylonjs/core/Meshes/trailMesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { clamp, lerp } from '../core.js';
import * as T from './sim.js';

const WORD = { 0: 'zéro', 15: 'quinze', 30: 'trente', 40: 'quarante' };

export function makeTennisView(K) {
  const { scene, st, audio, tr, $ } = K, court = K.court;
  // la balle : feutre jaune, ombre douce au sol (pour juger sa hauteur), traînée quand elle va vite
  const ball = MeshBuilder.CreateSphere('ball', { diameter: T.C.R * 2, segments: 20 }, scene);
  const bm = new PBRMaterial('ballMat', scene); bm.albedoColor = new Color3(0.78, 0.93, 0.12); bm.roughness = 0.95; bm.metallic = 0;
  bm.sheen.isEnabled = true; bm.sheen.intensity = 0.8; bm.sheen.color = new Color3(1, 1, 0.8); bm.sheen.roughness = 0.6; bm.emissiveColor = new Color3(0.06, 0.08, 0.0);
  ball.material = bm; st.shadows.addShadowCaster(ball);
  const blobT = new DynamicTexture('blob', 64, scene, true), bc = blobT.getContext(), gr = bc.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); bc.fillStyle = gr; bc.fillRect(0, 0, 64, 64); blobT.hasAlpha = true; blobT.update();
  const blob = MeshBuilder.CreateGround('blob', { width: 0.16, height: 0.16 }, scene); const blm = new StandardMaterial('blobM', scene);
  // le cercle de timing : où la balle sera frappée ; l'anneau extérieur se resserre et passe au vert quand c'est le moment de frapper
  const ringIn = MeshBuilder.CreateTorus('ringIn', { diameter: 0.9, thickness: 0.035, tessellation: 48 }, scene), ringOut = MeshBuilder.CreateTorus('ringOut', { diameter: 0.9, thickness: 0.05, tessellation: 48 }, scene);
  const rim = new StandardMaterial('ringInM', scene), rom = new StandardMaterial('ringOutM', scene);
  for (const [m, M] of [[ringIn, rim], [ringOut, rom]]) { M.disableLighting = true; M.emissiveColor = new Color3(1, 1, 1); M.alpha = 0.85; m.material = M; m.isPickable = false; m.setEnabled(false); }
  blm.diffuseTexture = blobT; blm.useAlphaFromDiffuseTexture = true; blm.disableLighting = true; blm.emissiveColor = new Color3(0, 0, 0); blob.material = blm; blob.position.y = 0.004;
  const trail = new TrailMesh('trail', ball, scene, 0.05, 14, true);
  const tm = new StandardMaterial('trailM', scene); tm.emissiveColor = new Color3(0.9, 1, 0.5); tm.disableLighting = true; tm.alpha = 0.0; trail.material = tm;
  // la marque d'une balle faute (comme l'arbitrage vidéo)
  const mark = MeshBuilder.CreateDisc('mark', { radius: 0.05, tessellation: 24 }, scene); mark.rotation.x = Math.PI / 2; mark.scaling.set(1, 1.8, 1);
  const mm = new StandardMaterial('markM', scene); mm.emissiveColor = new Color3(1, 0.85, 0.2); mm.disableLighting = true; mm.alpha = 0.85; mark.material = mm; mark.setEnabled(false);
  const own = [ball, blob, ringIn, ringOut, trail, mark];

  const V = {
    id: 'tennis', look: 'outdoor', ath: { racket: true },
    show(on) { court.show(on); for (const m of own) m.setEnabled(on && (m === ball || m === trail)); if (!on) { ringIn.setEnabled(false); ringOut.setEnabled(false); } },
    snap: S => ({ P: S.P.map(p => ({ x: p.x, z: p.z })), b: { x: S.ball.x, y: S.ball.y, z: S.ball.z } }),
    hint: pad => `${tr('Bouger')} <kbd>ZQSD</kbd>/<kbd>↑↓←→</kbd> · ${tr('Lifté')} <kbd>${tr('Espace')}</kbd> (${tr('maintiens, relâche au vert')}) · ${tr('Coupé')} <kbd>K</kbd> · ${tr('Lob')} <kbd>L</kbd> · ${tr('Pause')} <kbd>Échap</kbd>` + (pad ? `<br>${tr('Manette : maintiens A (lifté), X (coupé) ou B (lob), relâche pour frapper')}` : ''),
    score: S => [0, 1].map(i => `<div><span class="n"><i class="sv ${S.server === i && S.phase !== 'over' ? 'on' : ''}"></i>${K.esc(K.names[i])}</span><span class="g">${S.games[i]}</span><span class="p">${T.scoreText(S, i)}</span></div>`).join(''),
    end(S) { const s = S.st, me = K.me;
      try { K.ctx.games?.record?.('service', Math.round(s.maxV[me] * 3.6))?.catch?.(() => {}); } catch {}
      return { line: `${S.games[0]} – ${S.games[1]}`, rows: [[tr('Aces'), s.aces], [tr('Points gagnants'), s.winners], [tr('Fautes'), s.fautes], [tr('Service le plus rapide'), s.maxV.map(v => Math.round(v * 3.6) + ' km/h')]],
        foot: `${tr('Plus long échange')} : ${s.longest} ${tr('frappes')}` }; },
    begin() { camInit = true; },
  };

  // ——— les annonces et les sons ———
  function spoken(S) {
    const a = S.pts[S.server], b = S.pts[1 - S.server], N = K.names;
    if (a >= 3 && b >= 3) return a === b ? 'Égalité' : 'Avantage ' + (a > b ? N[S.server] : N[1 - S.server]).split(' ·')[0];
    if (a === b) return a === 0 ? '' : WORD[[0, 15, 30][a]] + ' partout';
    return WORD[[0, 15, 30, 40][Math.min(a, 3)]] + ', ' + WORD[[0, 15, 30, 40][Math.min(b, 3)]];
  }
  V.event = (S, e) => {
    const me = K.me, N = K.names, ath = K.ath;
    const pan = x => clamp((x - (ath[me]?.root.position.x || 0)) / 8, -0.8, 0.8) * (me === 0 ? 1 : -1);
    if (e.t === 'hit') { if (vis[e.i]) vis[e.i].hit = new Vector3(e.x, e.y, e.z); if (e.i === me && e.type !== 'service') K.feel(e.q > 0.72 ? tr('Parfait !') : e.q > 0.45 ? tr('Bien') : e.fw > 0 ? tr('Un peu tôt') : tr('Un peu tard'), '', e.q > 0.72 ? 'top' : e.q > 0.45 ? 'ok' : 'bad'); audio.hit(e.v, e.q, pan(e.x)); if (e.i === me) { K.rumble(0.2 + e.q * 0.3, 70); if (e.q > 0.72 && e.type !== 'service') audio.chime(); } if (e.type === 'service' || e.type === 'smash') K.speed(e.v); if (e.type === 'smash') audio.whoosh(1.5); }
    else if (e.t === 'bounce') audio.bounce(e.v, pan(e.x), Math.sign(e.z) !== T.SIDE(me));
    else if (e.t === 'net') { audio.net(); }
    else if (e.t === 'cord') audio.cord();
    else if (e.t === 'toss') audio.toss();
    else if (e.t === 'whiff') { audio.whoosh(1); if (e.i === me) K.feel(tr('Dans le vide !'), tr('Trop tôt : attends le cercle vert'), 'bad'); }
    else if (e.t === 'out') { mark.position.set(e.x, 0.003, e.z); mark.setEnabled(true); setTimeout(() => mark.setEnabled(false), 2200); }
    else if (e.t === 'let') { K.call(tr('Let'), tr('On rejoue le service')); audio.say('Let'); }
    else if (e.t === 'faute1') { K.call(tr('Faute'), tr('Deuxième service')); audio.say('Faute'); audio.ooh(); }
    else if (e.t === 'point') {
      const why = { ace: tr('Ace !'), gagnant: tr('Point gagnant'), faute: tr('Faute'), filet: tr('Filet'), double: tr('Double faute') }[e.why] || '';
      if (e.why === 'faute' || e.why === 'filet' || e.why === 'double') audio.ooh();
      const k = Math.min(1.6, 0.6 + S.rally / 8); audio.applause(e.why === 'ace' ? 1.2 : k, 1.8 + S.rally * 0.15); court.cheer(Math.min(1, 0.3 + S.rally / 10));
      K.call(e.w === me ? tr('Point pour toi') : tr('Point pour') + ' ' + N[e.w].split(' ·')[0], why);
      setTimeout(() => K.refresh(), 1600);
      if (e.why === 'ace') audio.say('Ace');
    }
    else if (e.t === 'game') { setTimeout(() => { if (!K.S || K.S.phase === 'over') return; K.call(tr('Jeu') + ' · ' + N[e.w].split(' ·')[0], K.S.games.join(' – '), 1800); audio.say('Jeu ' + N[e.w].split(' ·')[0]); K.refresh(); }, 50); }
    else if (e.t === 'over') K.over(1200);
  };
  V.tick = S => { if (S.phase === 'serve' && S.t === 39) { if (S.pts[0] + S.pts[1] > 0) { const s = spoken(S); if (s) audio.say(s); } K.refresh(); } };

  // ——— la caméra : derrière son joueur, un peu en hauteur, comme à la télévision ———
  let camInit = true; const camPos = new Vector3(), camTgt = new Vector3();
  function camUpdate(dt, P, bx, bz, menu) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const sg = T.SIDE(K.me), px = P.x, pz = P.z;
    const want = new Vector3(px * 0.55, 4.4 + Math.max(0, sg * pz - 12) * 0.15, pz + sg * 8.2), tgt = new Vector3(px * 0.3 + bx * 0.12, 0.7, -sg * 3.5 + bz * 0.08);
    if (menu) { const t = performance.now() / 1000 * 0.05; want.set(Math.sin(t) * 26, 9 + Math.sin(t * 1.7) * 2, Math.cos(t) * 26); tgt.set(0, 0.5, 0); }
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    const a = 1 - Math.exp(-dt * (menu ? 1.5 : 4)); camPos.addInPlace(want.subtract(camPos).scale(a)); camTgt.addInPlace(tgt.subtract(camTgt).scale(a));
    K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  V.menu = (dt, ath) => { ringIn.setEnabled(false); ringOut.setEnabled(false); ball.setEnabled(false); blob.setEnabled(false); camUpdate(dt, { x: 0, z: 0 }, 0, 0, true);
    ath.forEach((A, i) => { A.set(0.8 - i * 1.6, 9.5, Math.PI); A.loco(0, 0, false, dt); A.gesture(null, 0, 0); }); };
  V.resetCam = () => { camInit = true; };

  // ——— dessiner les joueurs depuis la simulation ———
  const vis = [0, 1].map(() => ({ yaw: 0, vx: 0, vz: 0, sq: 0, gW: 0, kind: 'fore', ph: 0 }));
  function drawPlayers(S, prev, al, dt) {
    const ath = K.ath;
    for (let i = 0; i < 2; i++) {
      const P = S.P[i], A = ath[i], Vv = vis[i], sg = T.SIDE(i), x = lerp(prev.P[i].x, P.x, al), z = lerp(prev.P[i].z, P.z, al);
      const sp = Math.hypot(P.vx, P.vz);
      // face au filet, il se déplace en pas chassés ou en courant de côté / à reculons ; en sprint il se tourne vers sa course
      const F = sg > 0 ? Math.PI : 0, busy = P.prep || P.sw;
      let legs = F;
      if (sp > 4.8 && !busy) { const d = Math.atan2(Math.sin(Math.atan2(P.vx, P.vz) - F), Math.cos(Math.atan2(P.vx, P.vz) - F));
        if (Math.abs(d) < 1.95) legs = F + clamp(d, -1.65, 1.65) * Math.min(1, (sp - 4.8) / 1); }
      Vv.yaw += Math.atan2(Math.sin(legs - Vv.yaw), Math.cos(legs - Vv.yaw)) * Math.min(1, dt * 8);
      A.set(x, z, Vv.yaw);
      A.look = clamp(Math.atan2(Math.sin(F - Vv.yaw), Math.cos(F - Vv.yaw)), -1.1, 1.1);
      const ready = S.phase === 'rally' || (S.phase === 'serve' && S.server !== i), cy = Math.cos(Vv.yaw), sy = Math.sin(Vv.yaw);
      A.emo = S.phase === 'over' ? (S.winner === i ? 'MX_win' : 'MX_lose') : null;
      A.loco(P.vx * cy - P.vz * sy, P.vx * sy + P.vz * cy, ready, dt);
      // le crissement des chaussures quand on change brusquement de direction
      const dv = Math.hypot(P.vx - Vv.vx, P.vz - Vv.vz); Vv.vx = P.vx; Vv.vz = P.vz; Vv.sq -= dt;
      if (dv > 0.55 && sp > 2 && Vv.sq <= 0) { audio.squeak(clamp(x / 8, -0.8, 0.8)); Vv.sq = 0.35; }
      // le geste : armé dès qu'on prépare, frappe quand la balle arrive, accompagnement après
      let kind = Vv.kind, ph = 0, w = 0, toss = 0, hit = null;
      if (P.sw > 0) { kind = P.swT === 'service' || P.swT === 'smash' ? 'serve' : P.swS > 0 ? 'fore' : 'back'; ph = 1 + (1 - P.sw / (P.swT === 'service' ? 30 : 26)); w = Math.min(1, P.sw / 6); hit = Vv.hit; }
      else if (P.prep) { const pr = T.predict(S, i), lat = pr ? (pr.bx - P.x) * -sg : (S.ball.x - P.x) * -sg; kind = lat >= 0 ? 'fore' : 'back';
        ph = (P.man && !P.go) || !pr || pr.k > 16 ? 0.35 : 0.35 + (1 - pr.k / 16) * 0.65; if (P.man && P.go) ph = Math.max(ph, 0.62); w = Math.min(1, P.ch / 8 + 0.3); if (pr) hit = new Vector3(pr.bx, pr.by, pr.bz); }
      else if (S.phase === 'serve' && S.server === i) { kind = 'serve'; const b = S.ball;
        if (S.srv === 'toss') { ph = b.vy > 0 ? 0.3 + 0.25 * (1 - b.vy / 4.9) : 0.55 + Math.min(0.3, -b.vy / 4 * 0.3); w = 1; toss = clamp(1 - Math.max(0, b.y - 2.1) / 1.5, 0, 1); hit = new Vector3(b.x, T.SRV_Y, b.z); }
        else { ph = 0; w = 0.6; } }
      if (kind !== Vv.kind) Vv.ph = ph; Vv.kind = kind;
      Vv.ph = ph < Vv.ph && P.sw === 0 ? Vv.ph + (ph - Vv.ph) * Math.min(1, dt * 6) : Vv.ph + (ph - Vv.ph) * Math.min(1, dt * 14);
      if (P.sw > 0) Vv.ph = ph;
      Vv.gW += (w - Vv.gW) * Math.min(1, dt * (w > Vv.gW ? 14 : 5));
      A.gesture(Vv.gW > 0.02 ? kind : null, Vv.ph, Vv.gW, toss, hit, A.emo ? 0 : ready ? (sp > 3 ? 0.55 : 1) : 0.3);
    }
  }

  V.draw = (S, prev, al, dt) => {
    const me = K.me;
    drawPlayers(S, prev, al, dt); if (K.dbgPose) K.ath[K.dbgPose.i].gesture(K.dbgPose.kind, K.dbgPose.ph, K.dbgPose.w ?? 1, K.dbgPose.toss || 0, null, 1);
    const b = S.ball, bx = lerp(prev.b.x, b.x, al), by = lerp(prev.b.y, b.y, al), bz = lerp(prev.b.z, b.z, al);
    ball.setEnabled(b.live || S.srv === 'toss'); ball.position.set(bx, Math.max(T.C.R, by), bz);
    blob.setEnabled(ball.isEnabled()); blob.position.set(bx, 0.004, bz); const hh = Math.max(0, by); blob.scaling.setAll(1 + hh * 0.5); blm.alpha = clamp(0.9 - hh * 0.25, 0.15, 0.9);
    const v = Math.hypot(b.vx, b.vy, b.vz); tm.alpha = b.live ? clamp((v - 12) / 30, 0, 0.35) : 0;
    ball.rotation.x += v * dt * 3; ball.rotation.y += b.s * dt * 20;
    // les deux joueurs suivent la balle des yeux ; balle morte : ils regardent l'autre joueur
    for (const [k, A] of K.ath.entries()) { A.gaze = ball.isEnabled() ? ball.position : K.ath[1 - k]?.head?.(); A.gazeW = S.phase === 'over' ? 0 : 0.9; }
    camUpdate(dt, { x: lerp(prev.P[me].x, S.P[me].x, al), z: lerp(prev.P[me].z, S.P[me].z, al) }, bx, bz);
    // le cercle de timing (seulement pour moi, quand la balle vient vers moi)
    const pr = b.live && b.last !== me && S.phase === 'rally' ? T.predict(S, me) : null;
    if (pr) { const k = pr.k, now = k <= T.TIMING + 6 && k >= T.TIMING - 3, M = S.P[me];
      ringIn.setEnabled(true); ringOut.setEnabled(true); ringIn.position.set(pr.bx, 0.01, pr.bz); ringOut.position.set(pr.bx, 0.012, pr.bz);
      ringOut.scaling.setAll(1 + Math.max(0, k - 10) * 0.06);
      rom.emissiveColor = now ? new Color3(0.35, 1, 0.35) : k < 32 ? new Color3(1, 0.85, 0.25) : new Color3(1, 1, 1); rom.alpha = M.go > 0 ? 0.3 : 0.9; rim.alpha = 0.7;
    } else { ringIn.setEnabled(false); ringOut.setEnabled(false); }
    const pad = K.pad(), P = S.P[me], pw = $('pdPow');
    if (P.prep && S.phase === 'rally') { pw.classList.add('on'); $('pdPowI').style.width = Math.min(100, (P.man && !P.go ? K.PB.h / 35 * 50 : P.ch) / 50 * 100) + '%';
      const nm = tr({ lift: 'Lifté', slice: 'Coupé', lob: 'Lob' }[P.prep] || ''), now = pr && pr.k <= T.TIMING + 6;
      $('pdPowT').textContent = P.man && !P.go ? nm + ' · ' + (now ? tr('Relâche !') : tr('maintiens, relâche au vert')) : nm; }
    else if (S.phase === 'rally' && pr && !P.sw) { pw.classList.add('on'); $('pdPowI').style.width = '0%'; $('pdPowT').textContent = pad ? tr('Maintiens A (lifté), X (coupé) ou B (lob)') : tr('Maintiens Espace (lifté), K (coupé) ou L (lob)'); }
    else if (S.phase === 'serve' && S.server === me) { pw.classList.add('on'); $('pdPowT').textContent = S.srv === 'toss' ? tr('Frappe en haut !') : (pad ? tr('Service : A pour lancer la balle') : tr('Service : appuie pour lancer')); $('pdPowI').style.width = S.srv === 'toss' ? clamp(100 - Math.abs(S.ball.y - T.SRV_Y) * 110, 0, 100) + '%' : '0%'; }
    else pw.classList.remove('on');
    court.update(dt);
  };
  V.idle = dt => court.update(dt);
  return V;
}
