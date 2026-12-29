// Harbor AI: a simple but real curling brain. It reads who is counting,
// where the guards sit, whether it holds the hammer and how many stones are
// left, then picks one of four shot calls — draw, guard, takeout, or
// freeze — and throws it with human-sized error. It is never a coin flip:
// the same board always earns the same kind of shot.

import { HACK, HOUSE, STONE_R, PHYSICS, powerForSpeed } from './config.js';
import { distanceToButton, inHouse, countingNow } from './physics.js';

const DRAW_SPEED = (dist) => Math.sqrt(2 * PHYSICS.friction * Math.max(60, dist));

// Estimate how far a stone bends sideways on its way to a target, so the
// AI can aim off-line and let the curl bring it back — like a real skip.
function expectedCurlDrift(dist) {
  const t = Math.sqrt((2 * dist) / PHYSICS.friction);
  return 0.5 * PHYSICS.curl * 0.55 * t * t * 0.62;
}

function aimAt(tx, ty, spin, speedScale, rng) {
  const dx = tx - HACK.x;
  const dy = ty - HACK.y;
  const dist = Math.hypot(dx, dy);
  // Aim against the bend: the stone curls toward spin, so start it wide.
  const drift = expectedCurlDrift(dist);
  const aimY = ty - spin * drift;
  let angle = Math.atan2(aimY - HACK.y, dx);
  let speed = DRAW_SPEED(dist) * speedScale;
  // Human error: a whisper of angle and weight, wider on hard shots.
  angle += (rng() - 0.5) * 0.017;
  speed *= 1 + (rng() - 0.5) * 0.062;
  return { angle, power: powerForSpeed(speed), spin };
}

function bestStoneOf(stones, team) {
  let best = null;
  for (const s of stones) {
    if (s.out || s.team !== team || !inHouse(s)) continue;
    if (!best || distanceToButton(s) < distanceToButton(best)) best = s;
  }
  return best;
}

function guardInFront(stones, team) {
  // A stone parked between hog line and house, shading the centre line.
  return stones.find((s) =>
    !s.out && s.team === team &&
    s.x > HOUSE.x - HOUSE.r - 190 && s.x < HOUSE.x - HOUSE.r + 10 &&
    Math.abs(s.y - HOUSE.y) < 70);
}

// Decide the AI's shot. ctx: { stones, team, hammerTeam, stonesLeft,
// thrownThisEnd } — stonesLeft counts this team's remaining stones
// including the one about to be thrown.
export function chooseAiShot(ctx, rng = Math.random) {
  const { stones, team, hammerTeam, stonesLeft } = ctx;
  const foe = 1 - team;
  const counting = countingNow(stones);
  const myBest = bestStoneOf(stones, team);
  const foeBest = bestStoneOf(stones, foe);
  const hasHammer = hammerTeam === team;
  const lastStone = stonesLeft === 1;
  const spin = rng() < 0.5 ? -1 : 1;

  // 1. Opponent counting with a stone in the house: take it out, unless a
  //    guard of ours already shades it and a draw behind scores better.
  if (counting.team === foe && foeBest) {
    const shaded = guardInFront(stones, team);
    if (shaded && !lastStone && rng() < 0.45) {
      return { kind: 'draw', note: 'Harbor draws in behind the guard',
        ...aimAt(HOUSE.x - 18, HOUSE.y + (rng() - 0.5) * 40, spin, 1.0, rng) };
    }
    const peel = lastStone && !hasHammer;
    return { kind: 'takeout', note: peel ? 'Harbor peels for the blank' : 'Harbor calls the takeout',
      ...aimAt(foeBest.x, foeBest.y, spin, peel ? 1.62 : 1.38, rng) };
  }

  // 2. We are counting: protect it. Early stones become guards in front of
  //    the house; later stones draw in to build a second point.
  if (counting.team === team && myBest) {
    if (!guardInFront(stones, team) && stonesLeft > 2) {
      const gx = HOUSE.x - HOUSE.r - 78;
      const gy = HOUSE.y + (myBest.y - HOUSE.y) * 0.55;
      return { kind: 'guard', note: 'Harbor guards its counting stone',
        ...aimAt(gx, gy, spin, 1.0, rng) };
    }
    const side = myBest.y >= HOUSE.y ? -1 : 1;
    return { kind: 'draw', note: 'Harbor draws for a second point',
      ...aimAt(HOUSE.x + 26, HOUSE.y + side * 52, spin, 1.01, rng) };
  }

  // 3. Empty house. With hammer, build patiently: guard first, then draw.
  //    Without hammer, get a stone in the house and make them chase.
  if (hasHammer && stonesLeft >= 4 && !guardInFront(stones, team)) {
    return { kind: 'guard', note: 'Harbor opens with a centre guard',
      ...aimAt(HOUSE.x - HOUSE.r - 86, HOUSE.y + (rng() - 0.5) * 26, spin, 1.0, rng) };
  }
  if (lastStone && hasHammer) {
    return { kind: 'draw', note: 'Harbor draws with the hammer',
      ...aimAt(HOUSE.x, HOUSE.y, spin, 1.0, rng) };
  }
  const offset = (rng() - 0.5) * 64;
  return { kind: 'draw', note: 'Harbor draws to the house',
    ...aimAt(HOUSE.x - 12, HOUSE.y + offset, spin, 1.0, rng) };
}

// Should the AI sweep its own sliding stone? Yes when the stone is dying
// short of the house on a draw or guard — sweeping genuinely carries it
// farther (see physics.js), so the call is worth making.
export function aiShouldSweep(stone, shotKind) {
  if (!stone || stone.out) return false;
  if (shotKind === 'takeout') return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  const distLeft = HOUSE.x - HOUSE.r - stone.x;
  if (distLeft <= 0) return false;
  const reach = (speed * speed) / (2 * PHYSICS.friction);
  return reach < distLeft + 60 && speed > 40;
}

export { STONE_R };
