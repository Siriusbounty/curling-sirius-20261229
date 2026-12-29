// Stone physics: sliding friction, curl from rotation, elastic collisions,
// and sweeping. Sweeping is a real physics input, not decoration: while the
// brush works in front of a moving stone it warms the ice, so that stone's
// friction drops to 60% and its curl to 32% for as long as the sweeping
// lasts. A swept draw therefore travels measurably farther and straighter
// than the same delivery left alone — the HUD shows the live friction and
// curl multipliers so the player can feel the numbers change.

import { ICE, HOUSE, STONE_R, PHYSICS } from './config.js';

export function makeStone(team, x, y) {
  return {
    team, x, y,
    vx: 0, vy: 0,
    spin: 0,          // -1 bends one way, +1 the other, 0 = no rotation
    angle: Math.random() * Math.PI * 2, // handle orientation, purely visual
    moving: false,
    delivered: false, // the stone currently in play from the hack
    touched: false,   // has made contact with another stone
    out: false,       // removed from play
    swept: false,     // brush is working on this stone right now
    sweptMeters: 0,   // how far this stone travelled while swept
  };
}

export function stoneSpeed(s) {
  return Math.hypot(s.vx, s.vy);
}

// Live multipliers for a stone, shown on the HUD while it slides.
export function sweepMultipliers(s) {
  if (!s.swept) return { friction: 1, curl: 1 };
  return { friction: PHYSICS.sweepFriction, curl: PHYSICS.sweepCurl };
}

function stepStone(s, dt) {
  const speed = stoneSpeed(s);
  if (speed <= 0) { s.moving = false; return; }
  const mult = sweepMultipliers(s);
  const ux = s.vx / speed;
  const uy = s.vy / speed;

  // Curl: rotation bends the path sideways, more as the stone slows.
  // Sweeping straightens the line by cutting this term to 32%.
  const curlFactor = Math.max(0.12, Math.min(1, 1.18 - speed / 430));
  const curlAccel = s.spin * PHYSICS.curl * curlFactor * mult.curl;
  s.vx += -uy * curlAccel * dt;
  s.vy += ux * curlAccel * dt;

  // Friction opposes travel. Sweeping cuts it to 60%, so the stone keeps
  // its speed longer and finishes farther down the sheet.
  const decel = PHYSICS.friction * mult.friction * dt;
  const newSpeed = Math.max(0, stoneSpeed(s) - decel);
  if (newSpeed <= PHYSICS.stopSpeed && speed <= PHYSICS.stopSpeed + decel) {
    s.vx = 0; s.vy = 0; s.moving = false;
  } else {
    const k = newSpeed / stoneSpeed(s);
    s.vx *= k; s.vy *= k;
  }

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.angle += s.spin * dt * 1.6;
  if (s.swept) s.sweptMeters += stoneSpeed(s) * dt;
  s.moving = stoneSpeed(s) > PHYSICS.stopSpeed;
}

function collide(a, b, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = STONE_R * 2;
  if (dist === 0 || dist >= minDist) return;
  const nx = dx / dist;
  const ny = dy / dist;
  // Separate the overlap so stones never interpenetrate.
  const push = (minDist - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  // Equal-mass elastic exchange along the line of centres.
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return;
  const impulse = rel * PHYSICS.restitution;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  // A glancing hit passes a little rotation on.
  const tangent = (a.vx - b.vx) * -ny + (a.vy - b.vy) * nx;
  b.spin = clampSpin(b.spin + tangent * 0.004);
  a.touched = true;
  b.touched = true;
  a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
  b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
  events.push({ type: 'clack', strength: Math.min(1, rel / 320), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
}

function clampSpin(v) {
  return Math.max(-1, Math.min(1, v));
}

// Advance every stone on the sheet. Returns sound/visual events.
export function stepPhysics(stones, dt) {
  const events = [];
  const sub = 3; // substeps keep fast takeouts from tunnelling
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) if (!s.out) stepStone(s, h);
    for (let a = 0; a < stones.length; a++) {
      for (let b = a + 1; b < stones.length; b++) {
        if (!stones[a].out && !stones[b].out) collide(stones[a], stones[b], events);
      }
    }
  }
  for (const s of stones) {
    if (s.out) continue;
    // Out of play: across a sideline or through the back of the house.
    if (s.y < ICE.y + 6 || s.y > ICE.y + ICE.h - 6 || s.x > ICE.x + ICE.w - 4 || s.x < ICE.x + 8) {
      if (stoneSpeed(s) > 0 || s.delivered) s.out = true;
    }
    s.moving = !s.out && stoneSpeed(s) > PHYSICS.stopSpeed;
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && s.moving);
}

export function distanceToButton(s) {
  return Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
}

export function inHouse(s) {
  return !s.out && distanceToButton(s) <= HOUSE.r + STONE_R;
}

// Curling scoring: the team owning the stone closest to the button scores
// one point for each of its stones closer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((s) => inHouse(s));
  if (live.length === 0) return { team: -1, points: 0, counting: [] };
  live.sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const winner = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== winner) break;
    counting.push(s);
  }
  return { team: winner, points: counting.length, counting };
}

// Who is counting right now, and how many — used by the HUD and the AI.
export function countingNow(stones) {
  return scoreEnd(stones);
}
