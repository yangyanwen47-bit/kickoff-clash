// All canvas drawing: the pitch, the players, the ball, the particles, the HUD
// and every screen (title, kickoff, goal, full-time, paused). Nothing here
// touches game state; it only paints what the match holds.
import { CENTER, GOAL, PITCH, TEAMS, VIEW } from './config.js';
import { clockText, resultText } from './match.js';
import { ballSpeed } from './ball.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Surround.
  ctx.fillStyle = '#175c2e';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Mow stripes.
  const stripeW = PITCH.width / 10;
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
  }
  // Lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTER.x, PITCH.y);
  ctx.lineTo(CENTER.x, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 70, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 3, 0, Math.PI * 2);
  ctx.fill();
  // Penalty and goal boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0, CENTER.y - 130, 110 * dir, 260);
    ctx.strokeRect(x0, CENTER.y - 75, 55 * dir, 150);
    ctx.beginPath();
    ctx.arc(x0 + 78 * dir, CENTER.y, 3, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let y = GOAL.mouthTop; y <= GOAL.mouthBottom; y += 12) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + GOAL.depth, y);
      ctx.stroke();
    }
    for (let x = x0; x <= x0 + GOAL.depth; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, GOAL.mouthTop);
      ctx.lineTo(x, GOAL.mouthBottom);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    for (const py of [GOAL.mouthTop, GOAL.mouthBottom]) {
      ctx.beginPath();
      ctx.arc(gx, py, GOAL.postRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayers(ctx, match) {
  for (const p of match.players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + p.radius * 0.8, p.radius, p.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player ring.
    if (match.activeBlue === p && match.phase !== 'title') {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.angle) * (p.radius + 3), p.y + Math.sin(p.angle) * (p.radius + 3));
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Stamina bar above the controlled player (and any sprinter).
    if ((match.activeBlue === p || p.sprinting) && match.phase !== 'title') {
      const w = 28;
      const x = p.x - w / 2;
      const y = p.y - p.radius - 11;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = p.stamina > 30 ? '#7ee787' : '#ffb020';
      ctx.fillRect(x, y, w * (p.stamina / 100), 4);
    }
  }
}

function drawBall(ctx, match) {
  const ball = match.ball;
  // Trail.
  for (let i = 0; i < ball.trail.length; i += 1) {
    const t = ball.trail[i];
    const a = (i / ball.trail.length) * 0.25;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 4 + (i / ball.trail.length) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow stays on the ground; the ball rises above it on shots.
  const lift = ball.z * 26;
  const scale = 1 + ball.z * 0.3;
  ctx.fillStyle = `rgba(0,0,0,${(0.3 * (1 - ball.z * 0.6)).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, 7 * scale, 3 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, 7 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x - 2, ball.y - lift - 1, 1.8 * scale, 0, Math.PI * 2);
  ctx.arc(ball.x + 2.5, ball.y - lift + 2, 1.5 * scale, 0, Math.PI * 2);
  ctx.arc(ball.x + 1, ball.y - lift - 3, 1.4 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, match) {
  for (const pt of match.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.life * 0.1);
    ctx.globalAlpha = Math.min(1, pt.life / 40);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHUD(ctx, match) {
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(10,20,14,0.72)';
  roundRect(ctx, cx - 190, 8, 380, 46, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.blue.light;
  ctx.fillText('BLU', cx - 128, 25);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${match.score.blue} - ${match.score.red}`, cx, 25);
  ctx.fillStyle = TEAMS.red.light;
  ctx.fillText('RED', cx + 128, 25);
  ctx.fillStyle = '#cfe8d4';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${clockText(match)}   ·   first to 3`, cx, 43);
}

function drawBanner(ctx, title, sub, scale) {
  ctx.save();
  ctx.translate(VIEW.width / 2, 250);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, 0, 0);
  ctx.shadowBlur = 0;
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(sub, 0, 48);
  }
  ctx.restore();
}

function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(8,16,10,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, match) {
  dim(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('KICKOFF CLASH', VIEW.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('2-minute 5v5 arcade soccer  ·  first to 3 wins', VIEW.width / 2, 195);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = TEAMS.blue.light;
  ctx.fillText('BLUE COMETS', VIEW.width / 2 - 130, 235);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', VIEW.width / 2, 235);
  ctx.fillStyle = TEAMS.red.light;
  ctx.fillText('RED ROCKETS', VIEW.width / 2 + 130, 235);
  ctx.fillStyle = '#d7e8db';
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'Move: WASD or arrow keys      Sprint: hold C',
    'Pass: Space or X  (click to pass toward the pointer)',
    'Shoot: Shift or Z      Pause: P',
    'You control the blue player nearest the ball.',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW.width / 2, 290 + i * 26);
  });
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press SPACE or click to kick off', VIEW.width / 2, 430);
}

function drawFulltime(ctx, match) {
  dim(ctx, 0.6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const color = match.winner === 'blue' ? '#ffd23f' : match.winner === 'red' ? '#ff8a70' : '#ffffff';
  ctx.fillStyle = color;
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(resultText(match), VIEW.width / 2, 200);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`Blue Comets  ${match.score.blue} - ${match.score.red}  Red Rockets`, VIEW.width / 2, 265);
  ctx.fillStyle = '#d7e8db';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Full time — 2 minutes, first to 3.', VIEW.width / 2, 310);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('Press SPACE to play again', VIEW.width / 2, 380);
}

export function createRenderer(canvas) {
  let scale = 1;
  let ox = 0;
  let oy = 0;
  // A few static crowd specks in the surround, for life.
  const crowd = [];
  for (let i = 0; i < 260; i += 1) {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * VIEW.width;
      y = Math.random() * 56;
    } else if (edge === 1) {
      x = Math.random() * VIEW.width;
      y = VIEW.height - Math.random() * 28;
    } else if (edge === 2) {
      x = Math.random() * 22;
      y = Math.random() * VIEW.height;
    } else {
      x = VIEW.width - Math.random() * 22;
      y = Math.random() * VIEW.height;
    }
    crowd.push({ x, y, color: ['#ffd23f', '#ff8a70', '#8fc0f5', '#ffffff', '#a5d6a7'][i % 5] });
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    scale = Math.min(w / VIEW.width, h / VIEW.height) * dpr;
    ox = (canvas.width - VIEW.width * scale) / 2;
    oy = (canvas.height - VIEW.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function draw(match, screenOverride) {
    const ctx = canvas.getContext('2d');
    const screen = screenOverride ?? match.phase;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d1a10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    drawPitch(ctx);
    for (const c of crowd) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(c.x, c.y, 3, 3);
    }
    ctx.globalAlpha = 1;
    drawGoals(ctx);
    drawPlayers(ctx, match);
    drawBall(ctx, match);
    drawParticles(ctx, match);
    drawHUD(ctx, match);

    if (screen === 'title') drawTitle(ctx, match);
    else if (screen === 'kickoff') {
      drawBanner(ctx, 'KICK OFF', match.kickoffTeam === 'blue' ? 'Blue Comets to start' : 'Red Rockets to start', 0.6);
    } else if (screen === 'goal') {
      const grow = Math.min(1, match.phaseT / 18);
      drawBanner(ctx, 'GOAL!', match.goalText, 0.7 + 0.3 * grow);
    } else if (screen === 'fulltime') drawFulltime(ctx, match);
    else if (screen === 'paused') {
      dim(ctx, 0.5);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.fillText('PAUSED', VIEW.width / 2, 280);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText('Press P to resume', VIEW.width / 2, 325);
    }
    if (match.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${(match.flash * 0.35).toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  return { draw };
}
