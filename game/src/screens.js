// The screens around play: the title (the descent's six floors laid out with what makes each one
// harder), the pause veil, and the results panel that replaces the ledger when a floor is cleared
// (stars, time and steps against par, your path against the shortest) or the run is complete
// (splits for every floor and the run's totals).
import { FLOORS, PALETTE, PANEL, VIEW } from './config.js';
import { drawFloorPips, drawPanelFrame, formatClock, SANS, SERIF } from './render-hud.js';
import { roundRect } from './render-maze.js';

export function drawTitle(ctx, time, best, hits) {
  const veil = ctx.createRadialGradient(VIEW.width / 2, 380, 80, VIEW.width / 2, 380, 620);
  veil.addColorStop(0, 'rgba(8,6,12,0.72)');
  veil.addColorStop(1, 'rgba(4,3,8,0.92)');
  ctx.fillStyle = veil;
  ctx.fillRect(VIEW.x, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,60,0.8)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 84px ${SERIF}`;
  ctx.fillText('LANTERNWICK', VIEW.width / 2, 230);
  ctx.restore();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `italic 26px ${SERIF}`;
  ctx.fillText('Your light is your clock: every step burns oil.', VIEW.width / 2, 280);
  const rules = [
    ['◆', PALETTE.exit, 'Reach the teal Wick Gate on each of six floors, against one run clock'],
    ['❄', '#bfe6ff', 'Frost on the flagstones means a dead end ahead: turn back early'],
    ['⚱', PALETTE.flame, 'Flasks refill the lantern; a gloam’s touch drinks it'],
    ['✦', PALETTE.ember, 'Ember burns a wall, Flare maps the area, Wisp traces the way'],
  ];
  ctx.font = `19px ${SANS}`;
  rules.forEach(([icon, color, text], k) => {
    const y = 350 + k * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.font = `bold 22px ${SANS}`;
    ctx.fillText(icon, 150, y);
    ctx.fillStyle = '#e6dccb';
    ctx.font = `19px ${SANS}`;
    ctx.fillText(text, 186, y);
  });
  ctx.textAlign = 'center';
  const pulse = 0.65 + Math.sin(time * 3) * 0.35;
  ctx.fillStyle = `rgba(255,209,102,${pulse})`;
  roundRect(ctx, VIEW.width / 2 - 210, 540, 420, 60, 30);
  ctx.fill();
  ctx.fillStyle = '#1a1010';
  ctx.font = `bold 24px ${SANS}`;
  ctx.fillText('Press Space or click to descend', VIEW.width / 2, 579);
  hits.push({ x: VIEW.width / 2 - 210, y: 540, w: 420, h: 60, action: 'confirm' });
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `16px ${SANS}`;
  ctx.fillText(best ? `Best run ${formatClock(best.time)} · ${best.stars} of ${FLOORS.length * 3} stars` : 'No run finished yet: 6 floors, 18 stars to earn', VIEW.width / 2, 640);
  ctx.fillText('Arrows / WASD move · click to walk · Q Ember · F Flare · E Wisp · Esc pause', VIEW.width / 2, 668);

  drawPanelFrame(ctx);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 15px ${SANS}`;
  ctx.fillText('THE DESCENT · SIX FLOORS', PANEL.x + 20, 72);
  FLOORS.forEach((f, k) => {
    const y = 92 + k * 114;
    const x = PANEL.x + 16;
    ctx.fillStyle = k % 2 ? '#1c1520' : '#211926';
    roundRect(ctx, x, y, PANEL.width - 32, 104, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 28px ${SERIF}`;
    ctx.fillText(`${k + 1}`, x + 12, y + 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${SERIF}`;
    ctx.fillText(f.name, x + 42, y + 26);
    ctx.fillStyle = k === 0 ? PALETTE.exit : PALETTE.ember;
    ctx.font = `bold 14px ${SANS}`;
    ctx.fillText(`${k === 0 ? 'Start' : 'New'}: ${f.twist}`, x + 42, y + 46);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `13px ${SANS}`;
    ctx.fillText(`${f.cols * 2 + 1}×${f.rows * 2 + 1} tiles · oil ×${f.oil} · ${f.flasks} flasks · ${Math.round(f.braid * 100)}% loops`, x + 42, y + 66);
    ctx.fillText(`gloams ${f.gloams}${f.hunt ? ' (hunting)' : ''} · draft ${f.draft ? `${Math.round(f.draft * 100)}%` : 'none'} · Q${f.ember} F${f.flare} E${f.wisp}`, x + 42, y + 86);
    const bar = (f.cols * f.rows) / (24 * 16);
    ctx.fillStyle = '#3a2c40';
    ctx.fillRect(x + 12, y + 50, 18, 44);
    ctx.fillStyle = PALETTE.flame;
    ctx.fillRect(x + 12, y + 94 - 44 * bar, 18, 44 * bar);
  });
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(5,4,9,0.72)';
  ctx.fillRect(VIEW.x, 64, VIEW.width, VIEW.height - 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 56px ${SERIF}`;
  ctx.fillText('PAUSED', VIEW.width / 2, 380);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `20px ${SANS}`;
  ctx.fillText('Space or click to go on · R to restart the run', VIEW.width / 2, 424);
  ctx.textAlign = 'left';
}

function statRow(ctx, y, name, value, verdict) {
  const left = PANEL.x + 20;
  const right = PANEL.x + PANEL.width - 20;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `15px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(name, left, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = verdict === true ? '#8ff0a4' : verdict === false ? '#ff8a6a' : PALETTE.text;
  ctx.font = `bold 17px ${SANS}`;
  ctx.fillText(value, right, y);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(left, y + 8, right - left, 1);
  ctx.textAlign = 'left';
}

/** The results panel for a cleared floor or, after the sixth, the whole run. */
export function drawResults(ctx, run, time, hits, best) {
  drawPanelFrame(ctx);
  drawFloorPips(ctx, run, 70);
  const split = run.splits[run.splits.length - 1];
  const appear = Math.min(1, run.phaseT * 2.5);
  ctx.save();
  ctx.globalAlpha = appear;
  ctx.textAlign = 'center';
  const mid = PANEL.x + PANEL.width / 2;
  if (run.phase === 'complete') {
    drawRunSummary(ctx, run, mid, best);
    button(ctx, hits, 'Space · a new run, new mazes', time);
  } else {
    ctx.fillStyle = PALETTE.exit;
    ctx.font = `bold 26px ${SERIF}`;
    ctx.fillText(`FLOOR ${split.index + 1} CLEARED`, mid, 140);
    drawStars(ctx, mid, 196, split.stars, run.phaseT);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `13px ${SANS}`;
    ctx.fillText('★ cleared · ★ steps within par · ★ time within par', mid, 236);
    let y = 276;
    statRow(ctx, y, 'Floor time', `${formatClock(split.time)}  /  par ${formatClock(split.parTime)}`, split.time <= split.parTime);
    statRow(ctx, (y += 32), 'Steps', `${split.steps}  /  par ${split.parSteps}`, split.steps <= split.parSteps);
    statRow(ctx, (y += 32), 'Shortest way out', `${split.shortest} steps`);
    statRow(ctx, (y += 32), 'Oil left in the lantern', `${split.oilLeft}`);
    statRow(ctx, (y += 32), 'Floor charted', `${Math.round(split.mapped * 100)}%`);
    statRow(ctx, (y += 32), 'Steps saved by embers', `${split.saved}`);
    statRow(ctx, (y += 32), 'Snuffed out', `${split.snuffs}`, split.snuffs === 0);
    y += 46;
    legend(ctx, PANEL.x + 20, y);
    button(ctx, hits, `Space · descend to Floor ${split.index + 2}`, time);
  }
  ctx.restore();
}

function drawRunSummary(ctx, run, mid, best) {
  const total = run.splits.reduce((n, s) => n + s.time, 0);
  const stars = run.splits.reduce((n, s) => n + s.stars, 0);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 24px ${SERIF}`;
  ctx.fillText('THE LAST WICK IS LIT', mid, 132);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 46px ${SANS}`;
  ctx.fillText(formatClock(total), mid, 184);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `14px ${SANS}`;
  ctx.fillText(`run time · ${run.totalSteps} steps · ${stars} / ${FLOORS.length * 3} stars`, mid, 208);
  const left = PANEL.x + 18;
  let y = 246;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8d7f93';
  ctx.font = `bold 11px ${SANS}`;
  ctx.fillText('FLOOR', left, y);
  ctx.fillText('TIME', left + 158, y);
  ctx.fillText('STEPS/PAR', left + 218, y);
  ctx.fillText('★', left + 296, y);
  run.splits.forEach((s, k) => {
    y += 34;
    ctx.fillStyle = k % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(left - 6, y - 22, PANEL.width - 24, 32);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 15px ${SANS}`;
    ctx.fillText(`${k + 1}`, left, y);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `14px ${SERIF}`;
    ctx.fillText(s.name, left + 16, y);
    ctx.font = `bold 14px ${SANS}`;
    ctx.fillStyle = s.time <= s.parTime ? '#8ff0a4' : PALETTE.text;
    ctx.fillText(formatClock(s.time), left + 158, y);
    ctx.fillStyle = s.steps <= s.parSteps ? '#8ff0a4' : '#ff9a7a';
    ctx.fillText(`${s.steps}/${s.parSteps}`, left + 218, y);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('★'.repeat(s.stars), left + 286, y);
  });
  y += 44;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `14px ${SANS}`;
  const snuffs = run.splits.reduce((n, s) => n + s.snuffs, 0);
  const saved = run.splits.reduce((n, s) => n + s.saved, 0);
  const mapped = run.splits.reduce((n, s) => n + s.mapped, 0) / run.splits.length;
  ctx.fillText(`Snuffed ${snuffs}× · embers saved ${saved} steps`, left, y);
  y += 24;
  ctx.fillText(`${Math.round(mapped * 100)}% of the six floors charted on the way`, left, y);
  y += 24;
  ctx.fillText(best ? `Best run ${formatClock(best.time)} · ${best.stars} stars` : 'First run on record', left, y);
  legend(ctx, left, y + 34);
}

function legend(ctx, x, y) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,190,90,0.95)';
  ctx.fillRect(x, y - 6, 26, 5);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `14px ${SANS}`;
  ctx.fillText('your path', x + 34, y);
  ctx.fillStyle = PALETTE.exit;
  for (let k = 0; k < 4; k += 1) ctx.fillRect(x + 130 + k * 8, y - 6, 4, 4);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('shortest way', x + 168, y);
}

function drawStars(ctx, x, y, stars, t) {
  for (let k = 0; k < 3; k += 1) {
    const pop = Math.min(1, Math.max(0, (t - 0.3 - k * 0.25) * 5));
    const scale = k < stars ? 1 + (1 - pop) * 0.6 : 1;
    ctx.save();
    ctx.translate(x + (k - 1) * 62, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = k < stars && pop > 0 ? PALETTE.gold : '#3a3040';
    ctx.font = `bold 54px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('★', 0, 18);
    ctx.restore();
  }
}

function button(ctx, hits, text, time) {
  const x = PANEL.x + 20;
  const y = PANEL.height - 92;
  const w = PANEL.width - 40;
  ctx.fillStyle = `rgba(255,209,102,${0.75 + Math.sin(time * 3) * 0.25})`;
  roundRect(ctx, x, y, w, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#1a1010';
  ctx.font = `bold 19px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + 33);
  ctx.textAlign = 'left';
  hits.push({ x, y, w, h: 52, action: 'confirm' });
}
