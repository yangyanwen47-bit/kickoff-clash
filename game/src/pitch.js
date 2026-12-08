// Pitch geometry: goals, formations and the places a kickoff resets to.
// Blue attacks to the right (+x), red attacks to the left (-x).
import { CENTER, GOAL, PITCH } from './config.js';

export const GOALS = {
  left: { x: PITCH.x, mouthTop: GOAL.mouthTop, mouthBottom: GOAL.mouthBottom, attackDir: -1 },
  right: { x: PITCH.x + PITCH.width, mouthTop: GOAL.mouthTop, mouthBottom: GOAL.mouthBottom, attackDir: 1 },
};

export function goalFor(team) {
  return team === 'blue' ? GOALS.right : GOALS.left;
}

export function ownGoalFor(team) {
  return team === 'blue' ? GOALS.left : GOALS.right;
}

/** The four goal-post circles, used for ball bounces. */
export function postCircles() {
  return [
    { x: GOALS.left.x, y: GOAL.mouthTop },
    { x: GOALS.left.x, y: GOAL.mouthBottom },
    { x: GOALS.right.x, y: GOAL.mouthTop },
    { x: GOALS.right.x, y: GOAL.mouthBottom },
  ];
}

/** Kickoff formation spots for one team (5v5: GK, 2 defenders, midfielder, forward). */
export function formation(team) {
  const dir = team === 'blue' ? 1 : -1;
  const gx = team === 'blue' ? PITCH.x + 40 : PITCH.x + PITCH.width - 40;
  const spots = [
    { role: 'GK', x: gx, y: CENTER.y },
    { role: 'DF', x: CENTER.x - dir * 230, y: CENTER.y - 120 },
    { role: 'DF', x: CENTER.x - dir * 230, y: CENTER.y + 120 },
    { role: 'MF', x: CENTER.x - dir * 60, y: CENTER.y },
    { role: 'FW', x: CENTER.x + dir * 110, y: CENTER.y },
  ];
  return spots;
}

/** The home spot a player drifts back toward when nothing else calls them. */
export function homeSpot(player, ballX) {
  const base = formation(player.team).find((s) => s.role === player.role);
  if (!base) return { x: player.x, y: player.y };
  // The whole shape shifts toward the ball a little, as a real team does.
  const shift = (ballX - CENTER.x) * 0.3;
  return { x: base.x + shift, y: base.y };
}

export function clampToPitch(x, y, radius) {
  return {
    x: Math.min(PITCH.x + PITCH.width - radius, Math.max(PITCH.x + radius, x)),
    y: Math.min(PITCH.y + PITCH.height - radius, Math.max(PITCH.y + radius, y)),
  };
}

export function inGoalMouth(y) {
  return y > GOAL.mouthTop && y < GOAL.mouthBottom;
}
