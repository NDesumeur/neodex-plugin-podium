// Zingi Sports : des sports en 3D à deux, contre l'ordinateur ou entre amis en ligne. Le point d'entrée du plugin : la scène, le menu,
// le salon entre amis, les commandes, la boucle à 60 images fixes. Chaque sport a sa simulation (src/<sport>/sim.js) et son écran
// (src/<sport>/view.js) ; ce fichier les branche et s'occupe de tout ce qui est commun.
import { Vector3, Color3, Color4 } from '@babylonjs/core/Maths/math.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Scene } from '@babylonjs/core/scene.js';
import { makeStage, QUAL } from './render/stage.js';
import { makeCourt } from './render/court.js';
import { makeArena } from './render/arena.js';
import { makeAlley } from './render/alley.js';
import { makePitch } from './render/pitch.js';
import { makeRange } from './render/range.js';
import { loadAthletes, makeAthlete } from './render/athlete.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TIERS, newCup, rivalOf, cupApply, standings, EVENTS } from './cup.js';
import * as SE from './season.js';
import { makeWeather, pickMood } from './render/weather.js';
import { makePuffs } from './render/puffs.js';
import { DEFIS } from './defis.js';
import { SLOTS, KITS, open as gearOpen, needText, gid, coinsFor } from './gear.js';
import { makeAudio } from './audio.js';
import { DT, NOIN, quant, clamp } from './core.js';
import * as T from './tennis/sim.js';
import * as B from './boxe/sim.js';
import * as W from './bowling/sim.js';
import * as PN from './penalty/sim.js';
import * as AC from './archery/sim.js';
import * as SP from './sprint/sim.js';
import * as SW from './swim/sim.js';
import * as TP from './trap/sim.js';
import * as PO from './pool/sim.js';
import * as PT from './petanque/sim.js';
import * as HP from './hoops/sim.js';
import * as GO from './golf/sim.js';
import * as BS from './baseball/sim.js';
import { makeTennisView } from './tennis/view.js';
import { makeBoxeView } from './boxe/view.js';
import { makeBowlingView } from './bowling/view.js';
import { makePenaltyView } from './penalty/view.js';
import { makeArcheryView } from './archery/view.js';
import { makeSprintView } from './sprint/view.js';
import { makeSwimView } from './swim/view.js';
import { makePool } from './render/pool.js';
import { makeTrapView } from './trap/view.js';
import { makeClays } from './render/clays.js';
import { makePoolView } from './pool/view.js';
import { makeTable } from './render/table.js';
import { makePetanqueView } from './petanque/view.js';
import { makeBoulodrome } from './render/boulodrome.js';
import { makeHoopsView } from './hoops/view.js';
import { makeGym } from './render/gym.js';
import { makeGolfView } from './golf/view.js';
import { makeBaseballView } from './baseball/view.js';
import { makeField } from './render/field.js';
import { makeCourse } from './render/course.js';

import { makeTrack } from './render/track.js';
import { makeNet } from './net.js';
import CSS from './style.css';

const esc = s => String(s).replace(/[&<>\x22]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\x22': '&quot;' }[c]));
const LEVELS = ['Débutant', 'Amateur', 'Pro', 'Champion'];
// les sports : nom, dessin, la longueur d'un match (le réglage et ses valeurs), une phrase pour le choisir
const SPORTS = [
  { id: 'tennis', name: 'Tennis', len: ['Jeux pour gagner', [1, 3, 6], 3], desc: 'Maintiens, relâche au vert : le moment fait le coup',
    svg: '<circle cx="12" cy="12" r="9"/><path d="M4 7c4 2 4 8 0 10M20 7c-4 2-4 8 0 10"/>' },
  { id: 'boxe', name: 'Boxe', len: ['Reprises', [1, 3, 5], 3], desc: 'Esquive puis contre, varie tes coups, place le coup de feu',
    svg: '<path d="M7 9a5 5 0 0 1 10 0v4a4 4 0 0 1-4 4H9a2 2 0 0 1-2-2zM7 13h10M9 17v3h6v-3"/>' },
  { id: 'bowling', name: 'Bowling', len: ['Frames', [3, 5, 10], 5], desc: 'Effet, visée en biais et quille dorée à 5 points',
    svg: '<circle cx="9" cy="14" r="6"/><path d="M17 3c1.5 0 2 1.5 2 3s-1 2-1 4 1.5 3 1.5 5-1 4-2.5 4-2.5-2-2.5-4 1.5-3 1.5-5-1-2-1-4 .5-3 2-3z"/>' },
  { id: 'penalty', name: 'Tirs au but', len: ['Tirs', [3, 5, 7], 5], desc: 'Tire dans les coins, ou devine le côté dans les buts',
    svg: '<path d="M2 20V6h20v14M2 6l3 3h14l3-3M5 9v11M19 9v11"/><circle cx="12" cy="16" r="3"/>' },
  { id: 'archery', name: 'Tir à l\'arc', len: ['Flèches', [3, 6, 10], 6], desc: 'Vise contre le vent et lâche quand le viseur passe au centre',
    svg: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 12l9-9M18 3h3v3"/>' },
  { id: 'sprint', name: '100 m', len: ['Courses', [1, 3, 5], 3], desc: 'Pars au coup de pistolet, tape en rythme, plonge sur la ligne',
    svg: '<circle cx="14" cy="4" r="2"/><path d="M9 21l3-6-2-3 3-4 3 3h3M12 15l4 2v4M13 8l-4 1-2 3"/>' },
  { id: 'golf', name: 'Golf', len: ['Trous', [1, 3, 5], 3], desc: 'Lis le vent et la pente, dose ton swing, le moins de coups gagne',
    svg: '<path d="M12 21V3l7 3-7 3"/><ellipse cx="12" cy="21" rx="7" ry="1.5"/>' },
  { id: 'baseball', name: 'Baseball', len: ['Manches', [1, 2, 3], 2], desc: 'Lance rapide, courbe ou lente ; frappe quand la balle arrive',
    svg: '<circle cx="8" cy="16" r="4"/><path d="M6.5 13.5c1 .8 1 3.2 0 5M9.5 13.5c-1 .8-1 3.2 0 5M13 11l8-8 1 1-8 8z"/>' },
  { id: 'swim', name: 'Natation', len: ['Courses', [1, 3, 5], 3], desc: 'Plonge au bip, remonte au bon moment, nage dans le rythme et garde de quoi sprinter',
    svg: '<circle cx="16" cy="6" r="2"/><path d="M3 13l5-4 4 2 4-3M2 18c2 0 2-1.5 4-1.5S8 18 10 18s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/>' },
  { id: 'trap', name: 'Tir au pigeon', len: ['Plateaux', [5, 10, 15], 10], desc: 'Appelle le plateau, vise devant lui, deux cartouches ; puis les doublés',
    svg: '<ellipse cx="17" cy="6" rx="4" ry="1.6"/><path d="M2 21l9-9M8 12l3 3M11 12l2-2"/><path d="M14 11l1.5 1M19 10l1 1.5M16 13.5l.5 1.5"/>' },
  { id: 'pool', name: 'Billard', len: ['Manches pour gagner', [1, 2, 3], 2], desc: 'Vise avec le guide, dose la queue, rentre ta famille puis la noire',
    svg: '<circle cx="8" cy="15" r="3.2"/><circle cx="15.5" cy="15" r="3.2"/><circle cx="11.8" cy="9" r="3.2"/><path d="M3 21L21 3" stroke-width="1.2"/>' },
  { id: 'petanque', name: 'Pétanque', len: ['Points pour gagner', [5, 9, 13], 9], desc: 'Pointe ou tire : choisis ton coup, lis les bosses, lâche au bon moment',
    svg: '<circle cx="7" cy="16" r="4"/><circle cx="17" cy="15" r="4"/><circle cx="12" cy="19" r="1.3"/><path d="M4 7c3-4 8-4 11 0" stroke-dasharray="2 2"/>' },
  { id: 'hoops', name: 'Basket 3 points', len: ['Manches', [1, 2, 3], 2], desc: 'Cinq chariots, 60 secondes : saute et lâche au sommet, le tricolore vaut double',
    svg: '<circle cx="9" cy="15" r="5"/><path d="M4 15h10M9 10v10"/><path d="M14 6h7M15 6l1.2 4h2.6L20 6"/>' },
];
const SIM = { tennis: T, boxe: B, bowling: W, penalty: PN, archery: AC, sprint: SP, golf: GO, baseball: BS, swim: SW, trap: TP, pool: PO, petanque: PT, hoops: HP };
const sportOf = id => SPORTS.find(s => s.id === id) || SPORTS[0];
const lenOk = (sport, v) => sportOf(sport).len[1].includes(v) ? v : sportOf(sport).len[2];
// une partie neuve pour n'importe quel sport (tennis : len = jeux pour gagner)
const newGame = cfg => SIM[cfg.sport in SIM ? cfg.sport : 'tennis'].newMatch({ ...cfg, games: cfg.len });
const stepGame = (S, ins) => SIM[S.sport].step(S, ins);

export default async function (ctx) {
  const view = ctx.view || document.body, tr = ctx.t || (s => s), host = ctx.host;
  host?.addStyle ? host.addStyle(CSS) : document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  view.classList.add('pdView');
  view.innerHTML = `<canvas id="pdCv" tabindex="0" aria-label="Zingi Sports"></canvas>
  <div class="pdLayer">
    <div class="pdScore" id="pdScore" hidden></div>
    <div class="pdCall" id="pdCall"></div>
    <div class="pdSpeed" id="pdSpeed"></div>
    <div class="pdPow" id="pdPow"><em id="pdPowT"></em><i id="pdPowI"></i><s></s></div>
    <div class="pdEl" id="pdEl" hidden><b></b><i><u></u></i></div>
    <div class="pdHint" id="pdHint" hidden></div>
    <div class="pdFeel" id="pdFeel"></div>
    <div class="pdNet" id="pdNetS"></div>
    <div class="pdEnd" id="pdEnd" hidden></div>
  </div>
  <div class="pdMenu" id="pdMenu"></div>
  <div class="pdPause" id="pdPause" hidden><h2 style="margin:0">${esc(tr('Pause'))}</h2><button class="pdGo" id="pdResume">${esc(tr('Reprendre'))}</button><button class="pdGo alt" id="pdQuit">${esc(tr('Quitter le match'))}</button></div>
  <div class="pdTuto" id="pdTuto" hidden><div class="card" id="pdTutoC"></div></div>
  <div class="pdLoad" id="pdLoad">${esc(tr('Préparation du stade…'))}</div>`;
  const $ = id => view.querySelector('#' + id), cv = $('pdCv');
  const audio = makeAudio();

  // les réglages du joueur (gardés dans le dossier du plugin s'il existe)
  const opt = { sport: 'tennis', lvl: 1, len: {}, auto: 1, femme: 0, kit: 0, qual: 'moyen' };
  try { const s = await ctx.folder?.read?.('reglages.json'); if (s) Object.assign(opt, JSON.parse(s)); } catch {}
  if (!opt.len || typeof opt.len !== 'object') opt.len = {}; if (opt.games) { opt.len.tennis = opt.games; delete opt.games; }
  if (!opt.vu || typeof opt.vu !== 'object') opt.vu = {};   // les aides déjà lues, par sport
  if (!(opt.sport in SIM)) opt.sport = 'tennis';
  if (!opt.defis || typeof opt.defis !== 'object') opt.defis = {};   // les défis réussis : { sport: [0/1 × 5] }
  if (!opt.gear || typeof opt.gear !== 'object') opt.gear = {};   // le vestiaire : l'objet choisi pour chaque place
  if (!opt.look || typeof opt.look !== 'object') opt.look = { hair: opt.femme ? 2 : 0 };   // l'apparence : peau, coiffure, couleur, barbe
  if (!opt.owned || typeof opt.owned !== 'object') opt.owned = {}; if (!(opt.coins >= 0)) opt.coins = 0;   // les objets achetés, les pièces
  for (const k of ['racket', 'glove', 'ball']) if (!(opt.gear[k] >= 0 && opt.gear[k] < SLOTS[k].length)) opt.gear[k] = 0;
  for (const [k, d] of [['skin', 2], ['hair', 0], ['hairc', 0]]) if (!(opt.look[k] >= 0 && opt.look[k] < SLOTS[k].length)) opt.look[k] = d;
  if (!(opt.kit >= 0 && opt.kit < KITS.length)) opt.kit = 0;
  if (!opt.cup || !Array.isArray(opt.cup.won)) opt.cup = { won: [0, 0, 0], med: [0, 0, 0] };   // les coupes gagnées (Bronze, Argent, Or), les médailles (or, argent, bronze)
  if (!opt.season?.cal || opt.season.cal.length !== SE.STOPS || opt.season.pts?.length !== 41) opt.season = null;   // la saison en cours (ou rien)
  opt.seaBest = opt.seaBest || 0; if (![0, 1, 2, 3].includes(opt.sky)) opt.sky = 0;
  const saveOpt = () => { try { ctx.folder?.write?.('reglages.json', JSON.stringify(opt))?.catch?.(() => {}); } catch {} };
  const lenOf = sp => lenOk(sp, opt.len[sp]);

  const Q = QUAL[opt.qual] || QUAL.moyen;
  const st = makeStage(cv, Q), { engine, scene, cam } = st, weather = makeWeather(st), puffs = makePuffs(scene); let mood = 'jour';
  const readFile = ctx.files?.read || (rel => fetch(rel).then(r => r.arrayBuffer()).then(b => new Uint8Array(b)));
  st.people = await readFile('assets/public.bin');
  readFile('assets/applause.ogg').then(b => audio.loadClap(b)).catch(() => {});
  // le stade de tennis : ses maillages sont notés pour pouvoir l'éteindre quand on change de sport
  const before = new Set(scene.meshes), courtObj = makeCourt(st, Q), courtMeshes = scene.meshes.filter(m => !before.has(m));
  const court = { ...courtObj, show: on => { for (const m of courtMeshes) m.setEnabled(on); } };
  court.show(false);   // allumé par l'écran du tennis : sinon le stade restait dans la salle quand on démarre sur un autre sport
  let arena = null, alley = null, pitch = null, range = null, track = null, course = null, field = null, pool = null, clays = null, table = null, boulo = null, gym = null
  addEventListener('resize', onResize); function onResize() { engine.resize(); }
  new ResizeObserver(onResize).observe(view);

  // l'éclairage : le grand soleil du stade, ou la salle sombre éclairée d'en haut (boxe, bowling)
  const pipeVig = st.pipe.imageProcessing;
  function setLook(look, id) {
    const out = look === 'outdoor'; setLook0(look, id, out); weather.apply(mood, out);
  }
  function setLook0(look, id, out) {
    st.sky.setEnabled(out);
    scene.clearColor = out ? new Color4(0.7, 0.8, 0.92, 1) : new Color4(0.01, 0.01, 0.018, 1);
    const d = out ? (id === 'archery' ? new Vector3(-st.SUN.x, -st.SUN.y, st.SUN.z) : st.SUN.scale(-1)) :   // les cibles regardent vers -z : le soleil dans le dos de l'archer
      id === 'bowling' ? new Vector3(0.05, -1, 0.3).normalize() : new Vector3(0.5, -1, 0.35).normalize();
    st.sun.direction = d; st.sun.position = d.scale(-60); st.sun.intensity = out ? 3.1 : id === 'bowling' ? 3.2 : 4.4;
    st.sun.diffuse = out ? new Color3(1, 0.95, 0.86) : new Color3(1, 0.96, 0.9);
    scene.environmentIntensity = out ? 0.9 : id === 'boxe' ? 0.85 : 0.5;
    scene.getLightByName('hemi').intensity = id === 'boxe' ? 0.7 : out ? 0.12 : 0.35;   // le côté dans l'ombre des boxeurs reste lisible quand on tourne autour
    scene.fogMode = out ? Scene.FOGMODE_NONE : Scene.FOGMODE_EXP2; scene.fogDensity = id === 'bowling' ? 0.018 : 0.07;   // la salle se perd dans le noir, le ring reste net
    scene.fogColor = new Color3(0.01, 0.01, 0.018);
    pipeVig.vignetteWeight = out ? 1.6 : 2.6;
    scene.imageProcessingConfiguration.exposure = out ? 2.2 : id === 'bowling' ? 1.3 : 1.05;   // plein jour : le blanc du maillot et des lignes doit être blanc
    if (look === 'hall') {   // une grande salle claire (piscine) : des projecteurs partout, peu de brume
      st.sun.direction = new Vector3(0.25, -1, 0.3).normalize(); st.sun.position = st.sun.direction.scale(-60); st.sun.intensity = 3.4;
      scene.clearColor = new Color4(0.05, 0.055, 0.07, 1); scene.environmentIntensity = 0.85; scene.getLightByName('hemi').intensity = 0.55;
      scene.fogDensity = 0.006; scene.fogColor = new Color3(0.06, 0.065, 0.08); pipeVig.vignetteWeight = 1.8; scene.imageProcessingConfiguration.exposure = 1.25;
    }
    if (look === 'pool') {   // la salle de billard : noire autour, la lampe au-dessus de la table, la lumière tombe droit
      st.sun.direction = new Vector3(0.04, -1, 0.06).normalize(); st.sun.position = st.sun.direction.scale(-60); st.sun.intensity = 3.6;
      scene.environmentIntensity = 0.45; scene.getLightByName('hemi').intensity = 0.3; scene.fogDensity = 0.045; pipeVig.vignetteWeight = 2.2; scene.imageProcessingConfiguration.exposure = 1.15;
    }
  }
  const glowMats = {};
  const glowMat = (r, g, b) => glowMats[[r, g, b]] ||= Object.assign(new StandardMaterial('glow' + r + g + b, scene), { emissiveColor: new Color3(r, g, b), disableLighting: true });

  // les sportifs
  const assets = await loadAthletes(scene, readFile);
  let ath = [], athKey = '';
  function makeAths(fem, kits) {
    const key = V.id + fem + kits + me + JSON.stringify(opt.gear) + JSON.stringify(opt.look); if (key === athKey) return; athKey = key;
    // ton matériel du vestiaire va à ton athlète seulement
    const gear = { racket: SLOTS.racket[opt.gear.racket].c, glove: SLOTS.glove[opt.gear.glove].c }, lk = opt.look;
    const look = { skin: SLOTS.skin[lk.skin].c, hair: SLOTS.hair[lk.hair], hairc: SLOTS.hairc[lk.hairc].c, beard: lk.beard };
    for (const a of ath) a.dispose(); ath = [0, 1].map(i => makeAthlete(st, assets, { i, femme: fem[i], kit: kits[i], gear: i === me ? gear : null, look: i === me ? look : null, ...V.ath }));
  }
  const menuAths = () => (me = 0, makeAths([opt.femme, opt.femme ? 0 : 1], [opt.kit, (opt.kit + 1) % 4]));

  // ——— ce que les écrans des sports reçoivent ———
  let mode = 'menu', paused = false, S = null, prev = null, me = 0, acc = 0, net = null, names = ['', ''], online = false;
  const VSIDE = 0.85;
  let sea = false, buyK = '', vTab = 'me', duo = false, cup = null, pickDuo = false, defi = null, defL = [];   // defi : { sport, k } en cours ; defL : les événements du match   // à deux sur ce PC ; Les Jeux en cours ; l'écran du choix du sport ouvert pour jouer à deux
  // les sports où l'on joue chacun son tour : à deux sur ce PC, l'écran suit celui qui joue
  const TURN = new Set(['archery', 'bowling', 'golf', 'hoops', 'petanque', 'pool', 'trap']);
  const PB = { h: 0 }, PB2 = { h: 0 };   // tennis : le temps (en images) depuis lequel un bouton de coup est maintenu
  let slowT = 0;
  const K = {
    puffs,
    ctx, scene, st, cam, audio, tr, $, esc, court, glowMat, PB,
    get arena() { return arena ||= makeArena(st, Q); }, get alley() { return alley ||= makeAlley(st, Q); }, get pitch() { return pitch ||= makePitch(st, Q); }, get range() { return range ||= makeRange(st, Q); }, get track() { return track ||= makeTrack(st, Q); }, get course() { return course ||= makeCourse(st, Q); }, get field() { return field ||= makeField(st, Q); }, get pool() { return pool ||= makePool(st, Q); }, get clays() { return clays ||= makeClays(st, Q); },
    get table() { return table ||= makeTable(st, Q); },
    get boulo() { return boulo ||= makeBoulodrome(st, Q); },
    get gym() { return gym ||= makeGym(st, Q); },
   
   
   
    get ath() { return ath; }, get me() { return duo && S && TURN.has(V.id) ? (S.cur ?? S.turn ?? me) : me; }, get names() { return names; }, get myBall() { return SLOTS.ball[opt.gear.ball].c; }, get S() { return S; }, get online() { return online; },
    pad: () => [...(navigator.getGamepads?.() || [])].find(p => p && p.connected),
    call, feel, speed: speedShow, refresh: renderScore, over: ms => setTimeout(() => { if (S && S.phase === 'over' && mode === 'play') endScreen(); }, ms),
    slow: s => { if (!online) slowT = s; },   // le ralenti (contre l'ordi seulement : en ligne les deux PC restent à la même heure)
    rumble: (k, ms = 120) => { try { K.pad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k) })?.catch?.(() => {}); } catch {} },
    dbgCam: null, dbgPose: null,
  };
  const views = {}, MAKE = { tennis: makeTennisView, boxe: makeBoxeView, bowling: makeBowlingView, penalty: makePenaltyView, archery: makeArcheryView, sprint: makeSprintView, golf: makeGolfView, baseball: makeBaseballView, swim: makeSwimView, trap: makeTrapView, pool: makePoolView, petanque: makePetanqueView, hoops: makeHoopsView };
  let V = null;
  function useSport(id) {
    if (V?.id === id) return;
    V?.show(false); V = views[id] ||= MAKE[id](K); V.show(true); setLook(V.look, id); V.resetCam?.();
  }
  useSport(opt.sport); menuAths();
  scene.onAfterAnimationsObservable.add(() => { for (const A of ath) A.after(); if (cer) for (const A of cer.a) A.after(); });

  // ——— les commandes ———
  const keys = new Set();
  const onKey = e => { if (e.repeat) return; keys.add(e.code); audio.unlock();
    if (e.code === 'KeyF' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { document.fullscreenElement ? document.exitFullscreen?.() : view.requestFullscreen?.()?.catch?.(() => {}); e.preventDefault(); }   // F : plein écran
    else if (e.code === 'Escape' && mode === 'play') { setPause(!paused); e.preventDefault(); }
    else if (e.code === 'Escape' && mode === 'menu' && $('pdTuto').hidden) $('pdMenu').querySelector('[data-back]')?.click(); };   // Échap : l'écran d'avant
  const offKey = e => keys.delete(e.code);
  view.addEventListener('keydown', onKey); view.addEventListener('keyup', offKey); addEventListener('blur', () => keys.clear());
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0;
  let padStart = false;
  // kb : le clavier compte-t-il ; pad : la manette de ce joueur (null : aucune) ; pb : son coup de tennis préparé
  function readInput(kb = true, pad = K.pad(), pb = PB) {
    const k = (...c) => kb && c.some(x => keys.has(x)) ? 1 : 0;
    let mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), mz = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
    let a = k('Space', 'KeyJ'), b = k('KeyK'), c = k('KeyL', 'KeyC'), d = k('ShiftLeft', 'ShiftRight', 'KeyO'), e = k('KeyI', 'KeyU'), f = 0, m = 0, s = k('KeyG');   // F : le plein écran
    if (pad) { const ax = pad.axes[0] || 0, az = pad.axes[1] || 0; if (Math.hypot(ax, az) > 0.2) { mx = ax; mz = az; }
      const Bt = i => pad.buttons[i]?.pressed || (pad.buttons[i]?.value || 0) > 0.3 ? 1 : 0;
      if (Bt(14) || Bt(15)) mx = Bt(15) - Bt(14);   // la croix aussi
      if (Bt(12) || Bt(13)) mz = Bt(13) - Bt(12);
      if (Bt(9) && !padStart && mode === 'play') setPause(!paused); padStart = !!Bt(9);
      s |= Bt(7);   // le coup de feu de la boxe : la gâchette droite
      if (V.id === 'tennis') { a |= Bt(0); b |= Bt(2); c |= Bt(3) | Bt(1); }
      else if (V.id === 'baseball' || V.pad === 'abc') { a |= Bt(0); b |= Bt(1); c |= Bt(2) | Bt(3); d |= Bt(4) | Bt(5) | Bt(6); }
      else if (V.id === 'sprint') { a |= Bt(0) | Bt(2) | Bt(6); b |= Bt(1) | Bt(3) | Bt(7); d |= Bt(4) | Bt(5); }
      else { d |= Bt(4) | Bt(5) | Bt(6); if (V.id === 'boxe') { a |= Bt(0); b |= Bt(2); c |= Bt(3); e |= Bt(1); } else a |= Bt(0) | Bt(1) | Bt(2) | Bt(3); }
    }
    // le 100 m : deux touches à taper l'une après l'autre (← →, J K, ou A Espace)
    if (V.id === 'sprint') { a = k('ArrowLeft', 'KeyA', 'KeyJ', 'Space') || a; b = k('ArrowRight', 'KeyD', 'KeyK') || b; mx = 0; mz = 0; }
    // tennis : on maintient pour préparer, on relâche pour frapper ; plus on a maintenu, plus c'est fort
    if (V.id === 'tennis') { if (a || b || c) { pb.h++; m = 1; } else if (pb.h) { f = pb.h < 15 ? 1 : pb.h < 35 ? 2 : 3; m = 1; pb.h = 0; } }
    const n = Math.hypot(mx, mz); if (n > 1) { mx /= n; mz /= n; }
    return { mx: quant(mx), mz: quant(mz), a, b, c, d, e, f, m, s };
  }

  // à deux sur ce PC : deux manettes (joueur 1 la première, clavier aussi), ou le clavier pour le joueur 1 et la manette pour le joueur 2
  const pads = () => [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected);
  const duoPads = () => { const P = pads(); return P.length >= 2 ? [P[0], P[1]] : P.length ? [null, P[0]] : null; };

  // ——— la partie ———
  const evSeen = new Map();
  function startLocal() {
    audio.unlock(); online = false; me = 0; duo = false; cup = null; sea = false; defi = null;
    const fem = [opt.femme, (opt.femme + (opt.lvl % 2)) % 2], kits = [opt.kit, (opt.kit + 1 + opt.lvl) % 4];
    useSport(opt.sport); makeAths(fem, kits);
    S = newGame({ sport: opt.sport, seed: (Math.random() * 1e9) | 0, len: lenOf(opt.sport), bot: [0, 1], lvl: [1, opt.lvl], auto: [opt.auto, 1] });
    me = 0; names = [tr('Toi'), tr('Ordi') + ' · ' + tr(LEVELS[opt.lvl])];
    begin(); if (!opt.vu[V.id]) showTuto();
  }
  function startDuo() {
    if (!duoPads()) { $('pdMsg').textContent = tr('Branche une manette pour le joueur 2 (le joueur 1 peut jouer au clavier).'); return; }
    audio.unlock(); online = false; me = 0; duo = true; cup = null; sea = false; defi = null;
    useSport(opt.sport); makeAths([opt.femme, 1 - opt.femme], [opt.kit, (opt.kit + 1) % 4]);
    S = newGame({ sport: opt.sport, seed: (Math.random() * 1e9) | 0, len: lenOf(opt.sport), bot: [0, 0], lvl: [1, 1], auto: [opt.auto, opt.auto] });
    me = 0; names = [tr('Joueur 1'), tr('Joueur 2')];
    begin(); if (!opt.vu[V.id]) showTuto();
  }
  // Les Jeux : l'épreuve en cours, contre le rival de cette épreuve, au format le plus court
  function startCup() {
    audio.unlock(); online = false; me = 0; duo = false; defi = null; sea = false;
    const id = cup.sports[cup.ev], R = cup.riv[rivalOf(cup) - 1];
    useSport(id); makeAths([opt.femme, R.femme], [opt.kit, rivKit(R)]);
    S = newGame({ sport: id, seed: (Math.random() * 1e9) | 0, len: sportOf(id).len[1][0], bot: [0, 1], lvl: [1, R.lvl], auto: [opt.auto, 1] });
    me = 0; names = [tr('Toi'), R.name];
    begin(); if (!opt.vu[V.id]) showTuto();
  }
  // le résultat de l'épreuve (w : 0 toi, 1 le rival, -1 égalité) ; le match d'à côté se joue sans être montré
  function cupDone(w) {
    const side = cupApply(cup, w); cup.last = { w, side }; stopPlay();
    if (cup.ev >= EVENTS) { const top = standings(cup); if (top[0] === 0) opt.cup.won[cup.tier] = 1; const pl = top.indexOf(0); if (pl < 3) { opt.cup.med[pl]++; opt.coins += [150, 100, 60][pl] * (1 + cup.tier * 0.5); } saveOpt(); screen = 'cupEnd'; ceremony(true); }   // une médaille rapporte aussi des pièces
    else screen = 'cupEv';
    buildMenu(); $('pdMenu').hidden = false;
  }
  const rivKit = R => (opt.kit + 1 + R.kit) % 4;   // chaque rival a sa couleur, jamais la tienne
  // la saison : ton match du tour contre l'athlète d'en face, à son niveau (un cran de plus si tu es fatigué)
  function startSea() {
    const Z = opt.season, o = SE.foe(Z), R = SE.ATHS[o - 1], id = Z.cal[Z.at].sport;
    audio.unlock(); online = false; me = 0; duo = false; cup = null; defi = null; sea = true;
    useSport(id); makeAths([opt.femme, R.femme], [opt.kit, (opt.kit + 1 + o) % 4]);
    S = newGame({ sport: id, seed: (Math.random() * 1e9) | 0, len: sportOf(id).len[1][0], bot: [0, 1], lvl: [1, SE.botLvl(Z, o)], auto: [opt.auto, 1] });
    me = 0; names = [tr('Toi'), R.name];
    begin(); if (!opt.vu[V.id]) showTuto();
  }
  // le match est fini (w : 0 toi, 1 lui, -1 égalité, qui compte comme une défaite) ; les pièces des sponsors tombent à la fin du tournoi
  function seaDone(w) {
    const Z = opt.season, c0 = Z.coins; SE.result(Z, w); seaAfter(Z, c0); stopPlay(); $('pdMenu').hidden = false;
  }
  function seaAfter(Z, c0) {
    opt.coins += Z.coins - c0; sea = false;
    if (SE.over(Z) && !Z.paid) { const rk = SE.rankOf(Z, 0); Z.paid = SE.endCoins(rk); opt.coins += Z.paid; opt.seaBest = opt.seaBest ? Math.min(opt.seaBest, rk) : rk; }
    saveOpt(); screen = SE.over(Z) ? 'seaEnd' : 'sea'; buildMenu();
  }   // chaque rival a sa couleur, jamais la tienne
  // la cérémonie : trois marches dans la salle de basket, les trois premiers dessus, la salle applaudit
  let cer = null;
  function ceremony(on) {
    if (cer) { cer.a.forEach(A => A.dispose()); cer.m.forEach(m => m.dispose()); ath.forEach(A => A.root.setEnabled(true)); cer = null; if (!on) { useSport(opt.sport); menuAths(); } }
    if (!on) return;
    useSport('hoops'); ath.forEach(A => A.root.setEnabled(false));
    const top = standings(cup).slice(0, 3), who = i => i ? { femme: cup.riv[i - 1].femme, kit: rivKit(cup.riv[i - 1]) } : { femme: opt.femme, kit: opt.kit };
    const H = [0.75, 0.5, 0.32], X = [0, -1.15, 1.15], COL = [[1, 0.78, 0.2], [0.8, 0.82, 0.86], [0.8, 0.5, 0.28]];
    cer = { a: [], m: [], t: 0 };
    top.forEach((p, k) => {
      const box = MeshBuilder.CreateBox('marche' + k, { width: 1.1, depth: 0.9, height: H[k] }, scene); box.position.set(X[k], H[k] / 2, -2.6);
      box.material = Object.assign(new StandardMaterial('marcheM' + k, scene), { diffuseColor: new Color3(...COL[k]), specularColor: new Color3(0.3, 0.3, 0.3) }); st.shadows?.addShadowCaster?.(box); box.receiveShadows = true; cer.m.push(box);
      const A = makeAthlete(st, assets, { i: 2 + k, femme: who(p).femme, kit: who(p).kit, ...V.ath }); A.top = H[k]; A.x = X[k]; cer.a.push(A);
    });
    audio.applause(1.8, 6); puffs.confetti(new Vector3(0, 0, -2.6), 320);
  }
  function cerTick(dt) {
    cer.t += dt; K.gym.racks.flat().forEach(m => m.isVisible = false); K.cam.fov = 0.75; K.cam.position.set(Math.sin(cer.t * 0.15) * 1.2, 2.1, -8.2); K.cam.setTarget(new Vector3(0, 1.05, -2.6));
    cer.a.forEach((A, k) => { A.hands = null; A.feet = null; A.ball = null; A.set(A.x, -2.6, Math.PI); A.lift = A.top; A.loco(0, 0, false, dt); A.act(null); A.gesture(null, 0, 0); A.emo = k === 0 || cer.t > 1.5 ? 'MX_bw_cheer' : null; });
  }
  // un défi : un match contre l'ordi au niveau et à la longueur du défi ; on garde ses événements pour le juger à la fin
  function startDefi(id, k) {
    const D = DEFIS[id][k]; audio.unlock(); online = false; me = 0; duo = false; cup = null; sea = false; defi = { sport: id, k }; defL = [];
    useSport(id); makeAths([opt.femme, 1 - opt.femme], [opt.kit, (opt.kit + 1 + D.lvl) % 4]);
    S = newGame({ sport: id, seed: (Math.random() * 1e9) | 0, len: D.len, bot: [0, 1], lvl: [1, D.lvl], auto: [opt.auto, 1] });
    me = 0; names = [tr('Toi'), tr('Ordi') + ' · ' + tr(LEVELS[D.lvl])];
    begin(); call(tr('Défi'), tr(D.t), 2600); if (!opt.vu[V.id]) showTuto();
  }
  const stars = id => (opt.defis[id] || []).filter(Boolean).length, allStars = () => SPORTS.reduce((s, x) => s + stars(x.id), 0);
  function begin() { const m = online ? 'jour' : pickMood(['hasard', 'jour', 'nuit', 'pluie'][opt.sky || 0]); if (m !== mood) { mood = m; setLook(V.look, V.id); } slowT = 0; $('pdCall').classList.remove('on'); callT = 0; prev = V.snap(S); acc = 0; mode = 'play'; paused = false; $('pdMenu').hidden = true; $('pdEnd').hidden = true; $('pdScore').hidden = false; $('pdHint').hidden = false; $('pdEl').hidden = V.id !== 'boxe'; PB.h = 0; $('pdPow').querySelector('s').style.cssText = '';
    $('pdScore').className = 'pdScore s-' + V.id; $('pdHint').innerHTML = V.hint(!!K.pad()); V.begin(S); renderScore(); cv.focus(); }
  function feel(big, small, cls) { const f = $('pdFeel'); f.innerHTML = esc(big) + (small ? `<small>${esc(small)}</small>` : ''); f.className = 'pdFeel on ' + cls; clearTimeout(feel.t); feel.t = setTimeout(() => f.classList.remove('on'), 900); }
  function setPause(p) { if (online) p = false; paused = p; $('pdPause').hidden = !p; if (!p) cv.focus(); }
  $('pdResume').onclick = () => setPause(false);
  $('pdQuit').onclick = () => { setPause(false); online ? toLobby() : sea ? seaDone(1) : cup ? cupDone(1) : defi ? (stopPlay(), screen = 'defSport', buildMenu(), $('pdMenu').hidden = false) : toMenu(); };   // quitter une épreuve des Jeux : elle est perdue
  function stopPlay() { if (mood !== 'jour') { mood = 'jour'; setLook(V.look, V.id); } mode = 'menu'; S = null; $('pdScore').hidden = true; $('pdHint').hidden = true; $('pdEl').hidden = true; $('pdEnd').hidden = true; $('pdPow').classList.remove('on'); audio.roll?.(0); }
  function toMenu() { net?.leave(); online = false; stopPlay(); screen = 'pick'; buildMenu(); $('pdMenu').hidden = false; }
  function toLobby() { stopPlay(); net.toLobby(); screen = 'lobby'; buildMenu(); $('pdMenu').hidden = false; }

  // ——— les annonces ———
  let callT = 0;
  function call(big, small = '', ms = 1500) { const c = $('pdCall'); c.innerHTML = esc(big) + (small ? `<small>${esc(small)}</small>` : ''); c.classList.add('on'); callT = performance.now() + ms; }
  function speedShow(v) { const s = $('pdSpeed'); s.innerHTML = `${esc(tr('Vitesse'))} <b>${Math.round(v * 3.6)}</b> km/h`; s.classList.add('on'); clearTimeout(speedShow.t); speedShow.t = setTimeout(() => s.classList.remove('on'), 2200); }
  // la jauge d'élan : elle monte quand on joue bien ; pleine, elle dit quelle touche presser
  let elKey = '';
  function elan() { const P = S.P[me], on = P.fire || P.act === 'feu', full = P.el >= 100, key = [P.el | 0, on, full, !!K.pad()].join(); if (key === elKey) return; elKey = key;
    const E = $('pdEl'); E.className = 'pdEl' + (on ? ' fire' : full ? ' full' : ''); E.querySelector('u').style.width = (on ? 100 : P.el) + '%';
    E.querySelector('b').innerHTML = on ? esc(tr('En feu !')) : full ? `<kbd>${K.pad() ? 'RT' : 'G'}</kbd> ${esc(tr('Coup de feu'))}` : esc(tr('Élan')); }
  function renderScore() { if (S) $('pdScore').innerHTML = V.score(S); }
  // les réactions en cours de match (les autres sports les jouent déjà dans leur vue)
  function reactTo(id, e) { const R = (i, good, sec) => ath[i]?.react(good, sec);
    if (id === 'tennis' && e.t === 'point') { if (e.why === 'ace' || e.why === 'gagnant') R(e.w, true, 1.4); if (e.why === 'double') R(1 - e.w, false, 1.4); }
    else if (id === 'archery' && e.t === 'hit' && !e.so) { if (e.v >= 9) R(e.i, true, 1.8); else if (e.v <= 5) R(e.i, false, 1.6); }
    else if (id === 'trap' && e.t === 'turn') { if (e.all) R(e.i, true, 1.8); else if (!e.pts) R(e.i, false, 1.5); }
    else if (id === 'pool') { if (e.t === 'frame') { R(e.i, true, 2.2); R(1 - e.i, false, 1.8); } else if (e.t === 'foul') R(e.i, false, 1.5); }
    else if (id === 'petanque') { if (e.t === 'mene') R(e.i, true, 1.8); else if (e.t === 'carreau') R(e.i, true, 2); }
    else if (id === 'hoops' && e.t === 'round') { if (e.pts >= 15) R(e.i, true, 2); else if (e.pts < 8) R(e.i, false, 1.6); }
  }
  function onEvents(S) {
    // en ligne, une image peut être recalculée : un même événement n'est joué qu'une fois
    S.ev.forEach((e, n) => { const key = e.t + ':' + S.f + ':' + n; if (evSeen.has(key)) return; evSeen.set(key, S.f); if (defi) defL.push(e); if (S.phase !== 'over') reactTo(S.sport, e);
      if (e.t === 'fire' && V.id === 'boxe') { audio.fire(); if (e.i === me) { feel(tr('Coup de feu !'), '', 'fire'); K.rumble(0.5, 250); } else feel(tr('Attention !'), tr('Coup de feu de l\'adversaire'), 'bad'); }
      V.event(S, e); });
    V.tick(S);
    for (const [k2, f] of evSeen) if (f < S.f - 300) evSeen.delete(k2);
  }
  function endScreen() {
    if (!S) return; const w = S.winner, won = w === me, info = V.end(S);
    audio.applause(1.6, 4); court.cheer(1); if (w >= 0 && (won || duo)) puffs.confetti(ath[w]?.root.position || cam.getTarget());   // des confettis au-dessus du vainqueur
    let dRes = null;
    if (defi) { const D = DEFIS[defi.sport][defi.k]; dRes = !!D.ok(defL, S); const was = (opt.defis[defi.sport] || [])[defi.k];
      if (dRes && !was) { (opt.defis[defi.sport] ||= [0, 0, 0, 0, 0])[defi.k] = 1; saveOpt(); } dRes = { ok: dRes, t: D.t, nw: dRes && !was }; }
    let gain = 0;
    if (!duo) { gain = coinsFor(won, defi ? DEFIS[defi.sport][defi.k].lvl : sea ? SE.botLvl(opt.season, SE.foe(opt.season)) : cup ? cup.riv[rivalOf(cup) - 1].lvl : online ? 1 : opt.lvl) + (dRes?.nw ? 40 : 0); opt.coins += gain; saveOpt(); }
    if (won && !online && !duo) { try { ctx.games?.unlock?.('premiere-victoire')?.catch?.(() => {}); if (opt.lvl >= 3) ctx.games?.unlock?.('champion')?.catch?.(() => {}); } catch {} }
    const E = $('pdEnd'); E.hidden = false;
    E.innerHTML = `<h2>${esc(w < 0 ? tr('Égalité') : duo ? names[w] + ' ' + tr('gagne !') : won ? tr('Victoire !') : tr('Défaite'))}</h2><div class="who">${esc(names[0])} <b>${esc(info.line)}</b> ${esc(names[1])}</div>
      ${dRes ? `<div class="pdDefi ${dRes.ok ? 'ok' : ''}">${esc(dRes.ok ? (dRes.nw ? '★ ' + tr('Défi réussi !') : tr('Défi réussi (déjà gagné)')) : tr('Défi raté'))}<small>${esc(tr(dRes.t))}</small></div>` : ''}
      ${gain ? `<div class="pdGain">+${gain} ${esc(tr('pièces'))}</div>` : ''}
      <table>${info.rows.map(([n, v]) => `<tr><td>${esc(n)}</td><td>${esc(v[0])}</td><td>${esc(v[1])}</td></tr>`).join('')}</table>${info.foot ? `<div class="foot">${esc(info.foot)}</div>` : ''}
      <div class="btns">${online ? `<button class="pdGo" id="pdAgain">${esc(tr('Revanche'))}</button><button class="pdGo alt" id="pdBack">${esc(tr('Retour au salon'))}</button>`
        : cup || sea ? `<button class="pdGo" id="pdAgain">${esc(tr('Continuer'))}</button>`
        : defi ? `<button class="pdGo" id="pdAgain">${esc(tr(dRes.ok ? 'Défi suivant' : 'Réessayer'))}</button><button class="pdGo alt" id="pdBack">${esc(tr('Défis'))}</button>`
        : `<button class="pdGo" id="pdAgain">${esc(tr('Rejouer'))}</button><button class="pdGo alt" id="pdBack">${esc(tr('Menu'))}</button>`}</div>`;
    const defNext = () => { const L5 = opt.defis[defi.sport] || []; const k = [0, 1, 2, 3, 4].find(j => !L5[j]); return k ?? defi.k; };
    $('pdAgain').onclick = () => { if (online) { toLobby(); net.ready(1); } else if (sea) seaDone(w); else if (cup) cupDone(w); else if (defi) startDefi(defi.sport, dRes.ok ? defNext() : defi.k); else if (duo) startDuo(); else startLocal(); };
    if ($('pdBack')) $('pdBack').onclick = () => online ? toLobby() : defi ? (stopPlay(), screen = 'defSport', buildMenu(), $('pdMenu').hidden = false) : toMenu();
    padFocus(E);
  }

  // ——— la boucle ———
  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now(), real = Math.min(0.1, (now - last) / 1000), dt = slowT > 0 && S && !paused ? real * 0.3 : real; last = now; if (!paused) slowT = Math.max(0, slowT - real);
    if (mode === 'play' && S && !paused) {
      if (online) { if (net.active()) { acc += dt; let n = 0; while (acc >= DT && n++ < 5) { acc -= DT; prev = V.snap(S); net.tick(readInput()); S = net.state() || S; onEvents(S); } } }
      else { acc += dt; let n = 0; while (acc >= DT && n++ < 5) { acc -= DT; prev = V.snap(S); if (duo) { const P = duoPads() || [null, null]; stepGame(S, [readInput(true, P[0]), readInput(false, P[1], PB2)]); } else { const I = readInput(); stepGame(S, me === 0 ? [I, NOIN] : [NOIN, I]); } onEvents(S); } }
      if (acc > DT * 5) acc = 0;
    }
    const al = S ? clamp(acc / DT, 0, 1) : 0;
    weather.update(dt); puffs.update(dt);
    if (S) { V.draw(S, prev, al, dt); if (V.id === 'boxe') elan(); }
    else { V.menu(dt, ath); if (cer) cerTick(dt); if (screen === 'ath' && !$('pdMenu').hidden) vestCam(); padMenu(); }
    if (callT && performance.now() > callT) { $('pdCall').classList.remove('on'); callT = 0; }
    const ns = online ? net?.stat?.() : null; $('pdNetS').textContent = ns ? ns.txt : ''; $('pdNetS').style.color = ns?.col || '';
    if (V.id === 'tennis' && !S) court.update(dt);
    scene.render();
  });

  // ——— le menu : l'accueil, les réglages, entre amis, le salon ———
  let screen = 'home', lobKey = '';
  const seg = (name, list, val) => `<div class="pdSeg" data-k="${name}">${list.map((l, i) => `<button data-v="${i}" class="${i === val ? 'on' : ''}">${esc(tr(String(l)))}</button>`).join('')}</div>`;
  const icon = s => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${s.svg}</svg>`;
  const sportCards = (cur, small) => `<div class="pdSports${small ? ' small' : ''}">${SPORTS.map(s => `<button class="pdSport ${cur === s.id ? 'on' : ''}" data-s="${s.id}">${icon(s)}<span>${esc(tr(s.name))}</span>${small ? '' : `<small>${esc(tr(s.desc))}</small>`}</button>`).join('')}</div>`;
  // au vestiaire : la caméra devant ton athlète, qui se tient à droite de l'écran pendant que tu choisis
  // la petite tête de chaque coiffure (dans l'ordre de HAIRS), avec ta peau et ta couleur de cheveux
  const HAIRSVG = ['M9 21Q9 9 20 9Q31 9 31 21L28 16Q22 12.5 16 15.5Z', 'M9.6 19Q10 10 20 10Q30 10 30.4 19Q20 14.5 9.6 19Z', 'M8 35V20Q8 8 20 8Q32 8 32 20V35H28.5V20Q20 13.5 11.5 20V35Z', '',
    'M9.6 19Q10 10 20 10Q30 10 30.4 19Q20 14.5 9.6 19ZM20 1.5a5.2 5.2 0 1 0 .01 0Z', 'M9.6 19Q10 10 20 10Q30 10 30.4 19Q20 14.5 9.6 19ZM30 17Q37 22 33 36Q30 30 30 22Z',
    'M20 2a16 15 0 1 0 .01 0ZM12 21Q20 14 28 21Q28 33 20 33Q12 33 12 21Z', 'M9.6 19Q10 10 20 10Q30 10 30.4 19Q20 14.5 9.6 19ZM16.5 11 18 2 20 10 22 1.5 23.5 10.5 25.5 4 25 13Z'];
  const hairIcon = (k, skin, hair) => { const afro = k === 6, face = `<ellipse cx="20" cy="${afro ? 25 : 22}" rx="${afro ? 8.2 : 11}" ry="${afro ? 9 : 12.5}" fill="${skin}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${afro ? `<path d="${HAIRSVG[k].split('Z')[0]}Z" fill="${hair}"/>${face}` : face + (HAIRSVG[k] ? `<path d="${HAIRSVG[k]}" fill="${hair}"/>` : '')}</svg>`;
    return `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}') center 62%/120% no-repeat, radial-gradient(circle, #4a5878, #222b42)`; };
  function vestCam() { const A = ath[0]; if (!A) return; const p = A.root.position, f = new Vector3(Math.sin(A.yaw), 0, Math.cos(A.yaw)), r = new Vector3(f.z, 0, -f.x);
    K.cam.position.copyFrom(p.add(f.scale(3.1)).add(new Vector3(0, 1.25, 0))); K.cam.setTarget(p.add(new Vector3(0, 0.95, 0)).add(r.scale(VSIDE))); K.cam.fov = 0.7; }
  function buildMenu() {
    const M = $('pdMenu'), sp = sportOf(opt.sport); M.classList.toggle('main', screen === 'home'); M.classList.toggle('cer', screen === 'cupEnd'); M.classList.toggle('vest', screen === 'ath');
    if (cer && screen !== 'cupEnd') ceremony(false);
    const medal = k => ['🥇', '🥈', '🥉'][k] || '';
    const table = () => `<table class="pdStand">${standings(cup).map((p, k) => `<tr class="${p ? '' : 'me'}"><td>${k + 1}</td><td>${esc(p ? cup.riv[p - 1].name : tr('Toi'))}</td><td>${esc(p ? tr(LEVELS[cup.riv[p - 1].lvl]) : '')}</td><td><b>${cup.pts[p]}</b> pts</td></tr>`).join('')}</table>`;
    if (screen === 'home') {
      // l'écran d'accueil du jeu : le titre et quatre entrées à gauche, la salle du dernier sport joué vit derrière
      const item = (id, t, d, cls = '') => `<button class="pdItem ${cls}" id="${id}"><b>${esc(tr(t))}</b><small>${esc(tr(d))}</small></button>`;
      M.innerHTML = `<div class="pdMain"><h1>ZINGI SPORTS</h1><p class="sub">${esc(tr('Sports à deux'))} · ${SPORTS.length} ${esc(tr('épreuves'))}</p><nav>
          ${item('pdSolo', 'Jouer', 'Contre l\'ordi : choisis ton sport et ton adversaire', 'pdGo')}
          ${item('pdSea', 'Saison', '20 tournois, un classement mondial, des rivaux et des sponsors')}
          ${item('pdCup', 'Les Jeux', 'Cinq épreuves, trois rivaux, un podium')}
          ${item('pdDef', 'Défis', allStars() + ' / ' + SPORTS.length * 5 + ' ' + tr('étoiles') + ' · ' + tr('cinq défis par sport'))}
          ${item('pdDuo', 'À deux sur ce PC', 'Deux manettes, ou le clavier et une manette')}
          ${item('pdFriends', 'Entre amis', 'En ligne, avec un code de salon')}
          ${item('pdAth', 'Vestiaire', 'Ton athlète, ses tenues et son matériel à débloquer')}
          ${item('pdSet', 'Réglages', 'Qualité de l\'image, aide au tennis')}
        </nav><p class="pdLast">${esc(tr('Dernier sport'))} : <b>${esc(tr(sp.name))}</b></p><div class="pdMsg" id="pdMsg"></div></div>`;
      $('pdSolo').onclick = () => { audio.unlock(); pickDuo = false; screen = 'pick'; buildMenu(); };
      $('pdDuo').onclick = () => { audio.unlock(); pickDuo = true; screen = 'pick'; buildMenu(); };
      $('pdSea').onclick = () => { audio.unlock(); screen = opt.season && SE.over(opt.season) ? 'seaEnd' : 'sea'; buildMenu(); };
      $('pdCup').onclick = () => { audio.unlock(); screen = cup ? 'cupEv' : 'cup'; buildMenu(); };
      $('pdDef').onclick = () => { audio.unlock(); screen = 'defis'; buildMenu(); };
      $('pdFriends').onclick = () => { audio.unlock(); screen = 'friends'; buildMenu(); };
      $('pdAth').onclick = () => { screen = 'ath'; buildMenu(); };
      $('pdSet').onclick = () => { screen = 'set'; buildMenu(); };
    } else if (screen === 'defis') {
      // les défis : chaque sport et ses étoiles
      M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button><h2>${esc(tr('Défis'))} · ${allStars()} / ${SPORTS.length * 5} ★</h2></div>
        <div class="pdHome"><div class="pdLeft"><div class="pdSports small">${SPORTS.map(x => `<button class="pdSport" data-d="${x.id}">${icon(x)}<span>${esc(tr(x.name))}</span><em class="pdStars">${'★'.repeat(stars(x.id))}<i>${'★'.repeat(5 - stars(x.id))}</i></em></button>`).join('')}</div></div></div>`;
      M.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { defi = { sport: b.dataset.d, k: 0 }; screen = 'defSport'; buildMenu(); });
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
    } else if (screen === 'defSport') {
      const id = defi.sport, X = sportOf(id), L5 = opt.defis[id] || [];
      if (V.id !== id) { useSport(id); menuAths(); }
      M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Défis'))}</button><h2>${esc(tr(X.name))} · ${stars(id)} / 5 ★</h2></div>
        <div class="pdDefs">${DEFIS[id].map((D, k) => `<button class="pdDefB ${L5[k] ? 'done' : ''}" data-k="${k}"><b>${L5[k] ? '★' : '☆'}</b><span>${esc(tr(D.t))}<small>${esc(tr('Contre'))} ${esc(tr(LEVELS[D.lvl]))} · ${esc(tr(X.len[0]))} : ${D.len}</small></span></button>`).join('')}</div>`;
      M.querySelectorAll('.pdDefB').forEach(b => b.onclick = () => startDefi(id, +b.dataset.k));
      $('pdBackM').onclick = () => { defi = null; screen = 'defis'; buildMenu(); };
    } else if (screen === 'cup') {
      // le choix de la coupe : Bronze ouverte, Argent quand Bronze est gagnée, Or quand Argent l'est
      M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button><h2>${esc(tr('Les Jeux'))}</h2></div>
        <p class="pdSub">${esc(tr('Cinq épreuves tirées au hasard. À chacune, tu affrontes un des trois rivaux ; les deux autres s\'affrontent de leur côté. Victoire : 3 points, égalité : 1. Les trois premiers montent sur le podium.'))}</p>
        <div class="pdCups">${TIERS.map((T, t) => { const open = !t || opt.cup.won[t - 1]; return `<button class="pdCupB ${T.id}" data-t="${t}" ${open ? '' : 'disabled'}><b>${esc(tr(T.name))}</b><small>${esc(open ? tr('Rivaux') + ' : ' + T.lvl.map(l => tr(LEVELS[l])).join(', ') : tr('Gagne la coupe d\'avant pour l\'ouvrir'))}</small>${opt.cup.won[t] ? `<i>${esc(tr('Gagnée'))}</i>` : ''}</button>`; }).join('')}</div>
        <p class="pdSub">${esc(tr('Tes médailles'))} : 🥇 ${opt.cup.med[0]} · 🥈 ${opt.cup.med[1]} · 🥉 ${opt.cup.med[2]}</p>`;
      M.querySelectorAll('.pdCupB').forEach(b => b.onclick = () => { cup = newCup(+b.dataset.t, SPORTS.map(x => x.id)); screen = 'cupEv'; buildMenu(); });
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
    } else if (screen === 'cupEv') {
      // entre deux épreuves : le classement, les épreuves (faites et à venir), la prochaine
      const e = cup.ev, R = cup.riv[rivalOf(cup) - 1], nx = sportOf(cup.sports[e]), L = cup.last;
      const sideLine = L ? `${cup.riv[L.side[0] - 1].name} ${tr('bat')} ${cup.riv[L.side[1] - 1].name}` : '';
      M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Menu'))}</button><h2>${esc(tr(TIERS[cup.tier].name))} · ${esc(tr('Épreuve'))} ${e + 1} / ${EVENTS}</h2></div>
        <div class="pdCupRun"><div class="pdCard"><h3>${esc(tr('Classement'))}</h3>${table()}
          ${L ? `<p class="pdSub">${esc(L.w === 0 ? tr('Tu as gagné l\'épreuve.') : L.w === 1 ? tr('Tu as perdu l\'épreuve.') : tr('Égalité.'))} ${esc(tr('De l\'autre côté'))} : ${esc(sideLine)}.</p>` : ''}</div>
        <div class="pdCard"><div class="pdEvs">${cup.sports.map((id, k) => `<span class="${k < e ? (cup.res[k] === 0 ? 'won' : cup.res[k] === 1 ? 'lost' : 'draw') : k === e ? 'now' : ''}">${icon(sportOf(id))}<small>${esc(tr(sportOf(id).name))}</small></span>`).join('')}</div>
          <div class="hd">${icon(nx)}<h3>${esc(tr(nx.name))}</h3></div><p>${esc(tr('Contre'))} <b>${esc(R.name)}</b> (${esc(tr(LEVELS[R.lvl]))})</p><p class="keys">${esc(tr(nx.desc))}</p>
          <div class="pdBig"><button class="pdGo" id="pdPlay">${esc(tr('Jouer l\'épreuve'))}</button></div>
          <div class="pdSmall"><button id="pdGiveUp">${esc(tr('Abandonner les Jeux'))}</button></div></div></div>`;
      $('pdPlay').onclick = () => startCup();
      $('pdGiveUp').onclick = () => { cup = null; screen = 'cup'; buildMenu(); };
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
    } else if (screen === 'sea') {
      // la saison : l'étape (ou le match du tour), ta forme, ta fatigue, tes sponsors ; à droite le classement mondial et le calendrier
      const Z = opt.season;
      if (!Z) {
        M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button><h2>${esc(tr('Saison'))}</h2></div>
          <div class="pdCard pdSeaIn"><p>${esc(tr('Vingt tournois sur les treize sports. Tu pars 41e du classement mondial, derrière quarante athlètes qui jouent leurs tournois en même temps que toi.'))}</p>
          <p>${esc(tr('Chaque tournoi a huit joueurs : quart, demie, finale. Plus le tournoi est grand (Open, Masters, Grand Chelem), plus il rapporte de points.'))}</p>
          <p>${esc(tr('Trois rivaux croiseront souvent ta route. Chaque match fatigue : trop fatigué, l\'adversaire prend l\'avantage ; un tournoi passé te repose. En montant au classement, des sponsors te paient en pièces.'))}</p>
          ${opt.seaBest ? `<p class="pdSub">${esc(tr('Ton meilleur classement'))} : ${opt.seaBest}e</p>` : ''}
          <div class="pdBig"><button class="pdGo" id="pdSeaNew">${esc(tr('Commencer la saison'))}</button></div></div>`;
        $('pdSeaNew').onclick = () => { opt.season = SE.newSeason(); saveOpt(); buildMenu(); };
      } else {
        const T = Z.cal[Z.at], nx = sportOf(T.sport), rk = SE.rankOf(Z, 0), C = Z.cur, o = C ? SE.foe(Z) : 0, A = o ? SE.ATHS[o - 1] : null, ri = Z.riv.indexOf(o);
        const nm = i => i ? SE.ATHS[i - 1].name : tr('Toi'), L = Z.log[Z.log.length - 1], fm = SE.formOf(Z);
        const lastLine = L?.mine ? `${esc(Z.cal[L.at].city)} : ${esc(L.mine.reach === 3 ? tr('tu gagnes le tournoi !') : tr(['battu en quart', 'battu en demie', 'battu en finale'][L.mine.reach]))}${L.mine.reach === 3 ? '' : ` · ${esc(tr('vainqueur'))} ${esc(nm(L.mine.champ))}`}${L.mine.pay ? ` · ${esc(tr('sponsors'))} +${L.mine.pay} ●` : ''}` : L ? `${esc(Z.cal[L.at].city)} : ${esc(tr('repos'))}` : '';
        const ord = SE.order(Z), me0 = ord.indexOf(0), show = [...new Set([...ord.slice(0, 8), ...ord.slice(Math.max(0, me0 - 2), me0 + 3)])].sort((a, b) => ord.indexOf(a) - ord.indexOf(b));
        const rows = show.map((i, k) => `${k && ord.indexOf(i) - ord.indexOf(show[k - 1]) > 1 ? '<tr class="gap"><td colspan="4">…</td></tr>' : ''}<tr class="${i ? Z.riv.includes(i) ? 'riv' : '' : 'me'}"><td>${ord.indexOf(i) + 1}</td><td>${esc(nm(i))}${Z.riv.includes(i) ? ` <small>${esc(tr('rival'))}</small>` : ''}</td><td>${i ? esc(tr(LEVELS[SE.ATHS[i - 1].lvl])) : ''}</td><td><b>${Z.pts[i]}</b></td></tr>`).join('');
        const spons = SE.SPONSORS.map(P => `<span class="${rk <= P.rank ? 'on' : ''}"><b>${esc(P.name)}</b><small>${rk <= P.rank ? '+' + P.pay + ' ● ' + esc(tr('par tournoi')) : esc(tr('Top')) + ' ' + P.rank}</small></span>`).join('');
        const draw = C ? `<div class="pdDraw">${C.alive.map((i, k) => `${k % 2 ? '<i>—</i>' : ''}<span class="${i ? '' : 'me'}">${esc(nm(i))}</span>${k % 2 ? '<br>' : ''}`).join('')}</div>` : '';
        M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Menu'))}</button><h2>${esc(tr('Saison'))} · ${esc(tr('Étape'))} ${Z.at + 1} / ${SE.STOPS}</h2></div>
          <div class="pdCupRun"><div class="pdCard">
            <div class="hd">${icon(nx)}<h3>${esc(tr(SE.TIER[T.tier]))} ${/^[AEIOUÉ]/.test(T.city) ? 'd’' : esc(tr('de')) + ' '}${esc(T.city)} · ${esc(tr(nx.name))}</h3></div>
            <p class="pdSub">${esc(tr('Vainqueur'))} : ${SE.ptsFor(T.tier, 3)} pts · ${esc(tr('finaliste'))} ${SE.ptsFor(T.tier, 2)}</p>
            ${C ? `<p><b>${esc(tr(SE.ROUNDS[C.round]))}</b> ${esc(tr('contre'))} <b>${esc(A.name)}</b> (${esc(tr(LEVELS[A.lvl]))}${A.spec === T.sport ? ', ' + esc(tr('son sport préféré')) : ''})${ri >= 0 ? ` · ${esc(tr('ton rival'))} ${Z.h2h[ri][0]}–${Z.h2h[ri][1]}` : ''}</p>${draw}` : `<p class="keys">${esc(tr(nx.desc))}</p>`}
            <div class="pdSeaSt"><span>${esc(tr('Classement'))} <b>${rk}e</b></span><span>${esc(tr('Forme'))} <b>${fm >= 3 ? esc(tr('en confiance')) + ' (+15 % pts)' : fm >= 1 ? esc(tr('bonne')) : fm <= -2 ? esc(tr('en doute')) : esc(tr('moyenne'))}</b></span>
              <span>${esc(tr('Fatigue'))} <i class="pdFat"><i style="width:${Z.fat}%" class="${SE.tired(Z) ? 'hot' : ''}"></i></i>${SE.tired(Z) ? ` <small>${esc(tr('l\'adversaire prend l\'avantage'))}</small>` : ''}</span></div>
            <div class="pdBig"><button class="pdGo" id="pdSeaGo">${esc(tr(C ? 'Jouer le match' : 'Entrer dans le tournoi'))}</button></div>
            ${C ? '' : `<div class="pdSmall"><button id="pdSeaRest">${esc(tr('Passer ce tournoi (repos)'))}</button></div>`}
            ${lastLine ? `<p class="pdSub">${lastLine}</p>` : ''}
            <div class="pdSpons">${spons}</div></div>
          <div class="pdCard"><h3>${esc(tr('Classement mondial'))}</h3><table class="pdStand">${rows}</table>
            <div class="pdEvs pdCal">${Z.cal.map((t, k) => { const g = Z.log.find(x => x.at === k); return `<span class="${k < Z.at ? (g?.mine?.reach === 3 ? 'won' : g?.mine ? 'draw' : 'lost') : k === Z.at ? 'now' : ''} t${t.tier}" title="${esc(t.city)}">${icon(sportOf(t.sport))}</span>`; }).join('')}</div>
            <div class="pdSmall"><button id="pdSeaQuit">${esc(tr('Abandonner la saison'))}</button></div></div></div>`;
        $('pdSeaGo').onclick = () => { if (!Z.cur) { SE.enter(Z); saveOpt(); } startSea(); };
        if ($('pdSeaRest')) $('pdSeaRest').onclick = () => { const c0 = Z.coins; SE.rest(Z); seaAfter(Z, c0); };
        $('pdSeaQuit').onclick = () => { if ($('pdSeaQuit').dataset.ask) { opt.season = null; saveOpt(); buildMenu(); } else { $('pdSeaQuit').dataset.ask = 1; $('pdSeaQuit').textContent = tr('Sûr ? Tout sera perdu'); } };
      }
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
    } else if (screen === 'seaEnd') {
      // le bilan : ton rang, tes titres, tes rivaux, ce que la saison a rapporté
      const Z = opt.season, rk = SE.rankOf(Z, 0), ord = SE.order(Z);
      M.innerHTML = `<div class="pdCer"><h2>${esc(tr('Bilan de la saison'))}</h2><p class="big">${rk === 1 ? esc(tr('Numéro un mondial !')) : rk + 'e ' + esc(tr('mondial'))}</p>
        <div class="pdPod">${ord.slice(0, 3).map((p, k) => `<span>${medal(k)} ${esc(p ? SE.ATHS[p - 1].name : tr('Toi'))} <small>${Z.pts[p]} pts</small></span>`).join('')}</div>
        <table class="pdStand pdBil"><tr><td>${esc(tr('Titres'))}</td><td><b>${Z.titles}</b></td></tr><tr><td>${esc(tr('Matchs'))}</td><td><b>${Z.won}</b> ${esc(tr('gagnés'))}, ${Z.lost} ${esc(tr('perdus'))}</td></tr>
          ${Z.riv.map((i, k) => `<tr><td>${esc(tr('Contre'))} ${esc(SE.ATHS[i - 1].name)}</td><td><b>${Z.h2h[k][0]}–${Z.h2h[k][1]}</b> · ${SE.rankOf(Z, i)}e</td></tr>`).join('')}
          <tr><td>${esc(tr('Sponsors'))}</td><td><b>${Z.coins}</b> ●</td></tr><tr><td>${esc(tr('Prime de fin de saison'))}</td><td><b>${Z.paid || 0}</b> ●</td></tr>
          <tr><td>${esc(tr('Ton meilleur classement'))}</td><td><b>${opt.seaBest}e</b></td></tr></table>
        <div class="pdBig"><button class="pdGo" id="pdSeaNew">${esc(tr('Nouvelle saison'))}</button> <button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Menu'))}</button></div></div>`;
      $('pdSeaNew').onclick = () => { opt.season = SE.newSeason(); saveOpt(); screen = 'sea'; buildMenu(); };
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
    } else if (screen === 'cupEnd') {
      const top = standings(cup), pl = top.indexOf(0), T = TIERS[cup.tier];
      M.innerHTML = `<div class="pdCer"><h2>${esc(tr(T.name))}</h2><p class="big">${esc(pl === 0 ? tr('Tu gagnes la coupe !') : pl < 3 ? tr('Sur le podium !') : tr('Pas de podium cette fois.'))}</p>
        <div class="pdPod">${top.slice(0, 3).map((p, k) => `<span>${medal(k)} ${esc(p ? cup.riv[p - 1].name : tr('Toi'))} <small>${cup.pts[p]} pts</small></span>`).join('')}</div>
        ${pl === 0 && cup.tier < 2 ? `<p class="pdSub">${esc(tr('La coupe suivante est ouverte.'))}</p>` : ''}
        <button class="pdGo" id="pdBackM" data-back>${esc(tr('Retour aux Jeux'))}</button></div>`;
      $('pdBackM').onclick = () => { cup = null; screen = 'cup'; buildMenu(); };
    } else if (screen === 'ath') {
      // le vestiaire : chaque onglet montre le sport où l'objet se voit ; un objet fermé dit ce qu'il faut gagner, ou son prix
      const TABS = [['me', 'Athlète', opt.sport], ['kit', 'Tenue', opt.sport], ['racket', 'Raquette', 'tennis'], ['glove', 'Gants', 'boxe'], ['ball', 'Boule', 'bowling']];
      const T = TABS.find(t => t[0] === vTab) || TABS[0], st = allStars(), won = opt.cup.won, rgb = c => `rgb(${c.map(v => Math.min(255, v * 255) | 0)})`, k0 = KITS[opt.kit];
      const curOf = sl => sl === 'kit' ? opt.kit : sl in opt.gear ? opt.gear[sl] : opt.look[sl];
      const look = (sl, it) => sl === 'kit' ? `linear-gradient(180deg, ${rgb(it.shirt)} 0 58%, ${rgb(it.band || it.trim)} 58% 64%, ${rgb(it.shorts)} 64%)`
        : sl === 'ball' ? `radial-gradient(circle at 35% 30%, rgba(255,255,255,.55), transparent 28%), ${it.c[4] ? 'radial-gradient(circle at 70% 60%, #fff 0 1px, transparent 2px), radial-gradient(circle at 30% 70%, #fff 0 1px, transparent 2px), radial-gradient(circle at 60% 25%, #fff 0 1px, transparent 2px), ' : ''}linear-gradient(135deg, ${it.c[0]}, ${it.c[1]}, ${it.c[2]})`
        : sl === 'skin' ? rgb([0.8, 0.58, 0.44].map((v, n) => v * it.c[n])) : sl === 'hair' ? hairIcon(SLOTS.hair.indexOf(it), rgb([0.8, 0.58, 0.44].map((v, n) => v * SLOTS.skin[opt.look.skin].c[n])), rgb(SLOTS.hairc[opt.look.hairc].c.map(v => v * 2.2)))
        : sl === 'hairc' ? rgb(it.c.map(v => v * 2.2)) : rgb(it.c || (sl === 'racket' ? k0.trim : [0.72, 0.07, 0.07]));
      const grid = sl => `<div class="pdSw">${SLOTS[sl].map((it, k) => { const key = gid(sl, it), ok = gearOpen(it, st, won, opt.owned[key]), ask = buyK === key;
          const tag = ok ? '' : it.p ? `<small class="pr">${ask ? esc(tr('Acheter ?')) + ' ' : ''}● ${it.p}</small>` : `<small>🔒 ${esc(tr(needText(it)))}</small>`;
          return `<button class="pdSwB ${k === curOf(sl) ? 'on' : ''} ${ok ? '' : it.p ? 'buy' : 'lock'} ${ask ? 'ask' : ''}" data-sl="${sl}" data-g="${k}"><i style="background:${look(sl, it)}"></i><span>${esc(tr(it.name))}</span>${tag}</button>`; }).join('')}</div>`;
      if (V.id !== T[2]) useSport(T[2]); menuAths();
      M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button><h2>${esc(tr('Vestiaire'))}</h2><div class="pdPurse"><b>${st} ★</b><b class="co">● ${opt.coins}</b></div></div>
        <div class="pdVest"><div class="pdTabs">${TABS.map(t => `<button data-t="${t[0]}" class="${t === T ? 'on' : ''}">${esc(tr(t[1]))}</button>`).join('')}</div>
        ${T[0] === 'me' ? `<div class="pdRows"><label>${esc(tr('Joueur'))}</label>${seg('femme', ['Homme', 'Femme'], opt.femme)}${opt.femme ? '' : `<label>${esc(tr('Barbe'))}</label>${seg('beard', ['Non', 'Oui'], opt.look.beard ? 1 : 0)}`}</div>
          <h3 class="pdH3">${esc(tr('Peau'))}</h3>${grid('skin')}<h3 class="pdH3">${esc(tr('Coiffure'))}</h3>${grid('hair')}<h3 class="pdH3">${esc(tr('Couleur des cheveux'))}</h3>${grid('hairc')}` : grid(T[0])}
        <p class="pdSub" id="pdVmsg">${esc(tr('Gagne des pièces en jouant, des étoiles dans les Défis et des coupes aux Jeux.'))}</p></div>`;
      M.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { vTab = b.dataset.t; buyK = ''; buildMenu(); });
      M.querySelectorAll('.pdSwB').forEach(b => b.onclick = () => { const sl = b.dataset.sl, k = +b.dataset.g, it = SLOTS[sl][k], key = gid(sl, it);
        if (!gearOpen(it, st, won, opt.owned[key])) {
          if (!it.p) return;
          if (buyK !== key) { buyK = key; buildMenu(); return; }   // premier clic : on demande ; deuxième : on achète
          if (opt.coins < it.p) { $('pdVmsg').textContent = tr('Il te manque') + ' ' + (it.p - opt.coins) + ' ' + tr('pièces.'); return; }
          opt.coins -= it.p; opt.owned[key] = 1; audio.applause(0.6, 1.2); }
        buyK = ''; if (sl === 'kit') opt.kit = k; else if (sl in opt.gear) opt.gear[sl] = k; else opt.look[sl] = k; saveOpt(); buildMenu(); });
      $('pdBackM').onclick = () => { screen = 'home'; buyK = ''; useSport(opt.sport); menuAths(); buildMenu(); };
    } else if (screen === 'pick') {
      // à gauche les sports (filtrés par famille), à droite la fiche du sport choisi : ce qu'on y fait, les touches, l'adversaire, jouer
      M.innerHTML = `<div class="pdTop"><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button><h2>${esc(tr(pickDuo ? 'À deux : choisis le sport' : 'Choisis ton sport'))}</h2></div><div class="pdHome"><div class="pdLeft">
          ${sportCards(opt.sport, true)}</div>
        <div class="pdCard"><div class="hd">${icon(sp)}<h3>${esc(tr(sp.name))}</h3></div><p>${esc(tr(sp.desc))}</p><p class="keys">${V.hint(!!K.pad())}</p>
        <div class="pdRows">
          ${pickDuo ? `<p class="pdSub">${esc(tr('Joueur 1 : clavier ou première manette. Joueur 2 : l\'autre manette.'))}</p>` : `<label>${esc(tr('Adversaire'))}</label>${seg('lvl', LEVELS, opt.lvl)}`}
          <label>${esc(tr(sp.len[0]))}</label>${seg('len', sp.len[1], sp.len[1].indexOf(lenOf(opt.sport)))}
        </div>
        <div class="pdBig"><button class="pdGo" id="pdPlay">${esc(tr('Jouer'))}</button></div>
        <div class="pdSmall"><button id="pdHow">${esc(tr('Comment jouer'))}</button></div>
        <div class="pdMsg" id="pdMsg"></div></div></div>`;
      $('pdPlay').onclick = () => pickDuo ? startDuo() : startLocal();
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
      $('pdHow').onclick = () => showTuto();
    } else if (screen === 'set') {
      M.innerHTML = `<h2>${esc(tr('Réglages'))}</h2><div class="pdRows">
          <label>${esc(tr('Déplacement au tennis'))}</label>${seg('auto', ['Manuel', 'Aidé'], opt.auto)}
          <label>${esc(tr('Le ciel des sports dehors'))}</label>${seg('sky', ['Au hasard', 'Jour', 'Nuit', 'Pluie'], opt.sky || 0)}
          <label>${esc(tr('Qualité'))}</label>${seg('qual', ['Basse', 'Moyenne', 'Haute'], ['bas', 'moyen', 'haut'].indexOf(opt.qual))}
        </div><p class="pdSub"><kbd>F</kbd> ${esc(tr('plein écran'))}</p><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button><div class="pdMsg" id="pdMsg"></div>`;
      $('pdBackM').onclick = () => { screen = 'home'; buildMenu(); };
    } else if (screen === 'friends') {
      M.innerHTML = `<h2>${esc(tr('Entre amis'))}</h2><p class="pdSub">${esc(tr('Créez un salon, donnez le code à votre ami : vous choisirez le sport ensemble.'))}</p>
        <button class="pdGo" id="pdHost">${esc(tr('Créer un salon'))}</button>
        <div class="pdOnline"><input id="pdCode" maxlength="8" placeholder="${esc(tr('CODE'))}" aria-label="${esc(tr('Code du salon'))}"><button class="pdGo alt" id="pdJoin">${esc(tr('Rejoindre'))}</button></div>
        <div class="pdMsg big" id="pdMsg"></div><button class="pdGo alt" id="pdBackM" data-back>${esc(tr('Retour'))}</button>`;
      $('pdHost').onclick = () => net.host();
      $('pdJoin').onclick = () => net.join($('pdCode').value);
      $('pdCode').onkeydown = e => { if (e.key === 'Enter') net.join($('pdCode').value); };
      $('pdBackM').onclick = () => { net.leave(); screen = 'home'; buildMenu(); };
    } else if (screen === 'lobby') {
      const L = net.lobby(), mine = L.me, them = L.them, s2 = sportOf(mine.sport);
      const card = (nm, rd, you) => `<div class="pdPl ${rd ? 'ok' : ''}"><b>${esc(nm)}</b><span>${esc(rd ? tr('Prêt !') : you ? tr('Pas encore prêt') : tr('Choisit…'))}</span></div>`;
      M.innerHTML = `<h2>${esc(tr('Salon'))}</h2><div class="pdPlayers">${card(tr('Toi'), mine.ready, 1)}<i>VS</i>${card(L.name || tr('Ton ami'), them.ready, 0)}</div>
        <p class="pdSub">${esc(tr('Chacun peut changer le sport. Le match part quand vous êtes prêts tous les deux.'))}</p>
        ${sportCards(mine.sport, 1)}
        <div class="pdRows"><label>${esc(tr(s2.len[0]))}</label>${seg('llen', s2.len[1], s2.len[1].indexOf(mine.len))}</div>
        <div class="pdBig"><button class="pdGo ${mine.ready ? 'alt' : ''}" id="pdReady">${esc(mine.ready ? tr('Finalement, pas prêt') : tr('Je suis prêt'))}</button></div>
        <button class="pdGo alt" id="pdLeave" data-back>${esc(tr('Quitter le salon'))}</button><div class="pdMsg" id="pdMsg"></div>`;
      $('pdReady').onclick = () => net.ready(mine.ready ? 0 : 1);
      $('pdLeave').onclick = () => { net.leave(); screen = 'home'; buildMenu(); };
      if (V.id !== mine.sport) { useSport(mine.sport); menuAths(); }
    }
    M.querySelectorAll('.pdSport[data-s]').forEach(b => b.onclick = () => {
      const id = b.dataset.s;
      if (screen === 'lobby') { net.setLobby(id, lenOk(id, opt.len[id])); return; }
      opt.sport = id; saveOpt(); useSport(id); menuAths(); buildMenu(); if (K.pad()) M.querySelector('.pdSport.on')?.focus();
    });
    M.querySelectorAll('.pdSeg').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => {
      const k2 = g.dataset.k, v = +b.dataset.v;
      if (k2 === 'llen') { const L = net.lobby(); net.setLobby(L.me.sport, sportOf(L.me.sport).len[1][v]); return; }
      if (k2 === 'len') opt.len[opt.sport] = sp.len[1][v];
      else if (k2 === 'qual') { opt.qual = ['bas', 'moyen', 'haut'][v]; $('pdMsg').textContent = tr('La qualité change au prochain lancement du jeu.'); }
      else if (k2 === 'beard') opt.look.beard = v; else opt[k2] = v;
      g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); saveOpt();
      if (k2 === 'femme' || k2 === 'kit' || k2 === 'beard') menuAths(); if (k2 === 'femme' && screen === 'ath') buildMenu();
    }));
    padFocus(M);
  }
  // l'aide de chaque sport
  function showTuto(then) {
    const t = $('pdTuto'), id = V.id;
    const steps = V.tuto || (id === 'tennis' ? [['<div class="btn">A</div>', 'Maintiens A quand la balle vient vers toi : le joueur arme son coup.'], ['<div class="ring"><i></i></div>', 'Un cercle au sol montre où la balle arrive. Il se resserre et devient vert : c\'est le moment.'], ['<div class="btn">A</div>', 'Relâche au vert : contact parfait. Trop tôt ou trop tard, la balle part moins bien. Plus tu as maintenu longtemps, plus c\'est fort.']]
      : id === 'boxe' ? [['<div class="btn">A</div>', 'Jab (J), rapide. X ou K : direct, plus fort. Y ou L : crochet, très fort mais de près. B ou I : uppercut, qui passe la garde.'], ['<div class="btn g">LB</div>', 'Maintiens LB (ou Maj) pour la garde. En garde, pousse le stick sur le côté : esquive. Après une esquive réussie, frappe tout de suite : c\'est un contre.'], ['<div class="btn f">RT</div>', 'Varie tes coups et contre : l\'élan se remplit. Plein, RT ou G lance le coup de feu : il traverse la garde, seule l\'esquive le bat.']]
        : id === 'sprint' ? [['<div class="btn">⏸</div>', 'À vos marques, prêts… et attends le coup de pistolet. Partir avant, c\'est un faux départ : au deuxième, tu perds la course.'], ['<div class="btn">← →</div>', 'Tape ← et → (ou A et B à la manette) l\'un après l\'autre, le plus vite possible. Deux fois la même touche ne compte pas.'], ['<div class="btn g">LB</div>', 'Juste avant la ligne (dans les 2 derniers mètres), plonge avec Maj ou LB : le buste passe avant. Trop tôt, tu ralentis.']]
        : id === 'trap' ? [['<div class="btn">A</div>', 'Appuie sur A (ou Espace) : « Pull ! », le plateau part de la fosse un instant plus tard, dans une direction imprévue.'], ['<div class="ring"><i></i></div>', 'Suis-le avec le viseur (stick ou flèches) et tire avec A. Le cercle a la taille de la gerbe de plombs : ils mettent du temps à arriver, alors vise un peu devant le plateau, dans le sens où il va.'], ['<div class="btn g">2</div>', 'Deux cartouches par tour. Cassé au premier coup : 2 points, au second : 1 point. Sur la fin, les doublés : deux plateaux à la fois, 2 points chacun.']]
        : id === 'swim' ? [['<div class="btn">⏸</div>', 'À vos marques, prêts… et attends le bip pour plonger (J, ← ou A). Plonger avant, c\'est un faux départ : au deuxième, tu perds la course.'], ['<div class="ring"><i></i></div>', 'Un anneau se resserre sur le cercle : appuie quand il le touche, une fois J (←), une fois K (→), chacun son tour. Taper plus vite ne sert à rien, trop tôt le bras patine.'], ['<div class="btn g">LB</div>', 'La bulle d\'air se vide en nageant. Respire avec Maj ou LB : tu perds un peu de vitesse, mais sans air tu ralentis beaucoup.']]
        : id === 'baseball' ? [['<div class="btn">A</div>', 'Au bâton, frappe avec A (ou Espace) quand la balle arrive sur la plaque : le cercle autour de la balle devient vert au bon moment. Ta batte va d\'elle-même à la hauteur de la balle.'], ['<div class="btn">↕</div>', 'Stick (ou ↑ ↓) en frappant : vers le haut, la balle part en l\'air (circuit possible, mais attrapable) ; vers le bas, au sol. Trop tôt ou trop tard : fausse balle ou raté. Une balle hors de la zone, laisse-la passer : quatre balles et tu marches.'], ['<div class="btn g">⚾</div>', 'Au monticule : vise au stick (le rond rouge), puis A rapide, B courbe (elle tourne au dernier moment) ou X lente (elle trompe le batteur). Change souvent.']]
        : id === 'golf' ? [['<div class="btn">←→</div>', 'Vise avec le stick (ou les flèches). Le cercle jaune montre où tombe un coup à 100 % sans vent : le vent, lui, pousse la balle.'], ['<div class="btn">A</div>', 'Maintiens A (ou Espace) : le golfeur monte son club. Relâche pour frapper. Plus tu tiens, plus c\'est fort ; dans le rouge, au-delà de 100 %, la balle part de travers.'], ['<div class="btn g">⛳</div>', 'Sur le green, le putter : les chevrons montrent la pente, la balle tourne vers le bas. Dose doucement, une balle trop rapide saute le trou.']]
        : id === 'archery' ? [['<div class="btn">A</div>', 'Maintiens A (ou Espace) : l\'archer bande son arc et tu regardes dans le viseur. Il faut aller au bout, sinon la flèche tombe.'], ['<div class="btn">◎</div>', 'Le viseur tremble : déplace-le au stick (ou aux flèches) et relâche quand il passe sur le centre. Garde l\'arc bandé trop longtemps et le bras fatigue.'], ['<div class="btn g">→</div>', 'Le vent pousse la flèche : vise de l\'autre côté, d\'autant plus qu\'il est fort. Ses rafales changent pendant que tu vises.']]
        : id === 'penalty' ? [['<div class="btn">◎</div>', 'Au tir : vise avec le stick (ou les flèches). Les coins sont imprenables, mais près des poteaux le tir peut finir à côté.'], ['<div class="btn">A</div>', 'Maintiens A (ou Espace) : le tireur s\'élance. Relâche dans le vert. Trop fort, la balle monte et s\'écarte ; trop doux, le gardien a le temps.'], ['<div class="btn g">↔</div>', 'Dans les buts : choisis ton côté avec le stick et plonge avec A. Avant la frappe tu devines, après tu réagis mais tu vas moins loin. Regarde la course du tireur.']]
        : [['<div class="btn">←→</div>', 'Avec le stick (ou les flèches), place-toi sur la ligne de départ. Maintiens LB (ou Maj) en même temps pour viser en biais. Les points bleus montrent où ira la boule.'], ['<div class="btn">A</div>', 'Maintiens A (ou Espace) : le joueur s\'élance. Relâche dans le vert. Pendant l\'élan, pousse le stick d\'un côté : la boule tourne au bout de la piste. Vise entre la 1re et la 3e quille.'], ['<div class="btn g">★</div>', 'Une quille dorée change de place à chaque nouveau jeu : si ta boule la touche au premier lancer, 5 points de plus. Viser la poche, ou viser la dorée ?']]);
    const help = V.help || (id === 'trap' ? 'Chacun tire à son tour. Le plus de points après tous les plateaux gagne ; à égalité, barrage : un plateau chacun jusqu\'à ce que l\'un manque.' : id === 'swim' ? 'Deux nageurs, un bassin de 50 m. Après le plongeon tu glisses sous l\'eau, puis tu nages : c\'est le rythme qui compte, pas la vitesse des doigts. Le premier au mur gagne la course ; la majorité des courses gagne le match.' : id === 'baseball' ? 'Chacun frappe à son tour jusqu\'à trois retraits, puis lance. Trois prises : retiré. Un coup sûr fait avancer les coureurs, un circuit les ramène tous. Le plus de points après les manches gagne.' : id === 'golf' ? 'Chacun joue sa balle, le plus loin du trou joue en premier. Le moins de coups sur tous les trous gagne ; à égalité, un trou de plus. Hors-limites : un coup de pénalité.' : id === 'sprint' ? 'Deux coureurs, une ligne droite de 100 m. Le premier à gagner la majorité des courses remporte le sprint.' : id === 'archery' ? 'Chacun tire une flèche à son tour sur la cible à 70 m. Le centre vaut 10. À égalité : une flèche chacun, la plus près du centre gagne.' : id === 'penalty' ? 'Chacun tire à son tour. Après la série, à égalité : mort subite. Un gardien qui part trop tôt se fait parfois prendre à contre-pied.' : id === 'tennis' ? 'A : lifté. X : coupé. B : lob. Au service : A pour lancer la balle, A encore quand elle est en haut. Le stick gauche déplace et vise.' : id === 'boxe' ? 'Le stick gauche déplace (avant = vers l\'autre). Trois chutes ou dix secondes au tapis : K.-O.' : 'Un abat (strike) : toutes les quilles au premier lancer. Une réserve (spare) : toutes en deux lancers.');
    $('pdTutoC').innerHTML = `<h2>${esc(tr('Comment jouer'))} · ${esc(tr(sportOf(id).name))}</h2><div class="steps">${steps.map(([d, s], n) => `<div><div class="demo d${n + 1}">${d}</div><b>${n + 1}</b> ${esc(tr(s))}</div>`).join('')}</div>
      <p>${esc(tr(help))}</p><button class="pdGo" id="pdTutoOk">${esc(tr('Compris !'))}</button>`;
    t.hidden = false; const wasP = paused; paused = true;
    const done = () => { t.hidden = true; paused = wasP; opt.vu[id] = 1; saveOpt(); removeEventListener('keydown', key); clearInterval(pi); cv.focus(); then?.(); };
    const key = e => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); done(); } }; addEventListener('keydown', key);
    let was = true; const pi = setInterval(() => { const a = !!K.pad()?.buttons[0]?.pressed; if (a && !was) done(); was = a; }, 50);
    $('pdTutoOk').onclick = done;
  }
  // la manette dans les menus : stick ou croix pour passer d'un bouton à l'autre, A pour choisir, B pour revenir
  const PM = { t: 0, a: true, b: true };
  function padFocus(root) { if (!K.pad()) return; const f = [...root.querySelectorAll('button:not([disabled]),input')].find(b => b.classList.contains('pdGo')) || root.querySelector('button'); f?.focus(); }
  function padMenu() {
    const pad = K.pad(); if (!pad || !$('pdTuto').hidden) return;
    const root = !$('pdEnd').hidden ? $('pdEnd') : $('pdMenu'); if (root.hidden) return;
    const list = [...root.querySelectorAll('button:not([disabled]),input')].filter(b => b.offsetParent);
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, Bt = i => !!pad.buttons[i]?.pressed;
    const dir = Bt(12) || ay < -0.6 || Bt(14) || ax < -0.6 ? -1 : Bt(13) || ay > 0.6 || Bt(15) || ax > 0.6 ? 1 : 0;
    if (!dir) PM.t = 0; else if (performance.now() > PM.t) { PM.t = performance.now() + (PM.t ? 160 : 320);
      const i = list.indexOf(document.activeElement); (list[(i + dir + list.length) % list.length] || list[0])?.focus(); }
    const a = Bt(0), b = Bt(1);
    if (a && !PM.a) { const el = document.activeElement; if (list.includes(el)) el.click(); else list[0]?.focus(); }
    if (b && !PM.b) root.querySelector('[data-back]')?.click();
    PM.a = a; PM.b = b;
  }

  // ——— entre amis : le salon, puis les matchs ———
  net = makeNet(ctx, {
    tr, say: s => { const m = $('pdMsg'); if (m) m.textContent = s; },
    profile: () => ({ femme: opt.femme, kit: opt.kit, auto: opt.auto }),
    pref: () => ({ sport: opt.sport, len: lenOf(opt.sport) }),
    newGame, step: stepGame, version: 'podium-3',
    lobby: () => { if (mode === 'play' && S && S.phase !== 'over') return; if (mode === 'play') { if (!$('pdEnd').hidden) return; stopPlay(); }
      const key = JSON.stringify(net.lobby()); if (screen === 'lobby' && key === lobKey && !$('pdMenu').hidden) return; lobKey = key;   // rien de neuf : on ne redessine pas
      online = true; screen = 'lobby'; $('pdMenu').hidden = false; buildMenu(); },
    start: (state, mySide, peer) => {   // le match commence : le joueur 0 est l'hôte
      online = true; useSport(state.sport);
      const fem = [peer.host.femme, peer.guest.femme], kits = [peer.host.kit, peer.guest.kit === peer.host.kit ? (peer.guest.kit + 1) % 4 : peer.guest.kit];
      me = mySide; makeAths(fem, kits); S = state; names = mySide === 0 ? [tr('Toi'), peer.name || tr('Ton ami')] : [peer.name || tr('Ton ami'), tr('Toi')]; begin();
    },
    end: why => { if (online || screen === 'lobby' || screen === 'friends') { online = false; stopPlay(); screen = 'friends'; buildMenu(); $('pdMenu').hidden = false; $('pdMsg').textContent = why || ''; } },
  });
  ctx.onOpen?.(() => cv.focus());
  buildMenu();
  setTimeout(() => $('pdLoad').classList.add('off'), 300);
  cv.__pd = { puffs, mk: sport => makeAthlete(st, assets, { i: 0, femme: 0, kit: 0, sport }),   // pour mesurer les animations depuis la page d'essai
    get S() { return S; }, set S(v) { S = v; }, opt, startLocal, toMenu, scene, get ath() { return ath; }, T, B, W, engine, net, useSport: id => { opt.sport = id; useSport(id); menuAths(); buildMenu(); },
    setMe: v => me = v, cam: (p, t) => { K.dbgCam = p ? [p, t] : null; }, pose: p => { K.dbgPose = p; }, pause: p => { paused = p; } };
  return () => { engine.stopRenderLoop(); net?.leave(); audio.close(); engine.dispose(); removeEventListener('resize', onResize); };
}
