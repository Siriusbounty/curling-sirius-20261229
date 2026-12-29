// Rendering: the dawn-harbor rink seen from above. Everything is drawn on
// one canvas — ice sheet and house, both teams' stones, the brush and its
// swept trail, and a wooden scoreboard dock showing end, hammer and score.

import {
  VIEW, PANEL, ICE, CENTER_Y, HACK, HOUSE, RINGS, HOG_X, BACK_X,
  STONE_R, ENDS, STONES_PER_END, PHYSICS, PALETTE, TEAMS, weightLabel,
} from './config.js';
import { distanceToButton } from './physics.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// --- backdrop: dawn sky, harbor masts, dock planks -------------------------

function drawBackdrop(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, '#0a1e2e');
  sky.addColorStop(0.55, PALETTE.harborMid);
  sky.addColorStop(1, '#0d2a3a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Dawn glow low on the right, behind the house end of the sheet.
  const glow = ctx.createRadialGradient(1150, 90, 10, 1150, 90, 420);
  glow.addColorStop(0, 'rgba(255,176,102,0.35)');
  glow.addColorStop(1, 'rgba(255,176,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(700, 0, 580, 420);

  // Masts and rigging silhouettes along the top edge.
  ctx.strokeStyle = 'rgba(6,18,26,0.85)';
  ctx.lineWidth = 3;
  for (const mx of [330, 520, 720, 940, 1180]) {
    ctx.beginPath();
    ctx.moveTo(mx, 52);
    ctx.lineTo(mx, 6);
    ctx.moveTo(mx, 10);
    ctx.lineTo(mx - 34, 52);
    ctx.moveTo(mx, 10);
    ctx.lineTo(mx + 34, 52);
    ctx.stroke();
  }
  // Lanterns on the dock corners, gently flickering.
  for (const [lx, ly] of [[282, 40], [1252, 40], [282, 682], [1252, 682]]) {
    const flicker = 0.75 + 0.25 * Math.sin(t * 7 + lx);
    const lamp = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
    lamp.addColorStop(0, `rgba(255,196,110,${0.55 * flicker})`);
    lamp.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(lx - 46, ly - 46, 92, 92);
    ctx.fillStyle = '#ffcf8a';
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDockFrame(ctx) {
  // Weathered planks around the ice.
  const fx = ICE.x - 14, fy = ICE.y - 14, fw = ICE.w + 28, fh = ICE.h + 28;
  ctx.fillStyle = PALETTE.dockWoodDark;
  roundRect(ctx, fx, fy, fw, fh, 10);
  ctx.fill();
  ctx.save();
  roundRect(ctx, fx, fy, fw, fh, 10);
  ctx.clip();
  for (let x = fx; x < fx + fw; x += 46) {
    ctx.fillStyle = (x / 46) % 2 ? PALETTE.dockWood : PALETTE.dockPlank;
    ctx.fillRect(x, fy, 44, fh);
  }
  ctx.restore();
  // Copper rivets.
  ctx.fillStyle = PALETTE.copperLight;
  for (let x = fx + 24; x < fx + fw - 10; x += 92) {
    for (const y of [fy + 7, fy + fh - 7]) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- the ice sheet ----------------------------------------------------------

let pebblePattern = null;
function makePebble(ctx) {
  const c = document.createElement('canvas');
  c.width = c.height = 140;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 140, 140);
  let seed = 1234567;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,175,195,0.35)';
    g.beginPath();
    g.arc(rnd() * 140, rnd() * 140, 0.8 + rnd() * 1.1, 0, Math.PI * 2);
    g.fill();
  }
  pebblePattern = ctx.createPattern(c, 'repeat');
}

function drawIce(ctx) {
  const grad = ctx.createLinearGradient(ICE.x, ICE.y, ICE.x + ICE.w, ICE.y + ICE.h);
  grad.addColorStop(0, '#e8f3f8');
  grad.addColorStop(0.6, PALETTE.ice);
  grad.addColorStop(1, PALETTE.iceShade);
  ctx.fillStyle = grad;
  ctx.fillRect(ICE.x, ICE.y, ICE.w, ICE.h);
  if (!pebblePattern) makePebble(ctx);
  ctx.fillStyle = pebblePattern;
  ctx.fillRect(ICE.x, ICE.y, ICE.w, ICE.h);

  ctx.strokeStyle = PALETTE.iceLine;
  ctx.lineWidth = 2;
  ctx.strokeRect(ICE.x + 1, ICE.y + 1, ICE.w - 2, ICE.h - 2);

  // Centre line and hack.
  ctx.strokeStyle = 'rgba(90,140,165,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(ICE.x + 16, CENTER_Y);
  ctx.lineTo(ICE.x + ICE.w - 16, CENTER_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.dockWoodDark;
  ctx.fillRect(HACK.x - 26, CENTER_Y - 4, 34, 8);
  text(ctx, 'HACK', HACK.x - 9, CENTER_Y + 26, `bold 11px ${SANS}`, 'rgba(70,100,118,0.9)', 'center');

  // Hog line and back line.
  ctx.strokeStyle = 'rgba(196,83,47,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(HOG_X, ICE.y + 6);
  ctx.lineTo(HOG_X, ICE.y + ICE.h - 6);
  ctx.stroke();
  text(ctx, 'HOG LINE', HOG_X, ICE.y + 22, `bold 11px ${SANS}`, 'rgba(160,70,40,0.9)', 'center');
  ctx.strokeStyle = 'rgba(29,111,142,0.8)';
  ctx.beginPath();
  ctx.moveTo(BACK_X, ICE.y + 6);
  ctx.lineTo(BACK_X, ICE.y + ICE.h - 6);
  ctx.stroke();
  text(ctx, 'BACK', BACK_X, ICE.y + ICE.h - 20, `bold 11px ${SANS}`, 'rgba(29,111,142,0.9)', 'center');

  // The house: teal, white, copper rings around the button.
  const ringColors = [PALETTE.ringTeal, PALETTE.ringWhite, PALETTE.ringCopper, PALETTE.ringWhite];
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, RINGS[i], 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,90,110,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.ringCopper;
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Tee line through the button.
  ctx.strokeStyle = 'rgba(90,140,165,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(HOUSE.x, ICE.y + 8);
  ctx.lineTo(HOUSE.x, ICE.y + ICE.h - 8);
  ctx.stroke();
}

// --- stones, brush, trail ---------------------------------------------------

function drawStone(ctx, s, t, counting) {
  ctx.save();
  ctx.translate(s.x, s.y);
  // Shadow.
  ctx.fillStyle = 'rgba(30,60,80,0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, STONE_R, STONE_R * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
  body.addColorStop(0, '#c9ced4');
  body.addColorStop(0.55, PALETTE.granite);
  body.addColorStop(1, PALETTE.graniteDark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, STONE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,58,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band.
  ctx.strokeStyle = 'rgba(240,246,250,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, STONE_R - 3.5, 0, Math.PI * 2);
  ctx.stroke();
  // Coloured handle, turning with the stone's rotation.
  const team = TEAMS[s.team];
  ctx.rotate(s.angle);
  ctx.fillStyle = team.dark;
  roundRect(ctx, -11, -4.5, 22, 9, 4.5);
  ctx.fill();
  const handle = ctx.createLinearGradient(0, -5, 0, 5);
  handle.addColorStop(0, team.light);
  handle.addColorStop(1, team.color);
  ctx.fillStyle = handle;
  roundRect(ctx, -11, -5.5, 22, 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (counting) {
    ctx.strokeStyle = `rgba(255,190,70,${0.65 + 0.3 * Math.sin(t * 5)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawTrail(ctx, state) {
  // Swept sheen: a bright polished ribbon where the brush has worked.
  for (const p of state.trail) {
    const a = Math.max(0, p.life) * 0.45;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 22, 9, p.rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(150,200,225,${a * 0.55})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 7, 22, 4, p.rot, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ice spray particles thrown up by the brush.
  for (const p of state.particles) {
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0, p.life) * 0.9})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBrush(ctx, state, t) {
  const s = state.activeStone;
  if (!s || s.out || !state.sweeping) return;
  const speed = Math.hypot(s.vx, s.vy);
  if (speed < 8) return;
  const ux = s.vx / speed, uy = s.vy / speed;
  const sway = Math.sin(t * 26) * 15;
  const bx = s.x + ux * (STONE_R + 24) + -uy * sway;
  const by = s.y + uy * (STONE_R + 24) + ux * sway;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(Math.atan2(uy, ux) + Math.PI / 2);
  // Bristles.
  ctx.strokeStyle = 'rgba(240,230,200,0.95)';
  ctx.lineWidth = 2;
  for (let i = -16; i <= 16; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 2);
    ctx.lineTo(i + Math.sin(t * 26) * 3, 13);
    ctx.stroke();
  }
  // Wooden brush head with copper band.
  ctx.fillStyle = PALETTE.dockPlank;
  roundRect(ctx, -21, -9, 42, 12, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.copper;
  ctx.fillRect(-21, -3, 42, 4);
  // Handle angling up out of frame.
  ctx.strokeStyle = PALETTE.dockWoodDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(26, -64);
  ctx.stroke();
  ctx.restore();
  text(ctx, 'SWEEPING!', bx, by - 34, `bold 15px ${SANS}`, '#b3541e', 'center');
}

// --- aim guide ---------------------------------------------------------------

function drawAim(ctx, state) {
  if (state.phase !== 'aim' && state.phase !== 'charge') return;
  const { angle, spin } = state.aim;
  // Simulate the bend so the dotted line shows the real curl.
  let x = HACK.x, y = HACK.y;
  let vx = Math.cos(angle) * 330, vy = Math.sin(angle) * 330;
  ctx.fillStyle = 'rgba(179,84,30,0.85)';
  for (let i = 0; i < 130; i++) {
    const speed = Math.hypot(vx, vy);
    if (speed < 30) break;
    const dt = 0.045;
    const curlFactor = Math.max(0.12, Math.min(1, 1.18 - speed / 430));
    const curl = spin * PHYSICS.curl * curlFactor;
    vx += (-vy / speed) * curl * dt;
    vy += (vx / speed) * curl * dt;
    const decel = PHYSICS.friction * dt;
    const k = Math.max(0, speed - decel) / speed;
    vx *= k; vy *= k;
    x += vx * dt; y += vy * dt;
    if (i % 3 === 0 && x < ICE.x + ICE.w - 8) {
      ctx.globalAlpha = Math.max(0.15, 1 - i / 130);
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Skip's broom at the house edge, marking the line.
  const bx = HOUSE.x - HOUSE.r - 16;
  const by = HACK.y + Math.tan(angle) * (bx - HACK.x);
  ctx.strokeStyle = PALETTE.dockWoodDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(bx, by - 26);
  ctx.lineTo(bx, by + 8);
  ctx.stroke();
  ctx.fillStyle = PALETTE.copper;
  roundRect(ctx, bx - 13, by + 6, 26, 9, 3);
  ctx.fill();
  // The stone waiting in the hack.
  drawStone(ctx, { x: HACK.x, y: HACK.y, team: state.turnTeam, angle: spin * 0.6 }, 0, false);
  text(ctx, spin < 0 ? 'CURL: bends up' : 'CURL: bends down',
    HACK.x + 6, HACK.y - 44, `bold 14px ${SANS}`, '#8f4a24', 'left');
}

// --- scoreboard dock ---------------------------------------------------------

function drawHammerIcon(ctx, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.fillStyle = PALETTE.dockPlank;
  ctx.fillRect(-2.5, -2, 5, 17);
  ctx.fillStyle = color;
  roundRect(ctx, -10, -11, 20, 10, 3);
  ctx.fill();
  ctx.restore();
}

function drawPanel(ctx, state, t) {
  // Wooden dock panel.
  const grad = ctx.createLinearGradient(0, 0, PANEL.w, 0);
  grad.addColorStop(0, '#2c1d12');
  grad.addColorStop(1, '#3d2817');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PANEL.w, PANEL.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  for (let y = 60; y < PANEL.h; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PANEL.w, y);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.copper;
  ctx.fillRect(PANEL.w - 4, 0, 4, PANEL.h);

  text(ctx, 'HAMMER', 126, 36, `bold 34px ${SERIF}`, PALETTE.paper, 'center');
  text(ctx, '& HARBOR', 126, 70, `bold 34px ${SERIF}`, PALETTE.brass, 'center');
  text(ctx, 'dawn curling on the dock', 126, 96, `italic 13px ${SERIF}`, '#cbb894', 'center');

  // Scoreboard: one column per end, hammer marked, totals on the right.
  const bx = 14, by = 112, bw = 224;
  ctx.fillStyle = 'rgba(12,26,36,0.88)';
  roundRect(ctx, bx, by, bw, 140, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 1.5;
  roundRect(ctx, bx, by, bw, 140, 8);
  ctx.stroke();
  const colX = (i) => bx + 108 + i * 24;
  text(ctx, 'END', bx + 40, by + 18, `bold 12px ${SANS}`, '#9db8c4', 'center');
  for (let e = 0; e < ENDS; e++) {
    const current = state.end === e + 1 && state.phase !== 'matchEnd';
    if (current) {
      ctx.fillStyle = 'rgba(217,164,91,0.22)';
      ctx.fillRect(colX(e) - 11, by + 6, 22, 128);
    }
    text(ctx, String(e + 1), colX(e), by + 18, `bold 13px ${SANS}`,
      current ? PALETTE.brass : '#9db8c4', 'center');
  }
  text(ctx, 'TOT', bx + bw - 18, by + 18, `bold 12px ${SANS}`, PALETTE.brass, 'center');
  for (let team = 0; team < 2; team++) {
    const ry = by + 50 + team * 44;
    ctx.fillStyle = TEAMS[team].color;
    ctx.beginPath();
    ctx.arc(bx + 15, ry, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, TEAMS[team].name, bx + 28, ry, `bold 13.5px ${SANS}`, PALETTE.paper, 'left');
    if (state.hammerTeam === team) drawHammerIcon(ctx, bx + 42, ry + 19, PALETTE.brass);
    for (let e = 0; e < ENDS; e++) {
      const v = state.scores[team][e];
      text(ctx, v === null ? '·' : String(v), colX(e), ry,
        `bold 17px ${SANS}`, v === null ? '#5f7684' : '#ffffff', 'center');
    }
    text(ctx, String(state.totals[team]), bx + bw - 18, ry,
      `bold 20px ${SANS}`, PALETTE.brass, 'center');
  }
  text(ctx, 'hammer = last stone', bx + bw / 2 + 24, by + 128,
    `italic 11.5px ${SERIF}`, '#9db8c4', 'center');

  // End, hammer and turn — big enough to read at a glance.
  text(ctx, `END ${Math.min(state.end, ENDS)} of ${ENDS}`, 126, 282,
    `bold 27px ${SERIF}`, PALETTE.paper, 'center');
  const hammerTeam = TEAMS[state.hammerTeam];
  drawHammerIcon(ctx, 52, 310, PALETTE.brass);
  text(ctx, `HAMMER: ${hammerTeam.name}`, 138, 312,
    `bold 16px ${SANS}`, hammerTeam.light, 'center');

  // Stones remaining this end, as pips.
  for (let team = 0; team < 2; team++) {
    const py = 342 + team * 26;
    text(ctx, TEAMS[team].name, 16, py, `bold 12px ${SANS}`, TEAMS[team].light, 'left');
    for (let i = 0; i < STONES_PER_END; i++) {
      const left = STONES_PER_END - state.thrown[team];
      ctx.fillStyle = i < left ? TEAMS[team].color : 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(88 + i * 24, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Who is counting right now.
  const c = state.counting;
  const countStr = !c || c.team < 0
    ? 'Counting: —'
    : `Counting: ${TEAMS[c.team].name} ×${c.points}`;
  text(ctx, countStr, 126, 406, `bold 16px ${SANS}`,
    c && c.team >= 0 ? TEAMS[c.team].light : '#9db8c4', 'center');

  drawPowerMeter(ctx, state);
  drawSweepReadout(ctx, state);

  // Message and controls.
  wrapText(ctx, state.message, 126, 628, 216, 17, `13.5px ${SANS}`, '#e8dcc2');
  text(ctx, state.muted ? 'M sound off · H help · R restart' : 'M sound · H help · R restart',
    126, 700, `11.5px ${SANS}`, '#8fa5b1', 'center');
}

function wrapText(ctx, str, cx, y, maxW, lineH, font, color) {
  ctx.font = font;
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => {
    text(ctx, l, cx, y + i * lineH, font, color, 'center');
  });
}

function drawPowerMeter(ctx, state) {
  const x = 18, y = 438, w = 216, h = 20;
  text(ctx, 'WEIGHT', x, y - 16, `bold 12px ${SANS}`, '#9db8c4', 'left');
  const frac = state.aim.power;
  text(ctx, state.phase === 'charge' || state.phase === 'aim'
    ? weightLabel(frac) : '—', x + w, y - 16, `bold 14px ${SANS}`, PALETTE.brass, 'right');
  // Zone bands: guard, draw, control, takeout, peel.
  const zones = ['#3f7d5a', '#57a773', '#d9a45b', '#c96f3b', '#b03a2e'];
  const bounds = [0, 0.30, 0.52, 0.70, 0.88, 1];
  for (let i = 0; i < zones.length; i++) {
    ctx.fillStyle = zones[i];
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x + bounds[i] * w, y, (bounds[i + 1] - bounds[i]) * w, h);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + frac * w - 2, y - 4, 4, h + 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  text(ctx, 'guard', x + 30, y + h + 13, `10.5px ${SANS}`, '#9db8c4', 'center');
  text(ctx, 'draw', x + 88, y + h + 13, `10.5px ${SANS}`, '#9db8c4', 'center');
  text(ctx, 'takeout', x + 168, y + h + 13, `10.5px ${SANS}`, '#9db8c4', 'center');
}

// Live sweep physics readout: the multipliers the brush is applying now.
function drawSweepReadout(ctx, state) {
  const y = 512;
  ctx.fillStyle = 'rgba(12,26,36,0.75)';
  roundRect(ctx, 14, y - 20, 224, 62, 8);
  ctx.fill();
  const active = state.sweeping && state.activeStone && !state.activeStone.out;
  text(ctx, active ? 'SWEEPING — ice warmed' : 'SWEEP: hold S / mouse',
    126, y - 4, `bold 13.5px ${SANS}`, active ? '#ffb066' : '#9db8c4', 'center');
  text(ctx, active
    ? `friction ×${PHYSICS.sweepFriction.toFixed(2)} · curl ×${PHYSICS.sweepCurl.toFixed(2)}`
    : 'friction ×1.00 · curl ×1.00',
    126, y + 18, `bold 14px ${SANS}`, active ? '#ffffff' : '#7e97a5', 'center');
  text(ctx, 'swept stone runs farther + straighter', 126, y + 36,
    `italic 11px ${SERIF}`, '#8fa5b1', 'center');
}

function drawOverlay(ctx, state, t) {
  const cx = ICE.x + ICE.w / 2;
  if (state.phase === 'title') {
    ctx.fillStyle = 'rgba(8,24,36,0.62)';
    ctx.fillRect(ICE.x, ICE.y, ICE.w, ICE.h);
    text(ctx, 'HAMMER & HARBOR', cx, 210, `bold 64px ${SERIF}`, PALETTE.paper, 'center');
    text(ctx, 'Four ends of curling on a frozen harbor dock at dawn.', cx, 262,
      `italic 21px ${SERIF}`, '#d8c9a8', 'center');
    text(ctx, 'You skip COPPER against the Harbor AI. Closest stone to the button scores.', cx, 306,
      `17px ${SANS}`, '#ffffff', 'center');
    text(ctx, 'Mouse aims · hold SPACE / mouse to charge weight, release to deliver', cx, 348,
      `16px ${SANS}`, '#cfe3ec', 'center');
    text(ctx, '← → choose curl · hold S or mouse while sliding to SWEEP (farther + straighter)', cx, 378,
      `16px ${SANS}`, '#cfe3ec', 'center');
    const pulse = 0.75 + 0.25 * Math.sin(t * 4);
    ctx.globalAlpha = pulse;
    text(ctx, 'Click or press ENTER to throw the first stone', cx, 448,
      `bold 24px ${SANS}`, PALETTE.brass, 'center');
    ctx.globalAlpha = 1;
    return;
  }
  if (state.banner) {
    // Offset toward the hack so the house and its stones stay visible.
    const bx2 = ICE.x + 408;
    ctx.fillStyle = 'rgba(8,24,36,0.78)';
    roundRect(ctx, bx2 - 322, 272, 644, 146, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    roundRect(ctx, bx2 - 322, 272, 644, 146, 14);
    ctx.stroke();
    text(ctx, state.banner.title, bx2, 320, `bold 38px ${SERIF}`, PALETTE.paper, 'center');
    text(ctx, state.banner.sub, bx2, 364, `17px ${SANS}`, '#d8c9a8', 'center');
    if (state.banner.hint) {
      text(ctx, state.banner.hint, bx2, 394, `bold 15px ${SANS}`, PALETTE.brass, 'center');
    }
  }
  if (state.help) {
    ctx.fillStyle = 'rgba(8,24,36,0.88)';
    roundRect(ctx, cx - 360, 150, 720, 400, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    roundRect(ctx, cx - 360, 150, 720, 400, 14);
    ctx.stroke();
    text(ctx, 'HOW TO PLAY', cx, 192, `bold 30px ${SERIF}`, PALETTE.paper, 'center');
    const lines = [
      'Aim with the mouse (or A/D). ← → flips the curl direction.',
      'Hold SPACE or the mouse button: the WEIGHT meter fills.',
      'Release to deliver. Draw weight stops in the house;',
      'takeout weight knocks an enemy stone out.',
      'While your stone slides, hold S or the mouse to SWEEP:',
      'the brush warms the ice — friction ×0.60, curl ×0.32 —',
      'so the stone runs farther and straighter. Sweep a dying',
      'draw to carry it in; leave a heavy stone alone.',
      'Closest stone to the button scores, one per stone inside',
      'the opponent\u2019s best. Scoring team gives up the hammer',
      '(last stone) next end; a blank end keeps it.',
      'P pause · M mute · R restart · H close help',
    ];
    lines.forEach((l, i) => {
      text(ctx, l, cx, 236 + i * 26, `16px ${SANS}`, '#e6eef2', 'center');
    });
  }
  if (state.paused) {
    text(ctx, 'PAUSED — press P', cx, 120, `bold 26px ${SANS}`, PALETTE.brass, 'center');
  }
}

export function drawScene(ctx, state, t) {
  drawBackdrop(ctx, t);
  drawDockFrame(ctx);
  drawIce(ctx);
  drawTrail(ctx, state);
  const countingSet = new Set(state.counting ? state.counting.counting : []);
  for (const s of state.stones) {
    if (!s.out) drawStone(ctx, s, t, countingSet.has(s));
  }
  drawAim(ctx, state);
  drawBrush(ctx, state, t);
  drawPanel(ctx, state, t);
  drawOverlay(ctx, state, t);
}

export { roundRect, text, SERIF, SANS, distanceToButton, ENDS, STONES_PER_END, weightLabel };
