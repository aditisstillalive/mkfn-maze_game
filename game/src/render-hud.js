// The run's telemetry: the top bar over the maze (floor, the run clock, steps against par, snuffs,
// share mapped) and the ledger panel on the right (the descent's floor pips, the parchment map that
// fills as you go, the oil gauge, the three tool cards, and the counts of what the floor holds).
// Tool cards and buttons register click boxes in `hits`.
import { FLOOR, FLOORS, LANTERN, PALETTE, PANEL, TOOLS, VIEW } from './config.js';
import { mappedShare } from './visibility.js';
import { lightRadius, runClock } from './run.js';
import { roundRect } from './render-maze.js';

export const SERIF = 'Georgia, "Times New Roman", serif';
export const SANS = '"Trebuchet MS", "Segoe UI", sans-serif';

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Counts the ledger shows, read off the run: mapped share, dead ends met, flasks found. */
export function floorCounts(run) {
  const { level, seen } = run;
  let ends = 0;
  let endsSeen = 0;
  let cracks = 0;
  let cracksSeen = 0;
  for (let i = 0; i < level.frost.length; i += 1) {
    if (level.frost[i] === 3) {
      ends += 1;
      if (seen[i]) endsSeen += 1;
    }
    if (level.cracks[i]) {
      cracks += 1;
      if (seen[i]) cracksSeen += 1;
    }
  }
  return { mapped: mappedShare(level, seen), ends, endsSeen, cracks, cracksSeen, flasks: level.flasks.length, flasksTaken: run.flasksTaken };
}

export function drawTopBar(ctx, run, counts) {
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#1d1520');
  g.addColorStop(1, '#100c13');
  ctx.fillStyle = g;
  ctx.fillRect(VIEW.x, 0, VIEW.width, 64);
  ctx.fillStyle = 'rgba(255,209,102,0.35)';
  ctx.fillRect(VIEW.x, 63, VIEW.width, 1);
  const spec = run.level.spec;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  label(ctx, 'FLOOR', 18, 22);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 32px ${SERIF}`;
  ctx.fillText(`${run.floorIndex + 1}`, 18, 54);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `bold 18px ${SERIF}`;
  ctx.fillText(`/${FLOORS.length}`, 40, 54);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `italic 19px ${SERIF}`;
  ctx.fillText(spec.name, 74, 32);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `14px ${SANS}`;
  ctx.fillText(`${run.level.w}×${run.level.h} · ${spec.twist}`, 74, 52);

  // Once the run is complete the counters switch from this floor to the whole run, labelled so.
  const whole = run.phase === 'complete';
  const steps = whole ? run.totalSteps : run.steps;
  const par = whole ? run.splits.reduce((n, s) => n + s.parSteps, 0) : run.parSteps;
  const snuffs = whole ? run.splits.reduce((n, s) => n + s.snuffs, 0) : run.snuffs;
  const cells = [
    { x: 330, name: 'RUN TIME', value: formatClock(runClock(run)), color: PALETTE.text, big: true },
    { x: 520, name: whole ? 'RUN STEPS' : 'FLOOR STEPS', value: `${steps}`, sub: `par ${par}`, color: steps > par ? '#ff8a6a' : PALETTE.text },
    { x: 650, name: whole ? 'F6 MAPPED' : 'MAPPED', value: `${Math.round(counts.mapped * 100)}%`, color: '#9fc4ff' },
    { x: 770, name: whole ? 'RUN SNUFFS' : 'SNUFFS', value: `${snuffs}`, color: snuffs ? '#ff8a6a' : PALETTE.text },
    { x: 860, name: 'STARS', value: `${run.splits.reduce((n, s) => n + s.stars, 0)}`, color: PALETTE.gold },
  ];
  for (const c of cells) {
    label(ctx, c.name, c.x, 22);
    ctx.fillStyle = c.color;
    ctx.font = `bold ${c.big ? 34 : 28}px ${SANS}`;
    ctx.fillText(c.value, c.x, 54);
    if (c.sub) {
      const w = ctx.measureText(c.value).width;
      ctx.fillStyle = PALETTE.dim;
      ctx.font = `13px ${SANS}`;
      ctx.fillText(c.sub, c.x + w + 6, 54);
    }
  }
}

function label(ctx, text, x, y) {
  ctx.fillStyle = '#8d7f93';
  ctx.font = `bold 11px ${SANS}`;
  ctx.fillText(text.split('').join(String.fromCharCode(8202)), x, y);
}

export function drawPanelFrame(ctx) {
  const g = ctx.createLinearGradient(PANEL.x, 0, PANEL.x + PANEL.width, 0);
  g.addColorStop(0, '#17111a');
  g.addColorStop(1, '#0f0b11');
  ctx.fillStyle = g;
  ctx.fillRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height);
  ctx.fillStyle = 'rgba(255,209,102,0.4)';
  ctx.fillRect(PANEL.x, 0, 2, PANEL.height);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 26px ${SERIF}`;
  ctx.fillText('LANTERNWICK', PANEL.x + 20, 38);
}

/** Six pips for the six floors: cleared ones gold with their stars, the current one ringed. */
export function drawFloorPips(ctx, run, y) {
  for (let k = 0; k < FLOORS.length; k += 1) {
    const x = PANEL.x + 34 + k * 54;
    const split = run.splits[k];
    const current = k === run.floorIndex && !split;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = split ? '#5a4318' : current ? '#2a1f2e' : '#1a141d';
    ctx.fill();
    ctx.lineWidth = current ? 3 : 1.5;
    ctx.strokeStyle = split ? PALETTE.gold : current ? PALETTE.flame : '#4a3e50';
    ctx.stroke();
    ctx.fillStyle = split ? PALETTE.gold : current ? PALETTE.text : '#6a5e70';
    ctx.font = `bold 14px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${k + 1}`, x, y + 5);
    if (split) {
      ctx.font = `11px ${SANS}`;
      ctx.fillText('★'.repeat(split.stars), x, y + 28);
    }
  }
  ctx.textAlign = 'left';
}

/** The parchment map: every tile you have seen, inked; your trail in red; the exit once found. */
export function drawParchmentMap(ctx, run, box, time) {
  const { level, seen } = run;
  const cell = Math.min(box.w / level.w, box.h / level.h);
  const mw = cell * level.w;
  const mh = cell * level.h;
  const x0 = box.x + (box.w - mw) / 2;
  const y0 = box.y + (box.h - mh) / 2;
  ctx.fillStyle = '#cdb98f';
  ctx.fillRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(box.x - 2, box.y - 2, box.w + 4, box.h + 4);
  for (let y = 0; y < level.h; y += 1) {
    for (let x = 0; x < level.w; x += 1) {
      const i = y * level.w + x;
      if (!seen[i]) continue;
      if (level.tiles[i] === FLOOR) {
        ctx.fillStyle = level.frost[i] ? '#c9d9e4' : run.traced[i] ? '#b6e9ef' : '#f6ead0';
      } else ctx.fillStyle = level.cracks[i] ? '#e0601f' : '#5a3a22';
      ctx.fillRect(x0 + x * cell, y0 + y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  // Trail in red ink.
  ctx.strokeStyle = 'rgba(170,30,30,0.85)';
  ctx.lineWidth = Math.max(1.2, cell * 0.35);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  run.trail.forEach((t, k) => {
    const px = x0 + (t.x + 0.5) * cell;
    const py = y0 + (t.y + 0.5) * cell;
    if (k === 0 || t.jump) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  for (const f of level.flasks) {
    if (f.taken || !seen[f.y * level.w + f.x]) continue;
    ctx.fillStyle = '#e3902a';
    ctx.beginPath();
    ctx.arc(x0 + (f.x + 0.5) * cell, y0 + (f.y + 0.5) * cell, Math.max(2, cell * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  if (seen[level.exit.y * level.w + level.exit.x]) {
    const ex = x0 + (level.exit.x + 0.5) * cell;
    const ey = y0 + (level.exit.y + 0.5) * cell;
    ctx.strokeStyle = '#0f8f78';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ex - 5, ey - 5);
    ctx.lineTo(ex + 5, ey + 5);
    ctx.moveTo(ex + 5, ey - 5);
    ctx.lineTo(ex - 5, ey + 5);
    ctx.stroke();
  }
  const px = x0 + (run.player.x + 0.5) * cell;
  const py = y0 + (run.player.y + 0.5) * cell;
  ctx.fillStyle = `rgba(255,140,40,${0.35 + Math.sin(time * 5) * 0.15})`;
  ctx.beginPath();
  ctx.arc(px, py, cell * 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b2401a';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.5, cell * 0.7), 0, Math.PI * 2);
  ctx.fill();
}

export function drawLedger(ctx, run, counts, time, hits) {
  drawPanelFrame(ctx);
  drawFloorPips(ctx, run, 70);
  const left = PANEL.x + 16;
  const inner = PANEL.width - 32;

  // The map.
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 15px ${SANS}`;
  ctx.fillText('MAP OF THE FLOOR', left, 122);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fc4ff';
  ctx.fillText(`${Math.round(counts.mapped * 100)}% charted`, left + inner, 122);
  ctx.textAlign = 'left';
  const ratio = run.level.h / run.level.w;
  const mapBox = { x: left + 6, y: 136, w: inner - 12, h: Math.min(214, (inner - 12) * ratio) };
  drawParchmentMap(ctx, run, mapBox, time);
  let y = mapBox.y + mapBox.h + 34;

  // Oil.
  const share = Math.max(0, run.oil) / run.maxOil;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 15px ${SANS}`;
  ctx.fillText('LANTERN OIL', left, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = share < 0.25 ? '#ff7a5a' : PALETTE.flame;
  ctx.font = `bold 20px ${SANS}`;
  ctx.fillText(`${Math.max(0, Math.round(run.oil))}`, left + inner - 52, y + 1);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `14px ${SANS}`;
  ctx.fillText(`/ ${run.maxOil}`, left + inner, y);
  ctx.textAlign = 'left';
  y += 10;
  ctx.fillStyle = '#231a26';
  roundRect(ctx, left, y, inner, 22, 6);
  ctx.fill();
  const fill = ctx.createLinearGradient(left, 0, left + inner, 0);
  fill.addColorStop(0, '#b4421c');
  fill.addColorStop(1, '#ffc35a');
  ctx.fillStyle = share < 0.25 && Math.sin(time * 8) > 0 ? '#ff5a3a' : fill;
  roundRect(ctx, left + 2, y + 2, Math.max(0, (inner - 4) * share), 18, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let k = 1; k < 10; k += 1) ctx.fillRect(left + (inner * k) / 10, y + 2, 1, 18);
  y += 40;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `13px ${SANS}`;
  ctx.fillText(`light ${lightRadius(run).toFixed(1)} tiles · 1 oil a step · flask +${LANTERN.flaskOil}`, left, y);
  y += 16;

  // Tools.
  const cardW = (inner - 16) / 3;
  ['ember', 'flare', 'wisp'].forEach((name, k) => {
    const x = left + k * (cardW + 8);
    const n = run.tools[name];
    const color = name === 'ember' ? PALETTE.ember : name === 'flare' ? PALETTE.gold : PALETTE.wisp;
    ctx.fillStyle = n > 0 ? '#221a26' : '#151018';
    roundRect(ctx, x, y, cardW, 92, 10);
    ctx.fill();
    ctx.strokeStyle = n > 0 ? color : '#3a3040';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawToolIcon(ctx, name, x + 28, y + 30, n > 0 ? color : '#4a4050', time);
    ctx.fillStyle = n > 0 ? PALETTE.text : '#5a5060';
    ctx.font = `bold 26px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(`×${n}`, x + cardW - 10, y + 40);
    ctx.textAlign = 'left';
    ctx.font = `bold 14px ${SANS}`;
    ctx.fillText(TOOLS[name].label, x + 10, y + 68);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `11px ${SANS}`;
    ctx.fillText(TOOLS[name].blurb, x + 10, y + 84);
    ctx.fillStyle = color;
    roundRect(ctx, x + cardW - 26, y + 56, 18, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#120d14';
    ctx.font = `bold 12px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(TOOLS[name].key, x + cardW - 17, y + 70);
    ctx.textAlign = 'left';
    hits.push({ x, y, w: cardW, h: 92, action: name });
  });
  y += 116;

  // What the floor holds.
  const gloamsAwake = run.gloams.filter((g) => g.rest <= 0).length;
  const rows = [
    ['Oil flasks found', `${counts.flasksTaken} / ${counts.flasks}`, PALETTE.flame],
    ['Dead ends met (frost)', `${counts.endsSeen} / ${counts.ends}`, '#bfe6ff'],
    ['Gloams awake · oil drunk', run.level.spec.gloams ? `${gloamsAwake} · ${run.drained}` : 'none', PALETTE.gloam],
    ['Steps saved by embers', `${run.saved}`, PALETTE.ember],
    ['Cracked walls found', `${counts.cracksSeen} / ${counts.cracks}`, PALETTE.ember],
    ['Draft toward the exit', run.level.spec.draft ? `${Math.round(run.level.spec.draft * 100)}%` : 'still air', PALETTE.text],
  ];
  for (const [name, value, color] of rows) {
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `14px ${SANS}`;
    ctx.fillText(name, left, y);
    ctx.fillStyle = color;
    ctx.font = `bold 15px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(value, left + inner, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(left, y + 7, inner, 1);
    y += 25;
  }
  ctx.fillStyle = '#6f6375';
  ctx.font = `12px ${SANS}`;
  ctx.fillText('Arrows/WASD move · click a mapped tile to walk', left, PANEL.height - 30);
  ctx.fillText('right-click a wall to burn · Esc pause · M mute', left, PANEL.height - 13);
}

/** Small emblem for each tool card. */
export function drawToolIcon(ctx, name, x, y, color, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  if (name === 'ember') {
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(13, -2, 8, 10);
    ctx.quadraticCurveTo(0, 16, -8, 10);
    ctx.quadraticCurveTo(-13, -2, 0, -16);
    ctx.fill();
    ctx.fillStyle = '#ffe0a0';
    ctx.beginPath();
    ctx.arc(0, 5, 4 + Math.sin(time * 9), 0, Math.PI * 2);
    ctx.fill();
  } else if (name === 'flare') {
    for (let k = 0; k < 8; k += 1) {
      const a = (k * Math.PI) / 4 + time * 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
      ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(-14, 10);
    ctx.quadraticCurveTo(-4, -14, 12, -6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(12, -6, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
