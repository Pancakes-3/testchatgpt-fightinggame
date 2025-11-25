const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------- Audio helpers ----------
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let musicGain = audioCtx.createGain();
let sfxGain = audioCtx.createGain();
musicGain.connect(audioCtx.destination);
sfxGain.connect(audioCtx.destination);

const sounds = {
  hit: () => playTone(200, 0.08, 0.6),
  jump: () => playTone(520, 0.1, 0.4),
  attack: () => playTone(360, 0.1, 0.6),
  special: () => playTone(180, 0.16, 0.8),
  ko: () => playTone(90, 0.4, 1),
};

function playTone(freq, duration, gain) {
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.frequency.value = freq;
  osc.type = 'square';
  g.gain.value = gain;
  osc.connect(g).connect(sfxGain);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

let musicNode;
function startMusic() {
  if (musicNode) return;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  g.gain.value = 0.2;
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(330, audioCtx.currentTime + 1.5);
  osc.frequency.exponentialRampToValueAtTime(220, audioCtx.currentTime + 3);
  osc.loop = true;
  osc.connect(g).connect(musicGain);
  osc.start();
  musicNode = osc;
}

function stopMusic() {
  if (musicNode) {
    musicNode.stop();
    musicNode = null;
  }
}

// ---------- Game data ----------
const gravity = 1500;
const floorY = 460;
const maxLives = 3;

const characters = [
  {
    id: 'pancake',
    name: 'Pancake',
    color: '#f2c078',
    accent: '#a66a2f',
    speed: 340,
    jump: 650,
    weight: 1,
    attackDamage: 8,
    special: 'Syrup Wave',
  },
  {
    id: 'waffle',
    name: 'Waffle',
    color: '#e3b04b',
    accent: '#8b5a2b',
    speed: 300,
    jump: 600,
    weight: 1.2,
    attackDamage: 10,
    special: 'Grid Slam',
  },
  {
    id: 'toast',
    name: 'French Toast',
    color: '#f6d198',
    accent: '#c77b30',
    speed: 360,
    jump: 700,
    weight: 0.95,
    attackDamage: 7,
    special: 'Cinnamon Spin',
  },
  {
    id: 'omelette',
    name: 'Omelette',
    color: '#f7e87c',
    accent: '#d1b74f',
    speed: 380,
    jump: 680,
    weight: 1,
    attackDamage: 9,
    special: 'Cheese Dash',
  },
];

const stages = [
  {
    id: 'kitchen',
    name: 'Sunny Kitchen',
    bg: ['#ffe9c4', '#ffd186'],
    platforms: [],
  },
  {
    id: 'diner',
    name: 'Midnight Diner',
    bg: ['#1d2a44', '#4a607d'],
    platforms: [],
  },
];

// ---------- State & UI ----------
const panels = document.querySelectorAll('.panel');
const rosterEl = document.getElementById('roster');
const stageListEl = document.getElementById('stage-list');
const p1ChoiceEl = document.getElementById('p1-choice');
const p2ChoiceEl = document.getElementById('p2-choice');
const winnerText = document.getElementById('winner-text');

let uiState = 'menu';
let cpuEnabled = true;
let playerSelections = [characters[0], characters[1]];
let stageSelection = stages[0];
let labelBar;

function showPanel(id) {
  panels.forEach((p) => p.classList.remove('active'));
  const panel = document.getElementById(id);
  if (panel) panel.classList.add('active');
  uiState = id;
}

// Populate roster
characters.forEach((ch) => {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<div class="portrait" style="height:80px;background:${ch.color};border:4px solid ${ch.accent};border-radius:10px;"></div>
  <h3>${ch.name}</h3><p>${ch.special}</p>`;
  card.onclick = () => selectCharacter(ch);
  rosterEl.appendChild(card);
});

stages.forEach((st) => {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<div class="stage-thumb" style="background:linear-gradient(135deg, ${st.bg[0]}, ${st.bg[1]});"></div><h3>${st.name}</h3>`;
  card.onclick = () => selectStage(st);
  stageListEl.appendChild(card);
});

function selectCharacter(ch) {
  const turn = selectionTurn % 2;
  playerSelections[turn] = ch;
  selectionTurn++;
  updateSelectionLabels();
  [...rosterEl.children].forEach((card, i) => {
    card.classList.toggle('selected', characters[i] === ch);
  });
}

function selectStage(st) {
  stageSelection = st;
  [...stageListEl.children].forEach((card, i) => card.classList.toggle('selected', stages[i] === st));
}

function updateSelectionLabels() {
  p1ChoiceEl.textContent = `P1: ${playerSelections[0].name}`;
  p2ChoiceEl.textContent = cpuEnabled ? `CPU: ${playerSelections[1].name}` : `P2: ${playerSelections[1].name}`;
}

let selectionTurn = 0;
updateSelectionLabels();

// ---------- Input handling ----------
class Input {
  constructor(map) {
    this.map = map;
    this.state = {};
    this.lastTap = { left: 0, right: 0 };
  }
  handleKey(key, down) {
    const action = this.map[key];
    if (!action) return;
    this.state[action] = down;
    if (down && (action === 'left' || action === 'right')) {
      const now = performance.now();
      const last = this.lastTap[action];
      if (now - last < 260) this.state['dash'] = action;
      this.lastTap[action] = now;
    }
  }
  consume(action) {
    const val = this.state[action];
    this.state[action] = false;
    return val;
  }
}

const input1 = new Input({
  a: 'left', d: 'right', w: 'jump', s: 'down', f: 'attack', g: 'special', h: 'block', p: 'pause',
});
const input2 = new Input({
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', ArrowDown: 'down', Numpad1: 'attack', ',': 'attack', Numpad2: 'special', '.': 'special', Numpad3: 'block', '/': 'block', Enter: 'pause',
});

window.addEventListener('keydown', (e) => {
  if (uiState !== 'fight' && uiState !== 'paused') return;
  if (e.repeat) return;
  input1.handleKey(e.key, true);
  input2.handleKey(e.key, true);
});
window.addEventListener('keyup', (e) => {
  input1.handleKey(e.key, false);
  input2.handleKey(e.key, false);
});

// ---------- Fighter & gameplay ----------
class Fighter {
  constructor(id, data, side) {
    this.id = id;
    this.data = data;
    this.side = side;
    this.reset();
  }
  reset() {
    this.pos = { x: this.side === 0 ? 280 : 680, y: floorY };
    this.vel = { x: 0, y: 0 };
    this.health = 100;
    this.lives = maxLives;
    this.facing = this.side === 0 ? 1 : -1;
    this.state = 'idle';
    this.hitTimer = 0;
    this.attackTimer = 0;
    this.specialTimer = 0;
    this.blocking = false;
    this.stun = 0;
  }
  logic(dt, input, enemy) {
    if (this.stun > 0) this.stun -= dt;
    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.specialTimer > 0) this.specialTimer -= dt;
    this.blocking = false;

    if (this.state === 'ko') return;

    // controls
    if (this.stun <= 0) {
      let move = 0;
      if (input.state.left) move -= 1;
      if (input.state.right) move += 1;
      if (input.state.dash === 'left') {
        this.vel.x = -this.data.speed * 1.4;
        input.state.dash = null;
      }
      if (input.state.dash === 'right') {
        this.vel.x = this.data.speed * 1.4;
        input.state.dash = null;
      }
      if (move !== 0) {
        this.vel.x = move * this.data.speed;
        this.facing = move;
        this.state = 'run';
      } else {
        this.vel.x *= 0.8;
        if (Math.abs(this.vel.x) < 10) this.vel.x = 0;
        if (this.onGround()) this.state = 'idle';
      }

      if (input.consume('jump') && this.onGround()) {
        this.vel.y = -this.data.jump;
        this.state = 'jump';
        sounds.jump();
      }

      if (input.consume('block') && this.onGround()) {
        this.blocking = true;
        this.state = 'block';
      }

      if (input.consume('attack') && this.attackTimer <= 0) {
        this.basicAttack();
      }

      if (input.consume('special') && this.specialTimer <= 0) {
        this.specialAttack(enemy);
      }
    }

    // physics
    this.vel.y += gravity * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;

    // edges
    const leftBound = 80;
    const rightBound = canvas.width - 80;
    if (this.pos.x < leftBound) this.pos.x = leftBound;
    if (this.pos.x > rightBound) this.pos.x = rightBound;

    if (this.pos.y >= floorY) {
      this.pos.y = floorY;
      this.vel.y = 0;
    }
  }

  onGround() {
    return this.pos.y >= floorY - 1;
  }

  hurt(dmg, kbX, kbY) {
    if (this.blocking) {
      dmg *= 0.35;
      kbX *= 0.2; kbY *= 0.2;
    }
    this.health -= dmg;
    this.vel.x += kbX;
    this.vel.y -= kbY;
    this.hitTimer = 0.2;
    this.stun = 0.3;
    sounds.hit();
    if (this.health <= 0) {
      this.lives -= 1;
      this.health = 100;
      this.pos = { x: this.side === 0 ? 240 : 720, y: floorY };
      this.vel = { x: 0, y: 0 };
      this.state = 'respawn';
      this.stun = 1.2;
      sounds.ko();
      if (this.lives <= 0) {
        this.state = 'ko';
      }
    }
  }

  basicAttack() {
    this.attackTimer = 0.5;
    activeHitboxes.push(new Hitbox(this, 0.15, 24, 18, 0, -12, this.data.attackDamage, 220));
    this.state = 'attack';
    sounds.attack();
  }

  specialAttack(enemy) {
    this.specialTimer = 3;
    switch (this.data.id) {
      case 'pancake':
        // syrup wave projectile
        projectiles.push(new Projectile(this, 160, 36, this.facing * 320, 0, 14, 140, '#d58c2c'));
        break;
      case 'waffle':
        activeHitboxes.push(new Hitbox(this, 0.4, 50, 26, 0, -26, 18, 260, '#cd8b23'));
        break;
      case 'toast':
        // spin multi-hit
        for (let i = 0; i < 3; i++) {
          setTimeout(() => activeHitboxes.push(new Hitbox(this, 0.18, 30, 30, 0, -10, 6, 200, '#e07b39')), i * 120);
        }
        break;
      case 'omelette':
        this.vel.x = this.facing * (this.data.speed * 2.2);
        activeHitboxes.push(new Hitbox(this, 0.25, 40, 22, 0, -6, 14, 220, '#f1e04f'));
        break;
    }
    this.state = 'special';
    sounds.special();
  }
}

class Hitbox {
  constructor(owner, duration, w, h, ox, oy, dmg, force, color) {
    this.owner = owner;
    this.duration = duration;
    this.w = w; this.h = h;
    this.ox = ox; this.oy = oy;
    this.dmg = dmg; this.force = force;
    this.color = color || '#ff5c5c';
    this.hit = new Set();
  }
  update(dt) {
    this.duration -= dt;
  }
  rect() {
    const x = this.owner.pos.x + this.owner.facing * (this.ox + this.w/2) - this.w/2;
    const y = this.owner.pos.y + this.oy - this.h;
    return { x, y, w: this.w, h: this.h };
  }
}

class Projectile {
  constructor(owner, w, h, vx, vy, dmg, force, color) {
    this.owner = owner;
    this.pos = { x: owner.pos.x, y: owner.pos.y - 20 };
    this.w = w; this.h = h;
    this.vx = vx; this.vy = vy;
    this.dmg = dmg; this.force = force;
    this.color = color;
    this.active = true;
  }
  update(dt) {
    this.pos.x += this.vx * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.x < -200 || this.pos.x > canvas.width + 200) this.active = false;
  }
  rect() {
    return { x: this.pos.x - this.w/2, y: this.pos.y - this.h/2, w: this.w, h: this.h };
  }
}

let fighters = [];
let activeHitboxes = [];
let projectiles = [];
let lastTime = 0;
let paused = false;
let winner = null;

function startMatch() {
  fighters = [new Fighter(0, playerSelections[0], 0), new Fighter(1, playerSelections[1], 1)];
  activeHitboxes = [];
  projectiles = [];
  paused = false;
  winner = null;
  document.getElementById('game').classList.remove('paused');
  hideHUD();
  showHUD();
  showPanel('');
  uiState = 'fight';
  startMusic();
}

function hideHUD() {
  if (labelBar) labelBar.remove();
}

function showHUD() {
  labelBar = document.createElement('div');
  labelBar.className = 'label-bar';
  fighters.forEach((f, i) => {
    const hud = document.createElement('div');
    hud.className = 'player-hud';
    hud.innerHTML = `<span>${i === 0 ? 'P1' : cpuEnabled ? 'CPU' : 'P2'}: ${f.data.name}</span>
    <div class="health-bar"><div class="health-fill" id="hp-${i}"></div></div>
    <div class="lives" id="lives-${i}">❤ ${f.lives}</div>`;
    labelBar.appendChild(hud);
  });
  document.body.appendChild(labelBar);
}

function updateHUD() {
  fighters.forEach((f, i) => {
    const hp = document.getElementById(`hp-${i}`);
    const lives = document.getElementById(`lives-${i}`);
    if (hp) hp.style.width = `${Math.max(f.health, 0)}%`;
    if (lives) lives.textContent = `❤ ${Math.max(f.lives, 0)}`;
  });
}

function togglePause() {
  paused = !paused;
  document.getElementById('pause-menu').classList.toggle('active', paused);
  document.getElementById('game').classList.toggle('paused', paused);
  if (paused) uiState = 'paused'; else uiState = 'fight';
}

// ---------- Collision helpers ----------
function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---------- CPU AI ----------
function cpuControl(self, enemy, input, dt) {
  input.state = {};
  const dist = enemy.pos.x - self.pos.x;
  if (Math.abs(dist) > 40) input.state[dist > 0 ? 'right' : 'left'] = true;
  if (self.onGround() && Math.random() < 0.004) input.state.jump = true;
  if (Math.abs(dist) < 120 && Math.random() < 0.02) input.state.attack = true;
  if (Math.abs(dist) < 200 && Math.random() < 0.012) input.state.special = true;
  if (Math.random() < 0.005) input.state.block = true;
}

// ---------- Main loop ----------
function loop(ts) {
  const dt = Math.min((ts - lastTime) / 1000, 0.033);
  lastTime = ts;
  if (!paused && uiState === 'fight') {
    update(dt);
    render();
  }
  requestAnimationFrame(loop);
}

function update(dt) {
  if (cpuEnabled) cpuControl(fighters[1], fighters[0], input2, dt);

  fighters.forEach((f, idx) => f.logic(dt, idx === 0 ? input1 : input2, fighters[idx === 0 ? 1 : 0]));

  activeHitboxes.forEach((hb) => hb.update(dt));
  activeHitboxes = activeHitboxes.filter((hb) => hb.duration > 0);

  projectiles.forEach((p) => p.update(dt));
  projectiles = projectiles.filter((p) => p.active);

  // hit detection
  activeHitboxes.forEach((hb) => {
    const rect = hb.rect();
    fighters.forEach((f) => {
      if (f === hb.owner || f.state === 'ko') return;
      if (hb.hit.has(f)) return;
      const hurtbox = { x: f.pos.x - 24, y: f.pos.y - 60, w: 48, h: 60 };
      if (overlaps(rect, hurtbox)) {
        hb.hit.add(f);
        const kbX = hb.force * hb.owner.facing / f.data.weight;
        const kbY = hb.force * 0.6 / f.data.weight;
        f.hurt(hb.dmg, kbX, kbY);
      }
    });
  });

  projectiles.forEach((p) => {
    const rect = p.rect();
    fighters.forEach((f) => {
      if (f === p.owner || f.state === 'ko') return;
      const hurtbox = { x: f.pos.x - 24, y: f.pos.y - 60, w: 48, h: 60 };
      if (overlaps(rect, hurtbox)) {
        const kbX = p.force * Math.sign(p.vx) / f.data.weight;
        const kbY = p.force * 0.4 / f.data.weight;
        f.hurt(p.dmg, kbX, kbY);
        p.active = false;
      }
    });
  });

  // check winner
  fighters.forEach((f, i) => {
    const opp = fighters[i === 0 ? 1 : 0];
    if (f.lives <= 0 && !winner) winner = opp;
  });
  if (winner) endMatch();

  updateHUD();
}

function endMatch() {
  paused = true;
  uiState = 'end-screen';
  document.getElementById('end-screen').classList.add('active');
  winnerText.textContent = `${winner.data.name} wins!`;
}

function render() {
  // background
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, stageSelection.bg[0]);
  grad.addColorStop(1, stageSelection.bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#362010';
  ctx.fillRect(0, floorY + 10, canvas.width, canvas.height - floorY - 10);
  ctx.fillStyle = '#eac99c';
  ctx.fillRect(0, floorY, canvas.width, 20);

  // fighters
  fighters.forEach((f) => {
    const wobble = Math.sin(performance.now() / 120) * 2;
    ctx.save();
    ctx.translate(f.pos.x, f.pos.y);
    ctx.scale(f.facing, 1);
    ctx.fillStyle = f.data.color;
    ctx.strokeStyle = f.data.accent;
    ctx.lineWidth = 4;
    const height = 64;
    ctx.beginPath();
    ctx.roundRect(-28, -height, 56, height, 12);
    ctx.fill();
    ctx.stroke();
    // eyes
    ctx.fillStyle = '#1b120c';
    ctx.beginPath();
    ctx.arc(-10, -height + 28 + wobble, 4, 0, Math.PI * 2);
    ctx.arc(10, -height + 28 - wobble, 4, 0, Math.PI * 2);
    ctx.fill();
    // special aura
    if (f.specialTimer > 2.2) {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -height/2, 38, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  });

  // hitboxes & projectiles
  activeHitboxes.forEach((hb) => {
    const r = hb.rect();
    ctx.fillStyle = hb.color + '55';
    ctx.fillRect(r.x, r.y, r.w, r.h);
  });

  projectiles.forEach((p) => {
    const r = p.rect();
    ctx.fillStyle = p.color;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  });
}

// ---------- UI wiring ----------
document.getElementById('main-menu').addEventListener('click', (e) => {
  const action = e.target.dataset.action;
  if (!action) return;
  if (action === 'play') {
    selectionTurn = 0;
    showPanel('character-select');
  }
  if (action === 'controls') showPanel('controls-panel');
  if (action === 'options') showPanel('options-panel');
  if (action === 'quit') window.location.reload();
});

['controls-panel', 'options-panel', 'character-select', 'stage-select'].forEach((id) => {
  const panel = document.getElementById(id);
  panel.addEventListener('click', (e) => {
    const action = e.target.dataset.action;
    if (action === 'back') showPanel('main-menu');
    if (action === 'stage') showPanel('stage-select');
    if (action === 'start-match') { startMatch(); }
  });
});

stageListEl.addEventListener('click', () => updateSelectionLabels());

['pause-menu', 'end-screen'].forEach((id) => {
  const panel = document.getElementById(id);
  panel.addEventListener('click', (e) => {
    const action = e.target.dataset.action;
    if (!action) return;
    if (action === 'resume') togglePause();
    if (action === 'restart') { startMatch(); panel.classList.remove('active'); }
    if (action === 'quit') { panel.classList.remove('active'); paused = true; uiState = 'menu'; showPanel('main-menu'); hideHUD(); stopMusic(); }
  });
});

// Options
const musicSlider = document.getElementById('music-volume');
musicSlider.addEventListener('input', (e) => musicGain.gain.value = Number(e.target.value));
const sfxSlider = document.getElementById('sfx-volume');
sfxSlider.addEventListener('input', (e) => sfxGain.gain.value = Number(e.target.value));
const cpuToggle = document.getElementById('cpu-toggle');
cpuToggle.addEventListener('change', (e) => { cpuEnabled = e.target.checked; updateSelectionLabels(); });

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (uiState === 'fight' || uiState === 'paused')) togglePause();
});

// Start loop
requestAnimationFrame(loop);
render();
