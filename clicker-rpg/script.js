// Mini Clicker RPG - no dependencies, 640x480 viewport
// Game contract
// - Click enemy art or Attack button to deal damage
// - Earn gold and XP on kill, level up increases stats
// - Buy upgrades with gold; optional auto-clicker and regen
// - Save/Reset using localStorage

(function() {
  'use strict';

  // ---------- Utilities ----------
  const $ = sel => document.querySelector(sel);
  const on = (el, ev, fn) => el.addEventListener(ev, fn);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => Math.random() * (b - a) + a;
  const chance = p => Math.random() < p;

  function log(msg, cls) {
    const el = document.createElement('p');
    if (cls) el.className = cls;
    el.innerHTML = msg;
    $('#log').prepend(el);
    const logBox = $('#log');
    while (logBox.childElementCount > 200) logBox.lastChild.remove();
  }

  function fmt(n) {
    return Math.floor(n).toString();
  }

  function save(state) {
    localStorage.setItem('mini-clicker-rpg', JSON.stringify(state));
  }

  function load() {
    try {
      const s = localStorage.getItem('mini-clicker-rpg');
      return s ? JSON.parse(s) : null;
    } catch (e) {
      return null;
    }
  }

  // ---------- Game State ----------
  const state = {
    version: 1,
    level: 1,
    xp: 0,
    xpNext: 10,
    gold: 0,
    hp: 10,
    hpMax: 10,
    damage: 1,
    healPower: 2,
    regen: 0,
    critChance: 0.05,
    autoClicker: 0, // clicks/sec

  enemy: {},
  enemySprite: null,
  enemyHitFlash: 0,
  };

  const enemies = [
    { name: 'Slime', hp: 8, gold: [3, 6], xp: 5, atk: [1,2] },
    { name: 'Bat', hp: 12, gold: [4, 8], xp: 7, atk: [1,3] },
    { name: 'Goblin', hp: 18, gold: [6, 12], xp: 10, atk: [2,4] },
    { name: 'Wolf', hp: 26, gold: [8, 16], xp: 14, atk: [2,5] },
    { name: 'Orc', hp: 40, gold: [12, 24], xp: 20, atk: [3,6] },
  ];

  function scaleEnemy(base, lvl) {
    const mul = 1 + (lvl - 1) * 0.15;
    return {
      name: base.name,
      hp: Math.floor(base.hp * mul),
      hpMax: Math.floor(base.hp * mul),
      gold: [ Math.floor(base.gold[0] * mul), Math.floor(base.gold[1] * mul) ],
      xp: Math.floor(base.xp * mul),
      atk: [ Math.floor(base.atk[0] * mul), Math.floor(base.atk[1] * mul) ],
    };
  }

  function pickEnemy(lvl) {
    const idx = Math.min(enemies.length - 1, Math.floor((lvl-1)/2));
    return scaleEnemy(enemies[idx], lvl);
  }

  // ---------- DOM Elements ----------
  const dom = {
    level: $('#stat-level'), xp: $('#stat-xp'), xpNext: $('#stat-xpNext'),
    hp: $('#stat-hp'), hpMax: $('#stat-hpMax'), gold: $('#stat-gold'),
    enemyName: $('#enemy-name'), enemyHp: $('#enemy-hp'), enemyHpMax: $('#enemy-hpMax'),
    enemyArt: $('#enemy-art'),
    btnAttack: $('#btn-attack'), btnHeal: $('#btn-heal'), btnFlee: $('#btn-flee'),
    buyDmg: $('#buy-dmg'), buyHeal: $('#buy-heal'), buyHp: $('#buy-hp'), buyRegen: $('#buy-regen'),
    buyAuto: $('#buy-auto'), buyLuck: $('#buy-luck'),
    btnSave: $('#btn-save'), btnReset: $('#btn-reset'),
  };

  function updateStats() {
    dom.level.textContent = state.level;
    dom.xp.textContent = state.xp;
    dom.xpNext.textContent = state.xpNext;
    dom.hp.textContent = fmt(state.hp);
    dom.hpMax.textContent = fmt(state.hpMax);
    dom.gold.textContent = fmt(state.gold);
  }

  function updateEnemy() {
    dom.enemyName.textContent = state.enemy.name;
    dom.enemyHp.textContent = fmt(state.enemy.hp);
    dom.enemyHpMax.textContent = fmt(state.enemy.hpMax);
  }

  function gainGold(n) {
    state.gold += n;
    updateStats();
  }

  function gainXP(n) {
    state.xp += n;
    while (state.xp >= state.xpNext) {
      state.xp -= state.xpNext;
      state.level++;
      // on level up, increase stats slightly
      state.hpMax = Math.floor(state.hpMax * 1.15);
      state.damage = Math.floor(state.damage + 1);
      state.healPower = Math.floor(state.healPower + 1);
      state.hp = state.hpMax;
      state.xpNext = Math.floor(state.xpNext * 1.35 + 5);
      log(`Level up! You are now level <span class="me">${state.level}</span>.`, 'me');
    }
    updateStats();
  }

  function newEnemy() {
    state.enemy = pickEnemy(state.level);
    // create/assign a 16x16 sprite based on enemy name (if helper loaded)
    if (typeof window !== 'undefined' && typeof window.makeEnemySprite === 'function') {
      state.enemySprite = window.makeEnemySprite(state.enemy.name);
    }
    updateEnemy();
  }

  function playerAttack() {
    let dmg = state.damage;
    const isCrit = chance(state.critChance);
    if (isCrit) dmg = Math.floor(dmg * 2);
    state.enemy.hp = clamp(state.enemy.hp - dmg, 0, state.enemy.hpMax);
  state.enemyHitFlash = 0.15; // brief white flash
    updateEnemy();
    log(`You hit ${state.enemy.name} for <span class="dmg">${dmg}</span>${isCrit ? ' (crit!)' : ''}.`, 'me');
    if (state.enemy.hp <= 0) {
      const gold = Math.floor(rand(state.enemy.gold[0], state.enemy.gold[1]+1));
      const xp = state.enemy.xp;
      gainGold(gold);
      gainXP(xp);
      log(`${state.enemy.name} defeated! <span class="gold">+${gold}g</span>, +${xp} XP.`);
      newEnemy();
    } else {
      // enemy counter-attack
      const eDmg = Math.floor(rand(state.enemy.atk[0], state.enemy.atk[1]+1));
      state.hp = clamp(state.hp - eDmg, 0, state.hpMax);
      updateStats();
      log(`${state.enemy.name} hits you for ${eDmg}.`);
      if (state.hp <= 0) onDeath();
    }
  }

  function onDeath() {
    log(`You were defeated... Lost 25% gold.`, 'danger');
    state.gold = Math.floor(state.gold * 0.75);
    state.hp = Math.ceil(state.hpMax * 0.5);
    updateStats();
  }

  function heal() {
    const missing = state.hpMax - state.hp;
    if (missing <= 0) return log('HP is full.');
    state.hp = clamp(state.hp + state.healPower, 0, state.hpMax);
    updateStats();
    log(`You heal for ${state.healPower}.`, 'me');
  }

  function flee() {
    log(`You fled from ${state.enemy.name}.`);
    newEnemy();
  }

  function buy(cost, apply) {
    if (state.gold < cost) {
      log(`Need <span class="gold">${cost}g</span>.`);
      return false;
    }
    state.gold -= cost;
    apply();
    updateStats();
    return true;
  }

  // ---------- Wiring ----------
  on(dom.enemyArt, 'click', playerAttack);
  on(dom.btnAttack, 'click', playerAttack);
  on(dom.btnHeal, 'click', heal);
  on(dom.btnFlee, 'click', flee);

  on(dom.buyDmg, 'click', () => {
    const cost = Number(dom.buyDmg.dataset.cost) || 10;
    if (buy(cost, () => state.damage++)) {
      dom.buyDmg.dataset.cost = Math.floor(cost * 1.5);
      dom.buyDmg.textContent = `+1 Damage (${dom.buyDmg.dataset.cost}g)`;
    }
  });

  on(dom.buyHeal, 'click', () => {
    const cost = Number(dom.buyHeal.dataset.cost) || 10;
    if (buy(cost, () => state.healPower++)) {
      dom.buyHeal.dataset.cost = Math.floor(cost * 1.5);
      dom.buyHeal.textContent = `+1 Heal (${dom.buyHeal.dataset.cost}g)`;
    }
  });

  on(dom.buyHp, 'click', () => {
    const cost = Number(dom.buyHp.dataset.cost) || 15;
    if (buy(cost, () => state.hpMax += 5)) {
      dom.buyHp.dataset.cost = Math.floor(cost * 1.6);
      dom.buyHp.textContent = `+5 Max HP (${dom.buyHp.dataset.cost}g)`;
      updateStats();
    }
  });

  on(dom.buyRegen, 'click', () => {
    const cost = Number(dom.buyRegen.dataset.cost) || 20;
    if (buy(cost, () => state.regen = +(state.regen + 0.1).toFixed(2))) {
      dom.buyRegen.dataset.cost = Math.floor(cost * 1.6);
      dom.buyRegen.textContent = `+0.1 HP/s Regen (${dom.buyRegen.dataset.cost}g)`;
    }
  });

  on(dom.buyAuto, 'click', () => {
    const cost = Number(dom.buyAuto.dataset.cost) || 25;
    if (buy(cost, () => state.autoClicker += 1)) {
      dom.buyAuto.dataset.cost = Math.floor(cost * 1.7);
      dom.buyAuto.textContent = `Auto-Clicker (${dom.buyAuto.dataset.cost}g)`;
    }
  });

  on(dom.buyLuck, 'click', () => {
    const cost = Number(dom.buyLuck.dataset.cost) || 30;
    if (buy(cost, () => state.critChance = Math.min(0.75, +(state.critChance + 0.05).toFixed(2)))) {
      dom.buyLuck.dataset.cost = Math.floor(cost * 1.7);
      dom.buyLuck.textContent = `+5% Crit Chance (${dom.buyLuck.dataset.cost}g)`;
    }
  });

  on(dom.btnSave, 'click', () => {
    save(state);
    log('Game saved.');
  });
  on(dom.btnReset, 'click', () => {
    localStorage.removeItem('mini-clicker-rpg');
    location.reload();
  });

  // ---------- Loop (regen, auto) ----------
  let last = performance.now();
  function loop(t) {
    const dt = Math.max(0, (t - last) / 1000);
    last = t;

    // regen
    if (state.regen > 0 && state.hp > 0) {
      state.hp = clamp(state.hp + state.regen * dt, 0, state.hpMax);
    }

    // auto clickers perform fractional clicks translated to attacks
    autoAcc += state.autoClicker * dt;
    while (autoAcc >= 1) {
      autoAcc -= 1;
      playerAttack();
    }

    // decay hit-flash over time
    if (state.enemyHitFlash > 0) {
      state.enemyHitFlash = Math.max(0, state.enemyHitFlash - dt);
    }

    // render enemy sprite each frame (if helper loaded)
    if (typeof window !== 'undefined' && typeof window.renderEnemySprite === 'function') {
      window.renderEnemySprite(dt);
    }

    updateStats();
    requestAnimationFrame(loop);
  }
  let autoAcc = 0;

  // ---------- Boot ----------
  function applyLoaded(s) {
    Object.assign(state, s);
    // sanitize
    state.level = Math.max(1, state.level|0);
    state.hpMax = Math.max(1, state.hpMax|0);
    state.hp = clamp(state.hp, 0, state.hpMax);
    state.damage = Math.max(1, state.damage|0);
    state.healPower = Math.max(1, state.healPower|0);
    state.xpNext = Math.max(5, state.xpNext|0);
  }

  const saved = load();
  if (saved) {
    applyLoaded(saved);
  }

  // Defer enemy creation to ensure sprite module below attaches first
  updateStats();
  requestAnimationFrame(() => {
    newEnemy();
    log('Welcome to Mini Clicker RPG.');
  });
  requestAnimationFrame(loop);

  // tiny bridge for sprite module to read-only peek at sprite-related state
  // defined inside the IIFE to safely reference `state`
  try {
    window.stateForSprite = {
      get enemySprite() { return state.enemySprite; },
      get enemyHitFlash() { return state.enemyHitFlash; }
    };
  } catch (e) {}
})();

// ---------- Sprite System (16x16 programmatic sprites) ----------
// Built using an offscreen 16x16 canvas, rendered into #enemy-canvas
(function(){
  const cvs = document.getElementById('enemy-canvas');
  if (!cvs) return; // in case canvas is missing
  const ctx = cvs.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function makeSlimeSprite() {
    const s = makeCanvas(16,16);
    const g = s.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#5af0a0';
    g.fillRect(2,6,12,8);
    g.fillRect(3,5,10,1);
    g.fillRect(4,4,8,1);
    g.fillRect(5,3,6,1);
    g.fillStyle = '#0b1a20';
    g.fillRect(6,8,1,2);
    g.fillRect(9,8,1,2);
    g.fillStyle = '#bffff0';
    g.fillRect(4,6,2,1);
    g.fillRect(5,5,1,1);
    return s;
  }

  function makeBatSprite() {
    const s = makeCanvas(16,16);
    const g = s.getContext('2d');
    g.fillStyle = '#444a7a';
    g.fillRect(6,6,4,4);
    g.fillRect(2,7,4,2);
    g.fillRect(10,7,4,2);
    g.fillStyle = '#e6e9ff';
    g.fillRect(7,7,1,1); g.fillRect(8,7,1,1);
    return s;
  }

  function makeGoblinSprite() {
    const s = makeCanvas(16,16);
    const g = s.getContext('2d');
    g.fillStyle = '#7acb4f'; g.fillRect(5,4,6,6);
    g.fillStyle = '#0b1a20'; g.fillRect(7,6,1,1); g.fillRect(9,6,1,1);
    g.fillStyle = '#7acb4f'; g.fillRect(4,5,1,1); g.fillRect(11,5,1,1);
    g.fillStyle = '#5a3a2a'; g.fillRect(7,10,2,4);
    return s;
  }

  function makeWolfSprite() {
    const s = makeCanvas(16,16);
    const g = s.getContext('2d');
    g.fillStyle = '#9aa3b1'; g.fillRect(5,6,6,5);
    g.fillStyle = '#0b1a20'; g.fillRect(7,8,1,1); g.fillRect(9,8,1,1);
    g.fillStyle = '#9aa3b1'; g.fillRect(4,5,2,2); g.fillRect(10,5,2,2);
    return s;
  }

  function makeOrcSprite() {
    const s = makeCanvas(16,16);
    const g = s.getContext('2d');
    g.fillStyle = '#5a9f3a'; g.fillRect(4,3,8,8);
    g.fillStyle = '#0b1a20'; g.fillRect(6,6,1,1); g.fillRect(9,6,1,1);
    g.fillStyle = '#cfc9a1'; g.fillRect(7,9,2,2);
    return s;
  }

  window.makeEnemySprite = function(name) {
    const nm = (name||'').toLowerCase();
    if (nm.includes('slime')) return makeSlimeSprite();
    if (nm.includes('bat')) return makeBatSprite();
    if (nm.includes('goblin')) return makeGoblinSprite();
    if (nm.includes('wolf')) return makeWolfSprite();
    if (nm.includes('orc')) return makeOrcSprite();
    return makeSlimeSprite();
  };

  window.renderEnemySprite = function(dt) {
    if (!ctx) return;
    ctx.clearRect(0,0,cvs.width,cvs.height);
    const s = window.stateForSprite && window.stateForSprite.enemySprite;
    const hit = (window.stateForSprite && window.stateForSprite.enemyHitFlash) || 0;
    if (!s) return;
    const t = performance.now()/1000;
    const bounce = Math.sin(t*3) * 2;
    const scale = 6; // 16 * 6 = 96px
    const w = s.width * scale;
    const h = s.height * scale;
    const x = Math.floor((cvs.width - w)/2);
    const y = Math.floor((cvs.height - h)/2 + bounce);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(s, x, y, w, h);
    if (hit > 0) {
      const alpha = Math.min(1, hit*2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  };
})();
