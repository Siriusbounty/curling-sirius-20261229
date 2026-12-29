// Hammer & Harbor — shared constants: sheet geometry, teams, physics tuning, palette.
// The whole match is drawn on one 1280x720 canvas: a scoreboard dock on the
// left and the ice sheet seen from above on the right.

export const VIEW = { w: 1280, h: 720 };

export const PANEL = { x: 0, y: 0, w: 252, h: 720 };

// Ice sheet bounds (the playing surface inside the wooden dock frame).
export const ICE = { x: 272, y: 56, w: 992, h: 608 };
export const CENTER_Y = ICE.y + ICE.h / 2; // 360

export const HACK = { x: 332, y: CENTER_Y };        // delivery point
export const HOUSE = { x: 1096, y: CENTER_Y, r: 118 }; // target rings
export const RINGS = [118, 79, 40, 15];              // 12ft, 8ft, 4ft, button
export const HOG_X = 742;                            // hog line
export const BACK_X = HOUSE.x + HOUSE.r + 30;        // back line
export const TEE_X = HOUSE.x;

export const STONE_R = 17;
export const ENDS = 4;
export const STONES_PER_END = 6; // per team

export const PHYSICS = {
  friction: 62,        // px/s^2 of sliding deceleration on unswept ice
  curl: 27,            // px/s^2 of sideways bend at full curl
  restitution: 0.94,   // stone-on-stone bounciness
  stopSpeed: 4,        // below this a stone is at rest
  sweepFriction: 0.60, // sweeping multiplies friction by this
  sweepCurl: 0.32,     // sweeping multiplies curl by this
  minSpeed: 150,       // softest delivery the power meter offers
  maxSpeed: 575,       // hardest peel weight
};

// Weight zones shown on the power meter, as fractions of the meter.
export const WEIGHTS = [
  { upTo: 0.30, label: 'GUARD' },
  { upTo: 0.52, label: 'DRAW' },
  { upTo: 0.70, label: 'CONTROL' },
  { upTo: 0.88, label: 'TAKEOUT' },
  { upTo: 1.01, label: 'PEEL' },
];

export function weightLabel(frac) {
  for (const w of WEIGHTS) if (frac <= w.upTo) return w.label;
  return 'PEEL';
}

export function speedForPower(frac) {
  return PHYSICS.minSpeed + (PHYSICS.maxSpeed - PHYSICS.minSpeed) * frac;
}

export function powerForSpeed(speed) {
  return (speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed);
}

// Dawn-harbor palette: deep harbor navy, pale ice, weathered wood, copper.
export const PALETTE = {
  harborDeep: '#0b2233',
  harborMid: '#12344a',
  dockWood: '#5d4230',
  dockWoodDark: '#46301f',
  dockPlank: '#6b4c36',
  brass: '#d9a45b',
  copper: '#c96f3b',
  copperLight: '#eda06a',
  teal: '#1f7a78',
  tealLight: '#46b3ad',
  ice: '#dceef5',
  iceShade: '#c3dde9',
  iceLine: '#7fa8bd',
  ringTeal: '#1d6f8e',
  ringWhite: '#f4f8f9',
  ringCopper: '#c4532f',
  granite: '#8d9299',
  graniteDark: '#6d7278',
  ink: '#10242f',
  paper: '#f2e7d3',
};

export const TEAMS = [
  {
    id: 0,
    name: 'COPPER',
    skip: 'You',
    color: PALETTE.copper,
    light: PALETTE.copperLight,
    dark: '#8f4a24',
  },
  {
    id: 1,
    name: 'HARBOR',
    skip: 'Harbor AI',
    color: PALETTE.teal,
    light: PALETTE.tealLight,
    dark: '#14524f',
  },
];
