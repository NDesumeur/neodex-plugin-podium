// Le golf à l'écran : le golfeur à l'adresse avec son club (fer ou putter), la montée du club qui suit le bouton maintenu, la descente,
// la balle et sa traînée, la caméra derrière le joueur puis là où la balle va tomber, le cercle qui montre où tombe un coup à 100 %
// sans vent, le vent, et la carte des scores.
import { Vector3, Color3, Quaternion } from '@babylonjs/core/Maths/math.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { clamp, lerp } from '../core.js';
import { GF, CLUBS, COURSES, club, distPin, cx, predict, ballStep, totals } from './sim.js';
import { THEMES } from '../render/course.js';

const FOV = 0.8;
// les images (30/s) des animations Mixamo : l'adresse, le haut de la montée, le contact, la fin du geste
const DR = { addr: 4, top: 26, hit: 35, end: 58 }, PT = { addr: 26, top: 33, hit: 40, end: 54 };
const SURF = { green: 'sur le green', fairway: 'sur le fairway', rough: 'dans le rough', sand: 'dans le bunker' };
export function makeGolfView(K) {
  const { audio, tr, $, st } = K, scene = st.scene, course = K.course;
  const pbr = (n, c, r, m = 0) => { const M = new PBRMaterial(n, scene); M.albedoColor = new Color3(...c); M.roughness = r; M.metallic = m; return M; };
  // les clubs : un fer et un putter, la poignée à l'origine, le manche vers le bas (-y)
  const mkClub = (len, put) => { const steel = pbr('shaft', [0.75, 0.76, 0.78], 0.25, 1), grip = pbr('grip', [0.08, 0.08, 0.08], 0.8);
    const s = MeshBuilder.CreateCylinder('shaft', { diameterTop: 0.015, diameterBottom: 0.009, height: len, tessellation: 8 }, scene); s.position.y = -len / 2; s.material = steel;
    const g = MeshBuilder.CreateCylinder('grip', { diameter: 0.024, height: 0.27, tessellation: 8 }, scene); g.position.y = -0.1; g.material = grip;
    const h = MeshBuilder.CreateBox('head', put ? { width: 0.03, height: 0.03, depth: 0.11 } : { width: 0.025, height: 0.05, depth: 0.085 }, scene); h.position.set(0.012, -len, put ? 0.03 : 0.035); h.material = steel;
    const m = new Mesh(put ? 'putter' : 'club', scene); for (const p of [s, g, h]) { p.parent = m; st.shadows.addShadowCaster(p); }
    m.rotationQuaternion = new Quaternion(); m.len = len; return m; };
  const clubs = [mkClub(1.0, 0), mkClub(0.86, 1)];
  const balls = [0, 1].map(() => { const b = MeshBuilder.CreateSphere('gball', { diameter: GF.BALL * 2.4, segments: 12 }, scene); b.material = pbr('gballM', [1, 1, 1], 0.35); st.shadows.addShadowCaster(b); return b; });
  const teePeg = MeshBuilder.CreateCylinder('teePeg', { diameterTop: 0.016, diameterBottom: 0.004, height: 0.05, tessellation: 6 }, scene); teePeg.material = pbr('pegM', [0.95, 0.85, 0.2], 0.6);
  const ring = MeshBuilder.CreateTorus('aimRing', { diameter: 6, thickness: 0.35, tessellation: 48 }, scene); const rm = pbr('aimRingM', [1, 0.9, 0.2], 0.5); rm.emissiveColor = new Color3(0.9, 0.75, 0.1); rm.alpha = 0.75; ring.material = rm;
  const NT = 90, trail = MeshBuilder.CreateLines('trail', { points: Array.from({ length: NT }, () => new Vector3()), updatable: true }, scene); trail.color = new Color3(1, 1, 1); trail.alpha = 0.7;
  const aimLine = MeshBuilder.CreateDashedLines('aimLine', { points: [new Vector3(), new Vector3(0, 0, 1)], dashNb: 40, updatable: true }, scene); aimLine.color = new Color3(1, 0.9, 0.3); aimLine.alpha = 0.8;
  let pts = [], own = [...clubs, ...balls, teePeg, ring, trail, aimLine];
  // la carte du trou, en haut à droite : le trou vu du ciel, les balles, la visée et le vent
  const map = document.createElement('canvas'); map.className = 'pdMap'; map.width = 150; map.height = 330; $('pdPow').parentElement.appendChild(map); map.hidden = true;
  const mc = map.getContext('2d');
  function drawMap(S, aim, ringAt) {
    const H = S.H, TH = THEMES[H.th || 0], Wd = map.width, Hd = map.height, L = Math.hypot(H.px, H.D), ax = H.px / L, az = H.D / L, k = (Hd - 34) / (H.D + 22);
    const P = (x, z) => [Wd / 2 + (x * az - z * ax) * k, Hd - 14 - (x * ax + z * az) * k];   // le départ en bas, le drapeau en haut
    mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, Wd, Hd); mc.fillStyle = TH.rough; mc.beginPath(); mc.roundRect(0, 0, Wd, Hd, 10); mc.fill();
    if (H.sea) { mc.fillStyle = '#1d4f6b'; const x0 = Wd / 2 + H.sea * 38 * k; mc.fillRect(H.sea > 0 ? x0 : 0, 0, H.sea > 0 ? Wd - x0 : x0, Hd); }
    mc.strokeStyle = TH.fair; mc.lineCap = 'round'; mc.lineWidth = H.fw * k; mc.beginPath(); mc.moveTo(...P(cx(H, 10), 10)); mc.lineTo(...P(H.px, H.D - 4)); mc.stroke();
    const disc = (x, z, r, col) => { mc.fillStyle = col; mc.beginPath(); mc.arc(...P(x, z), Math.max(1.5, r * k), 0, 7); mc.fill(); };
    for (const [x, z, r] of H.bunk) disc(x, z, r, '#e2d0a4');
    for (const [x, z, r] of H.water) disc(x, z, r, '#1d4f6b');
    disc(H.px, H.D, GF.GR, '#6cbc4a'); disc(H.px, H.D, 0.1, '#e8231c');
    const i = S.turn, B = S.P[i];
    if (ringAt) { mc.strokeStyle = 'rgba(255,230,80,.95)'; mc.lineWidth = 1.5; mc.setLineDash([3, 3]); mc.beginPath(); mc.moveTo(...P(B.x, B.z)); mc.lineTo(...P(...ringAt)); mc.stroke(); mc.setLineDash([]);
      mc.beginPath(); mc.arc(...P(...ringAt), 4, 0, 7); mc.stroke(); }
    if (S.ball && (S.phase === 'flight' || S.phase === 'rest')) disc(S.ball.x, S.ball.z, 0.1, '#fff');
    S.P.forEach((p, j) => { if (p.in || ((S.phase === 'flight' || S.phase === 'rest') && j === i)) return; mc.fillStyle = '#fff'; mc.strokeStyle = j ? '#ff7a6a' : '#4ad6ff'; mc.lineWidth = 2; mc.beginPath(); mc.arc(...P(p.x, p.z), 3.5, 0, 7); mc.fill(); mc.stroke(); });
    // le vent : une flèche dans le coin, dans le repère de la carte
    const [wx, wz] = H.wind, w = Math.hypot(wx, wz);
    if (w > 0.3) { const u = (wx * az - wz * ax) / w, v = (wx * ax + wz * az) / w, cx0 = 22, cy0 = 22, l = 8 + Math.min(8, w * 1.5);
      mc.strokeStyle = '#fff'; mc.lineWidth = 2.5; mc.beginPath(); mc.moveTo(cx0 - u * l, cy0 + v * l); mc.lineTo(cx0 + u * l, cy0 - v * l); mc.stroke();
      const hx = cx0 + u * l, hy = cy0 - v * l, an = Math.atan2(-v, u); mc.beginPath(); mc.moveTo(hx, hy); mc.lineTo(hx - 6 * Math.cos(an - 0.5), hy - 6 * Math.sin(an - 0.5)); mc.lineTo(hx - 6 * Math.cos(an + 0.5), hy - 6 * Math.sin(an + 0.5)); mc.fillStyle = '#fff'; mc.fill(); }
    mc.fillStyle = '#fff'; mc.font = 'bold 12px system-ui'; mc.textAlign = 'right'; mc.fillText(Math.round(H.D) + ' m', Wd - 8, 18);
  }
  let hole = -1, camInit = true, shotAt = 0, shotI = 0, shotPut = false, endP = null, emo = [0, 0], emoT = [0, 0], OFF = null, aimC = null;
  const camPos = new Vector3(), camTgt = new Vector3(), up = new Vector3(0, 1, 0);
  const rot = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];
  const dirOf = a => new Vector3(Math.sin(a), 0, Math.cos(a));

  // le club dans les mains : la poignée entre les deux mains ; le manche suit le poignet droit (coups pleins) ou descend vers la tête du putter
  function placeClub(A, put, pos, yaw) {
    const C = clubs[put ? 1 : 0], hr = A.nodes.get('hand_r'), hl = A.nodes.get('hand_l'); if (!hr || !hl) return null;
    hr.computeWorldMatrix(true); hl.computeWorldMatrix(true);
    const g = hr.getAbsolutePosition().add(hl.getAbsolutePosition()).scale(0.5); let d;
    if (put) { const lz = rot(-yaw, g.x - pos.x, g.z - pos.z)[1], [hx, hz] = rot(yaw, 0.68, lz - 0.02); d = new Vector3(pos.x + hx, 0.02, pos.z + hz).subtract(g); }
    else { const m = hr.getWorldMatrix().m, Y = new Vector3(m[4], m[5], m[6]).normalize(), Z = new Vector3(m[8], m[9], m[10]).normalize(); d = Z.add(Y.scale(0.7)); }
    d.normalize(); C.position.copyFrom(g); Quaternion.FromUnitVectorsToRef(new Vector3(0, -1, 0), d, C.rotationQuaternion);
    return g.add(d.scale(C.len));   // la tête du club
  }
  // où est la balle par rapport au golfeur au contact (mesuré une fois sur l'animation, pour chaque club)
  function offsets(A) {
    const o = [];
    for (const [put, F] of [[0, DR], [1, PT]]) { A.set(0, 0, 0); for (let n = 0; n < 4; n++) A.act(put ? 'MX_gf_putt' : 'MX_gf_drive', F.hit, 1); A.loco(0, 0, false, 0.016); A.root.computeWorldMatrix(true);
      A.root.getChildMeshes().forEach(m => m.computeWorldMatrix(true)); const h = placeClub(A, put, new Vector3(), 0); o.push(h ? [h.x, h.z] : [put ? 0.62 : 1.1, 0]); }
    return o;
  }

  const fmtW = (S, aim) => { const [wx, wz] = S.H.wind, w = Math.hypot(wx, wz), r = Math.atan2(wx, wz) - aim;
    return w < 0.3 ? tr('pas de vent') : `${tr('vent')} <b style="display:inline-block;transform:rotate(${r.toFixed(2)}rad)">↑</b> ${w.toFixed(1).replace('.', ',')} m/s`; };
  const V = {
    id: 'golf', look: 'outdoor', ath: { sport: 'golf' },
    show(on) { course.show(on); for (const m of own) m.setEnabled(on); map.hidden = true; K.cam.fov = FOV; },
    snap: S => ({ b: S.ball ? [S.ball.x, S.ball.y, S.ball.z] : null, aim: S.aim }),
    hint: pad => pad ? tr('Vise au stick, maintiens A pour monter le club, relâche pour frapper. Au-delà de 100 %, la balle part de travers')
      : `<kbd>←</kbd> <kbd>→</kbd> ${tr('pour viser')} · ${tr('maintiens')} <kbd>${tr('Espace')}</kbd> ${tr('pour monter le club, relâche pour frapper')}`,
    score(S) {
      const N = S.cfg.holes, t = totals(S), cell = (i, k) => S.P[i].card[k] ?? (k === S.hole && S.phase !== 'hole' && S.phase !== 'over' ? S.P[i].sh || '' : '');
      const row = i => `<tr><th class="n">${K.esc(K.names[i])}</th>${Array.from({ length: N }, (_, k) => { const v = S.P[i].card[k], p = S.pars[k];
        return `<td class="${k === S.hole && S.phase !== 'over' ? 'cur' : ''}"><b class="${v != null && v < p ? 'x' : ''}">${cell(i, k)}</b></td>`; }).join('')}<td class="tot">${t[i]}</td></tr>`;
      return `<table class="pdBowl pdGf"><tr><th class="n">${tr('Par')}</th>${Array.from({ length: N }, (_, k) => `<td>${S.pars[k] ?? ''}</td>`).join('')}<td class="tot"></td></tr>${row(0)}${row(1)}</table>`;
    },
    begin() { camInit = true; hole = -1; emo = [0, 0]; pts = []; map.hidden = false; },
    end(S) { const t = totals(S), par = S.pars.slice(0, S.P[0].card.length).reduce((a, b) => a + b, 0), rel = v => (v - par > 0 ? '+' : '') + (v - par || 0);
      return { line: `${t[0]} – ${t[1]}`, rows: [[tr('Par du parcours'), [par, par]], [tr('Par rapport au par'), t.map(rel)]] }; },
  };
  const who = i => K.names[i]?.split(' ·')[0];
  V.event = (S, e) => {
    if (e.t === 'hole') { camInit = true; K.call(tr('Trou') + ' ' + (e.n + 1), `${e.n ? '' : tr(COURSES[S.th].n) + ' · '}${tr('Par')} ${S.H.par} · ${Math.round(S.H.D)} m`, 2200); K.refresh(); }
    else if (e.t === 'turn') { camInit = true; K.refresh(); }
    else if (e.t === 'down') audio.whoosh(club(S, e.i) === 7 ? 0.3 : 1);
    else if (e.t === 'shot') { shotAt = performance.now(); shotI = e.i; shotPut = e.put; pts = []; K.refresh();
      if (e.put) audio.thud(0.25 + e.p * 0.3); else { K.puffs.burst('grass', balls[e.i].position, 10 + Math.round(e.p * 14), null, 0.8); audio.hit(10 + e.p * 30, 1); K.rumble(e.i === K.me ? 0.3 : 0.08, 70); }
      const b = { ...S.ball }; for (let n = 0; n < 60 * 25 && !b.stop; n++) ballStep(S.H, b); endP = course.W3(b.x, b.z); }
    else if (e.t === 'ob') { audio.applause(0.25, 1); K.call(tr(e.wet ? 'Dans l\'eau' : 'Hors-limites'), tr('un coup de pénalité'), 1600); emo[e.i] = -1; emoT[e.i] = performance.now(); }
    else if (e.t === 'pick') K.call(who(e.i), tr('balle ramassée'), 1400);
    else if (e.t === 'rest') { if (e.i === K.me || S.cfg.bot[K.me]) K.feel(tr(SURF[e.s] || ''), e.d < 1 ? Math.round(e.d * 100) + ' cm' : Math.round(e.d) + ' m', e.d < 2 ? 'top' : e.s === 'sand' || e.s === 'rough' ? 'bad' : ''); }
    else if (e.t === 'cup') { const d = e.sh - e.par, name = e.sh === 1 ? tr('Trou en un !') : d <= -2 ? tr('Eagle !') : d === -1 ? tr('Birdie !') : d === 0 ? tr('Par') : d === 1 ? tr('Bogey') : '+' + d;
      K.call(who(e.i), name, 1800); audio.applause(d < 0 ? 1.4 : 0.8, d < 0 ? 4 : 2.5); course.cheer(d < 0 ? 1 : 0.6); emo[e.i] = d <= 0 ? 1 : -1; emoT[e.i] = performance.now() + 500; }
    else if (e.t === 'holeEnd') K.refresh();
    else if (e.t === 'over') { K.call(who(S.winner), tr('remporte la partie'), 2400); audio.applause(1.6, 5); course.cheer(1); K.over(2400); }
  };
  V.tick = () => {};
  V.resetCam = () => { camInit = true; };
  V.idle = dt => course.update(dt);
  V.menu = (dt, ath) => { const t = performance.now() / 1000; K.cam.fov = FOV; course.update(dt); for (const m of own) m.setEnabled(false); map.hidden = true;
    if (!course.H) course.setHole({ D: 160, px: 0, par: 3, fw: 26, wind: [1, 0], slope: [0.01, 0], bunk: [[14, -2, 5]], water: [], sea: 0, th: 0 });
    K.cam.position.set(4 + Math.sin(t * 0.07) * 3, 1.6, -9); K.cam.setTarget(new Vector3(0, 0.8, -3));
    ath.forEach((A, i) => { A.emo = null; A.hands = null; A.set(-1.2 + i * 2.4, -4, Math.PI); A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); }); };

  V.draw = (S, prev, al, dt) => {
    const ath = K.ath, now = performance.now();
    if (hole !== S.hole) { hole = S.hole; course.setHole(S.H); }
    if (!OFF) OFF = offsets(ath[0]);
    for (const m of own) m.setEnabled(true);
    const i = S.turn, P = S.P[i], put = club(S, i) === 7, aim = S.phase === 'aim' && prev ? lerp(prev.aim ?? S.aim, S.aim, al) : S.aim;
    const ballW = j => course.W3(S.P[j].x, S.P[j].z, GF.BALL);
    // les balles : celle qui vole, et les balles posées (pas celle d'un joueur qui a fini le trou)
    for (const j of [0, 1]) { const b = balls[j];
      if (S.ball && j === i && (S.phase === 'flight' || S.phase === 'rest')) { const B = S.ball, Q = prev?.b || [B.x, B.y, B.z]; b.position.copyFrom(course.W3(lerp(Q[0], B.x, al), lerp(Q[2], B.z, al), lerp(Q[1], B.y, al) + GF.BALL)); b.setEnabled(!(B.cup && B.stop)); }
      else { const onTee = S.P[j].x === 0 && S.P[j].z === 0; b.position.copyFrom(ballW(j)); if (onTee) b.position.y += 0.045; b.setEnabled(!S.P[j].in && (!onTee || j === i)); } }
    // le regard : à l'adresse, la tête reste sur la balle (même pendant le swing) ; en vol, les deux suivent la balle qui part
    for (const j of [0, 1]) { const A = ath[j], fly = S.phase === 'flight'; A.gaze = balls[fly ? i : j].isEnabled() ? balls[fly ? i : j].position : null; A.gazeW = S.phase === 'over' ? 0 : fly ? 0.9 : j === i ? 0.55 : 0.4; }
    teePeg.position.copyFrom(course.W3(0, 0, 0.022)); teePeg.setEnabled(P.x === 0 && P.z === 0 && S.phase !== 'hole');
    // la traînée de la balle en vol
    if (S.phase === 'flight' && !shotPut) { const p = balls[i].position.clone(); if (!pts.length || Vector3.Distance(p, pts[pts.length - 1]) > 0.5) pts.push(p); if (pts.length > NT) pts.shift(); }
    const tp = Array.from({ length: NT }, (_, k) => (pts[Math.min(k, pts.length - 1)] || new Vector3(0, -5, 0)));
    MeshBuilder.CreateLines('trail', { points: tp, instance: trail }); trail.setEnabled(pts.length > 1 && (S.phase === 'flight' || S.phase === 'rest'));
    // le cercle : où tombe un coup plein sans vent (pour un putt : rien, on lit la pente du green)
    const mine = !S.cfg.bot[i] && (i === K.me || S.cfg.bot[K.me]);
    if ((S.phase === 'aim' || S.phase === 'swing') && !put && mine) {
      if (!aimC || aimC.a !== aim || aimC.i !== i || aimC.k !== club(S, i)) { const b = predict(S, i, aim, 1, false); aimC = { a: aim, i, k: club(S, i), p: course.W3((b.land || [b.x])[0], (b.land || [0, b.z])[1]) }; }
      ring.setEnabled(true); ring.position.copyFrom(aimC.p); ring.position.y = 0.06; const far = Vector3.Distance(aimC.p, ballW(i)); ring.scaling.setAll(Math.max(1, far / 70));
      MeshBuilder.CreateDashedLines('aimLine', { points: [ballW(i).add(up.scale(0.05)), aimC.p.add(up.scale(0.08))], dashNb: 40, instance: aimLine }); aimLine.setEnabled(true);
    } else if ((S.phase === 'aim' || S.phase === 'swing') && put && mine) {   // au putt : la ligne de visée sur 3 m
      ring.setEnabled(false); const b0 = ballW(i); MeshBuilder.CreateDashedLines('aimLine', { points: [b0.add(up.scale(0.02)), b0.add(dirOf(aim).scale(3)).add(up.scale(0.02))], dashNb: 20, instance: aimLine }); aimLine.setEnabled(true);
    } else { ring.setEnabled(false); aimLine.setEnabled(false); }
    if (!map.hidden) drawMap(S, aim, ring.isEnabled() && aimC ? [aimC.p.x + S.H.px, aimC.p.z + S.H.D] : null);
    // les golfeurs
    for (const j of [0, 1]) {
      const A = ath[j], Pj = S.P[j], me = j === i && S.phase !== 'hole' && S.phase !== 'over'; A.hands = null; A.gesture(null, 0, 0); A.look = 0;
      const e = emoT[j] && now > emoT[j] && now - emoT[j] < 3500 ? (emo[j] > 0 ? 'MX_gf_win' : 'MX_gf_bad') : S.phase === 'over' ? (S.winner === j ? 'MX_gf_win' : 'MX_gf_fail') : null;
      if (me && !e) {
        const yaw = aim, pu = put, F = pu ? PT : DR, o = OFF[pu ? 1 : 0], [ox, oz] = rot(yaw, o[0], o[1]), bw = ballW(j), pos = new Vector3(bw.x - ox, 0, bw.z - oz);
        let f = F.addr;
        if (S.phase === 'swing') f = lerp(F.addr, F.top, clamp(S.hold / GF.FULL, 0, 1));
        else if (S.phase === 'down') { const T0 = pu ? 8 : 16, top = lerp(F.addr, F.top, clamp(S.hold / GF.FULL, 0, 1)); f = lerp(top, F.hit, clamp(1 - (S.t - al) / T0, 0, 1)); }
        else if (S.phase === 'flight' || S.phase === 'rest') { f = Math.min(F.end, F.hit + (now - shotAt) / 1000 * 30); }
        if (S.phase === 'flight' || S.phase === 'rest') { pos.copyFrom(A._gp || pos); }   // il ne bouge pas pendant que la balle vole
        A._gp = pos.clone(); A.emo = null; A.set(pos.x, pos.z, yaw); A.loco(0, 0, false, dt); A.act(pu ? 'MX_gf_putt' : 'MX_gf_drive', f, 1);
        A.root.computeWorldMatrix(true); placeClub(A, pu, pos, yaw); clubs[pu ? 1 : 0].setEnabled(true); clubs[pu ? 0 : 1].setEnabled(false);
      } else {   // l'autre attend un peu en retrait, tourné vers celui qui joue
        const b = Pj.in ? course.W3(S.H.px + (j ? 3 : -3), S.H.D - GF.GR - 2) : course.W3(Pj.x, Pj.z), a = course.W3(S.P[i].x, S.P[i].z);
        const d = dirOf(S.aim), side = new Vector3(d.z, 0, -d.x), at = Pj.x === S.P[i].x && Pj.z === S.P[i].z || Vector3.Distance(b, a) < 4 ? a.subtract(d.scale(4)).add(side.scale(j === i ? 2.5 : -2.5)) : b.add(side.scale(-1.2));
        A.emo = e; A.set(at.x, at.z, Math.atan2(a.x - at.x, a.z - at.z)); A.loco(0, 0, false, dt); A.act(null);
      }
    }
    if (!(S.phase === 'aim' || S.phase === 'swing' || S.phase === 'down' || S.phase === 'flight' || S.phase === 'rest')) for (const c of clubs) c.setEnabled(false);
    course.update(dt);
    cam(dt, S, al, aim, put);
    // la jauge : maintenue, elle monte jusqu'à 100 % (le blanc) puis passe dans le rouge, où la balle part de travers
    const pw = $('pdPow');
    if (mine && !S.cfg.bot[i] && (S.phase === 'aim' || S.phase === 'swing' || S.phase === 'down')) {
      const k = club(S, i), d = distPin(S.H, P.x, P.z); pw.classList.add('on', 'zone', 'golf');
      $('pdPowI').style.width = clamp(S.hold / (GF.FULL * GF.OVER), 0, 1) * 100 + '%';
      $('pdPowT').innerHTML = S.phase === 'aim' ? `${tr(CLUBS[k].n)} · ${d < 10 ? d.toFixed(1).replace('.', ',') : Math.round(d)} m ${tr('du drapeau')} · ${fmtW(S, aim)}`
        : Math.round(S.hold / GF.FULL * 100) + ' %' + (S.hold > GF.FULL ? ' · ' + tr('trop fort !') : '');
    } else pw.classList.remove('on', 'zone', 'golf');
  };

  function cam(dt, S, al, aim, put) {
    if (K.dbgCam) { K.cam.position.set(...K.dbgCam[0]); K.cam.setTarget(new Vector3(...K.dbgCam[1])); return; }
    const i = S.turn, P = S.P[i], b = course.W3(P.x, P.z), d = dirOf(aim), side = new Vector3(d.z, 0, -d.x);
    let want, tgt, sp = 3;
    const t = (performance.now() - shotAt) / 1000;
    if (S.phase === 'hole' || S.phase === 'over') { want = new Vector3(6, 4.5, -18); tgt = new Vector3(0, 0.5, 0); sp = 1.2; }
    else if ((S.phase === 'flight' || S.phase === 'rest') && !shotPut && t > 1.1 && endP) {   // là où la balle va tomber, un peu de côté
      const bd = balls[i].position; want = endP.subtract(d.scale(12)).add(side.scale(8)).add(up.scale(4.5)); tgt = Vector3.Lerp(bd, endP, 0.25); sp = t < 1.4 ? 50 : 3;
    } else if (S.phase === 'flight' || S.phase === 'rest') {   // derrière le joueur, on suit la balle des yeux
      want = b.subtract(d.scale(shotPut ? 2.8 : 5)).add(up.scale(shotPut ? 1.2 : 1.9)); tgt = shotPut ? balls[i].position.add(d.scale(1.5)) : balls[i].position.clone(); sp = shotPut ? 2 : 4;
    } else {   // à l'adresse : derrière la balle, dans la ligne de visée
      const far = put ? Math.min(distPin(S.H, P.x, P.z) + 1, 8) : 40;
      want = b.subtract(d.scale(put ? 4.6 : 7)).add(up.scale(put ? 2.3 : 3.6)).add(side.scale(put ? 0.5 : -0.6)); tgt = b.add(d.scale(far)); tgt.y = 0; sp = 5;
    }
    if (camInit) { camPos.copyFrom(want); camTgt.copyFrom(tgt); camInit = false; }
    const k = Math.min(1, dt * sp); camPos.addInPlace(want.subtract(camPos).scale(k)); camTgt.addInPlace(tgt.subtract(camTgt).scale(Math.min(1, dt * sp * 1.5)));
    K.cam.fov = FOV; K.cam.position.copyFrom(camPos); K.cam.setTarget(camTgt);
  }
  return V;
}
