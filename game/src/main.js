// Hammer & Harbor — game flow: four ends against the Harbor AI, hammer and
// last-stone advantage, draws, guards and takeouts, and sweeping that
// genuinely changes a sliding stone's friction and curl (see physics.js).

import {
  VIEW, HACK, HOUSE, HOG_X, ENDS, STONES_PER_END, TEAMS,
  speedForPower, weightLabel,
} from './config.js';
import {
  makeStone, stepPhysics, anyMoving, scoreEnd, countingNow, stoneSpeed,
} from './physics.js';
import { chooseAiShot, aiShouldSweep } from './ai.js';
import { drawScene } from './render.js';
import * as sound from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function freshMatch() {
  return {
    phase: 'title', // title | aim | charge | slide | aiThink | endBanner | matchEnd
    end: 1,
    hammerTeam: 0, // Copper (you) throws last in end 1
    turnTeam: 1,   // non-hammer throws first
    stones: [],
    thrown: [0, 0],
    scores: [Array(ENDS).fill(null), Array(ENDS).fill(null)],
    totals: [0, 0],
    aim: { angle: 0, spin: 1, power: 0.42 },
    activeStone: null,
    activeKind: 'draw',
    sweeping: false,
    sweepHeld: false,
    particles: [],
    trail: [],
    counting: { team: -1, points: 0, counting: [] },
    message: 'Welcome to the harbor. You skip COPPER.',
    banner: null,
    winner: -1,
    paused: false,
    help: false,
    muted: false,
    aiTimer: 0,
    bannerTimer: 0,
    chargeDir: 1,
    swishTimer: 0,
    shotMode: false,
  };
}

let state = freshMatch();
const keys = new Set();
let mouse = { x: HOUSE.x, y: HOUSE.y, down: false };

function stonesLeft(team) {
  return STONES_PER_END - state.thrown[team];
}

function refreshCounting() {
  state.counting = countingNow(state.stones);
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.activeStone = null;
  state.trail = [];
  state.particles = [];
  state.turnTeam = 1 - state.hammerTeam;
  refreshCounting();
  nextTurn();
}

function nextTurn() {
  refreshCounting();
  if (stonesLeft(0) === 0 && stonesLeft(1) === 0) {
    finishEnd();
    return;
  }
  state.turnTeam = nextThrower();
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.aim.power = 0.42;
    state.message = stonesLeft(0) === 1 && state.hammerTeam === 0
      ? 'Last stone — the hammer is yours. Make it count.'
      : 'Your stone. Aim with the mouse, hold to charge weight.';
  } else {
    state.phase = 'aiThink';
    state.aiTimer = 0.9;
    state.message = 'Harbor skip is reading the ice…';
  }
}

function nextThrower() {
  // Teams alternate; the hammer team throws the final stone of the end.
  const thrownTotal = state.thrown[0] + state.thrown[1];
  const first = 1 - state.hammerTeam;
  return thrownTotal % 2 === 0 ? first : 1 - first;
}

function deliver(team, angle, power, spin, kind) {
  const stone = makeStone(team, HACK.x, HACK.y);
  const speed = speedForPower(Math.max(0, Math.min(1, power)));
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  state.stones.push(stone);
  state.thrown[team]++;
  state.activeStone = stone;
  state.activeKind = kind;
  state.phase = 'slide';
  state.trail = [];
  sound.deliverWhoosh();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const e = state.end - 1;
  state.scores[0][e] = result.team === 0 ? result.points : 0;
  state.scores[1][e] = result.team === 1 ? result.points : 0;
  state.totals[0] += state.scores[0][e];
  state.totals[1] += state.scores[1][e];
  refreshCounting();
  sound.scoreChime(result.points);

  if (state.end >= ENDS) {
    state.phase = 'matchEnd';
    state.winner = state.totals[0] === state.totals[1]
      ? -1 : (state.totals[0] > state.totals[1] ? 0 : 1);
    const title = state.winner === 0 ? 'COPPER TAKES THE HARBOR!'
      : state.winner === 1 ? 'HARBOR HOLDS THE DOCK' : 'A DEAD HEAT ON THE ICE';
    state.banner = {
      title,
      sub: `Final score — COPPER ${state.totals[0]} · HARBOR ${state.totals[1]} after ${ENDS} ends`,
      hint: 'Press R or click to play another match',
    };
    state.message = 'Match over. Press R for a rematch.';
    sound.winJingle(state.winner === 0);
    return;
  }

  const scorer = result.team;
  state.banner = {
    title: scorer < 0 ? `END ${state.end} BLANKED`
      : `${TEAMS[scorer].name} SCORES ${result.points}`,
    sub: scorer < 0
      ? `${TEAMS[state.hammerTeam].name} keeps the hammer`
      : `Hammer passes to ${TEAMS[1 - scorer].name} for end ${state.end + 1}`,
    hint: 'Click or press ENTER for the next end',
  };
  state.message = state.banner.title + '. ' + state.banner.sub + '.';
  // Scoring team gives up the hammer; a blank end keeps it where it is.
  if (scorer >= 0) state.hammerTeam = 1 - scorer;
  state.phase = 'endBanner';
  state.bannerTimer = 0;
}

function advanceAfterBanner() {
  if (state.phase === 'matchEnd') {
    state = freshMatch();
    state.phase = 'aim';
    startEnd();
    return;
  }
  if (state.phase !== 'endBanner') return;
  state.banner = null;
  state.end++;
  startEnd();
}

function settleSlide() {
  const s = state.activeStone;
  if (s && !s.out && !s.touched && s.x < HOG_X) {
    s.out = true; // hog-line violation: never crossed, never touched
    state.message = 'Hogged! The stone never crossed the hog line.';
  }
  if (s) s.delivered = false;
  state.activeStone = null;
  state.sweeping = false;
  refreshCounting();
  nextTurn();
}

function spawnSweepFx(stone, dt) {
  const speed = stoneSpeed(stone);
  if (speed < 10) return;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  // Polished sheen ribbon behind the brush.
  state.trail.push({
    x: stone.x + ux * 30, y: stone.y + uy * 30,
    rot: Math.atan2(uy, ux), life: 1,
  });
  if (state.trail.length > 90) state.trail.shift();
  // Ice spray.
  for (let i = 0; i < 3; i++) {
    state.particles.push({
      x: stone.x + ux * 34 + (Math.random() - 0.5) * 34,
      y: stone.y + uy * 34 + (Math.random() - 0.5) * 34,
      vx: -ux * 30 + (Math.random() - 0.5) * 70,
      vy: -uy * 30 + (Math.random() - 0.5) * 70,
      r: 1.4 + Math.random() * 2.4,
      life: 0.7 + Math.random() * 0.5,
    });
  }
  state.swishTimer -= dt;
  if (state.swishTimer <= 0) {
    sound.sweepSwish();
    state.swishTimer = 0.24;
  }
}

function update(dt) {
  if (state.paused || state.help) return;

  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const p of state.trail) p.life -= dt * 0.16;
  state.trail = state.trail.filter((p) => p.life > 0);

  if (state.phase === 'aim') {
    // Mouse sets the line; A/D trims it.
    const target = Math.atan2(mouse.y - HACK.y, Math.max(60, mouse.x - HACK.x));
    state.aim.angle += (target - state.aim.angle) * Math.min(1, dt * 14);
    if (keys.has('a')) state.aim.angle -= dt * 0.22;
    if (keys.has('d')) state.aim.angle += dt * 0.22;
    state.aim.angle = Math.max(-0.30, Math.min(0.30, state.aim.angle));
  }

  if (state.phase === 'charge') {
    state.aim.power += state.chargeDir * dt * 0.85;
    if (state.aim.power >= 1) { state.aim.power = 1; state.chargeDir = -1; }
    if (state.aim.power <= 0) { state.aim.power = 0; state.chargeDir = 1; }
  }

  if (state.phase === 'aiThink') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) {
      const shot = chooseAiShot({
        stones: state.stones,
        team: 1,
        hammerTeam: state.hammerTeam,
        stonesLeft: stonesLeft(1),
      });
      state.message = shot.note + '.';
      deliver(1, shot.angle, shot.power, shot.spin, shot.kind);
    }
  }

  if (state.phase === 'slide') {
    const s = state.activeStone;
    // Sweeping is a physics input: it flips the stone's friction and curl
    // multipliers inside stepPhysics (friction x0.60, curl x0.32).
    const playerSweeps = s && s.team === 0 &&
      (state.sweepHeld || keys.has('s') || keys.has('arrowdown'));
    const aiSweeps = s && s.team === 1 && aiShouldSweep(s, state.activeKind);
    state.sweeping = Boolean(s && !s.out && (playerSweeps || aiSweeps));
    if (s) s.swept = state.sweeping;
    if (state.sweeping) spawnSweepFx(s, dt);

    const events = stepPhysics(state.stones, dt);
    for (const ev of events) {
      if (ev.type === 'clack') sound.clack(ev.strength);
    }
    refreshCounting();
    const fastest = Math.max(0, ...state.stones.filter((x) => !x.out).map(stoneSpeed));
    sound.setSlideRumble(fastest);
    if (!anyMoving(state.stones)) {
      sound.setSlideRumble(0);
      settleSlide();
    }
  } else {
    sound.setSlideRumble(0);
  }
}

// --- input -------------------------------------------------------------------

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (VIEW.w / rect.width),
    y: (evt.clientY - rect.top) * (VIEW.h / rect.height),
  };
}

canvas.addEventListener('mousemove', (evt) => {
  const p = canvasPos(evt);
  mouse.x = p.x; mouse.y = p.y;
});

canvas.addEventListener('mousedown', (evt) => {
  sound.initAudio();
  const p = canvasPos(evt);
  mouse.x = p.x; mouse.y = p.y;
  mouse.down = true;
  pressAction();
});

window.addEventListener('mouseup', () => {
  mouse.down = false;
  releaseAction();
});

function pressAction() {
  if (state.phase === 'title') {
    state.banner = null;
    startEnd();
    return;
  }
  if (state.phase === 'endBanner' || state.phase === 'matchEnd') {
    advanceAfterBanner();
    return;
  }
  if (state.phase === 'aim') {
    state.phase = 'charge';
    state.aim.power = 0;
    state.chargeDir = 1;
    return;
  }
  if (state.phase === 'slide') state.sweepHeld = true;
}

function releaseAction() {
  state.sweepHeld = false;
  if (state.phase === 'charge') {
    const { angle, power, spin } = state.aim;
    state.message = `Delivered at ${weightLabel(power).toLowerCase()} weight — sweep with S if it dies!`;
    deliver(0, angle, power, spin, 'draw');
  }
}

window.addEventListener('keydown', (evt) => {
  const k = evt.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    evt.preventDefault();
  }
  if (keys.has(k)) return;
  keys.add(k);
  sound.initAudio();
  if (k === 'arrowleft' || k === 'z') state.aim.spin = -1;
  if (k === 'arrowright' || k === 'x') state.aim.spin = 1;
  if (k === 'm') state.muted = sound.toggleMute();
  if (k === 'p') state.paused = !state.paused;
  if (k === 'h') state.help = !state.help;
  if (k === 'r') {
    const keepShot = state.shotMode;
    state = freshMatch();
    state.shotMode = keepShot;
    startEnd();
  }
  if (k === 'enter') pressAction();
  if (k === ' ' && state.phase === 'aim') pressAction();
  if (k === ' ' && state.phase === 'slide') state.sweepHeld = true;
});

window.addEventListener('keyup', (evt) => {
  const k = evt.key.toLowerCase();
  keys.delete(k);
  if (k === ' ') releaseAction();
});

// --- screenshot scenes -------------------------------------------------------
// Deterministic boards so the maker's screenshots show the real game at its
// most complete: sheet from above, house, both teams' stones, brush trail,
// end, hammer and score. Reached with ?shot=aim|sweep|house|final.

function place(team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  state.stones.push(s);
  return s;
}

function setupShot(name) {
  state = freshMatch();
  state.shotMode = true;
  state.scores = [[2, 0, null, null], [0, 1, null, null]];
  state.totals = [2, 1];
  state.end = 3;
  state.hammerTeam = 0;
  state.thrown = [3, 3];

  if (name === 'aim') {
    state.phase = 'charge';
    state.turnTeam = 0;
    state.aim = { angle: 0.035, spin: 1, power: 0.46 };
    place(1, HOUSE.x - 14, HOUSE.y - 30, 0.9);
    place(0, HOUSE.x + 44, HOUSE.y + 38, 2.1);
    place(1, HOUSE.x - HOUSE.r - 74, HOUSE.y + 12, 1.4); // guard
    place(0, HOUSE.x - 58, HOUSE.y + 64, 0.2);
    state.message = 'Draw weight, bending down — release to deliver.';
  } else if (name === 'house') {
    state.phase = 'endBanner';
    state.thrown = [6, 6];
    state.scores = [[2, 0, 2, null], [0, 1, 0, null]];
    state.totals = [4, 1];
    state.hammerTeam = 1;
    place(0, HOUSE.x - 10, HOUSE.y - 12, 0.7);
    place(0, HOUSE.x + 38, HOUSE.y + 30, 2.4);
    place(1, HOUSE.x - 66, HOUSE.y + 44, 1.1);
    place(1, HOUSE.x + 78, HOUSE.y - 52, 0.3);
    place(0, HOUSE.x - HOUSE.r - 66, HOUSE.y - 8, 1.8);
    place(1, HOUSE.x - 30, HOUSE.y + 92, 2.9);
    state.banner = {
      title: 'COPPER SCORES 2',
      sub: 'Hammer passes to HARBOR for end 4',
      hint: 'Click or press ENTER for the next end',
    };
    state.message = 'End 3 done. Copper counts two in the house.';
  } else if (name === 'final') {
    state.phase = 'matchEnd';
    state.end = 4;
    state.thrown = [6, 6];
    state.scores = [[2, 0, 2, 1], [0, 1, 0, 2]];
    state.totals = [5, 3];
    state.hammerTeam = 1;
    state.winner = 0;
    place(0, HOUSE.x - 6, HOUSE.y + 8, 0.5);
    place(1, HOUSE.x + 52, HOUSE.y - 40, 1.9);
    place(0, HOUSE.x - 84, HOUSE.y - 58, 2.7);
    place(1, HOUSE.x - 40, HOUSE.y + 76, 0.1);
    state.banner = {
      title: 'COPPER TAKES THE HARBOR!',
      sub: 'Final score — COPPER 5 · HARBOR 3 after 4 ends',
      hint: 'Press R or click to play another match',
    };
    state.message = 'Match over. Press R for a rematch.';
  } else {
    // sweep (the cover): a Copper draw sliding in, brush working, trail
    // shining behind it, house already holding both teams' stones.
    state.phase = 'slide';
    state.turnTeam = 0;
    place(1, HOUSE.x - 16, HOUSE.y - 26, 0.9);
    place(0, HOUSE.x + 46, HOUSE.y + 40, 2.2);
    place(1, HOUSE.x - HOUSE.r - 70, HOUSE.y + 16, 1.5);
    place(0, HOUSE.x - 62, HOUSE.y + 70, 0.3);
    place(1, HOUSE.x + 84, HOUSE.y - 66, 2.8);
    const s = place(0, 778, 398, 0.8);
    s.vx = 215; s.vy = -14; s.spin = 1; s.moving = true;
    s.delivered = true; s.swept = true;
    state.activeStone = s;
    state.sweeping = true;
    state.thrown = [4, 3];
    for (let i = 0; i < 46; i++) {
      const px = 778 - i * 9.5;
      const py = 398 + i * 1.15 + Math.sin(i * 0.7) * 7;
      state.trail.push({ x: px, y: py, rot: -0.06, life: 1 - i / 60 });
      if (i % 2 === 0) {
        state.particles.push({
          x: px + 26 + (Math.sin(i * 12.9) * 20),
          y: py + Math.cos(i * 7.3) * 22,
          vx: 0, vy: 0, r: 1.6 + (i % 3), life: 0.9,
        });
      }
    }
    state.message = 'Sweeping the draw in — friction ×0.60, curl ×0.32.';
  }
  refreshCounting();
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) setupShot(shotParam);

// --- main loop ----------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!state.shotMode) update(dt);
  else {
    // Screenshot boards stay composed; only the lanterns and brush sway.
    for (const p of state.particles) p.life = Math.max(0.55, p.life);
  }
  drawScene(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
