// Le jeu entre amis. Le serveur de parties de NeoDex (ctx.room) sert seulement à se trouver : un code, puis l'offre et la réponse
// de connexion. Ensuite les deux PC se parlent en direct (WebRTC), sans passer par le serveur (rien n'est envoyé à Cloudflare après).
// D'abord le salon : chacun voit l'autre, peut changer le sport et la longueur du match, et dit s'il est prêt. Quand les deux le sont,
// l'hôte lance le match. Pendant le match, chaque PC envoie ses touches à chaque image avec 2 images d'avance ; si celles de l'autre
// arrivent en retard, on suppose qu'il garde les mêmes, et si on s'est trompé on revient en arrière et on recalcule (« rollback »).
// Le canal direct peut perdre des messages : le salon est renvoyé toutes les demi-secondes, le départ du match jusqu'à ce que l'autre
// réponde, et chaque paquet de touches repart de la dernière image que l'autre a confirmée.
import { NOIN, IN_KEYS, clone, inEq, stateHash, clamp } from './core.js';
const DELAY = 2, MAXAHEAD = 9, ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const SPORTS = ['tennis', 'boxe', 'bowling', 'penalty', 'archery', 'sprint', 'golf', 'baseball', 'swim', 'trap', 'pool', 'petanque', 'hoops'];

export function makeNet(ctx, H) {
  const room = ctx.room, tr = H.tr;
  const N = { host: false, me: 0, code: '', pc: null, dc: null, open: false, peer: '', rtt: 0, lastRx: 0, play: null, hello: null,
    lob: { sport: 'tennis', len: 3, rev: 0, ready: 0 }, them: { sport: '', len: 0, rev: -1, ready: 0 }, timer: 0, goT: 0 };
  const say = s => H.say(s);
  const tx = o => { if (N.dc && N.dc.readyState === 'open') try { N.dc.send(JSON.stringify(o)); } catch {} };
  const myName = () => { try { return String(ctx.host?.pref?.('amiNom') || '').slice(0, 16); } catch { return ''; } };
  function close(why) {
    try { N.dc && N.dc.close(); } catch {} try { N.pc && N.pc.close(); } catch {}
    const was = N.open || !!N.play; N.dc = N.pc = null; N.open = false; N.play = null; N.peer = ''; N.hello = null; clearInterval(N.timer);
    if (N.code) { room?.leave().catch(() => {}); N.code = ''; }
    if (why) say(why); if (was) H.end(why);
  }
  const waitIce = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); r(); } }; pc.addEventListener('icegatheringstatechange', f); setTimeout(r, 4000); });
  const newPC = () => { const pc = N.pc = new RTCPeerConnection({ iceServers: ICE }); pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') close(tr('Connexion directe impossible entre vos deux réseaux (pare-feu ou box trop fermés).')); }; return pc; };
  const sendLob = () => tx({ t: 'lob', s: N.lob.sport, l: N.lob.len, r: N.lob.rev, rd: N.lob.ready });
  function setupDC(dc) {
    N.dc = dc;
    dc.onopen = () => { N.open = true; N.lastRx = performance.now(); if (N.code) { room.leave().catch(() => {}); N.code = ''; } say(tr('Connecté !'));
      const p = H.pref(); N.lob = { sport: SPORTS.includes(p.sport) ? p.sport : 'tennis', len: p.len, rev: 0, ready: 0 }; N.them = { sport: '', len: 0, rev: -1, ready: 0 };
      tx({ t: 'hello', v: H.version, n: myName(), p: H.profile() }); tx({ t: 'ping', at: performance.now() });
      // le salon : renvoyé régulièrement (le canal peut perdre des messages), et l'ami qui ne répond plus est signalé
      clearInterval(N.timer); N.timer = setInterval(() => { if (!N.open) return; if (!N.play) { sendLob(); if (performance.now() - N.lastRx > 9000) close(tr('Ton ami ne répond plus.')); } }, 500);
    };
    dc.onclose = () => { if (N.dc === dc && N.open) close(tr('La connexion avec ton ami est coupée.')); };
    dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } N.lastRx = performance.now(); onMsg(m); };
  }
  const safeP = p => ({ femme: p?.femme ? 1 : 0, kit: clamp(p?.kit | 0, 0, 3), auto: p?.auto ? 1 : 0 });
  function onMsg(m) {
    if (m.t === 'ping') tx({ t: 'pong', at: m.at });
    else if (m.t === 'pong') N.rtt = performance.now() - m.at;
    else if (m.t === 'hello') {
      if (String(m.v) !== H.version) return close(tr("Vous n'avez pas la même version de Zingi Sports. Mettez-le à jour tous les deux."));
      const first = !N.hello; N.hello = { name: String(m.n || '').slice(0, 16), p: safeP(m.p) };
      if (first) { sendLob(); H.lobby(); }
    }
    else if (m.t === 'lob' && N.hello) {
      const s = SPORTS.includes(m.s) ? m.s : 'tennis', r = m.r | 0, L = N.lob;
      N.them = { sport: s, len: m.l | 0, rev: r, ready: m.rd ? 1 : 0 };
      // le plus récent gagne ; à égalité, c'est le choix de l'hôte qui compte
      if (r > L.rev || (r === L.rev && !N.host && (s !== L.sport || (m.l | 0) !== L.len))) { const ch = s !== L.sport || (m.l | 0) !== L.len; Object.assign(L, { sport: s, len: m.l | 0, rev: r }); if (ch) L.ready = 0; }
      if (!N.play) H.lobby();
      tryGo();
    }
    else if (m.t === 'go' && !N.host) { if (!N.play || N.play.seed !== (m.cfg?.seed | 0)) start(m.cfg); }
    else if (m.t === 'in' && N.play) recv(N.play, m);
    else if (m.t === 'bye') close(tr('Ton ami a quitté la partie.'));
  }
  // l'hôte lance le match quand les deux sont prêts sur le même sport
  function tryGo() {
    const L = N.lob, T2 = N.them;
    if (!N.host || N.play || !L.ready || !T2.ready || T2.sport !== L.sport || T2.len !== L.len || T2.rev !== L.rev) return;
    const cfg = { seed: (Math.random() * 1e9) | 0, sport: L.sport, len: L.len, auto: [H.profile().auto ? 1 : 0, N.hello.p.auto], ph: safeP(H.profile()), pg: N.hello.p };
    N.goCfg = cfg; tx({ t: 'go', cfg }); start(cfg);
  }
  function start(cfg) {
    const sport = SPORTS.includes(cfg?.sport) ? cfg.sport : 'tennis';
    const S = H.newGame({ seed: cfg.seed | 0, sport, len: cfg.len | 0, bot: [0, 0], lvl: [1, 1], auto: [cfg.auto?.[0] ? 1 : 0, cfg.auto?.[1] ? 1 : 0] });
    N.play = { S, seed: cfg.seed | 0, f: 0, inL: [], inR: [], used: [], lastR: -1, ack: -1, rb: Infinity, saves: new Map(), hashes: new Map(), theirH: new Map(), desync: false, stall: 0 };
    N.lob.ready = 0; N.them.ready = 0;
    H.start(S, N.me, { name: N.hello?.name, host: safeP(cfg.ph), guest: safeP(cfg.pg) });
  }
  const inputs = (P, f) => {
    const loc = f < DELAY ? NOIN : (P.inL[f] || NOIN);
    let rem = P.inR[f]; if (!rem) { for (let k = Math.min(f, P.lastR); k >= 0; k--) if (P.inR[k]) { rem = P.inR[k]; break; } rem = rem || NOIN; } P.used[f] = rem;
    return N.me === 0 ? [loc, rem] : [rem, loc];
  };
  // les touches reçues : vérifiées une à une (elles viennent d'un autre PC)
  const clean = a => { const o = {}; IN_KEYS.forEach((k, i) => { const v = +a?.[i] || 0; o[k] = k === 'mx' || k === 'mz' ? clamp(v, -1, 1) : k === 'f' ? Math.max(0, Math.min(3, v | 0)) : v ? 1 : 0; }); return o; };
  function recv(P, m) {
    if (!Array.isArray(m.a)) return;
    const n = Math.min(m.a.length, 64);
    for (let i = 0; i < n; i++) { const f = (m.f | 0) - n + 1 + i; if (f < 0 || P.inR[f]) continue;
      const inp = clean(m.a[i]);
      P.inR[f] = inp; if (f < P.f && P.used[f] && !inEq(P.used[f], inp)) P.rb = Math.min(P.rb, f);
      if (f === P.lastR + 1) { P.lastR = f; while (P.inR[P.lastR + 1]) P.lastR++; } }
    if (Number.isInteger(m.k)) P.ack = Math.max(P.ack, m.k);
    if (m.h) P.theirH.set(m.h[0], m.h[1]);
    for (const [k, h] of P.theirH) if (P.hashes.has(k)) { if (P.hashes.get(k) !== h) P.desync = true; P.theirH.delete(k); }
  }
  function packet(P) {
    const last = P.f - 1 + DELAY, f0 = Math.max(0, Math.min(last - 7, P.ack + 1), last - 40), a = [];
    for (let f = f0; f <= last; f++) { const I = P.inL[f] || NOIN; a.push(IN_KEYS.map(k => I[k] || 0)); }
    const o = { t: 'in', f: last, k: P.lastR, a }; const hk = [...P.hashes.keys()].pop(); if (hk !== undefined && hk !== P.sentH) { o.h = [hk, P.hashes.get(hk)]; P.sentH = hk; }
    return o;
  }
  const api = {
    active: () => !!N.play,
    state: () => N.play?.S,
    tick(local) {
      const P = N.play; if (!P) return;
      if (performance.now() - N.lastRx > 5000) return close(tr('Ton ami ne répond plus.'));
      if (N.host && P.lastR < 0 && ++N.goT % 18 === 0 && N.goCfg) tx({ t: 'go', cfg: N.goCfg });   // l'invité n'a peut-être pas reçu le départ
      if (P.rb < P.f) { const sv = P.saves.get(P.rb); if (sv) { let S = clone(sv); for (let k = P.rb; k < P.f; k++) { P.saves.set(k, clone(S)); H.step(S, inputs(P, k)); } P.S = S; } P.rb = Infinity; }
      if (P.f - P.lastR > MAXAHEAD) { P.stall++; tx(packet(P)); return; }   // l'autre a pris du retard : on l'attend un peu
      P.inL[P.f + DELAY] = local; P.saves.set(P.f, clone(P.S)); H.step(P.S, inputs(P, P.f)); P.f++;
      for (const k of P.saves.keys()) if (k < Math.min(P.lastR, P.f - 2)) { if (k % 120 === 0) P.hashes.set(k, stateHash(P.saves.get(k))); P.saves.delete(k); }
      tx(packet(P)); if (P.f % 120 === 0) tx({ t: 'ping', at: performance.now() });
    },
    stat() { const P = N.play; if (!P) return null; if (P.desync) return { txt: tr('Les deux parties ne sont plus identiques'), col: '#ff6a6a' };
      return { txt: tr('En ligne') + ' · ' + Math.round(N.rtt) + ' ms', col: N.rtt < 120 ? '#9fe8ff' : N.rtt < 200 ? '#ffd34a' : '#ff8a5a' }; },
    // le salon
    lobby: () => ({ me: { ...N.lob }, them: { ...N.them }, host: N.host, name: N.hello?.name || '' }),
    setLobby(sport, len) { const L = N.lob; if (sport === L.sport && len === L.len) return; Object.assign(L, { sport, len, rev: Math.max(L.rev, N.them.rev) + 1, ready: 0 }); sendLob(); H.lobby(); },
    ready(on) { N.lob.ready = on ? 1 : 0; sendLob(); H.lobby(); tryGo(); },
    toLobby() { N.play = null; N.lob.ready = 0; N.goCfg = null; N.goT = 0; sendLob(); },
    leave() { if (N.open) tx({ t: 'bye' }); const was = N.open; N.open = false; close(); if (was) say(''); },
    async host() {
      if (!room) return say(tr('Le jeu en ligne demande une version récente de NeoDex.'));
      close(); N.host = true; N.me = 0; say(tr('Création du salon…'));
      try { const r = await room.create('hôte'); N.code = r.code; say(tr('Code du salon : ') + r.code + ' · ' + tr('donne-le à ton ami. En attente…')); }
      catch (e) { say(tr('Impossible de créer le salon : ') + (e.message || e)); }
    },
    async join(code) {
      if (!room) return say(tr('Le jeu en ligne demande une version récente de NeoDex.'));
      close(); N.host = false; N.me = 1; say(tr('Connexion…'));
      try { const r = await room.join(String(code || '').trim().toUpperCase(), 'invité'), h = r.joueurs.find(j => j.host);
        if (!h || r.joueurs.length > 2) { await room.leave(); return say(h ? tr('Ce salon a déjà deux joueurs.') : tr('Aucun salon avec ce code.')); }
        N.code = r.code; N.peer = h.id; say(tr("Connexion directe à l'hôte…"));
        setTimeout(() => { if (!N.open && N.peer === h.id) close(tr('Connexion directe impossible entre vos deux réseaux (pare-feu ou box trop fermés).')); }, 20000);
      } catch (e) { say(tr('Impossible de rejoindre : ') + (e.message || e)); }
    },
  };
  room?.on(async ev => {
    if (!N.code) return;
    try {
      if (ev.t === 'arrive' && N.host) {
        if (N.peer) return void room.send({ t: 'pleine' }, ev.id).catch(() => {});
        N.peer = ev.id; say(tr('Ton ami arrive, connexion directe…'));
        const pc = newPC(); setupDC(pc.createDataChannel('podium', { ordered: false, maxRetransmits: 0 }));
        await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc);
        room.send({ t: 'offre', sdp: pc.localDescription.sdp }, ev.id).catch(() => {});
      } else if (ev.t === 'part' && ev.id === N.peer && !N.open) { N.peer = ''; say(tr('Ton ami est parti. Le code reste valable.')); try { N.pc && N.pc.close(); } catch {} N.pc = null; }
      else if (ev.t === 'msg' && ev.from === N.peer) {
        const m = ev.data || {};
        if (m.t === 'offre' && !N.host && typeof m.sdp === 'string') { const pc = newPC(); pc.ondatachannel = e => setupDC(e.channel);
          await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc);
          room.send({ t: 'reponse', sdp: pc.localDescription.sdp }, N.peer).catch(() => {}); }
        else if (m.t === 'reponse' && N.host && N.pc && typeof m.sdp === 'string') await N.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
        else if (m.t === 'pleine') close(tr('Ce salon a déjà deux joueurs.'));
      }
    } catch (e) { say(tr('Connexion impossible : ') + (e.message || e)); }
  });
  // une invitation d'un ami (bouton « Inviter » de NeoDex) : on rejoint tout seul
  ctx.onOpen?.(async () => { try { const c = room?.invitation ? await room.invitation() : null; if (c && !N.open) api.join(c); } catch {} });
  return api;
}
