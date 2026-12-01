// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes and canvas text for the HUD and the panels; the sky, the light and
// the fire glow all follow the time of day, so dawn, noon, dusk and night each read at a
// glance. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.
import { CAMPFIRE, FIELD, FONT, PALETTE, PLAYER, WOLF } from './config.js';
import { KIND_BUSH, KIND_ROCK, KIND_TREE, daylight, isNight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function toRgb(color) {
  if (color.startsWith('#')) return hexToRgb(color);
  const parts = color.replace('rgb(', '').replace(')', '').split(',');
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

function mix(a, b, t) {
  const ca = toRgb(a);
  const cb = toRgb(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(ca[2] + (cb[2] - ca[2]) * t)})`;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const dayLabel = cachedLabel('Day ');
  const scoreLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Score ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color) {
    context.fillStyle = PALETTE.barBack;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, width * Math.min(1, Math.max(0, fraction))), height);
  }

  function drawSky(state) {
    const light = daylight(state);
    const t = state.timeOfDay;
    // Dawn and dusk lean warm, noon leans blue, night leans dark.
    const warm = t < 0.15 || (t > 0.4 && t < 0.62) ? 1 - Math.min(1, Math.abs(t - 0.08) / 0.12) * 0.6 : 0;
    let sky = mix(PALETTE.skyNight, PALETTE.skyDay, light);
    if (warm > 0.2) sky = mix(sky, PALETTE.skyDusk, warm * 0.55);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    if (light < 0.55) {
      context.fillStyle = '#ffffff';
      for (let index = 0; index < 40; index += 1) {
        const sx = (index * 337.5) % FIELD.width;
        const sy = (index * 197.3) % 320;
        context.globalAlpha = (1 - light) * (0.35 + ((index * 7) % 10) / 16);
        context.fillRect(sx, sy, 2, 2);
      }
      context.globalAlpha = 1;
    }
    // Sun by day, moon by night, on one arc across the sky.
    const angle = Math.PI * (0.08 + 0.84 * t);
    const cx = FIELD.width / 2 + Math.cos(angle) * 520;
    const cy = 300 - Math.sin(angle) * 210;
    if (light > 0.25) {
      context.fillStyle = PALETTE.sun;
      context.beginPath();
      context.arc(cx, cy, 34, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = PALETTE.moon;
      context.beginPath();
      context.arc(cx, cy, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = sky;
      context.beginPath();
      context.arc(cx - 10, cy - 6, 22, 0, Math.PI * 2);
      context.fill();
    }
    // Drifting clouds, dimmer after dark.
    context.fillStyle = '#ffffff';
    context.globalAlpha = 0.25 + light * 0.45;
    for (let index = 0; index < 4; index += 1) {
      const cloudX = ((index * 420 + state.elapsed * (6 + index * 2)) % (FIELD.width + 260)) - 130;
      const cloudY = 70 + index * 52;
      context.beginPath();
      context.ellipse(cloudX, cloudY, 70, 16, 0, 0, Math.PI * 2);
      context.ellipse(cloudX + 40, cloudY + 6, 48, 12, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawGround(state) {
    const light = daylight(state);
    context.fillStyle = mix('#1c2a1a', PALETTE.hillFar, light);
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      context.lineTo(x, FIELD.groundY - 46 - Math.sin(x / 260) * 26);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = mix('#141f14', PALETTE.hillNear, light);
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      context.lineTo(x, FIELD.groundY - 18 - Math.sin(x / 190 + 2) * 14);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = mix('#241a10', PALETTE.ground, light);
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = mix('#2c3d22', PALETTE.grass, light);
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    for (let index = 0; index < 48; index += 1) {
      const gx = (index * 97.3) % FIELD.width;
      context.fillRect(gx, FIELD.groundY - 4, 3, 8);
    }
  }

  function drawResources(state) {
    const light = daylight(state);
    for (const resource of state.resources) {
      if (resource.regrow === -1) {
        // A felled tree leaves a stump; a mined rock leaves rubble.
        if (resource.kind === KIND_TREE) {
          context.fillStyle = mix('#3a2a18', PALETTE.trunk, light);
          context.fillRect(resource.x - 14, FIELD.groundY - 10, 28, 10);
        }
        continue;
      }
      if (resource.regrow > 0) continue; // a picked bush, growing back
      if (resource.kind === KIND_TREE) {
        const sway = Math.sin(state.elapsed * 0.8 + resource.sway) * 3;
        context.fillStyle = mix('#3a2a18', PALETTE.trunk, light);
        context.fillRect(resource.x - 7 + sway * 0.3, FIELD.groundY - 96, 14, 96);
        context.fillStyle = mix('#1e4020', PALETTE.leaf, light);
        context.beginPath();
        context.arc(resource.x + sway, FIELD.groundY - 118, 34, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = mix('#244d26', PALETTE.leafDark, light);
        context.beginPath();
        context.arc(resource.x - 20 + sway, FIELD.groundY - 96, 22, 0, Math.PI * 2);
        context.arc(resource.x + 22 + sway, FIELD.groundY - 98, 20, 0, Math.PI * 2);
        context.fill();
        if (resource.hitsLeft < 3) {
          context.fillStyle = '#f2f0e6';
          context.font = `bold 20px ${FONT}`;
          context.textAlign = 'center';
          context.fillText('×'.repeat(3 - resource.hitsLeft), resource.x + sway, FIELD.groundY - 150);
        }
      } else if (resource.kind === KIND_ROCK) {
        context.fillStyle = mix('#565b62', PALETTE.rock, light);
        context.beginPath();
        context.moveTo(resource.x - 26, FIELD.groundY);
        context.lineTo(resource.x - 18, FIELD.groundY - 30);
        context.lineTo(resource.x + 6, FIELD.groundY - 38);
        context.lineTo(resource.x + 26, FIELD.groundY);
        context.closePath();
        context.fill();
        context.fillStyle = mix('#484d54', PALETTE.rockDark, light);
        context.beginPath();
        context.moveTo(resource.x - 8, FIELD.groundY);
        context.lineTo(resource.x - 4, FIELD.groundY - 22);
        context.lineTo(resource.x + 14, FIELD.groundY - 26);
        context.lineTo(resource.x + 12, FIELD.groundY);
        context.closePath();
        context.fill();
      } else {
        context.fillStyle = mix('#1e4020', PALETTE.leafDark, light);
        context.beginPath();
        context.arc(resource.x, FIELD.groundY - 12, 24, Math.PI, 0);
        context.fill();
        context.fillStyle = PALETTE.berry;
        for (let index = 0; index < 5; index += 1) {
          context.beginPath();
          context.arc(resource.x - 14 + index * 7, FIELD.groundY - 16 - (index % 2) * 8, 4, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  }

  function drawCampfires(state) {
    const night = isNight(state);
    for (const fire of state.campfires) {
      const flicker = Math.sin(state.elapsed * 11 + fire.x) * 3 + Math.sin(state.elapsed * 23) * 2;
      const glow = context.createRadialGradient(fire.x, FIELD.groundY - 20, 8, fire.x, FIELD.groundY - 20, CAMPFIRE.lightRadius);
      glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
      glow.addColorStop(1, 'rgba(255, 140, 66, 0)');
      context.fillStyle = glow;
      context.fillRect(fire.x - CAMPFIRE.lightRadius, FIELD.groundY - 20 - CAMPFIRE.lightRadius, CAMPFIRE.lightRadius * 2, CAMPFIRE.lightRadius * 2);
      context.fillStyle = PALETTE.rockDark;
      for (let index = 0; index < 5; index += 1) {
        context.beginPath();
        context.arc(fire.x - 22 + index * 11, FIELD.groundY - 4, 5, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = PALETTE.trunk;
      context.fillRect(fire.x - 16, FIELD.groundY - 12, 32, 6);
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.moveTo(fire.x - 12, FIELD.groundY - 10);
      context.quadraticCurveTo(fire.x - 8 + flicker, FIELD.groundY - 44, fire.x, FIELD.groundY - 52 - flicker);
      context.quadraticCurveTo(fire.x + 8 + flicker, FIELD.groundY - 44, fire.x + 12, FIELD.groundY - 10);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(fire.x - 6, FIELD.groundY - 10);
      context.quadraticCurveTo(fire.x - 3, FIELD.groundY - 30, fire.x, FIELD.groundY - 34 - flicker * 0.5);
      context.quadraticCurveTo(fire.x + 3, FIELD.groundY - 30, fire.x + 6, FIELD.groundY - 10);
      context.closePath();
      context.fill();
      if (night) {
        context.fillStyle = PALETTE.text;
        context.font = `13px ${FONT}`;
        context.textAlign = 'center';
        context.fillText('SAFE BY THE FIRE', fire.x, FIELD.groundY - 66);
      }
    }
  }

  function drawWolves(state) {
    for (const wolf of state.wolves) {
      if (!wolf.active) continue;
      const legSwing = Math.sin(wolf.walkPhase) * 5;
      const bodyY = FIELD.groundY - 22;
      context.fillStyle = PALETTE.wolf;
      context.beginPath();
      context.ellipse(wolf.x + WOLF.width / 2, bodyY, 28, 13, 0, 0, Math.PI * 2);
      context.fill();
      const headX = wolf.x + WOLF.width / 2 + (wolf.x < FIELD.width / 2 ? 26 : -26);
      context.beginPath();
      context.arc(headX, bodyY - 10, 11, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(headX - 7, bodyY - 18);
      context.lineTo(headX - 3, bodyY - 28);
      context.lineTo(headX + 1, bodyY - 18);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(headX + 10, bodyY - 8);
      context.lineTo(headX + 22, bodyY - 4);
      context.lineTo(headX + 10, bodyY - 2);
      context.closePath();
      context.fill();
      context.fillRect(wolf.x + 8, bodyY + 8, 4, 12 + legSwing * 0.4);
      context.fillRect(wolf.x + WOLF.width - 12, bodyY + 8, 4, 12 - legSwing * 0.4);
      context.fillStyle = PALETTE.wolfEye;
      context.beginPath();
      context.arc(headX + (wolf.x < FIELD.width / 2 ? 4 : -4), bodyY - 12, 2.5, 0, Math.PI * 2);
      context.fill();
      if (wolf.hp < WOLF.health) {
        context.fillStyle = PALETTE.barBack;
        context.fillRect(wolf.x + 6, bodyY - 40, WOLF.width - 12, 5);
        context.fillStyle = PALETTE.health;
        context.fillRect(wolf.x + 6, bodyY - 40, (WOLF.width - 12) * (wolf.hp / WOLF.health), 5);
      }
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      const bob = Math.abs(Math.sin(player.walkPhase)) * 3;
      const px = player.x + PLAYER.width / 2;
      const ground = FIELD.groundY;
      const legSwing = Math.sin(player.walkPhase) * 8;
      context.fillStyle = PALETTE.playerDark;
      context.fillRect(px - 8 + legSwing * 0.4, ground - 16, 6, 16);
      context.fillRect(px + 2 - legSwing * 0.4, ground - 16, 6, 16);
      // Cloak: a hooded survivor, drawn as one shape, facing the way they walk.
      context.fillStyle = PALETTE.player;
      context.beginPath();
      context.moveTo(px - 13, ground - 14);
      context.lineTo(px - 9, ground - 46 - bob);
      context.lineTo(px + 9, ground - 46 - bob);
      context.lineTo(px + 13, ground - 14);
      context.closePath();
      context.fill();
      context.beginPath();
      context.arc(px + player.facing * 2, ground - 50 - bob, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2a1f14';
      context.beginPath();
      context.arc(px + player.facing * 6, ground - 50 - bob, 5, 0, Math.PI * 2);
      context.fill();
      // The axe, mid-swing when the player just clicked.
      const armAngle = player.swing > 0 ? -1.9 + (1 - player.swing / 0.35) * 2.4 : -0.5;
      const handX = px + player.facing * 12;
      const handY = ground - 34 - bob;
      const axeX = handX + Math.cos(armAngle) * 26 * player.facing;
      const axeY = handY + Math.sin(armAngle) * 26;
      context.strokeStyle = '#6e4a22';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(handX, handY);
      context.lineTo(axeX, axeY);
      context.stroke();
      context.fillStyle = '#c8ccd4';
      context.beginPath();
      context.arc(axeX, axeY, 7, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawField(state) {
    drawSky(state);
    drawGround(state);
    drawResources(state);
    drawCampfires(state);
    drawWolves(state);
    drawPlayer(state);
    if (isNight(state)) {
      const light = daylight(state);
      context.fillStyle = `rgba(6, 10, 26, ${(0.3 - light) * 1.1})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCampfires(state); // the fire glow reads through the dark
    }
  }

  function drawHud(state) {
    const player = state.player;
    context.textBaseline = 'top';
    text('HEALTH', 24, 16, 15, PALETTE.muted, 'left');
    bar(24, 36, 190, 14, player.health / 100, PALETTE.health);
    text('HUNGER', 24, 56, 15, PALETTE.muted, 'left');
    bar(24, 76, 190, 14, player.hunger / 100, PALETTE.hunger);
    text(dayLabel(state.day), FIELD.width / 2, 14, 26, PALETTE.text, 'center');
    const light = daylight(state);
    text(isNight(state) ? 'Night — wolves are out' : light > 0.6 ? 'Daylight — gather and build' : 'Dusk — get to a fire', FIELD.width / 2, 44, 16, PALETTE.muted, 'center');
    // The day's arc: a small sun/moon riding from dawn to dawn.
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(FIELD.width / 2, 96, 26, Math.PI, 0);
    context.stroke();
    const arcAngle = Math.PI * (1 - state.timeOfDay);
    context.fillStyle = isNight(state) ? PALETTE.moon : PALETTE.sun;
    context.beginPath();
    context.arc(FIELD.width / 2 + Math.cos(arcAngle) * 26, 96 - Math.sin(arcAngle) * 26, 6, 0, Math.PI * 2);
    context.fill();
    // Inventory, top right.
    const inv = state.inv;
    const chips = [`Wood ${inv.wood}`, `Stone ${inv.stone}`, `Berries ${inv.berries}`, `Fires ${state.campfires.length}/${CAMPFIRE.max}`];
    context.font = `17px ${FONT}`;
    let chipX = FIELD.width - 24;
    for (let index = chips.length - 1; index >= 0; index -= 1) {
      const width = context.measureText(chips[index]).width + 18;
      chipX -= width;
      context.fillStyle = PALETTE.panel;
      context.fillRect(chipX, 18, width, 28);
      text(chips[index], chipX + 9, 24, 17, PALETTE.text, 'left');
      chipX -= 8;
    }
    text(scoreLabel(state.score), FIELD.width - 24, 54, 18, PALETTE.muted, 'right');
    text(`Survive ${3} nights — dawn of day 4 wins`, FIELD.width - 24, 78, 15, PALETTE.muted, 'right');
    if (state.messageTimer > 0 && state.message !== '') {
      text(state.message, FIELD.width / 2, FIELD.height - 58, 20, PALETTE.text, 'center');
    }
    text('Move A D / ← →   •   Jump W / Space   •   Click: chop, mine, pick, swing   •   E: eat a berry   •   C: build campfire (5 wood + 3 stone)   •   P: pause', FIELD.width / 2, FIELD.height - 28, 15, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.fireCore, 'center');
  }

  const TITLE_LINES = [
    'A clearing, an axe, and three nights to survive.',
    'Chop wood, mine stone, pick berries. Build a campfire',
    'before dark — the wolves will not cross its light.',
    'Eat when you hunger. Survive to the dawn of day 4.',
    '',
  ];
  const PAUSED_LINES = ['The clearing waits for you.'];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('EMBERWOOD', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const lines = state.won
        ? ['You survived three nights in Emberwood.', `Days ${state.day - 1}  •  Gathered ${state.gathered}  •  Wolves driven off ${state.wolvesDown}`, finalLabel(state.score), bestLabel(best)]
        : ['The wilds took you on day ' + state.day + '.', `Gathered ${state.gathered}  •  Wolves driven off ${state.wolvesDown}`, finalLabel(state.score), bestLabel(best)];
      drawPanel(state.won ? 'You survived!' : 'Game over', lines, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
