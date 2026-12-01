// The game's rules and state, with no drawing and no browser in it: a survivor on a
// side-view clearing, day and night, hunger and health, trees to chop, rocks to mine,
// berry bushes to pick, campfires to build, and wolves that come out after dark.
// step() advances one fixed step and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns.
import {
  BUSH, CAMPFIRE, DAY_SECONDS, DAYS_TO_WIN, FIELD, PLAYER, ROCK, SCORE, TREE,
  VITALS, WOLF,
} from './config.js';

export const KIND_TREE = 0;
export const KIND_ROCK = 1;
export const KIND_BUSH = 2;

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_GATHER = 4;
export const EVENT_EAT = 8;
export const EVENT_CRAFT = 16;
export const EVENT_WOLF_DOWN = 32;
export const EVENT_DAY = 64;
export const EVENT_WIN = 128;

/** 0 at dawn, 1 at noon, 0.5 at dusk, 0 at midnight. */
export function daylight(state) {
  return Math.max(0, Math.min(1, 0.5 + 0.5 * Math.cos(2 * Math.PI * (state.timeOfDay - 0.25))));
}

export function isNight(state) {
  return daylight(state) < 0.3;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const player = {
    x: 0, y: FIELD.groundY - PLAYER.height, vy: 0, onGround: true, facing: 1,
    health: VITALS.healthMax, hunger: VITALS.hungerMax, invulnerable: 0,
    swing: 0, swingX: 0, swingY: 0, walkPhase: 0,
  };
  const inv = { wood: 0, stone: 0, berries: 0 };
  const resources = [];
  const campfires = [];
  const wolves = [];
  for (let index = 0; index < 6; index += 1) {
    wolves.push({ active: false, x: 0, hp: WOLF.health, biteTimer: 0, walkPhase: 0 });
  }
  const state = {
    player, inv, resources, campfires, wolves,
    score: 0, day: 1, timeOfDay: 0.06, elapsed: 0,
    gathered: 0, wolvesDown: 0, firesBuilt: 0, won: false, over: false,
    wolfTimer: 8, message: '', messageTimer: 0,
  };

  function scatter(kind, count, minGap) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < 200) {
      guard += 1;
      const x = 90 + random() * (FIELD.width - 180);
      if (placed.some((other) => Math.abs(other - x) < minGap)) continue;
      placed.push(x);
    }
    for (const x of placed) {
      resources.push({
        kind, x, hitsLeft: kind === KIND_TREE ? TREE.hits : kind === KIND_ROCK ? ROCK.hits : BUSH.hits,
        regrow: 0, sway: random() * Math.PI * 2,
      });
    }
  }

  function reset() {
    player.x = (FIELD.width - PLAYER.width) / 2;
    player.y = FIELD.groundY - PLAYER.height;
    player.vy = 0;
    player.onGround = true;
    player.facing = 1;
    player.health = VITALS.healthMax;
    player.hunger = VITALS.hungerMax;
    player.invulnerable = 0;
    player.swing = 0;
    player.walkPhase = 0;
    inv.wood = 0;
    inv.stone = 0;
    inv.berries = 0;
    resources.length = 0;
    scatter(KIND_TREE, TREE.count, 150);
    scatter(KIND_ROCK, ROCK.count, 170);
    scatter(KIND_BUSH, BUSH.count, 150);
    campfires.length = 0;
    for (const wolf of wolves) wolf.active = false;
    state.score = 0;
    state.day = 1;
    state.timeOfDay = 0.06;
    state.elapsed = 0;
    state.gathered = 0;
    state.wolvesDown = 0;
    state.firesBuilt = 0;
    state.won = false;
    state.over = false;
    state.wolfTimer = 8;
    state.message = '';
    state.messageTimer = 0;
  }

  function say(text) {
    state.message = text;
    state.messageTimer = 3;
  }

  function playerCentre() {
    return { x: player.x + PLAYER.width / 2, y: player.y + PLAYER.height / 2 };
  }

  function nearFire() {
    const centre = playerCentre();
    for (const fire of campfires) {
      if (Math.abs(fire.x - centre.x) < CAMPFIRE.lightRadius) return true;
    }
    return false;
  }

  function gather(kind, resource) {
    if (kind === KIND_TREE) {
      inv.wood += TREE.wood;
      state.gathered += TREE.wood;
      state.score += SCORE.gather * TREE.wood;
      say(`Chopped a pine: +${TREE.wood} wood`);
    } else if (kind === KIND_ROCK) {
      inv.stone += ROCK.stone;
      state.gathered += ROCK.stone;
      state.score += SCORE.gather * ROCK.stone;
      say(`Mined a boulder: +${ROCK.stone} stone`);
    } else {
      inv.berries += BUSH.berries;
      state.gathered += BUSH.berries;
      state.score += SCORE.gather * BUSH.berries;
      say(`Picked berries: +${BUSH.berries} food`);
    }
  }

  /** One axe swing at a clicked field point: a wolf first, else a resource, else air. */
  function useAt(point) {
    if (player.swing > 0) return 0;
    const centre = playerCentre();
    player.swing = PLAYER.swingSeconds;
    player.swingX = point.x;
    player.swingY = point.y;
    player.facing = point.x >= centre.x ? 1 : -1;
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      const wx = wolf.x + WOLF.width / 2;
      const wy = FIELD.groundY - WOLF.height / 2;
      if (distance(point.x, point.y, wx, wy) < 70 && distance(centre.x, centre.y, wx, wy) <= PLAYER.reach + 40) {
        wolf.hp -= PLAYER.axeDamage;
        if (wolf.hp <= 0) {
          wolf.active = false;
          state.wolvesDown += 1;
          state.score += SCORE.wolf;
          say('Wolf driven off!');
          return EVENT_WOLF_DOWN;
        }
        return EVENT_GATHER;
      }
    }
    for (const resource of resources) {
      if (resource.regrow !== 0) continue; // picked (growing back) or felled / mined out
      const rx = resource.x;
      const ry = resource.kind === KIND_TREE ? FIELD.groundY - 70 : FIELD.groundY - 14;
      if (distance(point.x, point.y, rx, ry) > 70) continue;
      if (distance(centre.x, centre.y, rx, ry) > PLAYER.reach + 40) {
        say('Too far — walk closer');
        return 0;
      }
      resource.hitsLeft -= 1;
      if (resource.hitsLeft > 0) return EVENT_GATHER;
      if (resource.kind === KIND_BUSH) {
        resource.regrow = BUSH.regrowSeconds;
        resource.hitsLeft = BUSH.hits;
      } else {
        resource.regrow = -1; // felled / mined out: gone for good
      }
      gather(resource.kind, resource);
      return EVENT_GATHER;
    }
    return 0;
  }

  function eat() {
    if (inv.berries <= 0) {
      say('No berries — pick a bush (click it)');
      return 0;
    }
    if (player.hunger >= VITALS.hungerMax && player.health >= VITALS.healthMax) return 0;
    inv.berries -= 1;
    player.hunger = Math.min(VITALS.hungerMax, player.hunger + VITALS.berryHunger);
    player.health = Math.min(VITALS.healthMax, player.health + VITALS.berryHealth);
    say('Ate berries: hunger restored');
    return EVENT_EAT;
  }

  function craft() {
    if (campfires.length >= CAMPFIRE.max) {
      say('No room for more fires');
      return 0;
    }
    if (inv.wood < CAMPFIRE.wood || inv.stone < CAMPFIRE.stone) {
      say(`Campfire needs ${CAMPFIRE.wood} wood + ${CAMPFIRE.stone} stone (C)`);
      return 0;
    }
    inv.wood -= CAMPFIRE.wood;
    inv.stone -= CAMPFIRE.stone;
    campfires.push({ x: playerCentre().x });
    state.firesBuilt += 1;
    state.score += SCORE.campfire;
    say('Campfire built — its light keeps wolves back');
    return EVENT_CRAFT;
  }

  function spawnWolf() {
    for (const wolf of wolves) {
      if (wolf.active) continue;
      wolf.active = true;
      wolf.hp = WOLF.health;
      wolf.biteTimer = 0;
      wolf.walkPhase = 0;
      wolf.x = random() < 0.5 ? -WOLF.width : FIELD.width;
      return;
    }
  }

  function stepWolves(dt) {
    const centre = playerCentre();
    const pack = Math.min(wolves.length, WOLF.basePack + (state.day - 1));
    let active = 0;
    for (const wolf of wolves) if (wolf.active) active += 1;
    state.wolfTimer -= dt;
    if (isNight(state) && active < pack && state.wolfTimer <= 0) {
      spawnWolf();
      state.wolfTimer = 6;
    }
    let events = 0;
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      const wx = wolf.x + WOLF.width / 2;
      const speed = WOLF.speed + WOLF.speedPerDay * (state.day - 1);
      let dir = centre.x > wx ? 1 : -1;
      // A wolf will not cross a campfire's light: it prowls the edge instead.
      for (const fire of campfires) {
        if (Math.abs(wx - fire.x) < CAMPFIRE.lightRadius && Math.abs(centre.x - fire.x) < CAMPFIRE.lightRadius) {
          dir = wx < fire.x ? -1 : 1;
        }
      }
      wolf.x += dir * speed * dt;
      wolf.x = Math.max(-WOLF.width, Math.min(FIELD.width, wolf.x));
      wolf.walkPhase += dt * 9;
      if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
      if (Math.abs(wx - centre.x) < 52 && Math.abs(FIELD.groundY - player.y - PLAYER.height) < 70 && wolf.biteTimer <= 0 && player.invulnerable === 0) {
        player.health -= WOLF.biteDamage;
        player.invulnerable = PLAYER.invulnerable;
        wolf.biteTimer = WOLF.biteCooldown;
        events |= EVENT_HIT;
        say('A wolf bit you!');
        if (player.health <= 0) {
          player.health = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }
    return events;
  }

  /**
   * One fixed step. `controls` is { dir, jump, uses, eat, craft }. With `harmless` set
   * (the title screen's backdrop) the world idles: time drifts, nothing hungers, no
   * wolves come, and nothing can end the game.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    if (harmless) {
      state.timeOfDay = (state.timeOfDay + dt / (DAY_SECONDS * 2)) % 1;
      return 0;
    }

    state.timeOfDay += dt / DAY_SECONDS;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      state.score += SCORE.day;
      events |= EVENT_DAY;
      say(`Day ${state.day} — ${state.day > DAYS_TO_WIN ? 'you survived!' : 'the night is coming'}`);
      if (state.day > DAYS_TO_WIN) {
        state.won = true;
        state.over = true;
        return events | EVENT_WIN | EVENT_OVER;
      }
    }

    // Vitals: hunger falls (slower by a fire), starving hurts, a full belly heals.
    const sheltered = nearFire();
    player.hunger = Math.max(0, player.hunger - (dt * VITALS.hungerMax / VITALS.hungerSeconds) * (sheltered ? 0.5 : 1));
    if (player.hunger <= 0) {
      player.health -= VITALS.starvePerSecond * dt;
    } else if (player.hunger > VITALS.fedAbove) {
      player.health = Math.min(VITALS.healthMax, player.health + VITALS.regenPerSecond * dt);
    }
    if (sheltered && isNight(state)) {
      player.health = Math.min(VITALS.healthMax, player.health + 0.5 * dt);
    }
    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      return events | EVENT_OVER;
    }

    // Movement: run, jump, fall.
    player.x = Math.min(FIELD.width - PLAYER.width - 8, Math.max(8, player.x + controls.dir * PLAYER.speed * dt));
    if (controls.dir !== 0) {
      player.facing = controls.dir;
      player.walkPhase += dt * 11;
    }
    if (controls.jump && player.onGround) {
      player.vy = -PLAYER.jumpSpeed;
      player.onGround = false;
    }
    player.vy += PLAYER.gravity * dt;
    player.y += player.vy * dt;
    if (player.y >= FIELD.groundY - PLAYER.height) {
      player.y = FIELD.groundY - PLAYER.height;
      player.vy = 0;
      player.onGround = true;
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);

    for (const use of controls.uses) events |= useAt(use);
    if (controls.eat) events |= eat();
    if (controls.craft) events |= craft();

    for (const resource of resources) {
      if (resource.regrow > 0) resource.regrow -= dt;
    }

    events |= stepWolves(dt);
    return events;
  }

  reset();
  return { state, reset, step };
}
