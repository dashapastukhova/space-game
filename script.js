// Orbit Cleanup — iteration 3: meteor hits, 3 lives, invulnerability frames, Game Over
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const scoreEl = $('score'), levelEl = $('level'), nextEl = $('next'), livesEl = $('lives'), hudEl = $('hud');
const overlay = $('overlay'), overlayTitle = $('overlayTitle'), overlayText = $('overlayText');
const startBtn = $('startBtn'), overlayReplayBtn = $('overlayReplayBtn');
const pauseBtn = $('pauseBtn'), replayBtn = $('replayBtn'), levelUpEl = $('levelUp');

let W, H;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ---- Input ----
const keys = {};
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
window.addEventListener('keydown', e => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyR' && state !== 'start') restart();
  if ((e.code === 'Enter' || e.code === 'Space') && (state === 'start' || state === 'over')) restart();
});
// Release keys when the tab loses focus so the drone doesn't keep drifting
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  if (state === 'playing') togglePause();
});
window.addEventListener('keyup', e => {
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
});

// ---- Starfield (3 parallax layers) ----
const stars = Array.from({ length: 160 }, () => ({
  x: Math.random(), y: Math.random(),
  layer: 1 + Math.floor(Math.random() * 3),
}));

// ---- Drone ----
const drone = { x: 120, y: 0, r: 16, speed: 320 };
drone.y = H / 2;

// ---- Objects (junk + meteors) ----
let objects = [];
let spawnTimer = 0;
let score = 0;

// ---- Game state & difficulty ----
// 'start' -> 'playing' <-> 'paused'; 'playing' -> 'over' when lives hit 0
let state = 'start';
let elapsed = 0;          // seconds of actual play (pauses don't count)
let level = 1;
const LEVEL_TIME = 30;    // difficulty step every 30 seconds
const MAX_LIVES = 3;
const INVULN_TIME = 1.5;  // seconds of invulnerability after a hit
let lives = MAX_LIVES;
let invuln = 0;
let particles = [];

// Each level: objects move ~18% faster, spawn ~15% more often, and more meteors appear.
function difficulty() {
  const n = level - 1;
  return {
    speedMul: 1 + 0.18 * n,
    spawnMul: Math.max(0.3, Math.pow(0.85, n)),
    meteorChance: Math.min(0.7, 0.4 + 0.05 * n),
  };
}

function restart() {
  objects = [];
  spawnTimer = 0;
  score = 0;
  elapsed = 0;
  level = 1;
  lives = MAX_LIVES;
  invuln = 0;
  particles = [];
  drone.x = 120; drone.y = H / 2;
  for (const k in keys) keys[k] = false;
  updateHud();
  state = 'playing';
  showOverlay(false);
  last = performance.now();
}

function togglePause() {
  if (state === 'playing') {
    state = 'paused';
    showOverlay(true, 'PAUSED', `Score ${score} · Level ${level}`, '▶ Resume');
  } else if (state === 'paused') {
    state = 'playing';
    showOverlay(false);
    last = performance.now();
  }
}

function showOverlay(visible, title, text, startLabel) {
  overlay.classList.toggle('hidden', !visible);
  pauseBtn.textContent = state === 'paused' ? '▶ Resume' : '❚❚ Pause';
  pauseBtn.disabled = state === 'start' || state === 'over';
  replayBtn.disabled = state === 'start';
  if (!visible) return;
  overlayTitle.textContent = title;
  overlayText.innerHTML = text;
  startBtn.hidden = !startLabel;
  if (startLabel) startBtn.textContent = startLabel;
  overlayReplayBtn.hidden = state === 'start';
}

function updateHud() {
  scoreEl.textContent = score;
  levelEl.textContent = level;
  nextEl.textContent = Math.ceil(LEVEL_TIME - (elapsed % LEVEL_TIME));
  livesEl.innerHTML = '♥'.repeat(lives) + `<span class="lost">${'♥'.repeat(MAX_LIVES - lives)}</span>`;
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 220;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.4, color });
  }
}

function hitDrone(meteor) {
  meteor.collected = true;          // meteor is destroyed on impact
  lives--;
  invuln = INVULN_TIME;
  burst(drone.x, drone.y, '#ff3b4e', 26);
  hudEl.classList.remove('hit'); void hudEl.offsetWidth; hudEl.classList.add('hit');
  if (lives <= 0) gameOver();
}

function gameOver() {
  state = 'over';
  for (const k in keys) keys[k] = false;
  updateHud();
  showOverlay(true, 'GAME OVER',
    `<span class="stats">Final score: ${score} &nbsp;·&nbsp; Level reached: ${level}</span><br>` +
    `Time survived: ${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`,
    null);
}

let levelUpTimeout;
function announceLevel() {
  levelUpEl.textContent = `LEVEL ${level}`;
  levelUpEl.classList.add('show');
  clearTimeout(levelUpTimeout);
  levelUpTimeout = setTimeout(() => levelUpEl.classList.remove('show'), 1500);
}

startBtn.addEventListener('click', () => (state === 'paused' ? togglePause() : restart()));
overlayReplayBtn.addEventListener('click', restart);
pauseBtn.addEventListener('click', togglePause);
replayBtn.addEventListener('click', restart);
// Keep keyboard focus off buttons so Space/Enter don't re-click them
for (const b of document.querySelectorAll('button')) b.addEventListener('mouseup', () => b.blur());

function spawn() {
  const d = difficulty();
  const isJunk = Math.random() >= d.meteorChance;
  const r = isJunk ? 10 + Math.random() * 6 : 14 + Math.random() * 14;
  objects.push({
    type: isJunk ? (Math.random() < 0.5 ? 'satellite' : 'bolt') : 'meteor',
    x: W + r,
    y: r + Math.random() * (H - 2 * r),
    r,
    vx: -(120 + Math.random() * 140) * d.speedMul,
    vy: (Math.random() - 0.5) * 40 * d.speedMul,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 3,
  });
}

// ---- Update ----
function update(dt) {
  // stars always drift, even on menus
  for (const s of stars) {
    s.x -= s.layer * 0.004 * dt * 10;
    if (s.x < 0) { s.x = 1; s.y = Math.random(); }
  }
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter(p => p.life > 0);
  if (state !== 'playing') return;

  elapsed += dt;
  invuln = Math.max(0, invuln - dt);
  const newLevel = 1 + Math.floor(elapsed / LEVEL_TIME);
  if (newLevel !== level) { level = newLevel; announceLevel(); }

  let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
  drone.x = Math.min(W - drone.r, Math.max(drone.r, drone.x + dx * drone.speed * dt));
  drone.y = Math.min(H - drone.r, Math.max(drone.r, drone.y + dy * drone.speed * dt));

  spawnTimer -= dt;
  if (spawnTimer <= 0) { spawn(); spawnTimer = (0.5 + Math.random() * 0.6) * difficulty().spawnMul; }

  for (const o of objects) {
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.rot += o.spin * dt;
    const dist = Math.hypot(o.x - drone.x, o.y - drone.y);
    if (o.type === 'meteor') {
      // slightly forgiving hitbox (80%) so grazes feel fair
      if (!invuln && state === 'playing' && dist < (o.r + drone.r) * 0.8) hitDrone(o);
    } else if (dist < o.r + drone.r) {
      o.collected = true;
      score += 10;
      burst(o.x, o.y, '#ff9f1c', 8);
    }
  }
  // Meteors pass through for now (collisions come in a later iteration)
  objects = objects.filter(o => !o.collected && o.x > -o.r * 2 && o.y > -o.r * 2 && o.y < H + o.r * 2);
  updateHud();
}

// ---- Draw ----
function glow(color, blur = 12) { ctx.shadowColor = color; ctx.shadowBlur = blur; }

function drawDrone() {
  if (state === 'over') return;
  // blink while invulnerable
  if (invuln > 0 && Math.floor(invuln * 12) % 2 === 0) return;
  ctx.save();
  ctx.translate(drone.x, drone.y);
  glow('#3ff3ff', 18);
  ctx.strokeStyle = '#3ff3ff';
  ctx.lineWidth = 3;
  // body
  ctx.beginPath();
  ctx.moveTo(drone.r, 0);
  ctx.lineTo(-drone.r * 0.7, -drone.r * 0.75);
  ctx.lineTo(-drone.r * 0.35, 0);
  ctx.lineTo(-drone.r * 0.7, drone.r * 0.75);
  ctx.closePath();
  ctx.stroke();
  // grabber arms
  ctx.beginPath();
  ctx.moveTo(drone.r * 0.2, -drone.r * 0.35); ctx.lineTo(drone.r * 1.1, -drone.r * 0.6);
  ctx.moveTo(drone.r * 0.2, drone.r * 0.35); ctx.lineTo(drone.r * 1.1, drone.r * 0.6);
  ctx.stroke();
  ctx.restore();
}

function drawObject(o) {
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.rot);
  ctx.lineWidth = 2.5;
  if (o.type === 'meteor') {
    glow('#ff3b4e');
    ctx.strokeStyle = '#ff3b4e';
    ctx.fillStyle = 'rgba(255,59,78,0.15)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = o.r * (0.75 + 0.25 * Math.sin(i * 2.3));
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (o.type === 'satellite') {
    glow('#ff9f1c');
    ctx.strokeStyle = '#ff9f1c';
    ctx.strokeRect(-o.r * 0.35, -o.r * 0.35, o.r * 0.7, o.r * 0.7);
    ctx.strokeRect(-o.r * 1.3, -o.r * 0.25, o.r * 0.8, o.r * 0.5);
    ctx.strokeRect(o.r * 0.5, -o.r * 0.25, o.r * 0.8, o.r * 0.5);
  } else {
    glow('#ff9f1c');
    ctx.strokeStyle = '#ff9f1c';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.lineTo(Math.cos(a) * o.r * 0.7, Math.sin(a) * o.r * 0.7);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, o.r * 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function draw() {
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#05060f';
  ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    ctx.fillStyle = `rgba(200,210,255,${0.25 * s.layer})`;
    ctx.fillRect(s.x * W, s.y * H, s.layer * 0.8, s.layer * 0.8);
  }
  for (const o of objects) drawObject(o);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    glow(p.color, 8);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  if (state !== 'start') drawDrone();
}

// ---- Loop ----
let last = performance.now();
function frame(now) {
  // rAF timestamps can be slightly older than a click that just reset `last`, so never let dt go negative
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
updateHud();
showOverlay(true, 'ORBIT CLEANUP', overlayText.innerHTML, '▶ Start');
requestAnimationFrame(frame);
