// lancé par le test « local » de NeoDex : le menu, puis deux ordis jouent un match de tennis en temps réel (captures si NEO_SHOTS).
// Vérifie : pas d'erreur dans la page, la partie avance, des points sont marqués, le retour au menu.
module.exports = async ({ pj, sleep, shot }) => {
  const PD = code => pj(`(async () => { const P = document.getElementById('pdCv').__pd; ${code} })()`);
  for (let i = 0; i < 150 && !(await pj(`!!document.getElementById('pdCv')?.__pd`).catch(() => false)); i++) await sleep(200);
  await pj(`window.__e = []; addEventListener('error', e => __e.push(e.message)); navigator.getGamepads = () => []; 0`);   // une manette branchée ne doit pas jouer
  await sleep(3000); await shot('0-menu');
  await PD(`P.opt.vu = { tennis: 1, boxe: 1, bowling: 1 }; P.useSport("tennis"); P.startLocal(); P.S.cfg.bot = [1, 1]; P.S.cfg.lvl = [0, 2]; return 0;`);
  await sleep(4000); await shot('1-service');
  const t0 = Date.now(); let st;
  do { await sleep(500); st = JSON.parse(await PD(`return JSON.stringify({ f: P.S.f, pts: P.S.pts, games: P.S.games, rally: P.S.rally, phase: P.S.phase });`)); }
  while (st.pts[0] + st.pts[1] + st.games[0] + st.games[1] < 3 && Date.now() - t0 < 90000);
  await shot('2-echange');
  if (st.f < 600) throw new Error('la partie n\'avance pas : ' + JSON.stringify(st));
  if (st.pts[0] + st.pts[1] + st.games[0] + st.games[1] < 3) throw new Error('aucun point en 90 s : ' + JSON.stringify(st));
  await PD(`P.toMenu(); return 0;`); await sleep(800);
  if (!(await pj(`!document.getElementById('pdMenu').hidden`))) throw new Error('pas de retour au menu');
  // la boxe : pendant une chute, la tête doit vraiment descendre avec le corps (les rotations des os étaient effacées : seul le bassin bougeait)
  await PD(`P.useSport("boxe"); P.startLocal(); P.S.cfg.bot = [1, 1]; P.S.cfg.lvl = [2, 2]; return 0;`);
  await sleep(9000); await shot('3-boxe');
  await PD(`P.S.P[1].hp = 0.1; return 0;`);
  let low = 9; for (let i = 0; i < 120 && low > 0.5; i++) { await sleep(250); low = Math.min(low, await PD(`return P.S.phase === 'down' && P.S.downI === 1 && P.S.P[1].down > 150 ? P.ath[1].head().y : 9;`)); }
  await shot('4-au-tapis');
  if (low > 0.5) throw new Error('le boxeur au tapis garde la tête en l\'air : ' + low);
  await PD(`P.toMenu(); return 0;`); await sleep(500);
  // le bowling : la boule de feu part, les quilles tombent, le lancer est compté
  await PD(`P.useSport("bowling"); P.startLocal(); P.S.cfg.bot = [1, 1]; P.S.cfg.lvl = [3, 3]; return 0;`);
  await sleep(2500); await shot('5-bowling');
  let nb = 0; for (let i = 0; i < 80 && !nb; i++) { await sleep(250); nb = await PD(`return P.S.P[0].rolls.length;`); } await shot('6-quilles');
  if (!nb) throw new Error('bowling : aucun lancer compté');
  // les tirs au but et le tir à l'arc : deux ordis, un tir compté de chaque
  for (const [id, n] of [['penalty', 'P[0].shots.length'], ['archery', 'P[0].sc.length'], ['sprint', 'P[0].times.length'], ['golf', 'P[0].sh + P.S.P[1].sh'], ['baseball', 'P[0].runs.length + P.S.balls + P.S.strikes + P.S.outs - 1'], ['swim', 'P[0].strokes'], ['trap', 'P[0].shots + P.S.P[1].shots'], ['pool', 'P[0].shots + P.S.P[1].shots'], ['petanque', 'balls.length'], ['hoops', 'shots.length']]) {
    await PD(`P.opt.vu.${id} = 1; P.useSport("${id}"); P.startLocal(); P.S.cfg.bot = [1, 1]; P.S.cfg.lvl = [2, 2]; return 0;`);
    let k = 0; for (let i = 0; i < 80 && !k; i++) { await sleep(250); k = await PD(`return P.S.${n};`); } await shot('7-' + id);
    if (!k) throw new Error(id + ' : aucun tir compté');
  }
  await PD(`P.toMenu(); return 0;`); await sleep(500);
  const errs = JSON.parse(await pj(`JSON.stringify(window.__e)`)); if (errs.length) throw new Error('erreurs dans la page : ' + errs.join(' | '));
  return `match joué ${Math.round(st.f / 60)} s, score ${st.games.join('-')} / ${st.pts.join('-')}`;
};
