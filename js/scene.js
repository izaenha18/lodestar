// scene.js
// All the art is painted here with the Canvas API: no image files.
// Slow, detailed layers (sky, nebula, terrain) are painted once into an
// off-screen canvas; only light, moving things are redrawn every frame.

const VIEW_W = 1280;
const VIEW_H = 720;

const PALETTE = {
  void: '#04020c',
  ink: '#0a0620',
  indigo: '#1b1062',
  violet: '#6a35ff',
  orchid: '#b45cff',
  pink: '#ff4fd8',
  rose: '#ff7ab6',
  cyan: '#4ef3ff',
  ice: '#d9f8ff',
  lilac: '#f1e6ff',
  alert: '#ff3b6b',
};

// Small seeded random generator (mulberry32), so a backdrop can be
// painted the same way again from the same seed.
function seededRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeLayer() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const layer = document.createElement('canvas');
  layer.width = VIEW_W * dpr;
  layer.height = VIEW_H * dpr;
  const ctx = layer.getContext('2d');
  ctx.scale(dpr, dpr);
  return { layer, ctx };
}

// A four-point "sparkle" star with long thin rays.
function drawSparkle(ctx, x, y, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 2.5;
  ctx.beginPath();
  const thin = size * 0.14;
  ctx.moveTo(0, -size * 2.2);
  ctx.quadraticCurveTo(thin, -thin, size * 2.2, 0);
  ctx.quadraticCurveTo(thin, thin, 0, size * 2.2);
  ctx.quadraticCurveTo(-thin, thin, -size * 2.2, 0);
  ctx.quadraticCurveTo(-thin, -thin, 0, -size * 2.2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------
function paintSkyGradient(ctx, horizonY) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#030111');
  sky.addColorStop(0.55, '#0c0632');
  sky.addColorStop(0.85, '#2a0f5c');
  sky.addColorStop(1, '#5a1a6e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Pink glow on the horizon, like a city that isn't there.
  const glow = ctx.createRadialGradient(VIEW_W * 0.62, horizonY + 40, 10, VIEW_W * 0.62, horizonY + 40, 700);
  glow.addColorStop(0, 'rgba(255, 90, 200, 0.45)');
  glow.addColorStop(0.4, 'rgba(140, 50, 220, 0.18)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// Soft clouds of colour along a diagonal band (a Milky Way of sorts).
function paintDustBand(ctx, rand, strength = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const colors = ['106, 53, 255', '255, 79, 216', '78, 243, 255', '60, 30, 160'];
  for (let i = 0; i < 46; i++) {
    const t = rand();
    const x = t * VIEW_W;
    const y = VIEW_H * 0.75 - t * VIEW_H * 0.6 + (rand() - 0.5) * 160;
    const r = 60 + rand() * 170;
    const c = colors[Math.floor(rand() * colors.length)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c}, ${0.07 * strength})`);
    g.addColorStop(1, `rgba(${c}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

// A painterly spiral galaxy: hundreds of curved brush strokes around a
// tilted ellipse, then a bright core with a lens flare.
function paintNebula(ctx, rand, { x, y, radius, tilt, strength = 1 }) {
  const { layer, ctx: g } = makeLayer();
  g.translate(x, y);
  g.rotate(tilt);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';

  const arms = 3;
  for (let i = 0; i < 900; i++) {
    const t = Math.pow(rand(), 0.8);          // 0 = core, 1 = rim
    const r = radius * (0.06 + t);
    const arm = (i % arms) * (Math.PI * 2 / arms);
    const start = arm + t * 5.2 + (rand() - 0.5) * 0.9;
    const length = 0.25 + rand() * 0.9;

    let color;
    if (t < 0.18) color = `rgba(255, 240, 255, ${0.10 * strength})`;
    else if (t < 0.45) color = rand() < 0.6 ? `rgba(255, 110, 220, ${0.07 * strength})` : `rgba(190, 120, 255, ${0.07 * strength})`;
    else if (t < 0.75) color = rand() < 0.5 ? `rgba(120, 70, 255, ${0.06 * strength})` : `rgba(255, 150, 210, ${0.05 * strength})`;
    else color = rand() < 0.5 ? `rgba(78, 243, 255, ${0.05 * strength})` : `rgba(80, 60, 200, ${0.05 * strength})`;

    g.save();
    g.scale(1, 0.36);
    g.strokeStyle = color;
    g.lineWidth = (1 - t) * 22 * rand() + 2;
    g.beginPath();
    g.arc(0, 0, r, start, start + length);
    g.stroke();
    g.restore();
  }

  // Tiny bright flecks caught in the arms.
  for (let i = 0; i < 260; i++) {
    const t = rand();
    const r = radius * t;
    const a = rand() * Math.PI * 2;
    g.fillStyle = `rgba(255, 255, 255, ${0.5 * rand() * strength})`;
    g.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.36, 1.4, 1.4);
  }

  // Core.
  const core = g.createRadialGradient(0, 0, 0, 0, 0, radius * 0.35);
  core.addColorStop(0, `rgba(255, 255, 255, ${0.9 * strength})`);
  core.addColorStop(0.2, `rgba(255, 170, 240, ${0.45 * strength})`);
  core.addColorStop(1, 'rgba(120, 60, 255, 0)');
  g.fillStyle = core;
  g.beginPath();
  g.ellipse(0, 0, radius * 0.35, radius * 0.2, 0, 0, Math.PI * 2);
  g.fill();

  // Soften: draw once blurred, once sharp.
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.filter = 'blur(3px)';
  ctx.drawImage(layer, 0, 0);
  ctx.filter = 'none';
  ctx.globalAlpha = 0.65;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();

  // Lens flare at the core (drawn in normal space so the rays stay straight).
  drawSparkle(ctx, x, y, radius * 0.05 * strength + 3, '#ffffff', 0.9 * strength);
}

function paintStarField(ctx, rand, count, sparkles = 14) {
  for (let i = 0; i < count; i++) {
    const x = rand() * VIEW_W;
    const y = rand() * VIEW_H * 0.85;
    const r = rand() < 0.92 ? rand() * 0.9 + 0.2 : rand() * 1.6 + 0.8;
    const tint = rand();
    ctx.fillStyle = tint < 0.75 ? `rgba(255,255,255,${0.3 + rand() * 0.6})`
      : tint < 0.88 ? `rgba(160,245,255,${0.5 + rand() * 0.4})`
      : `rgba(255,150,230,${0.5 + rand() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // A few pixel-style plus sparkles.
  for (let i = 0; i < sparkles; i++) {
    const x = rand() * VIEW_W;
    const y = rand() * VIEW_H * 0.7;
    const s = 2 + Math.floor(rand() * 3);
    ctx.fillStyle = rand() < 0.5 ? PALETTE.cyan : PALETTE.pink;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(x - s * 2, y, s * 5, s);
    ctx.fillRect(x, y - s * 2, s, s * 5);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------
// Terrain: three ridges, far to near, each a sum of sine waves plus jitter.
// Returns a function giving the near ridge's height at any x, so the
// astronaut can stand on it.
// ---------------------------------------------------------------------------
function ridgeFunction(rand, baseY, amplitude, roughness) {
  const waves = Array.from({ length: 4 }, (_, i) => ({
    freq: (0.002 + rand() * 0.004) * (i + 1),
    phase: rand() * Math.PI * 2,
    amp: amplitude / (i + 1),
  }));
  const jitter = Array.from({ length: 340 }, () => (rand() - 0.5) * roughness);
  return x => {
    let y = baseY;
    for (const w of waves) y += Math.sin(x * w.freq + w.phase) * w.amp;
    return y + jitter[Math.floor(Math.max(0, x) / 4) % jitter.length];
  };
}

function paintRidge(ctx, heightAt, fill, rimColor, rimWidth) {
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let x = 0; x <= VIEW_W; x += 4) ctx.lineTo(x, heightAt(x));
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  if (rimColor) {
    ctx.save();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = rimWidth;
    ctx.shadowColor = rimColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let x = 0; x <= VIEW_W; x += 4) {
      if (x === 0) ctx.moveTo(x, heightAt(x));
      else ctx.lineTo(x, heightAt(x));
    }
    ctx.stroke();
    ctx.restore();
  }
}

// Glassy crystal spires growing out of the ground.
function paintCrystals(ctx, rand, heightAt, count) {
  for (let i = 0; i < count; i++) {
    const x = rand() * VIEW_W;
    const baseY = heightAt(x) + 6;
    const h = 18 + rand() * 46;
    const w = 4 + rand() * 7;
    const lean = (rand() - 0.5) * 16;
    const grad = ctx.createLinearGradient(x, baseY - h, x, baseY);
    grad.addColorStop(0, 'rgba(120, 240, 255, 0.85)');
    grad.addColorStop(0.5, 'rgba(160, 80, 255, 0.5)');
    grad.addColorStop(1, 'rgba(20, 8, 50, 0.9)');
    ctx.save();
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 8;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - w, baseY);
    ctx.lineTo(x + lean, baseY - h);
    ctx.lineTo(x + w, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function paintTerrain(ctx, rand, horizonY, crystals = 10) {
  const far = ridgeFunction(rand, horizonY - 10, 26, 3);
  const mid = ridgeFunction(rand, horizonY + 38, 30, 5);
  const near = ridgeFunction(rand, horizonY + 92, 34, 6);

  // Mist between the layers.
  const mist = ctx.createLinearGradient(0, horizonY - 60, 0, horizonY + 80);
  mist.addColorStop(0, 'rgba(255, 110, 210, 0)');
  mist.addColorStop(1, 'rgba(160, 70, 255, 0.22)');

  paintRidge(ctx, far, '#2a1262', 'rgba(255, 120, 220, 0.55)', 1);
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizonY - 60, VIEW_W, 140);
  paintRidge(ctx, mid, '#150a3c', 'rgba(150, 110, 255, 0.5)', 1);
  paintCrystals(ctx, rand, mid, Math.floor(crystals / 2));
  paintRidge(ctx, near, '#07031a', 'rgba(78, 243, 255, 0.75)', 1.5);
  paintCrystals(ctx, rand, near, crystals);
  return near;
}

// ---------------------------------------------------------------------------
// The astronaut, ARK-7. Feet at (x, y). Facing right, looking up at the sky.
// ---------------------------------------------------------------------------
function drawAstronaut(ctx, x, y, scale, time, armRaised = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const suit = '#0a0520';
  ctx.fillStyle = suit;
  ctx.strokeStyle = suit;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Rim light: a cyan glow on the silhouette's edge.
  ctx.shadowColor = 'rgba(78, 243, 255, 0.9)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 1.5;

  // Legs.
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-7, -46); ctx.lineTo(-10, -22); ctx.lineTo(-13, -2);
  ctx.moveTo(6, -46); ctx.lineTo(9, -24); ctx.lineTo(12, -2);
  ctx.stroke();
  // Boots.
  ctx.fillRect(-19, -6, 13, 6);
  ctx.fillRect(7, -6, 14, 6);

  // Backpack (behind the body, on the left since he faces right).
  ctx.beginPath();
  ctx.roundRect(-26, -86, 17, 38, 4);
  ctx.fill();

  // Torso.
  ctx.beginPath();
  ctx.roundRect(-15, -84, 29, 42, 9);
  ctx.fill();

  // Arms: one hanging, one raised slightly, pointing at the sky.
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-12, -76); ctx.lineTo(-16, -60); ctx.lineTo(-15, -46);
  if (armRaised) { ctx.moveTo(11, -76); ctx.lineTo(22, -84); ctx.lineTo(30, -100); }
  else { ctx.moveTo(11, -76); ctx.lineTo(15, -60); ctx.lineTo(14, -46); }
  ctx.stroke();

  // Antenna.
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-22, -86);
  ctx.lineTo(-25, -112);
  ctx.stroke();

  // Helmet, tilted up.
  ctx.beginPath();
  ctx.arc(1, -96, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Visor reflects the sky: cyan to pink.
  const visor = ctx.createLinearGradient(2, -106, 14, -88);
  visor.addColorStop(0, PALETTE.cyan);
  visor.addColorStop(1, PALETTE.pink);
  ctx.fillStyle = visor;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.ellipse(6, -99, 8, 6.5, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(9, -102, 2.2, 1.2, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Blinking lights: antenna tip and backpack status lamp.
  const blink = (Math.sin(time / 380) + 1) / 2;
  ctx.shadowBlur = 12;
  ctx.shadowColor = PALETTE.pink;
  ctx.fillStyle = `rgba(255, 79, 216, ${0.35 + 0.65 * blink})`;
  ctx.beginPath();
  ctx.arc(-25, -113, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255, 140, 230, ${0.6 + 0.4 * blink})`;
  ctx.fillRect(-23, -74, 6, 7);
  ctx.restore();
}

// Earth as seen from very far away: a pale blue dot.
function drawEarth(ctx, x, y, radius, time) {
  const pulse = 1 + 0.08 * Math.sin(time / 600);
  ctx.save();
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius * 6 * pulse);
  halo.addColorStop(0, 'rgba(140, 220, 255, 0.55)');
  halo.addColorStop(1, 'rgba(140, 220, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius * 6 * pulse, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
  body.addColorStop(0, '#e6fbff');
  body.addColorStop(0.5, '#5fc8ff');
  body.addColorStop(1, '#1f4fbf');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// A big, close-up Earth for the ending.
function drawBigEarth(ctx, x, y, radius, time) {
  ctx.save();
  const atmosphere = ctx.createRadialGradient(x, y, radius * 0.9, x, y, radius * 1.25);
  atmosphere.addColorStop(0, 'rgba(120, 220, 255, 0.6)');
  atmosphere.addColorStop(1, 'rgba(120, 220, 255, 0)');
  ctx.fillStyle = atmosphere;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  const ocean = ctx.createRadialGradient(x - radius * 0.4, y - radius * 0.4, radius * 0.1, x, y, radius);
  ocean.addColorStop(0, '#4fb7ff');
  ocean.addColorStop(0.7, '#1a4fb8');
  ocean.addColorStop(1, '#0a1850');
  ctx.fillStyle = ocean;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  // Continents: many small soft blobs in muted green and sand, blurred.
  const land = seededRandom(21);
  ctx.save();
  ctx.filter = 'blur(2px)';
  for (let c = 0; c < 5; c++) {
    let cx = x - radius * 0.7 + land() * radius * 1.3;
    let cy = y - radius * 0.6 + land() * radius * 1.2;
    for (let i = 0; i < 40; i++) {
      cx += (land() - 0.5) * radius * 0.12;   // wander, so coastlines look ragged
      cy += (land() - 0.45) * radius * 0.1;
      ctx.fillStyle = land() < 0.7 ? 'rgba(62, 128, 92, 0.75)' : 'rgba(168, 150, 104, 0.7)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 4 + land() * radius * 0.07, 3 + land() * radius * 0.05, land() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Drifting cloud bands.
  const rand = seededRandom(7);
  ctx.globalAlpha = 0.45;
  ctx.filter = 'blur(1.5px)';
  ctx.fillStyle = '#f2fbff';
  for (let i = 0; i < 26; i++) {
    const cy = y - radius + rand() * radius * 2;
    const cx = x - radius + ((rand() * radius * 2 + time / 60) % (radius * 2.4)) - radius * 0.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 30 + rand() * 80, 3 + rand() * 6, 0.15 + (rand() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.filter = 'none';

  // Night side.
  const shade = ctx.createLinearGradient(x - radius, y, x + radius, y);
  shade.addColorStop(0.45, 'rgba(4, 2, 20, 0)');
  shade.addColorStop(1, 'rgba(4, 2, 20, 0.92)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  // City lights on the night side.
  const lights = seededRandom(5);
  for (let i = 0; i < 90; i++) {
    const lx = x + radius * (0.35 + lights() * 0.6);
    const ly = y + (lights() - 0.5) * radius * 1.6;
    if (Math.hypot(lx - x, ly - y) > radius * 0.97) continue;
    ctx.fillStyle = lights() < 0.6 ? 'rgba(255, 214, 140, 0.8)' : 'rgba(255, 120, 220, 0.7)';
    ctx.fillRect(lx, ly, 1.6, 1.6);
  }
  ctx.restore();
}

// Open space for the ending: no ground, just sky.
function paintSpaceBackdrop() {
  const { layer, ctx } = makeLayer();
  const rand = seededRandom(777);
  ctx.fillStyle = '#04020f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  paintDustBand(ctx, rand, 1);
  paintStarField(ctx, rand, 600, 3);
  paintNebula(ctx, rand, { x: 260, y: 120, radius: 260, tilt: 0.35, strength: 0.5 });
  return { layer };
}

// ---------------------------------------------------------------------------
// Full backdrops
// ---------------------------------------------------------------------------
// The title screen: a huge galaxy over an alien ridge.
function paintIntroBackdrop() {
  const { layer, ctx } = makeLayer();
  const rand = seededRandom(4242);
  const horizonY = 560;
  paintSkyGradient(ctx, horizonY);
  paintDustBand(ctx, rand, 1.2);
  paintStarField(ctx, rand, 520);
  paintNebula(ctx, rand, { x: 930, y: 250, radius: 360, tilt: -0.42, strength: 1 });
  const ground = paintTerrain(ctx, rand, horizonY, 14);
  return { layer, ground };
}

// A sector backdrop: calmer, so the stars you play with stay readable.
function paintSectorBackdrop(seed, variant) {
  const { layer, ctx } = makeLayer();
  const rand = seededRandom(seed);
  const horizonY = 600;
  paintSkyGradient(ctx, horizonY);
  paintDustBand(ctx, rand, 0.8);
  paintStarField(ctx, rand, 380, 0);
  const spots = [
    { x: 1120, y: 140, tilt: -0.5 },
    { x: 160, y: 170, tilt: 0.45 },
    { x: 760, y: 120, tilt: -0.2 },
  ];
  const spot = spots[variant % spots.length];
  paintNebula(ctx, rand, { ...spot, radius: 240, strength: 0.55 });

  // Darken the play area a touch for contrast.
  const veil = ctx.createRadialGradient(560, 340, 100, 560, 340, 620);
  veil.addColorStop(0, 'rgba(4, 2, 14, 0.35)');
  veil.addColorStop(1, 'rgba(4, 2, 14, 0)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const ground = paintTerrain(ctx, rand, horizonY, 8);
  return { layer, ground };
}

// ---------------------------------------------------------------------------
// Living details, redrawn every frame
// ---------------------------------------------------------------------------
function createAmbient(seed) {
  const rand = seededRandom(seed);
  const motes = Array.from({ length: 60 }, () => ({
    x: rand() * VIEW_W,
    y: rand() * VIEW_H,
    speed: 4 + rand() * 12,
    drift: (rand() - 0.5) * 6,
    size: 0.6 + rand() * 1.8,
    hue: rand() < 0.5 ? '255, 120, 230' : '120, 240, 255',
  }));
  const twinklers = Array.from({ length: 22 }, () => ({
    x: rand() * VIEW_W,
    y: rand() * VIEW_H * 0.75,
    size: 1.2 + rand() * 2.2,
    phase: rand() * Math.PI * 2,
    color: rand() < 0.5 ? PALETTE.ice : PALETTE.rose,
  }));
  let meteor = null;

  return {
    draw(ctx, time, dt) {
      for (const t of twinklers) {
        const a = Math.max(0, Math.sin(time / 900 + t.phase));
        if (a > 0.05) drawSparkle(ctx, t.x, t.y, t.size, t.color, a * 0.8);
      }

      // Glowing spores rising from the ground.
      for (const m of motes) {
        m.y -= m.speed * dt;
        m.x += m.drift * dt;
        if (m.y < -10) { m.y = VIEW_H + 10; m.x = Math.random() * VIEW_W; }
        ctx.fillStyle = `rgba(${m.hue}, ${0.25 + 0.25 * Math.sin(time / 500 + m.x)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // An occasional shooting star.
      if (!meteor && Math.random() < dt * 0.08) {
        meteor = { x: 200 + Math.random() * 900, y: 30 + Math.random() * 160, life: 0 };
      }
      if (meteor) {
        meteor.life += dt;
        const p = meteor.life / 0.9;
        const hx = meteor.x + p * 260;
        const hy = meteor.y + p * 110;
        const tail = ctx.createLinearGradient(hx - 120, hy - 50, hx, hy);
        tail.addColorStop(0, 'rgba(255,255,255,0)');
        tail.addColorStop(1, `rgba(255,230,255,${1 - p})`);
        ctx.strokeStyle = tail;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hx - 120, hy - 50);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        if (p >= 1) meteor = null;
      }
    },
  };
}

// A small tile of random noise for the film-grain overlay (CSS background).
function makeGrainDataURL() {
  const size = 160;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 28;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}
