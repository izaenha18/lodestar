// game.js
// Game flow, input, HUD and drawing for LODESTAR.
//
// Story: ARK-7 is stranded on an unknown world. To get home they must
//   1. RELAY sectors: link relay stars into one network for the least light
//      (a minimum spanning tree: Prim's / Kruskal's), and
//   2. ROUTE sectors: solve a riddle to find the gate star, then plot the
//      cheapest jumps to it (shortest path: Dijkstra's).
// The journey is a Queue of sectors; ARK-7's moves live on a Stack.

// ===========================================================================
// Setup
// ===========================================================================
const $ = id => document.getElementById(id);
const stage = $('stage');
const canvas = $('scene');
const ctx = canvas.getContext('2d');

const PLAY_AREA = { x: 140, y: 135, w: 720, h: 385 }; // where sector stars appear
const ASTRONAUT_X = 66;
const EARTH_POS = { x: 815, y: 100 };
const START_LY = SECTORS[0].ly;

const PERFECT_BONUS = 50;
const RIDDLE_BONUS = 30;
const WRONG_GUESS_O2 = 4;
const BASE_O2_COST = 5;      // every sector uses some air
const WASTE_O2_COST = 45;    // extra air lost for an inefficient answer
const STEP_MS = 850;
const CLICK_RADIUS = 22;
const BEST_KEY = 'lodestar-best';
const MUTE_KEY = 'lodestar-muted';

const COLORS = {
  lane: 'rgba(190, 170, 255, 0.30)',
  laneLabel: 'rgba(225, 215, 255, 0.85)',
  player: '#ff4fd8',
  wren: '#bff9ff',
  frontier: 'rgba(180, 110, 255, 0.9)',
  reject: 'rgba(255, 59, 107, 0.75)',
  you: '#4ef3ff',
  gate: '#ff4fd8',
  bracket: '#ff3b6b',
};

const ALGO_NAMES = {
  prim: "Prim's algorithm",
  kruskal: "Kruskal's algorithm",
  dijkstra: "Dijkstra's algorithm",
};

// ===========================================================================
// State
// ===========================================================================
const game = {
  screen: 'intro',          // 'intro' | 'play' | 'ending'
  journey: new Queue(),     // sectors still ahead, front = current
  cleared: [],              // sectors already dequeued (for the HUD)
  sector: null,
  sectorNumber: 0,
  sky: null,
  backdrop: null,
  ambient: null,

  mode: 'relay',            // 'relay' | 'route'
  phase: 'build',           // 'build' | 'identify' | 'plot' | 'result'
  nav: new Stack(),         // ARK-7's moves, most recent on top
  laid: new Set(),          // relay mode: edge ids currently laid
  selected: null,           // relay mode: first star of the lane being laid
  start: null,              // route mode: where ARK-7 stands
  target: null,             // route mode: the gate star (once identified)
  riddle: null,
  wrongGuesses: 0,

  optimal: null,
  result: null,
  constellationName: null,
  anim: null,
  timer: null,

  o2: 100,
  score: 0,
  best: Number(localStorage.getItem(BEST_KEY)) || 0,
  mouse: null,
  hovered: null,
  startedAt: performance.now(),
  endedWell: false,
};

const radio = {
  queue: new Queue(),   // lines wait here and play in arrival order (FIFO)
  line: null,
  shown: 0,
  holdUntil: 0,
};

// ===========================================================================
// Stage scaling: keep the 1280×720 stage centred and as large as possible.
// ===========================================================================
let renderScale = 1;

function fitStage() {
  const k = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  stage.style.transform = `translate(${-VIEW_W / 2 * k}px, ${-VIEW_H / 2 * k}px) scale(${k})`;
  renderScale = Math.min(3, (window.devicePixelRatio || 1) * Math.max(1, k));
  canvas.width = Math.round(VIEW_W * renderScale);
  canvas.height = Math.round(VIEW_H * renderScale);
}
window.addEventListener('resize', fitStage);

// ===========================================================================
// Journey flow
// ===========================================================================
function startJourney() {
  Sound.init();
  closeModal();
  game.journey = new Queue(SECTORS);
  game.cleared = [];
  game.sectorNumber = 0;
  game.o2 = 100;
  game.score = 0;
  game.namesLeft = shuffle([...CONSTELLATION_NAMES]); // shuffle() is in graph.js
  showScreen('play');
  startSector();
}

function startSector() {
  stopAnimation();
  const sector = game.journey.front();
  game.sector = sector;
  game.sectorNumber++;
  game.mode = sector.type;
  game.sky = generateSky(sector.stars, PLAY_AREA);
  game.backdrop = paintSectorBackdrop(1000 + Math.floor(Math.random() * 100000), sector.hue);
  game.ambient = createAmbient(game.sectorNumber * 77);
  game.nav.clear();
  game.laid = new Set();
  game.selected = null;
  game.anim = null;
  game.result = null;
  game.wrongGuesses = 0;
  game.constellationName = null;

  if (game.mode === 'relay') {
    game.phase = 'build';
    game.optimal = primMST(game.sky);
  } else {
    setUpRoute();
  }

  radio.queue.clear();
  radio.line = null;
  sector.radio.forEach(line => sendRadio(line));
  if (game.mode === 'route') sendRadio(`WREN // riddle: "${game.riddle.text}"`);

  say('');
  clearLog();
  updateHud();
}

// Route sector: pick a start, make the hardest-to-reach star the gate,
// and give that gate the riddle's star name.
function setUpRoute() {
  const n = game.sky.nodes.length;
  game.start = Math.floor(Math.random() * n);
  const reach = dijkstra(game.sky, game.start);
  const gate = reach.dist.indexOf(Math.max(...reach.dist));

  const nodes = game.sky.nodes;
  const options = RIDDLES.filter(r => r.answer !== nodes[game.start].name);
  game.riddle = options[Math.floor(Math.random() * options.length)];

  // Give the gate the answer's name; if another star already has it, swap.
  const holder = nodes.find(s => s.name === game.riddle.answer);
  if (holder) holder.name = nodes[gate].name;
  nodes[gate].name = game.riddle.answer;

  game.gate = gate;
  game.target = null;
  game.phase = 'identify';
  game.optimal = dijkstra(game.sky, game.start, gate);
}

function continueJourney() {
  if (game.phase !== 'result') return;
  if (game.o2 <= 0) { endJourney(false); return; }
  game.cleared.push(game.journey.dequeue());
  if (game.journey.isEmpty()) endJourney(true);
  else startSector();
}

function endJourney(won) {
  stopAnimation();
  game.endedWell = won;
  game.endedAt = performance.now();
  const newBest = won && game.score > game.best;
  if (newBest) {
    game.best = game.score;
    localStorage.setItem(BEST_KEY, String(game.best));
  }

  const maxScore = SECTORS.reduce((sum, s) => sum + 100 + PERFECT_BONUS + (s.type === 'route' ? RIDDLE_BONUS : 0), 0);
  const ratio = game.score / maxScore;
  const rank = !won ? 'Lost Signal'
    : ratio >= 0.95 ? 'Lodestar'
    : ratio >= 0.8 ? 'Navigator'
    : ratio >= 0.6 ? 'Drifter'
    : 'Lucky One';

  $('ending').classList.toggle('lost', !won);
  $('ending-eyebrow').textContent = won ? 'transmission received' : 'transmission lost';
  $('ending-title').textContent = won ? 'HOME' : 'SILENCE';
  $('ending-title').dataset.text = won ? 'HOME' : 'SILENCE';
  const lines = won ? ENDING_LINES : LOST_LINES;
  $('ending-lines').innerHTML = lines
    .map((line, i) => `<p style="animation: fade-in 0.6s ${0.6 + i * 1.1}s both">${escapeHtml(line)}</p>`)
    .join('');
  $('end-score').textContent = `${game.score} / ${maxScore}`;
  $('end-o2').textContent = `${Math.max(0, game.o2)}%`;
  $('end-rank').textContent = rank;
  $('end-best').textContent = newBest ? `${game.best} ★` : game.best;

  if (won) Sound.success(); else Sound.fail();
  showScreen('ending');
}

function showScreen(name) {
  game.screen = name;
  $('intro').hidden = name !== 'intro';
  $('hud').hidden = name !== 'play';
  $('ending').hidden = name !== 'ending';
  $('intro-best').textContent = game.best;
  if (name !== 'play') $('tooltip').hidden = true;
}

function goToTitle() {
  stopAnimation();
  closeModal();
  showScreen('intro');
}

// ===========================================================================
// Player actions
// ===========================================================================
function starAt(point) {
  if (!point || !game.sky) return null;
  let best = null;
  for (const star of game.sky.nodes) {
    const d = Math.hypot(star.x - point.x, star.y - point.y);
    if (d <= CLICK_RADIUS && (!best || d < best.d)) best = { id: star.id, d };
  }
  return best ? best.id : null;
}

function handleClick(point) {
  if (game.screen !== 'play') return;
  const star = starAt(point);
  if (game.phase === 'build') clickRelay(star);
  else if (game.phase === 'identify') clickIdentify(star);
  else if (game.phase === 'plot') clickRoute(star);
  updateHud();
}

// RELAY: click a star, then a neighbour, to lay (or cut) the lane between
// them. The second star stays selected so lanes can be chained.
function clickRelay(star) {
  if (star === null) { game.selected = null; return; }
  if (game.selected === null || game.selected === star) {
    game.selected = game.selected === star ? null : star;
    Sound.click();
    return;
  }
  const edge = edgeBetween(game.sky, game.selected, star);
  if (!edge) {
    say(`no lane between ${name(game.selected)} and ${name(star)}.`);
    Sound.error();
    game.selected = star;
    return;
  }
  const laying = !game.laid.has(edge.id);
  applyLane(edge.id, laying);
  game.nav.push({ kind: laying ? 'lay' : 'cut', edge: edge.id });
  game.selected = star;
  say('');
}

function applyLane(edgeId, laying) {
  if (laying) { game.laid.add(edgeId); Sound.lay(); }
  else { game.laid.delete(edgeId); Sound.unlay(); }
}

// ROUTE, step 1: click the star the riddle describes.
function clickIdentify(star) {
  if (star === null) return;
  if (star === game.start) { say('that is where you are standing.'); return; }
  if (star === game.gate) {
    lockGate(`WREN // gate locked: ${name(star)}. now plot the jumps. cheapest wins.`);
    return;
  }
  game.wrongGuesses++;
  game.o2 = Math.max(0, game.o2 - WRONG_GUESS_O2);
  Sound.error();
  say(`not the gate. that is ${name(star)}. −${WRONG_GUESS_O2}% o₂`);
  if (game.wrongGuesses >= 2) {
    lockGate(`WREN // i burned air scanning for it. the gate is ${name(game.gate)}.`);
  }
}

function lockGate(message) {
  game.target = game.gate;
  game.phase = 'plot';
  sendRadio(message);
  Sound.success();
}

// ROUTE, step 2: extend the route from its last star to a neighbour.
// Every jump is pushed on the nav stack; clicking the last star pops it.
function clickRoute(star) {
  if (star === null) return;
  const route = routeStars();
  const last = route[route.length - 1];
  if (star === last && !game.nav.isEmpty()) { undo(); return; }
  if (last === game.target) { say('you are at the gate. transmit, or pop to change the route.'); return; }
  if (route.includes(star)) { say(`${name(star)} is already on your route.`); Sound.error(); return; }
  const edge = edgeBetween(game.sky, last, star);
  if (!edge) { say(`no lane from ${name(last)} to ${name(star)}.`); Sound.error(); return; }
  game.nav.push({ kind: 'jump', from: last, to: star, edge: edge.id });
  Sound.lay();
  say('');
}

// The stars on the route, in order: the start, then each jump's destination
// from the bottom of the stack to the top.
function routeStars() {
  const jumps = game.nav.toArray().reverse();
  return [game.start, ...jumps.map(j => j.to)];
}

function undo() {
  if (game.screen !== 'play' || (game.phase !== 'build' && game.phase !== 'plot')) return;
  const move = game.nav.pop();
  if (!move) return;
  if (move.kind === 'lay') applyLane(move.edge, false);
  else if (move.kind === 'cut') applyLane(move.edge, true);
  else Sound.unlay();
  say('');
  updateHud();
}

function clearBoard() {
  if (game.screen !== 'play' || (game.phase !== 'build' && game.phase !== 'plot')) return;
  game.nav.clear();
  game.laid.clear();
  game.selected = null;
  Sound.unlay();
  say('');
  updateHud();
}

// Edge objects the player has drawn.
function playerEdges() {
  if (game.mode === 'relay') return [...game.laid].map(id => game.sky.edges[id]);
  return game.nav.toArray().map(j => game.sky.edges[j.edge]);
}

function playerCost() {
  return playerEdges().reduce((sum, e) => sum + e.w, 0);
}

function transmit() {
  if (game.screen !== 'play') return;
  if (game.phase === 'identify') { say('solve the riddle first: click the gate star.'); Sound.error(); return; }
  if (game.phase !== 'build' && game.phase !== 'plot') return;

  if (game.mode === 'relay') {
    const { groups } = findComponents(game.sky.nodes.length, playerEdges());
    if (groups > 1) {
      say(`the network is split into ${groups} pieces. link them all.`);
      Sound.error();
      return;
    }
  } else {
    const route = routeStars();
    if (route[route.length - 1] !== game.target) {
      say(`the route has to end at ${name(game.target)}.`);
      Sound.error();
      return;
    }
  }

  const cost = playerCost();
  const best = game.optimal.cost;
  const efficiency = best / cost;
  const perfect = cost === best;
  const riddleBonus = game.mode === 'route' && game.wrongGuesses === 0 ? RIDDLE_BONUS : 0;
  const points = Math.round(efficiency * 100) + (perfect ? PERFECT_BONUS : 0) + riddleBonus;
  const o2Cost = BASE_O2_COST + Math.round(WASTE_O2_COST * (1 - efficiency));

  game.score += points;
  game.o2 = Math.max(0, game.o2 - o2Cost);
  game.result = { cost, best, efficiency, perfect, points, o2Cost, riddleBonus };
  game.selected = null;
  game.phase = 'result';

  if (game.mode === 'relay') {
    game.constellationName = game.namesLeft.pop();
    sendRadio(perfect
      ? `WREN // network is clean. i've logged it as "${game.constellationName}".`
      : `WREN // it holds, but we bled ${cost - best} light we didn't need to.`);
  } else {
    sendRadio(perfect
      ? 'WREN // perfect burn. not a drop of fuel wasted.'
      : `WREN // we made it. ${cost - best} fuel more than we had to spend.`);
  }
  if (game.o2 <= 0) sendRadio('WREN // ark-7... the air is gone.');
  else if (game.o2 < 30) sendRadio('WREN // o₂ is low. we need cleaner routes.');

  if (perfect) Sound.success(); else Sound.step();
  say('');
  $('replay-label').textContent = 'ask wren how it would do it';
  clearLog();
  log(game.mode === 'relay'
    ? 'pick prim\'s or kruskal\'s to watch wren build the cheapest network, one lane at a time.'
    : 'pick dijkstra\'s to watch wren settle each star\'s cheapest distance, nearest first.', 'title');
  updateHud();
}

// ===========================================================================
// WREN's replay: watch an algorithm solve the same sky
// ===========================================================================
function watch(algo) {
  if (game.phase !== 'result') return;
  stopAnimation();
  let run;
  if (algo === 'prim') run = primMST(game.sky, 0);
  else if (algo === 'kruskal') run = kruskalMST(game.sky);
  else run = dijkstra(game.sky, game.start, game.gate);

  game.anim = {
    algo,
    steps: run.steps,
    index: 0,
    accepted: new Set(),
    rejected: new Set(),
    frontier: [],
    current: null,
    visited: new Set(),
    dist: null,
    playing: true,
    done: false,
  };
  clearLog();
  $('replay-label').textContent = `wren replays: ${ALGO_NAMES[algo]}`;
  startTimer();
  updateHud();
}

function applyStep(anim, step) {
  anim.frontier = step.frontier || [];
  anim.current = step.edge ?? null;
  if (step.dist) anim.dist = step.dist;
  if (step.kind === 'visit') anim.visited.add(step.node);
  if (step.kind === 'reject') anim.rejected.add(step.edge);
  if (step.kind === 'accept') {
    anim.accepted.add(step.edge);
    const edge = game.sky.edges[step.edge];
    anim.visited.add(edge.a);
    anim.visited.add(edge.b);
  }
  if (step.kind === 'path') anim.accepted = new Set(step.edges);
  if (step.kind === 'done') anim.current = null;
  log(step.text.toLowerCase(), step.kind);
}

function stepAnimation() {
  const anim = game.anim;
  if (!anim || anim.done) return;
  applyStep(anim, anim.steps[anim.index]);
  anim.index++;
  Sound.step();
  if (anim.index >= anim.steps.length) {
    anim.done = true;
    anim.playing = false;
    stopAnimation();
  }
  updateHud();
}

function startTimer() {
  stopAnimation();
  game.timer = setInterval(stepAnimation, STEP_MS);
}

function stopAnimation() {
  clearInterval(game.timer);
  game.timer = null;
}

function togglePlay() {
  const anim = game.anim;
  if (!anim || anim.done) return;
  anim.playing = !anim.playing;
  if (anim.playing) startTimer(); else stopAnimation();
  updateHud();
}

function manualStep() {
  const anim = game.anim;
  if (!anim || anim.done) return;
  anim.playing = false;
  stopAnimation();
  stepAnimation();
}

// ===========================================================================
// Radio: a queue of lines, typed out one character at a time
// ===========================================================================
function sendRadio(line) {
  radio.queue.enqueue(line);
}

function updateRadio(now) {
  if (radio.line && radio.shown < radio.line.length) {
    radio.shown = Math.min(radio.line.length, radio.shown + 1.4);
    if (Math.floor(radio.shown) % 3 === 0) Sound.type();
    if (radio.shown >= radio.line.length) radio.holdUntil = now + 1200;
  } else if (!radio.queue.isEmpty() && (!radio.line || now >= radio.holdUntil)) {
    radio.line = radio.queue.dequeue();
    radio.shown = 0;
  }
  const text = radio.line ? radio.line.slice(0, Math.floor(radio.shown)) : '';
  const el = $('radio-text');
  if (el.textContent !== text) el.textContent = text;
  $('radio').classList.toggle('idle', radio.queue.isEmpty() && radio.line && radio.shown >= radio.line.length);
}

// Click the radio to finish the current line, or skip to the next one.
function skipRadio() {
  if (radio.line && radio.shown < radio.line.length) radio.shown = radio.line.length;
  else radio.holdUntil = 0;
}

// ===========================================================================
// HUD (HTML overlay)
// ===========================================================================
function name(id) {
  return game.sky.nodes[id].name;
}

function say(text) {
  $('message').textContent = text;
}

function log(text, kind = '') {
  const item = document.createElement('li');
  item.textContent = text;
  item.className = kind;
  $('log').appendChild(item);
  $('log').scrollTop = $('log').scrollHeight;
}

function clearLog() {
  $('log').innerHTML = '';
}

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function updateHud() {
  if (game.screen !== 'play') return;
  const s = game.sector;
  const isRelay = game.mode === 'relay';
  const building = game.phase === 'build' || game.phase === 'plot';
  const showingResult = game.phase === 'result';

  $('sector-code').textContent = `sector ${s.code} / ${ROMAN[SECTORS.length - 1]}`;
  $('sector-name').textContent = s.name;
  $('earth-ly').textContent = `${s.ly.toLocaleString()} ly`;
  $('score').textContent = game.score;
  $('o2-value').textContent = `${game.o2}%`;
  $('o2-fill').style.width = `${game.o2}%`;
  document.querySelector('.o2').classList.toggle('low', game.o2 < 30);

  // Objective line.
  let objective;
  if (isRelay) objective = `link all ${game.sky.nodes.length} relay stars into one network. spend the least light.`;
  else if (game.phase === 'identify') objective = 'solve the riddle. hover stars to read them, then click the gate.';
  else objective = `jump from ${name(game.start)} to ${name(game.gate)} for the least fuel.`;
  $('objective').textContent = objective;

  $('mode-tag').textContent = isRelay ? 'relay' : 'route';
  $('mode-tag').classList.toggle('route', !isRelay);
  $('hint').textContent = `wren: ${s.hint}`;
  $('riddle').hidden = isRelay;
  if (!isRelay) $('riddle').textContent = `"${game.riddle.text}"`;

  $('cost-label').textContent = isRelay ? 'light spent' : 'fuel spent';
  $('count-label').textContent = isRelay ? 'groups left' : 'jumps';
  $('cost').textContent = playerCost();
  $('count').textContent = isRelay
    ? findComponents(game.sky.nodes.length, playerEdges()).groups
    : game.nav.size;

  renderStack();
  renderJourney();

  $('play-controls').hidden = showingResult;
  $('stack-card').hidden = showingResult; // make room for WREN's replay log
  $('btn-undo').disabled = !building || game.nav.isEmpty();
  $('btn-clear').disabled = !building || game.nav.isEmpty();
  $('btn-submit').disabled = !building;

  $('result').hidden = !showingResult;
  $('replay-controls').hidden = !showingResult;
  $('btn-next').hidden = !showingResult;
  $('anim-controls').hidden = !(game.anim && !game.anim.done);
  document.querySelectorAll('[data-algo]').forEach(button => {
    const forRelay = button.dataset.algo !== 'dijkstra';
    button.hidden = forRelay !== isRelay;
    button.classList.toggle('active', !!game.anim && game.anim.algo === button.dataset.algo);
  });
  if (game.anim) $('btn-play').innerHTML = `${game.anim.playing ? 'Pause' : 'Play'} <kbd>space</kbd>`;

  if (showingResult) {
    const r = game.result;
    $('result').innerHTML = `
      <div class="points">+${r.points}${r.perfect ? ' · perfect' : ''}</div>
      ${isRelay ? 'light' : 'fuel'} spent <b>${r.cost}</b> · minimum <b>${r.best}</b> ·
      ${Math.round(r.efficiency * 100)}% efficient<br>
      o₂ used <b>−${r.o2Cost}%</b>${r.riddleBonus ? ` · riddle bonus <b>+${r.riddleBonus}</b>` : ''}
      ${isRelay ? `<br><span class="named">logged as "${escapeHtml(game.constellationName)}"</span>` : ''}`;
    const last = game.journey.size === 1;
    $('btn-next').innerHTML = game.o2 <= 0 ? 'Continue <kbd>N</kbd>'
      : last ? 'Send the signal home <kbd>N</kbd>' : 'Next sector <kbd>N</kbd>';
  }
}

// The nav stack, top first, so Pop always removes the top card.
function renderStack() {
  const items = game.nav.toArray();
  $('stack-size').textContent = `size ${items.length}`;
  const shown = items.slice(0, 5).map((move, i) => {
    const e = game.sky.edges[move.edge];
    const label = move.kind === 'jump'
      ? `jump → ${name(move.to)}`
      : `${move.kind === 'lay' ? '+' : '−'} ${name(e.a)}·${name(e.b)}`;
    return `<li><span>${escapeHtml(label)}</span><span class="${i === 0 ? 'top-mark' : ''}">${i === 0 ? 'top' : e.w}</span></li>`;
  });
  if (items.length > 5) shown.push(`<li class="more">+${items.length - 5} deeper</li>`);
  if (items.length === 0) shown.push('<li class="empty">empty</li>');
  $('stack-view').innerHTML = shown.join('');
}

function renderJourney() {
  const done = game.cleared.map(s => `<li class="done">${s.code} ${escapeHtml(s.name)}</li>`);
  const ahead = game.journey.toArray().map((s, i) =>
    `<li class="${i === 0 ? 'front' : ''}">${s.code} ${escapeHtml(s.name)}</li>`);
  $('journey-view').innerHTML = [...done, ...ahead, '<li class="earth">earth</li>'].join('');
}

function updateTooltip() {
  const tip = $('tooltip');
  const id = game.hovered;
  if (game.screen !== 'play' || id === null) { tip.hidden = true; return; }
  const star = game.sky.nodes[id];
  let role = '';
  if (game.mode === 'route' && id === game.start) role = '<br><span style="color:#4ef3ff">▲ you are here</span>';
  if (game.mode === 'route' && id === game.target) role = '<br><span style="color:#ff4fd8">◆ the gate</span>';
  tip.innerHTML = `<strong>${escapeHtml(star.name)}</strong>${escapeHtml(STAR_LORE[star.name] || 'no record. the archive is silent.')}${role}`;
  tip.hidden = false;
  const left = star.x > 620 ? star.x - 268 : star.x + 26;
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.min(star.y - 20, 560)}px`;
}

// ===========================================================================
// Modal screens
// ===========================================================================
function openModal(kind) {
  let html = '';
  if (kind === 'brief') {
    html = `
      <h2>Mission brief</h2>
      <p>A wormhole folded the ship in half and dropped ARK-7 on a world with no name.
      The suit has air for a while. The ship's navigator, WREN, survived in the wrist unit.
      The only map left is the sky.</p>
      <h3>Relay sectors</h3>
      <p>Lace the relay stars into one network so the beacon can reach every one of them.
      Click a star, then a neighbour, to lay a lane. Each lane costs light. Find the cheapest network.</p>
      <h3>Route sectors</h3>
      <p>A riddle names the gate star. Hover stars to read the archive, then click the one the riddle means.
      Then jump from star to star to reach it for the least fuel.</p>
      <h3>Air, score and memory</h3>
      <ul>
        <li>Every sector uses o₂. Wasted light or fuel uses more. Wrong riddle guesses cost air. At 0% the signal dies.</li>
        <li>Each move goes on WREN's nav stack. <b>Pop</b> undoes the most recent one (last in, first out).</li>
        <li>The sectors wait in a queue. Clear the front one and the next steps up (first in, first out).</li>
        <li>After each sector, ask WREN to replay it with Prim's, Kruskal's or Dijkstra's algorithm.</li>
      </ul>
      <h3>Keys</h3>
      <p class="keys"><kbd>Enter</kbd> transmit · <kbd>U</kbd> pop · <kbd>C</kbd> clear · <kbd>N</kbd> next sector ·
      <kbd>Space</kbd> pause replay · <kbd>→</kbd> step replay · <kbd>M</kbd> sound · <kbd>Esc</kbd> title</p>`;
  } else if (kind === 'archive') {
    html = `
      <h2>Star archive</h2>
      <p>What survived of WREN's memory. Every riddle's answer is in here somewhere.</p>
      <div class="archive">${Object.entries(STAR_LORE)
        .map(([star, lore]) => `<div><b>${star}</b>${escapeHtml(lore)}</div>`).join('')}</div>`;
  } else {
    html = `
      <h2>Credits</h2>
      <p>Design, code and story by <b>Arka</b> for the VIT-Stellar Web &amp; Tech recruitment,
      Round 1, Task 3, themed on <b>Celestial Dive</b>.
      Built with help from Claude, an AI assistant, for code, art and writing.</p>
      <h3>Built with</h3>
      <p>HTML5 Canvas, CSS and plain JavaScript. Every image is painted in code.
      Every sound is synthesised with the Web Audio API.</p>
      <h3>Fonts</h3>
      <p>Cormorant Garamond, Space Mono and Space Grotesk, under the SIL Open Font License.</p>
      <h3>Science</h3>
      <p>Star facts from public astronomy references. Algorithms by Prim (1957), Kruskal (1956) and Dijkstra (1959).</p>`;
  }
  $('modal-body').innerHTML = html;
  $('modal').hidden = false;
}

function closeModal() {
  $('modal').hidden = true;
}

// ===========================================================================
// Drawing
// ===========================================================================
let introBackdrop = null;
let introAmbient = null;
let spaceBackdrop = null;
let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);

  if (game.screen === 'intro') drawIntro(now, dt);
  else if (game.screen === 'play') drawSector(now, dt);
  else drawEnding(now, dt);

  if (game.screen === 'play') updateRadio(now);
  updateClock(now);
  requestAnimationFrame(frame);
}

function updateClock(now) {
  if (game.screen !== 'intro') return;
  const total = Math.floor((now - game.startedAt) / 10);
  const ff = String(total % 100).padStart(2, '0');
  const ss = String(Math.floor(total / 100) % 60).padStart(2, '0');
  const mm = String(Math.floor(total / 6000) % 60).padStart(2, '0');
  const hh = String(Math.floor(total / 360000)).padStart(2, '0');
  $('intro-clock').textContent = `T+ ${hh}:${mm}:${ss}:${ff}`;
}

// A thin targeting frame: corner brackets plus a label.
function drawTargetBox(x, y, w, h, label, color = COLORS.bracket) {
  const c = 8;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(x, y + c); ctx.lineTo(x, y); ctx.lineTo(x + c, y);
  ctx.moveTo(x + w - c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + c);
  ctx.moveTo(x + w, y + h - c); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - c, y + h);
  ctx.moveTo(x + c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - c);
  ctx.stroke();
  if (label) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = color;
    ctx.font = '10px "Space Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    label.split('\n').forEach((line, i) => ctx.fillText(line.toUpperCase(), x + w + 8, y + i * 13));
  }
  ctx.restore();
}

function drawIntro(now, dt) {
  if (!introBackdrop) {
    introBackdrop = paintIntroBackdrop();
    introAmbient = createAmbient(9);
  }
  ctx.drawImage(introBackdrop.layer, 0, 0, VIEW_W, VIEW_H);
  introAmbient.draw(ctx, now, dt);

  drawEarth(ctx, 640, 122, 3.2, now);
  drawTargetBox(626, 108, 28, 28, 'sol iii\n1,284 ly · faint');

  const ax = 800;
  const ay = introBackdrop.ground(ax) + 4;
  drawAstronaut(ctx, ax, ay, 1.25, now);
  const pulse = 70 + Math.round(4 * Math.sin(now / 700));
  drawTargetBox(ax - 32, ay - 160, 70, 70, `ark-7\nvitals ${pulse} bpm\no₂ 100%`);
}

function drawSector(now, dt) {
  ctx.drawImage(game.backdrop.layer, 0, 0, VIEW_W, VIEW_H);
  game.ambient.draw(ctx, now, dt);

  // Earth grows a little brighter as it gets closer.
  const closeness = 1 - game.sector.ly / START_LY;
  drawEarth(ctx, EARTH_POS.x, EARTH_POS.y, 2.4 + closeness * 3.5, now);
  drawTargetBox(EARTH_POS.x - 12, EARTH_POS.y - 12, 24, 24, `sol iii\n${game.sector.ly.toLocaleString()} ly`, 'rgba(140, 220, 255, 0.8)');

  drawAstronaut(ctx, ASTRONAUT_X, game.backdrop.ground(ASTRONAUT_X) + 4, 0.55, now);

  drawLanes(now);
  drawStars(now);
  drawGuideLine();
  if (game.phase === 'result' && game.mode === 'relay' && game.result.perfect && !game.anim) drawConstellationName();
}

function strokeLane(edge, color, width, dash = [], glow = 0) {
  const a = game.sky.nodes[edge.a];
  const b = game.sky.nodes[edge.b];
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.lineCap = 'round';
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawLanes(now) {
  const { edges } = game.sky;
  const anim = game.anim;

  for (const e of edges) strokeLane(e, COLORS.lane, 1.2, [2, 6]);

  if (anim) {
    for (const id of anim.rejected) strokeLane(edges[id], COLORS.reject, 2);
    for (const id of anim.frontier) strokeLane(edges[id], COLORS.frontier, 2, [7, 5]);
  }

  // The player's lanes: neon pink, softly pulsing once a relay is perfect.
  const pulse = game.result && game.result.perfect && !anim ? 0.7 + 0.3 * Math.sin(now / 400) : 1;
  const playerColor = anim ? 'rgba(255, 79, 216, 0.3)' : COLORS.player;
  for (const e of playerEdges()) strokeLane(e, playerColor, anim ? 2 : 3, [], anim ? 0 : 16 * pulse);

  if (anim) {
    for (const id of anim.accepted) strokeLane(edges[id], COLORS.wren, 3.5, [], 14);
    if (anim.current !== null) strokeLane(edges[anim.current], '#ffffff', 5, [], 20);
  }

  // Cost tags.
  ctx.font = '10px "Space Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of edges) {
    const a = game.sky.nodes[e.a];
    const b = game.sky.nodes[e.b];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const w = e.w >= 10 ? 20 : 14;
    ctx.fillStyle = 'rgba(6, 3, 20, 0.85)';
    ctx.fillRect(mx - w / 2, my - 7, w, 14);
    ctx.strokeStyle = 'rgba(190, 170, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx - w / 2 + 0.5, my - 6.5, w - 1, 13);
    ctx.fillStyle = COLORS.laneLabel;
    ctx.fillText(e.w, mx, my + 0.5);
  }
}

function drawStars(now) {
  const anim = game.anim;
  const route = game.mode === 'route' ? routeStars() : [];

  for (const star of game.sky.nodes) {
    let color = '#ffffff';
    let size = 3.4;
    if (game.mode === 'route' && star.id === game.start) { color = COLORS.you; size = 4.4; }
    if (game.mode === 'route' && star.id === game.target) { color = COLORS.gate; size = 4.4; }
    if (anim && anim.visited.has(star.id) && color === '#ffffff') color = COLORS.wren;
    if (game.mode === 'relay' && !anim && playerEdges().some(e => e.a === star.id || e.b === star.id)) color = '#ffd6f5';

    const twinkle = 0.85 + 0.15 * Math.sin(now / 260 + star.id * 1.7);
    drawSparkle(ctx, star.x, star.y, size * twinkle, color, 1);

    // Selected star: a slowly turning dashed ring.
    const isRouteEnd = game.phase === 'plot' && route[route.length - 1] === star.id;
    if (star.id === game.selected || isRouteEnd) {
      ctx.save();
      ctx.translate(star.x, star.y);
      ctx.rotate(now / 900);
      ctx.strokeStyle = COLORS.you;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hover: red targeting brackets.
    if (star.id === game.hovered && game.phase !== 'result') {
      drawTargetBox(star.x - 16, star.y - 16, 32, 32, '');
    }

    // Name.
    ctx.font = '10px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(235, 228, 255, 0.85)';
    ctx.fillText(star.name.toUpperCase(), star.x, star.y + 15);

    // Tags for start and gate.
    if (game.mode === 'route' && (star.id === game.start || star.id === game.target)) {
      ctx.font = 'bold 9px "Space Mono", monospace';
      ctx.fillStyle = star.id === game.start ? COLORS.you : COLORS.gate;
      ctx.fillText(star.id === game.start ? '▲ YOU' : '◆ GATE', star.x, star.y + 28);
    }

    // Dijkstra's distance labels.
    if (anim && anim.dist) {
      const d = anim.dist[star.id];
      ctx.font = 'bold 11px "Space Mono", monospace';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = anim.visited.has(star.id) ? COLORS.wren : COLORS.frontier;
      ctx.fillText(d === Infinity ? '∞' : d, star.x, star.y - 14);
    }
  }
}

// While laying a relay lane, show a faint line from the selected star to the cursor.
function drawGuideLine() {
  if (game.phase !== 'build' || game.selected === null || !game.mouse) return;
  const from = game.sky.nodes[game.selected];
  ctx.save();
  ctx.strokeStyle = 'rgba(78, 243, 255, 0.45)';
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(game.mouse.x, game.mouse.y);
  ctx.stroke();
  ctx.restore();
}

function drawConstellationName() {
  const nodes = game.sky.nodes;
  const cx = nodes.reduce((s, n) => s + n.x, 0) / nodes.length;
  const cy = Math.min(...nodes.map(n => n.y)) - 30;
  ctx.save();
  ctx.font = 'italic 500 30px "Cormorant Garamond", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = COLORS.player;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(game.constellationName, cx, Math.max(100, cy));
  ctx.restore();
}

function drawEnding(now, dt) {
  if (game.endedWell) {
    if (!spaceBackdrop) spaceBackdrop = paintSpaceBackdrop();
    ctx.drawImage(spaceBackdrop.layer, 0, 0, VIEW_W, VIEW_H);
    if (!introAmbient) introAmbient = createAmbient(9);
    introAmbient.draw(ctx, now, dt);
    // Earth swims into view.
    const t = Math.min(1, (now - game.endedAt) / 5000);
    const ease = 1 - Math.pow(1 - t, 3);
    drawBigEarth(ctx, 1290 - ease * 330, 380, 120 + ease * 170, now);
  } else {
    ctx.drawImage(game.backdrop.layer, 0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = 'rgba(40, 0, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawAstronaut(ctx, 900, game.backdrop.ground(900) + 4, 1.1, now, false);
  }
}

// ===========================================================================
// Input
// ===========================================================================
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('pointerdown', e => handleClick(canvasPoint(e)));
canvas.addEventListener('pointermove', e => {
  game.mouse = canvasPoint(e);
  const hovered = game.screen === 'play' ? starAt(game.mouse) : null;
  if (hovered !== game.hovered) {
    game.hovered = hovered;
    updateTooltip();
  }
  canvas.style.cursor = hovered !== null && game.phase !== 'result' ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => {
  game.mouse = null;
  game.hovered = null;
  updateTooltip();
});

$('menu-start').onclick = startJourney;
$('menu-brief').onclick = () => { Sound.init(); openModal('brief'); };
$('menu-archive').onclick = () => { Sound.init(); openModal('archive'); };
$('menu-credits').onclick = () => { Sound.init(); openModal('credits'); };
$('menu-sound').onclick = toggleSound;
$('modal-close').onclick = closeModal;
$('modal').addEventListener('pointerdown', e => { if (e.target === $('modal')) closeModal(); });

$('btn-undo').onclick = undo;
$('btn-clear').onclick = clearBoard;
$('btn-submit').onclick = transmit;
$('btn-next').onclick = continueJourney;
$('btn-play').onclick = togglePlay;
$('btn-step').onclick = manualStep;
$('btn-sound').onclick = toggleSound;
$('btn-quit').onclick = goToTitle;
$('btn-again').onclick = startJourney;
$('btn-title').onclick = goToTitle;
$('radio').onclick = skipRadio;
document.querySelectorAll('[data-algo]').forEach(b => { b.onclick = () => watch(b.dataset.algo); });

function toggleSound() {
  Sound.init();
  const muted = Sound.toggleMute();
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  showSoundState();
}

function showSoundState() {
  $('menu-sound').textContent = `Sound: ${Sound.muted ? 'off' : 'on'}`;
  $('btn-sound').classList.toggle('off', Sound.muted);
}

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  const key = e.key.toLowerCase();

  if (!$('modal').hidden) { if (key === 'escape') closeModal(); return; }
  if (key === 'm') { toggleSound(); return; }

  if (game.screen === 'intro') {
    if (key === 'enter') startJourney();
    return;
  }
  if (game.screen === 'ending') {
    if (key === 'enter') startJourney();
    else if (key === 'escape') goToTitle();
    return;
  }

  if (key === 'enter') transmit();
  else if (key === 'u' || key === 'backspace') undo();
  else if (key === 'c') clearBoard();
  else if (key === 'n') continueJourney();
  else if (key === ' ') { e.preventDefault(); if (game.anim && !game.anim.done) togglePlay(); else skipRadio(); }
  else if (key === 'arrowright') manualStep();
  else if (key === 'escape') goToTitle();
});

// ===========================================================================
// Go
// ===========================================================================
Sound.muted = localStorage.getItem(MUTE_KEY) === '1';
showSoundState();
$('grain').style.backgroundImage = `url(${makeGrainDataURL()})`;
fitStage();
showScreen('intro');
requestAnimationFrame(frame);
