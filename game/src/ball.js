// The ball: friction, wall and post bounces, goal detection, and the little
// "rise" a shot gets (purely visual: the ball draws higher than its shadow).
import { BALL, CENTER, GOAL, PITCH } from './config.js';
import { goalFor, inGoalMouth, postCircles } from './pitch.js';

export function createBall() {
  return {
    x: CENTER.x,
    y: CENTER.y,
    z: 0, // height above the pitch, 0..1
    vz: 0,
    vx: 0,
    vy: 0,
    owner: null, // the player object dribbling it, or null while it is loose
    trail: [], // recent {x, y} for the motion trail
    lastHit: null,
    lastHitT: -99,
    intendedReceiver: null, // the teammate a pass was aimed at; they trap it firmly
    graceT: 0, // steps after a kick during which nobody deflects the ball
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function kickBall(ball, dx, dy, speed, rise = 0) {
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.owner = null;
  ball.intendedReceiver = null;
  ball.graceT = 12;
  if (rise > 0) {
    ball.vz = rise;
    ball.z = Math.max(ball.z, 0.05);
  }
}

/** Step the ball one frame. Returns 'blue' or 'red' when a goal is scored, else null. */
export function stepBall(ball, time, rng) {
  if (ball.owner) {
    // Dribbling: glued just ahead of the carrier's facing direction.
    const p = ball.owner;
    const fx = Math.cos(p.angle);
    const fy = Math.sin(p.angle);
    ball.x = p.x + fx * (p.radius + BALL.radius + 2);
    ball.y = p.y + fy * (p.radius + BALL.radius + 2);
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
  } else {
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.vx *= BALL.friction;
    ball.vy *= BALL.friction;
    if (ball.graceT > 0) ball.graceT -= 1;
    if (Math.abs(ball.vx) < 0.05) ball.vx = 0;
    if (Math.abs(ball.vy) < 0.05) ball.vy = 0;
    // Rise and fall.
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz;
      ball.vz -= 0.008;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // Off the touchlines (top and bottom) it bounces back in, arcade style.
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy);
    } else if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy);
    }
    // Goals first: the ball's centre crossing the goal line inside the mouth
    // is a goal, checked before any bounce, so a shot on target is never
    // bounced back. Left goal is blue's own goal (red attacks it), right
    // goal is red's.
    if (ball.x > PITCH.x + PITCH.width && inGoalMouth(ball.y)) return 'blue';
    if (ball.x < PITCH.x && inGoalMouth(ball.y)) return 'red';
    // Behind the goal line but outside the mouth: bounce back in.
    if (ball.x < PITCH.x + BALL.radius && !inGoalMouth(ball.y)) {
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x > PITCH.x + PITCH.width - BALL.radius && !inGoalMouth(ball.y)) {
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx);
    }
    // Off the posts.
    for (const post of postCircles()) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const d = Math.hypot(dx, dy);
      const min = BALL.radius + GOAL.postRadius;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
        }
        ball.x = post.x + nx * min;
        ball.y = post.y + ny * min;
      }
    }
  }
  // Trail for the renderer.
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 12) ball.trail.shift();
  return null;
}

/** Where a shot should aim: the corner of the target goal farthest from its keeper. */
export function farCorner(team, keeperY, rng) {
  const goal = goalFor(team);
  const topGap = Math.abs(keeperY - (goal.mouthTop + 14));
  const bottomGap = Math.abs(keeperY - (goal.mouthBottom - 14));
  const aimY = topGap > bottomGap
    ? goal.mouthTop + 14 + rng.range(-4, 4)
    : goal.mouthBottom - 14 + rng.range(-4, 4);
  return { x: goal.x, y: aimY };
}

export function keeperOf(match, team) {
  return match.players.find((p) => p.team === team && p.role === 'GK');
}
