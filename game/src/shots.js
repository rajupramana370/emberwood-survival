// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (walk to the nearest thing worth gathering, use it when close, build a campfire as
// soon as it can be afforded, and stand by the fire once night falls), so the frame is
// what a short game really looks like and the same seed always gives the same frame.
import { CAMPFIRE, FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER, KIND_BUSH, isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const END_SECONDS = 135;
const SAMPLE = 1 / 30;

/** The nearest resource worth using, or null when the clearing is picked clean. */
function nearestResource(state) {
  const player = state.player;
  const centre = player.x + PLAYER.width / 2;
  let best = null;
  let bestDistance = Infinity;
  for (const resource of state.resources) {
    if (resource.regrow !== 0) continue;
    const distance = Math.abs(resource.x - centre);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = resource;
    }
  }
  return best;
}

/** One autopilot decision: where to walk, whether to jump, what to click, eat or build. */
function autopilot(state) {
  const player = state.player;
  const centre = player.x + PLAYER.width / 2;
  const controls = { dir: 0, jump: false, uses: [], eat: false, craft: false };
  if (player.hunger < 45 && state.inv.berries > 0) controls.eat = true;
  if (state.inv.wood >= CAMPFIRE.wood && state.inv.stone >= CAMPFIRE.stone && state.campfires.length === 0) {
    controls.craft = true;
  }
  if (isNight(state) && state.campfires.length > 0) {
    const fire = state.campfires[0];
    const gap = fire.x - centre;
    if (Math.abs(gap) > 30) controls.dir = gap > 0 ? 1 : -1;
    return controls;
  }
  const resource = nearestResource(state);
  if (resource === null) {
    controls.dir = centre < FIELD.width / 2 ? 1 : -1;
    return controls;
  }
  const gap = resource.x - centre;
  if (Math.abs(gap) > PLAYER.reach * 0.6) {
    controls.dir = gap > 0 ? 1 : -1;
    return controls;
  }
  controls.uses.push({ x: resource.x, y: resource.kind === KIND_BUSH ? FIELD.groundY - 14 : FIELD.groundY - 60 });
  return controls;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    world.state.timeOfDay = 0.15; // a bright morning behind the title
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { dir: 0, jump: false, uses: [], eat: false, craft: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const sample = index % Math.round(SAMPLE / STEP) === 0;
    const controls = sample ? autopilot(world.state) : { dir: 0, jump: false, uses: [], eat: false, craft: false };
    if (world.step(STEP, controls, false) & EVENT_OVER) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
