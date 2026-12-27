"use strict";
const canvas = document.querySelector("#game");
let ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);
const W = 960,
  H = 820,
  grid = { x: 294, y: 290, size: 124 };
let world = "forest",
  worlds = {},
  portalUnlocked = false,
  dragPoint = null;
let state,
  selected = -1,
  cursor = 4,
  keyboard = false,
  drag = -1,
  paused = false,
  last = 0,
  previousPad = [],
  stickTime = 0;
function reset() {
  state = {
    coins: 100,
    cost: 50,
    recruits: 0,
    units: Array(9).fill(null),
    zombies: [],
    arrows: [],
    effects: [],
    spawn: spawnInterval(0),
    kills: 0,
    progress: 0,
    waves: 0,
    difficulty: 0,
    bossActive: false,
    lives: 5,
    time: 0,
    nova: 0,
    rate: 1,
    boosts: { damage: 0, velocity: 0, fire: 0, health: 0 },
  };
  selected = -1;
  drag = -1;
  dragPoint = null;
  paused = false;
  spawnZombie();
  $("overlay").hidden = true;
  $("travel").hidden = true;
  $("pause").textContent = "Ⅱ";
  message("Recruit a slime to protect your castle.");
  sync();
}
function openPortal() {
  if (!state.lives) return;
  paused = true;
  drag = -1;
  dragPoint = null;
  $("overlay").hidden = false;
  $("overlay-title").textContent =
    world === "moon" ? "Return to the forest?" : "The Moon portal";
  $("overlay-text").textContent =
    world === "moon"
      ? "Your forest crew is waiting exactly where you left it. Your Moon progress will stay here."
      : portalUnlocked
      ? "Travel to a Moon castle with aliens and futuristic slimes. Your first visit starts with 100 coins and an empty grid. Your forest progress stays safe."
      : `Defeat ${100 - state.kills} more zombies to unlock the Moon (${
          state.kills
        }/100).`;
  $("travel").hidden = !portalUnlocked;
  $("travel").textContent =
    world === "moon" ? "Return to forest →" : "Travel to the Moon →";
  $("resume").textContent = "Keep playing";
  $("pause").textContent = "▶";
  sync();
}
function travel() {
  if (!portalUnlocked) return;
  worlds[world] = state;
  world = world === "forest" ? "moon" : "forest";
  if (worlds[world]) state = worlds[world];
  else reset();
  selected = -1;
  drag = -1;
  dragPoint = null;
  paused = false;
  $("overlay").hidden = true;
  $("travel").hidden = true;
  $("pause").textContent = "Ⅱ";
  document.body.classList.toggle("moon", world === "moon");
  message(
    world === "moon"
      ? "Moon castle · Merge space slimes to fight the aliens!"
      : "Welcome back! Your forest crew is just as you left it."
  );
  sync();
}
const upgrades = {
  damage: "Damage",
  velocity: "Arrow speed",
  fire: "Fire rate",
  health: "Slime HP",
};
const boost = key => 1 + state.boosts[key] * 0.25;
const maxHP = () => 100 * boost("health");
const price = key => 100 * (state.boosts[key] + 1);

const difficulties = ["Normal", "Medium", "Hard", "Brutal"];
const difficultyCost = () => (state.difficulty + 1) * 1000;

$("difficulty").onclick = () => {
  if (!$("shop").open || state.difficulty >= difficulties.length - 1 ||
      state.coins < difficultyCost()) return;
  state.coins -= difficultyCost();
  state.difficulty++;
  refreshShop();
  sync();
};

function refreshShop() {
  const tier = state.difficulty;
  const nextTier = difficulties[tier + 1];
  $("difficulty").disabled = !nextTier || state.coins < difficultyCost();
  $("difficulty").textContent = nextTier
    ? `Difficulty: ${difficulties[tier]} → ${nextTier} · ${difficultyCost().toLocaleString("en-US")} coins`
    : "Difficulty: Brutal · MAX";
  $("balance").textContent = state.recruits ? state.coins + " coins" : "Recruit your first slime to unlock upgrades";
  for (const [key, name] of Object.entries(upgrades)) {
    const level = state.boosts[key];
    const full = level >= 5;
    $(key).disabled = full || !state.recruits || state.coins < price(key);
    const next = full ? "MAX" : "→ +" + (level + 1) * 25 + "% · " + price(key) + " coins";
    $(key).textContent = name + "  +" + level * 25 + "% " + next;
  }
}
$("upgrades").onclick = () => {
  if (paused || !state.lives) return;
  paused = true;
  refreshShop();
  $("shop").showModal();
};
for (const key of Object.keys(upgrades)) {
  $(key).onclick = () => {
    if (!$("shop").open || $(key).disabled) return;
    state.coins -= price(key);
    if (key === "health") {
      for (const u of state.units) if (u) u.hp = (u.hp ?? maxHP()) + 25;
    }
    state.boosts[key]++;
    refreshShop();
    sync();
  };
}
$("done").onclick = () => $("shop").close();
$("shop").onclose = () => {
  paused = false;
  last = 0;
  sync();
  canvas.focus();
};

function stats(level) {
  return {
    damage: Math.round(25 * 2 ** (level - 1) * boost("damage")),
    interval: Math.max(0.22, 1.5 * 0.78 ** (level - 1)) / boost("fire"),
  };
}
function message(t) {
  $("message").textContent = t;
}
function nova() {
  if (paused || state.nova > 0 || !state.zombies.length) return;
  state.nova = 15;
  for (const z of [...state.zombies]) {
    z.hp = Math.max(0, z.hp - 75 - 35 * state.waves);
    z.frost = 2;
    if (!z.hp) defeat(z);
  }
  state.zombies = state.zombies.filter((z) => z.hp > 0);
  message("Frost burst! Enemies frozen for 2 seconds.");
  sync();
}
function speed() {
  if (!paused) {
    state.rate = 3 - state.rate;
    sync();
  }
}
function sync() {
  const flames = $("flames");
  if (flames.className !== "tier-" + state.difficulty) {
    flames.hidden = !state.difficulty;
    flames.className = "tier-" + state.difficulty;
    flames.title = difficulties[state.difficulty] + " difficulty";
    flames.setAttribute("aria-label", flames.title);
  }
  $("nova").disabled = paused || state.nova > 0 || !state.zombies.length;
  $("nova").textContent =
    state.nova > 0 ? "❄ " + Math.ceil(state.nova) + "s" : "❄ Frost";
  $("speed").textContent = state.rate + "×";
  $("foes").textContent = world === "moon" ? "ALIENS" : "ZOMBIES";
  $("outfit-label").textContent =
    world === "moon" ? "LEVEL 1 · SPACE CADET" : "LEVEL 1 · CAVEMAN";
  $("portal").textContent =
    world === "moon"
      ? "Portal ↩"
      : portalUnlocked
      ? "Portal ✦"
      : `Portal ${Math.min(state.kills, 100)}/100`;
  $("coins").textContent = state.coins;
  $("cost").textContent = state.cost;
  $("kills").textContent = state.kills;
  $("waves").textContent = state.waves;
  $("progress").textContent = `${state.progress}/20`;
  $("boss-fill").style.width = `${state.progress * 5}%`;
  $("boss-meter").setAttribute("aria-valuenow", state.progress);
  $("boss-label").textContent = state.bossActive
    ? "BOSS BATTLE"
    : "BOSS INCOMING";
  $("lives").textContent =
    "♥ ".repeat(state.lives) + "♡ ".repeat(5 - state.lives);
  $("buy").disabled =
    state.coins < state.cost || state.units.every(Boolean) || paused;
  $("wave").textContent = state.bossActive
    ? `${bossNames[state.waves % bossNames.length]} · BOSS`
    : `NEXT ${state.waves + 1} ${world === "moon" ? "ALIEN" : "ZOMBIE"}${
        state.waves ? "S" : ""
      } · ${Math.ceil(state.spawn)}s`;
}
function buy() {
  if (paused || state.lives === 0) return;
  if (state.units.every(Boolean)) {
    message("Castle is full! Merge matching slimes to make room.");
    return;
  }
  if (state.coins < state.cost) {
    message("Defeat zombies to earn 50 coins each.");
    return;
  }
  const i = state.units.indexOf(null);
  state.coins -= state.cost;
  state.recruits++;
  if (state.recruits > 1) state.cost += 50;
  state.units[i] = { level: 1, cooldown: 0, hp: maxHP() };
  burst(center(i).x, center(i).y - 44, "+ SLIME", "#deeba7");
  message(
    state.units.filter((u) => u?.level === 1).length > 1
      ? "Drag matching slimes together to merge."
      : "Your slime fires automatically. Recruit a partner to merge!"
  );
  sync();
}
function center(i) {
  return {
    x: grid.x + ((i % 3) + 0.5) * grid.size,
    y: grid.y + (Math.floor(i / 3) + 0.5) * grid.size,
  };
}
function select(i) {
  if (paused || i < 0) return;
  keyboard = true;
  cursor = i;
  if (selected === i) {
    selected = -1;
    return;
  }
  if (selected >= 0) {
    const a = state.units[selected],
      b = state.units[i];
    if (a && !b) {
      state.units[i] = a;
      state.units[selected] = null;
      selected = -1;
      message("Slime moved.");
    } else if (a && b && a.level === b.level) {
      b.level++;
      b.cooldown = 0;
      b.hp = maxHP();
      state.units[selected] = null;
      selected = -1;
      const s = stats(b.level);
      burst(center(i).x, center(i).y, "LEVEL UP!", "#e3ef9f");
      message(
        `Level ${b.level}: ${s.damage} damage · ${s.interval.toFixed(
          2
        )}s fire interval.`
      );
    } else {
      selected = state.units[i] ? i : -1;
      message("Match two slimes of the same level to merge.");
    }
  } else {
    selected = state.units[i] ? i : -1;
    if (selected >= 0) {
      const s = stats(state.units[i].level);
      message(
        `Level ${state.units[i].level} selected · ${s.damage} damage. Choose a matching slime.`
      );
    }
  }
  sync();
}
function spawnInterval(waves) {
  return Math.max(2.5, 5 - waves * 0.5);
}
function bossHealth() {
  return 350 + state.waves * 100;
}
function spawnZombie() {
  for (let i = 0; i <= state.waves; i++) {
    const angle = Math.random() * Math.PI * 2,
      hp = 100 + state.waves * 65;
    state.zombies.push({
      x: 480 + Math.cos(angle) * 288,
      y: 475 + Math.sin(angle) * 252,
      hp,
      maxHp: hp,
      attackCooldown: 0,
      wobble: Math.random() * 6,
    });
  }
}
const bossNames = [
  "Horned Ogre",
  "Bone King",
  "Violet Demon",
  "Stone Golem",
  "Forest Dragon",
];
function spawnBoss() {
  state.bossActive = true;
  const hp = bossHealth();
  state.zombies.push({
    x: 480,
    y: 115,
    hp,
    maxHp: hp,
    boss: true,
    kind: state.waves % 5,
    wobble: 0,
  });
  message(`${bossNames[state.waves % 5]} approaches! ${hp} health.`);
  burst(480, 220, "BOSS INCOMING", "#ffb09b");
}
function defeat(z) {
  if (z.boss) {
    state.waves++;
    state.progress = 0;
    state.bossActive = false;
    state.spawn = spawnInterval(state.waves);
    state.coins += 150;
    burst(z.x, z.y, "BOSS DEFEATED +150", "#ffe193");
    message(`Wave ${state.waves} complete! Next boss: ${bossHealth()} health.`);
  } else {
    state.kills++;
    if (world === "forest" && state.kills >= 100) portalUnlocked = true;
    state.coins += 50;
    burst(z.x, z.y, "+50 coins", "#efcf78");
    if (!state.bossActive) {
      state.progress++;
      if (state.progress === 20) spawnBoss();
    }
  }
  window.RunXR?.score(state.kills);
}
function burst(x, y, text, color) {
  state.effects.push({ x, y, text, color, life: 1.4 });
}
const ogreWindup = 2;
function damageSlime(tile, damage) {
  const u = state.units[tile];
  if (!u) return;
  const p = center(tile);
  u.hp = Math.max(0, (u.hp ?? maxHP()) - damage);
  burst(p.x, p.y - 40, `−${damage} HP`, "#ffb5a2");
  if (u.hp > 0) return;
  state.units[tile] = null;
  if (selected === tile) selected = -1;
  if (drag === tile) {
    drag = -1;
    dragPoint = null;
  }
  burst(p.x, p.y, "SLIME LOST", "#ffc6b0");
  message("A slime fell! Recruit or merge to defend your crew.");
}
function update(dt) {
  if (paused || !state.lives) return;
  state.nova = Math.max(0, state.nova - dt);
  state.time += dt;
  if (!state.bossActive) {
    state.spawn -= dt;
    if (state.spawn <= 0) {
      spawnZombie();
      state.spawn += spawnInterval(state.waves);
    }
  }
  for (const z of state.zombies) {
    if (z.hp <= 0) continue;
    if (z.frost > 0) {
      z.frost -= dt;
      continue;
    }
    let target = -1,
      nearest = Infinity;
    state.units.forEach((u, i) => {
      if (!u) return;
      const p = center(i),
        distance = Math.hypot(p.x - z.x, p.y - z.y);
      if (distance < nearest) {
        nearest = distance;
        target = i;
      }
    });
    const destination = target >= 0 ? center(target) : { x: 480, y: 476 };
    const dx = destination.x - z.x,
      dy = destination.y - z.y,
      d = Math.hypot(dx, dy);
    z.attackCooldown = Math.max(0, (z.attackCooldown || 0) - dt);
    if (z.boss && z.kind === 0) {
      if (z.slam) {
        z.slam.remaining -= dt;
        if (z.slam.remaining <= 0) {
          const p = center(z.slam.tile);
          burst(p.x, p.y, "SLAM!", "#ffb09b");
          damageSlime(z.slam.tile, 45);
          z.slam = null;
          z.attackCooldown = 3;
        }
        continue;
      }
      if (target >= 0 && z.attackCooldown === 0) {
        z.slam = { tile: target, remaining: ogreWindup };
        message("Ogre slam! Move your slime off the marked tile.");
        continue;
      }
      if (target >= 0 && d < 48) continue;
    }
    if (target >= 0 && d < 48) {
      if (z.attackCooldown === 0) {
        damageSlime(target, z.boss ? 30 : Math.min(25, 10 + state.waves * 3));
        z.attackCooldown = 1;
      }
    } else if (target < 0 && d < 130) {
      if (z.boss) {
        state.lives = 0;
        finish();
        break;
      }
      z.hp = 0;
      state.lives--;
      burst(z.x, z.y, "CAMP HIT", "#ffa08e");
      if (!state.lives) {
        finish();
        break;
      }
    } else if (d > 0) {
      const baseSpeed = z.boss ? 16 : Math.min(34, 22 + state.waves * 2);
      const speed = baseSpeed * (1 + state.difficulty * 0.2);
      z.x += (dx / d) * speed * dt;
      z.y += (dy / d) * speed * dt;
    }
  }
  state.zombies = state.zombies.filter((z) => z.hp > 0);
  state.units.forEach((u, i) => {
    if (!u) return;
    u.cooldown = Math.max(0, u.cooldown - dt);
    if (u.cooldown > 0 || !state.zombies.length) return;
    const p = center(i);
    const available = state.zombies.filter(
      (z) =>
        z.hp >
        state.arrows.reduce((n, a) => n + (a.target === z ? a.damage : 0), 0)
    );
    if (!available.length) return;
    const distance = (z) => Math.hypot(z.x - p.x, z.y - p.y);
    const target = available.reduce((a, b) =>
      distance(a) < distance(b) ? a : b
    );
    state.arrows.push({
      x: p.x,
      y: p.y - 15,
      target,
      damage: stats(u.level).damage,
    });
    u.cooldown = stats(u.level).interval;
  });
  for (const a of state.arrows) {
    if (a.target.hp <= 0) {
      a.dead = true;
      continue;
    }
    const dx = a.target.x - a.x,
      dy = a.target.y - a.y,
      d = Math.hypot(dx, dy);
    a.angle = Math.atan2(dy, dx);
    const flight = 550 * boost("velocity") * dt;
    if (d < flight + 12) {
      a.dead = true;
      a.target.hp = Math.max(0, a.target.hp - a.damage);
      burst(a.target.x, a.target.y - 30, `−${a.damage}`, "#fff2b6");
      if (!a.target.hp) {
        defeat(a.target);
      }
    } else {
      a.x += (dx / d) * flight;
      a.y += (dy / d) * flight;
    }
  }
  state.arrows = state.arrows.filter((a) => !a.dead);
  state.zombies = state.zombies.filter((z) => z.hp > 0);
  for (const e of state.effects) {
    e.life -= dt;
    e.y -= 22 * dt;
  }
  state.effects = state.effects.filter((e) => e.life > 0);
  sync();
}
function finish() {
  paused = true;
  $("travel").hidden = true;
  $("overlay-title").textContent = "A brave little stand.";
  $(
    "overlay-text"
  ).textContent = `Your crew defeated ${state.kills} zombies. Build a new castle and try again!`;
  $("resume").textContent = "Build a new castle →";
  $("overlay").hidden = false;
  window.RunXR?.score(state.kills);
}
function pause() {
  if (!state.lives) return;
  $("travel").hidden = true;
  paused = !paused;
  $("overlay").hidden = !paused;
  $("overlay-title").textContent = "Taking a breather.";
  $("overlay-text").textContent =
    "Your castle will be here when you’re ready.";
  $("resume").textContent = "Back to castle →";
  $("pause").textContent = paused ? "▶" : "Ⅱ";
  sync();
}
function ellipse(x, y, rx, ry, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
function line(x, y, xx, yy, c, width) {
  ctx.strokeStyle = c;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(xx, yy);
  ctx.stroke();
}
function rect(x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
function label(t, x, y, size, color) {
  ctx.font = `600 ${size}px "DM Sans",sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
}
let terrain;
function renderForest(view, w, h) {
  const key = [w, h, view.scale].join("/");
  if (terrain?.key !== key) {
    const layer = document.createElement("canvas");
    layer.width = w;
    layer.height = h;
    const screen = ctx;
    ctx = layer.getContext("2d");
    ctx.setTransform(screen.getTransform());
    const half = canvas.clientWidth / view.scale / 2,
      top = 425 - canvas.clientHeight / view.scale / 2;
    const light = ctx.createRadialGradient(465, 425, 130, 480, 476, 725);
    ["#b2ce64", "#78ab51", "#39795a", "#163f40"].forEach((c, i) =>
      light.addColorStop(i / 3, c)
    );
    ctx.fillStyle = light;
    ctx.fillRect(479 - half, top - 1, 2 * half + 2, 852 - 2 * top);
    let seed = 742;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1500; i++) {
      const x = 480 + (random() - 0.5) * 1550,
        y = random() * 1200 - 140;
      ellipse(
        x,
        y,
        4 + random() * 24,
        2 + random() * 8,
        i % 2 ? "#dfff7c12" : "#16493812"
      );
    }
    for (const [width, color] of [
      [104, "#45612e44"],
      [91, "#b29456"],
      [82, "#d5b56a"],
    ]) {
      ctx.beginPath();
      ctx.moveTo(395, -300);
      ctx.bezierCurveTo(220, 120, 600, 70, 480, 405);
      ctx.bezierCurveTo(365, 800, 720, 710, 510, 1220);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    for (let i = 0; i < 1000; i++) {
      const x = random() * 1400 - 220,
        y = random() * 1100 - 100;
      ellipse(x, y, random() * 5 + 1, 2, "#31452130");
      if (i % 3) continue;
      line(x, y, x - 4, y - 5, "#37673980", 2);
      line(x, y, x + 3, y - 8, "#bfe86eaa", 3);
      if (i % 9 === 0)
        ellipse(x + 3, y - 8, 3, 3, i % 2 ? "#fff5c2" : "#ffc652");
    }
    // Staggered canopy rows leave a clearing around the castle.
    for (let y = top - 60; y < 950 - top; y += 70)
      for (let x = 420 - half; x < half + 570; x += 78) {
        const a = x + random() * 57,
          b = y + random() * 36,
          s = 42 + random() * 35;
        const distance = Math.hypot((a - 480) / 445, (b - 450) / 410);
        if (
          distance < 1 + random() * 0.14 ||
          Math.abs(a - (b < 450 ? 440 : 544)) < 78
        )
          continue;
        ctx.save();
        ctx.translate(a, b);
        ctx.scale(s / 60, s / 60);
        ellipse(9, 28, 67, 33, "#102f3670");
        rect(-10, -12, 20, 51, 6, "#61432f");
        for (let j = 0; j < 3; j++) {
          const r = 61 - j * 12,
            t = 19 - j * 29;
          for (const [offset, c] of [
            [7, "#113e39"],
            [0, ["#19564a", "#237253", "#399056"][j]],
            [-7, ["#24694a", "#308453", "#61aa55"][j]],
          ]) {
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.moveTo(0, t - 80 + offset);
            ctx.quadraticCurveTo(r * 0.4, t - 24 + offset, r, t + offset);
            ctx.quadraticCurveTo(
              r * 0.52,
              t + 7 + offset,
              r * 0.38,
              t + 1 + offset
            );
            ctx.quadraticCurveTo(0, t + 27 + offset, -r * 0.48, t + 1 + offset);
            ctx.quadraticCurveTo(-r * 0.68, t + 6 + offset, -r, t + offset);
            ctx.closePath();
            ctx.fill();
          }
        }
        line(-13, -92, -24, -74, "#9edc7299", 5);
        ctx.restore();
      }
    const shade = ctx.createRadialGradient(480, 450, 310, 480, 450, 850);
    shade.addColorStop(0, "#062b3200");
    shade.addColorStop(1, "#061e34bb");
    ctx.fillStyle = shade;
    ctx.fillRect(479 - half, top - 1, 2 * half + 2, 852 - 2 * top);
    ctx = screen;
    terrain = { key, layer };
  }
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(terrain.layer, 0, 0);
  ctx.restore();
  for (let i = 0; i < 42; i++) {
    const t = state.time + i * 17,
      x = 480 + Math.sin(i * 74) * 640 + Math.cos(t * 0.6) * 14,
      y = 440 + Math.cos(i * 11) * 430 + Math.sin(t) * 9;
    ctx.globalAlpha = 0.5 + 0.48 * Math.sin(t * 1.6);
    ellipse(x, y, 7, 7, "#edff682b");
    ellipse(x, y, 2, 2, "#ffffad");
  }
  ctx.globalAlpha = 1;
}
function castle() {
  const moon = world === "moon";
  const ink = "#253042", stone = moon ? "#809ed0" : "#9998a1",
    light = moon ? "#c2ebff" : "#e5d9bd", shade = "#55586b",
    banner = moon ? "#41d8ff" : "#cf3949";
  rect(217, 230, 526, 520, 32, "#14232c66");
  rect(220, 216, 520, 514, 24, ink);
  rect(228, 224, 504, 496, 18, shade);
  rect(282, 278, 396, 396, 12, ink);
  // Staggered masonry and raised battlements around the courtyard.
  for (const y of [219, 672]) {
    for (let i = 0; i < 10; i++) {
      const x = 270 + i * 42;
      rect(x, y + 29, 40, 21, 3, stone);
      rect(x + 20, y + 7, 40, 20, 3, stone);
      rect(x, y, 42, 8, 2, light);
      rect(x, y - 14, 23, 23, 3, ink);
      rect(x + 2, y - 12, 19, 18, 2, stone);
      rect(x + 2, y - 12, 19, 5, 2, light);
    }
  }
  for (const x of [222, 681]) {
    for (let y = 260; y < 680; y += 35) {
      rect(x, y, 56, 32, 4, stone);
      rect(x + 4, y, 48, 6, 2, light);
      rect(x + 23, y + 12, 10, 19, 4, shade);
    }
    for (const y of [240, 688]) {
      const cx = x + 28;
      rect(cx - 46, y - 38, 92, 95, 14, ink);
      rect(cx - 40, y - 34, 80, 82, 10, stone);
      rect(cx + 22, y - 30, 18, 76, 6, shade);
      rect(cx - 47, y - 38, 94, 23, 5, light);
      for (const offset of [-35, 0, 35]) {
        rect(cx + offset - 13, y - 59, 26, 31, 4, ink);
        rect(cx + offset - 10, y - 56, 20, 28, 3, light);
      }
      rect(cx - 9, y, 18, 32, 9, ink);
      rect(cx - 4, y + 5, 8, 21, 4, "#ffcd68");
      if (y === 240) {
        line(cx, y - 59, cx, y - 117, ink, 6);
        rect(cx, y - 115, 49, 29, 3, banner);
        rect(cx + 7, y - 110, 6, 19, 2, "#ffd36c");
        ellipse(cx, y - 118, 6, 6, "#ffda76");
      }
    }
  }
  rect(429, 670, 102, 63, 18, light);
  rect(436, 675, 88, 59, 16, ink);
  for (let i = 0; i < 6; i++) rect(440 + 14 * i, 683, 12, 49, 5, "#a56138");
  for (const y of [696, 719]) rect(440, y, 82, 5, 2, ink);
  ellipse(480, 708, 6, 6, "#ffd36c");
}
function person(x, y, level, zombie = false, phase = 0) {
  if (!zombie) {
    slime(x, y, level);
    return;
  }
  if (world === "moon") {
    alien(x, y, phase);
    return;
  }
  const bob = zombie
    ? Math.sin(state.time * 5 + phase) * 2
    : Math.sin(state.time * 2 + x) * 1;
  ctx.save();
  ctx.translate(x, y + bob);
  ellipse(1, 24, 23, 10, "#10281d55");
  line(-9, 14, -10, 24, zombie ? "#3d4540" : "#514737", 9);
  line(9, 14, 11, 24, zombie ? "#3d4540" : "#514737", 9);
  rect(
    -17,
    -14,
    34,
    34,
    10,
    zombie
      ? "#776b65"
      : ["#9fae70", "#79aa99", "#9a90c3", "#ceae6a"][(level - 1) % 4]
  );
  line(-19, -6, -23, 8, zombie ? "#91ac77" : "#e4b68a", 8);
  line(19, -6, 24, zombie ? -16 : 6, zombie ? "#91ac77" : "#e4b68a", 8);
  ellipse(0, -24, 21, 22, zombie ? "#a1b885" : "#e9bc92");
  if (zombie) {
    rect(-17, -43, 24, 9, 4, "#536d4c");
    line(-11, -25, -4, -23, "#354434", 3);
    line(5, -23, 12, -25, "#354434", 3);
    line(-5, -12, 8, -12, "#536345", 3);
  } else {
    ctx.fillStyle = "#5a4030";
    ctx.beginPath();
    ctx.moveTo(-21, -22);
    ctx.bezierCurveTo(-28, -59, 28, -61, 21, -23);
    ctx.lineTo(11, -37);
    ctx.lineTo(-1, -31);
    ctx.lineTo(-10, -38);
    ctx.closePath();
    ctx.fill();
    ellipse(-7, -23, 2, 2.8, "#39362c");
    ellipse(8, -23, 2, 2.8, "#39362c");
    line(-2, -13, 4, -13, "#b37c57", 2);
    ctx.strokeStyle = "#caa36a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(22, 0, 25, -1.1, 1.1);
    ctx.stroke();
    line(33, -22, 33, 22, "#e3d9b5", 1);
    line(21, 1, 53, 1, "#e7d9b2", 2);
    line(48, -3, 53, 1, "#e7d9b2", 2);
    line(48, 5, 53, 1, "#e7d9b2", 2);
    rect(-18, 34, 36, 19, 6, level > 1 ? "#d2e899" : "#31462b");
    label(`L${level}`, 0, 48, 11, level > 1 ? "#2d4025" : "#dde8bb");
  }
  ctx.restore();
}
function slime(x, y, level) {
  if (world === "moon") {
    spaceSlime(x, y, level);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  const squash = Math.sin(state.time * 3 + x) * 0.035;
  ctx.scale(1 + squash, 1 - squash);
  ellipse(0, 25, 33, 12, "#18392366");
  const hue = [103, 167, 205, 272, 40, 339][(level - 1) % 6];
  const jelly = ctx.createRadialGradient(-10, -17, 3, 0, 0, 35);
  jelly.addColorStop(0, `hsl(${hue} 91% 80%)`);
  jelly.addColorStop(1, `hsl(${hue} 68% 44%)`);
  ellipse(0, 0, 36, 35, "#203932");
  ellipse(0, 0, 33, 32, jelly);
  ellipse(-19, -2, 5, 3, "#ff9a89");
  ellipse(19, -2, 5, 3, "#ff9a89");
  ellipse(-14, -16, 8, 5, "#d9ffbc77");
  const cloth = ["#a87643", "#876647", "#7e8fa0", "#6eacc0", "#dbc06c"][
    (level - 1) % 5
  ];
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(-29, 4);
  ctx.lineTo(27, 4);
  ctx.lineTo(30, 24);
  ctx.lineTo(15, 20);
  ctx.lineTo(5, 27);
  ctx.lineTo(-7, 21);
  ctx.lineTo(-25, 25);
  ctx.closePath();
  ctx.fill();
  if (level === 1) {
    for (const [a, b] of [
      [-18, 12],
      [3, 17],
      [17, 10],
    ])
      ellipse(a, b, 4, 3, "#593e2a");
    line(-17, -25, 20, 21, "#a87643", 8);
    line(-17, -26, -4, -29, "#f5e8c7", 4);
    ellipse(-19, -26, 3, 4, "#f5e8c7");
    ellipse(-2, -29, 3, 4, "#f5e8c7");
  } else if (level === 2) {
    ctx.fillStyle = "#795c38";
    ctx.beginPath();
    ctx.moveTo(-32, -15);
    ctx.lineTo(-8, -48);
    ctx.lineTo(28, -17);
    ctx.closePath();
    ctx.fill();
    line(7, -34, 23, -49, "#d6dc9a", 4);
  } else {
    rect(-28, -36, 56, 18, 8, cloth);
    line(0, -39, 0, -21, "#e7f2d1", 3);
    rect(-32, 2, 14, 16, 5, cloth);
    rect(19, 2, 14, 16, 5, cloth);
    line(-21, 10, 20, 10, "#d3ddc0", 2);
    if (level >= 4) {
      line(0, -38, 0, -53, level % 2 ? "#efcc73" : "#d67573", 8);
    }
    if (level >= 5) {
      ctx.fillStyle = `hsl(${(level * 35) % 360} 70% 65%)`;
      ctx.beginPath();
      ctx.moveTo(-23, -34);
      ctx.lineTo(-26, -51);
      ctx.lineTo(-12, -44);
      ctx.lineTo(0, -58);
      ctx.lineTo(12, -44);
      ctx.lineTo(26, -51);
      ctx.lineTo(23, -34);
      ctx.closePath();
      ctx.fill();
    }
  }
  ellipse(-10, -9, 4, 6, "#203e2b");
  ellipse(10, -9, 4, 6, "#203e2b");
  ellipse(-11, -11, 1.4, 2, "#fff");
  ellipse(9, -11, 1.4, 2, "#fff");
  line(-3, 1, 3, 1, "#315836", 2);
  ctx.strokeStyle = "#d7b275";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(22, 0, 25, -1.1, 1.1);
  ctx.stroke();
  line(33, -22, 33, 22, "#f2e3b9", 1);
  line(22, 0, 52, 0, "#f7e9b7", 2);
  line(47, -4, 52, 0, "#f7e9b7", 2);
  rect(-21, 35, 42, 20, 7, "#233f29");
  label(`L${level}`, 0, 50, 13, "#e9f7bf");
  ctx.restore();
}
function monster(z) {
  ctx.save();
  ctx.translate(z.x, z.y);
  const colors = ["#9da45c", "#d9d2b3", "#a67bbb", "#879794", "#689964"];
  ellipse(0, 35, 43, 14, "#1a2b2477");
  const c = colors[z.kind];
  if (z.kind === 4) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#477348";
      ctx.beginPath();
      ctx.moveTo(side * 20, 0);
      ctx.lineTo(side * 70, -40);
      ctx.lineTo(side * 62, 23);
      ctx.closePath();
      ctx.fill();
    }
  }
  rect(-32, -30, 64, 68, z.kind === 3 ? 8 : 25, c);
  ellipse(0, -30, 30, 27, c);
  if (z.kind === 0 || z.kind === 2) {
    line(-23, -44, -37, -64, "#ebd6ac", 9);
    line(23, -44, 37, -64, "#ebd6ac", 9);
  }
  if (z.kind === 1) {
    rect(-21, -61, 42, 15, 2, "#e3bd5d");
    for (const x of [-18, 0, 18]) line(x, -60, x, -71, "#e3bd5d", 5);
    ellipse(-12, -31, 9, 10, "#3d4139");
    ellipse(12, -31, 9, 10, "#3d4139");
    for (const x of [-10, 0, 10]) line(x, -9, x, 0, "#555c4b", 3);
  } else {
    line(-20, -33, -6, -29, "#472d35", 5);
    line(6, -29, 20, -33, "#472d35", 5);
    line(-9, -13, 9, -13, "#f6dfae", 4);
  }
  if (z.kind === 3) {
    line(-17, 5, 10, 22, "#4f6660", 4);
    rect(-46, -10, 18, 43, 4, c);
    rect(28, -10, 18, 43, 4, c);
  }
  ctx.restore();
}
function slimeHealth(x, y, u) {
  const hp = u.hp ?? maxHP();
  if (hp === maxHP()) return;
  y += 15;
  rect(x - 28, y - 70, 56, 7, 3, "#25302d");
  rect(x - 27, y - 69, (54 * hp) / maxHP(), 5, 2, hp > 30 ? "#98f0a6" : "#ff8c80");
}
function alien(x, y, phase) {
  ctx.save();
  ctx.translate(x, y + Math.sin(state.time * 4 + phase) * 3);
  ellipse(0, 25, 24, 9, "#10142666");
  rect(-15, -4, 30, 30, 10, "#626087");
  ellipse(0, -24, 24, 29, "#93d8bc");
  ellipse(-10, -24, 7, 11, "#21263f");
  ellipse(10, -24, 7, 11, "#21263f");
  line(-19, 0, -30, 12, "#93d8bc", 7);
  line(19, 0, 30, 12, "#93d8bc", 7);
  line(-8, 22, -12, 31, "#767293", 7);
  line(8, 22, 12, 31, "#767293", 7);
  line(-9, -46, -16, -57, "#93d8bc", 3);
  line(9, -46, 16, -57, "#93d8bc", 3);
  ellipse(-16, -57, 4, 4, "#e7b7ff");
  ellipse(16, -57, 4, 4, "#e7b7ff");
  ctx.restore();
}
function spaceSlime(x, y, level) {
  ctx.save();
  ctx.translate(x, y + Math.sin(state.time * 3 + x) * 2);
  const color = `hsl(${185 + ((level * 31) % 170)} 75% 72%)`;
  ellipse(0, 25, 34, 10, "#10142566");
  ellipse(0, -5, 31, 34, "#9ce3cd");
  rect(-28, 0, 56, 26, 10, level === 1 ? "#e0e6ef" : color);
  ellipse(0, -17, 34, 30, "#b7e6fa66");
  ctx.strokeStyle = level === 1 ? "#e0e6ef" : color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, -17, 34, 30, 0, 0, Math.PI * 2);
  ctx.stroke();
  rect(-22, -23, 44, 17, 7, "#263953");
  ellipse(-9, -15, 3, 4, "#9affef");
  ellipse(9, -15, 3, 4, "#9affef");
  rect(-11, 7, 22, 10, 3, "#34405a");
  for (let i = 0; i < Math.min(level, 5); i++)
    ellipse(-8 + i * 4, 12, 1.5, 2, "#a5ffff");
  if (level >= 2) {
    rect(-37, 0, 10, 21, 4, color);
    rect(27, 0, 10, 21, 4, color);
  }
  if (level >= 3) {
    line(23, -37, 29, -53, color, 3);
    ellipse(29, -54, 4, 4, "#f5a8ff");
  }
  if (level >= 4) {
    line(-23, -37, -29, -53, color, 3);
    ellipse(-29, -54, 4, 4, "#a7ffff");
  }
  if (level >= 5) {
    rect(-15, -51, 30, 8, 4, color);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(25, 0, 25, -1.1, 1.1);
  ctx.stroke();
  line(36, -22, 36, 22, "#abffff", 2);
  line(23, 0, 56, 0, "#b4ffff", 3);
  rect(-21, 35, 42, 20, 7, "#29324d");
  label(`L${level}`, 0, 50, 13, "#e1f9ff");
  ctx.restore();
}
function moonGround() {
  ctx.fillStyle = "#10172c";
  ctx.fillRect(-3000, -3000, 6000, 6000);
  for (let i = 0; i < 180; i++)
    ellipse(
      ((i * 173.7) % 2400) - 700,
      ((i * 97.3) % 1700) - 400,
      i % 5 === 0 ? 2 : 1,
      1,
      "#d6e4fa"
    );
  ellipse(780, 60, 57, 57, "#497ca4");
  ellipse(767, 45, 24, 37, "#81b8b6");
  ellipse(480, 483, 405, 340, "#727e96");
  ellipse(470, 465, 395, 326, "#b0b7c4");
  for (let i = 0; i < 28; i++) {
    const x = 130 + ((i * 137) % 700),
      y = 210 + ((i * 173) % 520);
    if (Math.hypot((x - 480) / 390, (y - 465) / 320) < 0.9) {
      ellipse(x, y, 12 + (i % 4) * 7, 8 + (i % 4) * 5, "#7d899e");
      ellipse(x + 3, y + 3, 9 + (i % 4) * 6, 6 + (i % 4) * 4, "#949fb0");
    }
  }
}
function camera(width, height) {
  const scale = Math.min(width / 620, height / 1020);
  return { scale, x: width / 2 - 480 * scale, y: height / 2 - 425 * scale };
}
function draw() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2),
    cw = Math.round(canvas.clientWidth * dpr),
    ch = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#304b32";
  ctx.fillRect(0, 0, cw, ch);
  const view = camera(canvas.clientWidth, canvas.clientHeight);
  ctx.setTransform(
    view.scale * dpr,
    0,
    0,
    view.scale * dpr,
    view.x * dpr,
    view.y * dpr
  );
  if (world === "moon") moonGround();
  else renderForest(view, cw, ch);
  castle();
  const openingPair =
    state.recruits === 2 &&
    state.units.filter((u) => u?.level === 1).length === 2;
  const slam = state.zombies.find((z) => z.slam)?.slam;
  for (let i = 0; i < 9; i++) {
    const p = center(i),
      x = p.x - 58,
      y = p.y - 58;
    const moon = world === "moon";
    const face = ctx.createLinearGradient(x, y, x, y + 112);
    face.addColorStop(0, moon ? "#ccd9f8" : "#bade77");
    face.addColorStop(1, moon ? "#91aace" : "#83b551");
    rect(x, y + 5, 116, 112, 14, moon ? "#586d9a" : "#4a793a");
    rect(x, y, 116, 112, 14, moon ? "#f1f7ff" : "#dff49a");
    rect(x, y + 4, 116, 108, 14, face);
    for (let j = 0; j < 4; j++)
      ellipse(x + 14 + j * 6, y + 96 - (j % 2) * 4, 2, 2, "#42623136");
    if (slam?.tile === i) {
      rect(
        x,
        y,
        116,
        112,
        10,
        Math.sin(state.time * 20) > 0 ? "#da554bba" : "#dc69488c"
      );
      rect(x + 8, y + 94, 100, 9, 4, "#672e2d");
      rect(x + 8, y + 94, (100 * slam.remaining) / ogreWindup, 9, 4, "#ffe0b5");
    } else if (
      (openingPair && state.units[i]?.level === 1) ||
      ((dragPoint ? drag : selected) !== i &&
        state.units[i] &&
        state.units[i].level ===
          state.units[dragPoint ? drag : selected]?.level)
    ) {
      ctx.strokeStyle = "#fff0a3";
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 8, y + 8, 100, 96);
    }
    if (i === selected || (keyboard && cursor === i)) {
      ctx.strokeStyle = i === selected ? "#f2de91" : "#dfedb1";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, 116, 112, 10);
      ctx.stroke();
    }
    if (!state.units[i]) {
      line(p.x - 6, p.y, p.x + 6, p.y, "#becb924a", 2);
      line(p.x, p.y - 6, p.x, p.y + 6, "#becb924a", 2);
    }
  }
  state.units.forEach((u, i) => {
    if (u && !(dragPoint && drag === i)) {
      const p = center(i);
      person(p.x, p.y - 4, u.level);
      slimeHealth(p.x, p.y, u);
    }
  });
  for (const z of state.zombies) {
    if (z.frost > 0) {
      ellipse(z.x, z.y - 12, 49, 57, "#85faff99");
      label("❄", z.x + 32, z.y - 38, 28, "white");
    }
    if (z.boss) monster(z);
    else person(z.x, z.y, 1, true, z.wobble);
    const bar = z.boss ? 100 : 62;
    rect(z.x - bar / 2, z.y - 82, bar, 10, 5, "#27372b");
    rect(
      z.x - bar / 2 + 1,
      z.y - 81,
      ((bar - 2) * z.hp) / z.maxHp,
      8,
      4,
      "#e85b62"
    );
    label(`${z.hp} / ${z.maxHp}`, z.x, z.y - 90, 14, "#fff0d7");
  }
  for (const a of state.arrows) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.angle || 0);
    line(-42, 0, 5, 0, "#ffde6277", 8);
    line(-23, 0, 9, 0, "#fff9af", 4);
    line(4, -4, 10, 0, "#f6e4ad", 2);
    line(4, 4, 10, 0, "#f6e4ad", 2);
    ctx.restore();
  }
  if (dragPoint && drag >= 0 && state.units[drag]) {
    slime(dragPoint.x, dragPoint.y - 4, state.units[drag].level);
    slimeHealth(dragPoint.x, dragPoint.y, state.units[drag]);
  }
  if (state.nova > 14.3) {
    const t = (15 - state.nova) / 0.7;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = "#b9ffff";
    ctx.lineWidth = 15;
    ellipse(480, 476, 520 * t, 520 * t, "#6edfff66");
    ctx.stroke();
  }
  for (const e of state.effects) {
    const age = 1.4 - e.life;
    ctx.globalAlpha = Math.min(1, e.life * 2);
    for (let j = 0; j < 8 && age < 0.45; j++) {
      const r = age * 115;
      ellipse(
        e.x + Math.cos(j * 0.785) * r,
        e.y + Math.sin(j * 0.785) * r,
        4 - age * 8,
        4 - age * 8,
        e.color
      );
    }
    ctx.shadowColor = "#10272e";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    label(e.text, e.x, e.y, 21, e.color);
    ctx.shadowBlur = ctx.shadowOffsetY = 0;
  }
  ctx.globalAlpha = 1;
}
function tile(e) {
  const r = canvas.getBoundingClientRect(),
    view = camera(r.width, r.height),
    x = (e.clientX - r.left - view.x) / view.scale,
    y = (e.clientY - r.top - view.y) / view.scale;
  const col = Math.floor((x - grid.x) / grid.size),
    row = Math.floor((y - grid.y) / grid.size);
  return col >= 0 && col < 3 && row >= 0 && row < 3 ? row * 3 + col : -1;
}
function pointerPosition(e) {
  const r = canvas.getBoundingClientRect(),
    v = camera(r.width, r.height);
  return {
    x: (e.clientX - r.left - v.x) / v.scale,
    y: (e.clientY - r.top - v.y) / v.scale,
  };
}
canvas.addEventListener("pointerdown", (e) => {
  if (paused || e.isPrimary === false) return;
  drag = tile(e);
  dragPoint = drag >= 0 && state.units[drag] ? pointerPosition(e) : null;
  canvas.setPointerCapture(e.pointerId);
  canvas.focus();
});
canvas.addEventListener("pointermove", (e) => {
  if (dragPoint && e.isPrimary !== false) dragPoint = pointerPosition(e);
});
canvas.addEventListener("pointerup", (e) => {
  if (e.isPrimary === false) return;
  const end = tile(e);
  if (drag >= 0 && end >= 0) {
    if (drag !== end && state.units[drag]) {
      selected = drag;
      select(end);
    } else select(end);
  }
  drag = -1;
  dragPoint = null;
});
canvas.addEventListener("pointercancel", () => {
  drag = -1;
  dragPoint = null;
});
canvas.addEventListener("lostpointercapture", () => {
  drag = -1;
  dragPoint = null;
});
$("nova").onclick = nova;
$("speed").onclick = speed;
$("portal").onclick = openPortal;
$("travel").onclick = travel;
$("help").onclick = () => {
  if (!state.lives) return;
  if (!paused) pause();
  $("overlay-title").textContent = "Slime survival guide";
  $("overlay-text").textContent =
    "Frost (F / LB) damages and freezes all foes for 2 seconds. Toggle speed with T / RB. Drag matching levels together to unlock medieval outfits, double damage, and faster arrows. Every 20 zombie kills brings a monster boss. After each boss, enemies spawn faster and hit harder. When the Ogre marks a tile, move the slime before the slam. Touch: tap or drag. Keyboard: arrows, Enter, B. Gamepad: D-pad, A, X.";
};
$("buy").onclick = buy;
$("pause").onclick = pause;
$("resume").onclick = () => (state.lives ? pause() : reset());
$("exit").onclick = () => {
  if (window.RunXR) window.RunXR.exit();
  else message("You are playing standalone. Close this tab to exit.");
};
function move(dx, dy) {
  keyboard = true;
  cursor =
    ((Math.floor(cursor / 3) + dy + 3) % 3) * 3 + (((cursor % 3) + dx + 3) % 3);
}
window.addEventListener("keydown", (e) => {
  if ($("shop").open) return;
  if (e.key.toLowerCase() === "u") return $("upgrades").onclick();
  if (e.target.tagName === "BUTTON" && (e.key === "Enter" || e.key === " "))
    return;
  const k = e.key.toLowerCase();
  if (
    [
      "arrowup",
      "arrowdown",
      "arrowleft",
      "arrowright",
      " ",
      "enter",
      "w",
      "a",
      "s",
      "d",
      "b",
      "p",
      "escape",
    ].includes(k)
  )
    e.preventDefault();
  if (e.repeat) return;
  if (k === "f") nova();
  else if (k === "t") speed();
  else if (k === "o") openPortal();
  else if (k === "p") pause();
  else if (k === "escape") {
    selected = -1;
    if (window.RunXR) window.RunXR.exit();
    else if (!paused) pause();
  } else if (paused) {
    if (k === "enter" || k === " ") {
      if (!$("travel").hidden) travel();
      else state.lives ? pause() : reset();
    }
  } else if (k === "b") buy();
  else if (k === "enter" || k === " ") select(cursor);
  else if (k === "arrowleft" || k === "a") move(-1, 0);
  else if (k === "arrowright" || k === "d") move(1, 0);
  else if (k === "arrowup" || k === "w") move(0, -1);
  else if (k === "arrowdown" || k === "s") move(0, 1);
});
function gamepad(t) {
  const pad = Array.from(navigator.getGamepads?.() || []).find(Boolean);
  if (!pad) {
    previousPad = [];
    return;
  }
  const b = pad.buttons.map((v) => v.pressed),
    pressed = (i) => b[i] && !previousPad[i];
  if ((b[8] && b[9]) || pressed(16)) {
    window.RunXR?.exit();
    previousPad = b;
    return;
  }
  if ($("shop").open) {
    if (pressed(1) || pressed(9)) $("shop").close();
    previousPad = b;
    return;
  }
  if (pressed(4)) nova();
  if (pressed(5)) speed();
  if (pressed(3)) openPortal();
  if (pressed(9)) pause();
  if (pressed(0)) {
    if (paused) {
      if (!$("travel").hidden) travel();
      else state.lives ? pause() : reset();
    } else select(cursor);
  }
  if (pressed(1)) selected = -1;
  if (pressed(2)) buy();
  if (!paused && t - stickTime > 180) {
    const dx =
        b[14] || pad.axes[0] < -0.5 ? -1 : b[15] || pad.axes[0] > 0.5 ? 1 : 0,
      dy =
        b[12] || pad.axes[1] < -0.5 ? -1 : b[13] || pad.axes[1] > 0.5 ? 1 : 0;
    if (dx || dy) {
      move(dx, dy);
      stickTime = t;
    }
  }
  previousPad = b;
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !paused && state.lives) pause();
  last = 0;
});
function frame(t) {
  const dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
  last = t;
  gamepad(t);
  update(dt * state.rate);
  draw();
  requestAnimationFrame(frame);
}
reset();
window.RunXR?.ready();
requestAnimationFrame(frame);
