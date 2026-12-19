// Les sons, fabriqués en direct (rien d'enregistré) : la frappe de la raquette, le rebond, le filet, le crissement des chaussures,
// l'arbitre parle avec la voix du système si elle existe.
export function makeAudio() {
  let ac = null, master = null, vol = 0.8;
  const ensure = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
    try { ac = new AudioContext(); } catch { return null; }
    master = ac.createGain(); master.gain.value = vol;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ac.destination);
    if (clapBytes) decodeClap();
    return ac;
  };
  const decodeClap = () => { const b = clapBytes; clapBytes = null; ac.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).then(d => { CLAP = d; }).catch(() => {}); };
  const noiseBuf = (sec, color = 'white') => {
    const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let l = 0, p = [0, 0, 0];
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1;
      if (color === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
      else if (color === 'pink') { p[0] = 0.997 * p[0] + w * 0.029591; p[1] = 0.985 * p[1] + w * 0.032534; p[2] = 0.95 * p[2] + w * 0.048056; d[i] = (p[0] + p[1] + p[2] + w * 0.05) * 1.6; }
      else d[i] = w; }
    return b;
  };
  let NB = null, CLAP = null, clapBytes = null, AP = null;
  const burst = (t, dur, f, q, g, type = 'bandpass', pan = 0) => {
    const s = ac.createBufferSource(); s.buffer = NB || (NB = noiseBuf(1)); s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gn = ac.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + 0.002); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const pn = ac.createStereoPanner(); pn.pan.value = pan;
    s.connect(fl); fl.connect(gn); gn.connect(pn); pn.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  };
  const tone = (t, dur, f0, f1, g, type = 'sine', pan = 0) => {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const gn = ac.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + 0.003); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const pn = ac.createStereoPanner(); pn.pan.value = pan; o.connect(gn); gn.connect(pn); pn.connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  const A = {
    unlock: ensure,
    setVol(v) { vol = v; if (master) master.gain.value = v; },
    // la frappe : un « pok » sec (cordage), un corps grave, plus clair et plus fort si c'est bien centré
    hit(power, q, pan = 0) { if (!ensure()) return; const t = ac.currentTime, g = 0.35 + Math.min(1, power / 40) * 0.6;
      burst(t, 0.05, 1400 + q * 1200, 2.2, g, 'bandpass', pan); tone(t, 0.07, 260 + q * 140, 120, g * 0.7, 'sine', pan); burst(t, 0.12, 4200, 1, g * 0.12 * (1 - q), 'highpass', pan);
      if (q > 0.85) tone(t, 0.05, 1800, 1500, 0.08, 'triangle', pan); },
    bounce(v, pan = 0, far = 0) { if (!ensure()) return; const t = ac.currentTime, g = Math.min(0.5, 0.08 + v / 25) * (far ? 0.55 : 1); burst(t, 0.04, 900, 3, g, 'bandpass', pan); tone(t, 0.05, 330, 160, g * 0.6, 'sine', pan); },
    net() { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.25, 300, 0.8, 0.4, 'lowpass'); burst(t + 0.01, 0.2, 2500, 4, 0.08); },
    cord() { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.12, 180, 120, 0.3); burst(t, 0.08, 1200, 5, 0.15); },
    squeak(pan = 0) { if (!ensure()) return; const t = ac.currentTime, f = 2400 + Math.random() * 1600; tone(t, 0.06 + Math.random() * 0.05, f, f * (1.1 + Math.random() * 0.2), 0.035, 'sine', pan); },
    whoosh(k = 1) { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.18, 900, 0.7, 0.06 * k, 'bandpass'); },
    toss() { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.06, 500, 2, 0.05); },
    // le public : un vrai enregistrement d'applaudissements (assets/applause.ogg, 12 s, CC0), joué à partir d'un endroit au hasard ;
    // un seul à la fois (le précédent s'efface), sous le niveau des frappes. Le « ooh » reste muet : fabriqué par calcul, il sonnait faux.
    loadClap(bytes) { clapBytes = bytes; if (ac) decodeClap(); },
    applause(k = 1, sec = 2.6) { if (!ensure() || !CLAP) return; const t = ac.currentTime, dur = Math.min(CLAP.duration - 0.5, sec * 1.8), lvl = 0.15 + 0.13 * Math.min(1, k / 1.6);
      if (AP) { AP.g.gain.cancelScheduledValues(t); AP.g.gain.setTargetAtTime(0, t, 0.1); AP.s.stop(t + 0.6); }
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = CLAP; s.playbackRate.value = 0.96 + Math.random() * 0.08; s.connect(g); g.connect(master);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.2); g.gain.setTargetAtTime(0, t + sec * 0.55, sec * 0.3);
      s.start(t, Math.random() * (CLAP.duration - dur - 0.2), dur); AP = { s, g }; s.onended = () => { if (AP?.s === s) AP = null; }; },
    ooh() {},
    // la boxe : le gant qui frappe (un choc sourd et une claque), la garde qui encaisse, la cloche du ring
    punch(power = 1, big = 0, pan = 0) { if (!ensure()) return; const t = ac.currentTime, g = 0.35 + power * 0.4;
      tone(t, 0.12 + big * 0.06, 120 + big * 20, 45, g, 'sine', pan); burst(t, 0.08, 500, 0.8, g * 0.6, 'lowpass', pan); burst(t, 0.03, 2400, 1.2, g * 0.25, 'bandpass', pan); },
    block(pan = 0) { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.08, 160, 80, 0.3, 'sine', pan); burst(t, 0.06, 900, 1.5, 0.18, 'bandpass', pan); },
    bell(n = 1) { if (!ensure()) return; for (let k = 0; k < n; k++) { const t = ac.currentTime + k * 0.32; for (const [f, g] of [[1180, 0.18], [2950, 0.07], [4200, 0.04], [590, 0.06]]) tone(t, 1.6, f, f * 0.995, g, 'sine'); } },
    // l'élan qui s'enflamme ; un pas sur le bois ; une petite note quand le geste est parfait
    fire() { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.7, 420, 0.6, 0.45, 'lowpass'); burst(t + 0.02, 0.45, 1700, 0.7, 0.16); tone(t, 0.4, 85, 330, 0.16, 'sawtooth'); },
    step() { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.07, 130, 60, 0.16); burst(t, 0.04, 700, 1.2, 0.07); },
    chime() { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.35, 1320, 1318, 0.07); tone(t + 0.07, 0.45, 1980, 1977, 0.06); },
    // le bowling : la boule qui roule (un grondement continu), le choc dans les quilles, les quilles qui s'entrechoquent
    roll(lvl) { if (!ensure()) return; if (!A.rg) { const s = ac.createBufferSource(); s.buffer = noiseBuf(4, 'brown'); s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
        A.rg = ac.createGain(); A.rg.gain.value = 0; s.connect(f); f.connect(A.rg); A.rg.connect(master); s.start(); }
      A.rg.gain.setTargetAtTime(lvl * 0.9, ac.currentTime, 0.08); },
    pins(v = 1) { if (!ensure()) return; const t = ac.currentTime, n = Math.min(8, 2 + Math.round(v * 3));
      for (let k = 0; k < n; k++) { const d = Math.random() * 0.12 * (k ? 1 : 0); burst(t + d, 0.06, 1500 + Math.random() * 2200, 3, 0.12 + v * 0.06); tone(t + d, 0.09, 520 + Math.random() * 300, 380, 0.08); } },
    crash() { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.35, 1800, 0.7, 0.5); burst(t, 0.25, 300, 0.6, 0.4, 'lowpass'); A.pins(2); },
    // le football : la frappe (un choc sourd et le claquement du cuir), le poteau (un tube d'acier qui sonne), le coup de sifflet
    kick(k = 1) { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.1, 140, 55, 0.5 * k + 0.2); burst(t, 0.05, 1100, 1.1, 0.35 * k + 0.1); burst(t, 0.02, 3000, 1.5, 0.08); },
    post() { if (!ensure()) return; const t = ac.currentTime; for (const [f, g] of [[620, 0.16], [1530, 0.07], [2710, 0.03]]) tone(t, 0.9, f, f * 0.99, g); burst(t, 0.03, 2000, 1, 0.2); },
    whistle() { if (!ensure()) return; const t = ac.currentTime, o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), bp = ac.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = 2650; lfo.frequency.value = 28; lg.gain.value = 120; lfo.connect(lg); lg.connect(o.frequency); bp.type = 'bandpass'; bp.frequency.value = 2650; bp.Q.value = 3;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.setValueAtTime(0.06, t + 0.3); g.gain.linearRampToValueAtTime(0, t + 0.36);
      o.connect(bp); bp.connect(g); g.connect(master); o.start(t); lfo.start(t); o.stop(t + 0.4); lfo.stop(t + 0.4); },
    // l'arc : la corde qui claque au lâcher, la flèche qui se plante dans la paille
    gun() { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.03, 2600, 0.7, 0.55); burst(t, 0.35, 450, 0.5, 0.3, 'lowpass'); tone(t, 0.08, 160, 60, 0.25); },
    bow() { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.22, 120, 96, 0.22, 'triangle'); burst(t, 0.03, 2200, 1.2, 0.14); burst(t, 0.12, 600, 2, 0.05); },
    splash(k = 1, pan = 0) { if (!ensure()) return; const t = ac.currentTime; burst(t, 0.3 + 0.3 * k, 1300, 0.7, 0.05 + 0.12 * k, 'bandpass', pan); burst(t, 0.45 * k + 0.1, 380, 0.6, 0.05 + 0.1 * k, 'lowpass', pan); },
    buzz() { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.6, 440, 438, 0.06, 'square'); tone(t, 0.6, 660, 657, 0.03, 'square'); },
    clash(k = 1) { if (!ensure()) return; const t = ac.currentTime; for (const [f, g] of [[2400, 0.09], [3900, 0.05], [5600, 0.03]]) tone(t, 0.25, f, f * 0.98, g * k); burst(t, 0.03, 4000, 2, 0.15 * k); },
    // le billard : deux billes qui se cognent (un clic clair, plus fort selon la vitesse), la bande (sourd), la poche (la bille tombe
    // et roule dans la gouttière), la queue qui frappe la blanche (le cuir du procédé)
    // la balle de ping-pong : un « toc » creux sur la raquette (plus grave), un « tic » sec sur la table
    clack(k = 1) { if (!ensure()) return; const t = ac.currentTime, g = Math.min(0.45, 0.05 + k * 0.12); tone(t, 0.035, 3100, 2900, g * 0.5, 'sine'); burst(t, 0.025, 4200, 2.5, g, 'bandpass'); },
    cushion(k = 1) { if (!ensure()) return; const t = ac.currentTime, g = Math.min(0.3, 0.04 + k * 0.08); tone(t, 0.07, 150, 90, g, 'sine'); burst(t, 0.04, 600, 1, g * 0.5, 'lowpass'); },
    pocket() { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.12, 170, 70, 0.35); burst(t + 0.02, 0.06, 1800, 2, 0.12); for (let k = 1; k < 4; k++) burst(t + 0.12 + k * 0.09, 0.05, 900, 2, 0.06 / k); },
    cue(k = 1) { if (!ensure()) return; const t = ac.currentTime, g = 0.08 + k * 0.25; burst(t, 0.03, 1500, 1.5, g, 'bandpass'); tone(t, 0.05, 420, 260, g * 0.6, 'sine'); },
    // la pétanque : deux boules d'acier qui se cognent (un « clac » qui sonne), la boule qui tombe dans le gravier
    boule(k = 1) { if (!ensure()) return; const t = ac.currentTime, g = Math.min(0.5, 0.1 + k * 0.4); burst(t, 0.02, 3500, 2, g, 'bandpass'); for (const [f, a] of [[2150, 0.12], [3420, 0.06], [5100, 0.03]]) tone(t, 0.18 + k * 0.1, f, f * 0.995, a * g * 2); },
    gravel(k = 1) { if (!ensure()) return; const t = ac.currentTime, g = 0.06 + k * 0.25; burst(t, 0.12 + k * 0.08, 900, 0.6, g, 'bandpass'); burst(t, 0.06, 2600, 1, g * 0.35); tone(t, 0.07, 120, 60, g * 0.6); },
    thud(k = 1) { if (!ensure()) return; const t = ac.currentTime; tone(t, 0.09, 210, 85, 0.3 * k); burst(t, 0.04, 900, 1, 0.22 * k); },
    // l'arbitre : la voix française du système, si elle existe (sinon rien)
    say(txt) { try { const ss = window.speechSynthesis; if (!ss || !txt) return; const v = ss.getVoices().find(v => /^fr/i.test(v.lang)); if (!v) return; ss.cancel(); const u = new SpeechSynthesisUtterance(txt); u.voice = v; u.lang = v.lang; u.rate = 1.02; u.pitch = 0.95; u.volume = Math.min(1, vol * 0.6); ss.speak(u); } catch {} },
    close() { try { ac && ac.close(); } catch {} try { window.speechSynthesis?.cancel(); } catch {} },
  };
  return A;
}
