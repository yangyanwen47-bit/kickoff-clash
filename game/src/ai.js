// Team AI: the carrier dribbles, passes under pressure and shoots in range;
// teammates make runs and support; defenders press and hold goal-side shape;
// keepers track the ball, collect slow balls and play it out after a catch.
import { CENTER, GOAL, PITCH } from './config.js';
import { goalFor, homeSpot, ownGoalFor } from './pitch.js';
import { ballSpeed } from './ball.js';
import { carrierOf, choosePassTarget, doPass, doShoot, mostOpenMate, moveToward, nearestTo, passToTeammate } from './players.js';

const SHOOT_RANGE = 220;
const PRESS_DIST = 30; // only look to pass when a defender is really this close

function nearestOpponent(match, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team === team) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return { player: best, dist: bestD };
}

function driveCarrier(match, p) {
  const goal = goalFor(p.team);
  const gy = (goal.mouthTop + goal.mouthBottom) / 2;
  const dist = Math.hypot(goal.x - p.x, gy - p.y);
  const { player: opp, dist: oppD } = nearestOpponent(match, p.team, p.x, p.y);
  if (dist < SHOOT_RANGE) {
    doShoot(match, p);
    return;
  }
  if (oppD < PRESS_DIST) {
    // Pass, but only to a teammate who is actually open ahead; a pressured
    // carrier does not just hoof it away.
    const target = choosePassTarget(match, p, goal.x - p.x, gy - p.y);
    if (target) {
      let nearestOpp = Infinity;
      for (const o of match.players) {
        if (o.team === p.team) continue;
        nearestOpp = Math.min(nearestOpp, Math.hypot(o.x - target.x, o.y - target.y));
      }
      if (nearestOpp > 45 || oppD < 24) {
        if (passToTeammate(match, p, target)) return;
      }
    }
    // No forward pass and about to be tackled: a short lay-off to the most
    // open nearby teammate.
    if (oppD < 24) {
      const mate = mostOpenMate(match, p);
      if (mate && Math.hypot(mate.x - p.x, mate.y - p.y) < 130) {
        if (passToTeammate(match, p, mate)) return;
      }
    }
  }
  // Dribble at the goal, steering hard around the nearest defender.
  let tx = goal.x;
  let ty = gy;
  if (opp && oppD < 100) {
    const px = -(opp.y - p.y);
    const py = opp.x - p.x;
    const pl = Math.hypot(px, py) || 1;
    tx = goal.x + (px / pl) * 90;
    ty = gy + (py / pl) * 90;
  }
  moveToward(p, tx, ty, dist > 120 && oppD > 70);
}

function supportRun(match, p, carrier) {
  const goal = goalFor(p.team);
  if (p.role === 'FW') {
    // The forward makes a run ahead of the ball, toward goal.
    const tx = match.ball.x + (goal.x - match.ball.x) * 0.35;
    const ty = Math.min(PITCH.y + PITCH.height - 30, Math.max(PITCH.y + 30, match.ball.y + (p.num % 2 === 0 ? -60 : 60)));
    moveToward(p, tx, ty, false);
    return;
  }
  const home = homeSpot(p, match.ball.x);
  moveToward(p, home.x, home.y, false);
}

function defendRun(match, p, oppCarrier, pressers) {
  if (pressers.has(p)) {
    // Press the carrier, cutting off their path to goal.
    const lead = 0.25;
    const tx = oppCarrier.x + oppCarrier.vx * lead * 30;
    const ty = oppCarrier.y + oppCarrier.vy * lead * 30;
    moveToward(p, tx, ty, true);
    return;
  }
  // Everyone else drops goal-side, between the ball and their own goal.
  const ownGoal = ownGoalFor(p.team);
  const gy = (ownGoal.mouthTop + ownGoal.mouthBottom) / 2;
  const tx = ownGoal.x + (match.ball.x - ownGoal.x) * 0.45;
  const spread = p.role === 'DF' ? (p.num % 2 === 0 ? -80 : 80) : 0;
  const ty = Math.min(PITCH.y + PITCH.height - 30, Math.max(PITCH.y + 30, gy + spread * 0.6 + (match.ball.y - gy) * 0.3));
  moveToward(p, tx, ty, false);
}

function updateKeeper(match, gk) {
  const ownGoal = ownGoalFor(gk.team);
  const ball = match.ball;
  if (gk.hasBall) {
    gk.distributeT -= 1;
    if (gk.distributeT <= 0) {
      const df = match.players.find((m) => m.team === gk.team && m.role === 'DF');
      if (df) doPass(match, gk, df.x - gk.x, df.y - gk.y);
      else gk.distributeT = 30;
    }
    return;
  }
  if (!ball.owner && ballSpeed(ball) < 4 && Math.hypot(ball.x - gk.x, ball.y - gk.y) < 70) {
    moveToward(gk, ball.x, ball.y, true);
    return;
  }
  const inset = gk.team === 'blue' ? 16 : -16;
  const tx = ownGoal.x + inset;
  const far = Math.abs(ball.x - ownGoal.x) > 320;
  // Reaction lag: the keeper tracks where the ball was ~10 steps ago, so a
  // well-placed shot to the far corner beats them; a shot at them is saved.
  const lagY = match.ballYHist.length > 0 ? match.ballYHist[0] : ball.y;
  const tracked = Math.min(GOAL.mouthBottom - 12, Math.max(GOAL.mouthTop + 12, lagY));
  let ty = far ? tracked * 0.6 + CENTER.y * 0.4 : tracked;
  // A shot incoming: dive at the ball's current line, fast but late.
  const towardGoal = (gk.team === 'blue' && ball.vx < 0) || (gk.team === 'red' && ball.vx > 0);
  if (!ball.owner && ballSpeed(ball) > 8 && towardGoal && Math.abs(ball.x - ownGoal.x) < 420) {
    moveToward(gk, tx, ball.y, true);
    return;
  }
  moveToward(gk, tx, ty, false);
}

/** Drive every player of `team` except `controlled` (the human's player, or null). */
export function updateTeamAI(match, team, controlled) {
  const ours = match.players.filter((p) => p.team === team);
  const carrier = carrierOf(match.players, team);
  const oppCarrier = carrierOf(match.players, team === 'blue' ? 'red' : 'blue');
  const gk = ours.find((p) => p.role === 'GK');
  if (gk && gk !== controlled) updateKeeper(match, gk);

  // The two closest outfielders to the ball carrier press it.
  let pressers = new Set();
  if (oppCarrier) {
    const sorted = ours
      .filter((p) => p.role !== 'GK' && p !== controlled)
      .sort((a, b) => Math.hypot(a.x - oppCarrier.x, a.y - oppCarrier.y) - Math.hypot(b.x - oppCarrier.x, b.y - oppCarrier.y));
    pressers = new Set(sorted.slice(0, 2));
  }
  // The closest outfielder to a loose ball chases it.
  let chaser = null;
  if (!carrier && !oppCarrier && !match.ball.owner) {
    const sorted = ours
      .filter((p) => p.role !== 'GK' && p !== controlled)
      .sort((a, b) => Math.hypot(a.x - match.ball.x, a.y - match.ball.y) - Math.hypot(b.x - match.ball.x, b.y - match.ball.y));
    chaser = sorted[0] ?? null;
  }

  for (const p of ours) {
    if (p === controlled || p.role === 'GK') continue;
    if (p.hasBall) {
      driveCarrier(match, p);
    } else if (carrier) {
      supportRun(match, p, carrier);
    } else if (oppCarrier) {
      defendRun(match, p, oppCarrier, pressers);
    } else if (chaser === p) {
      const lead = 0.3;
      moveToward(p, match.ball.x + match.ball.vx * lead * 30, match.ball.y + match.ball.vy * lead * 30, true);
    } else {
      const home = homeSpot(p, match.ball.x);
      moveToward(p, home.x, home.y, false);
    }
  }
}
