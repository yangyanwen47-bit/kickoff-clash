// The players: creation, movement with stamina, tackling, passing and shooting.
import { BALL, PLAYER, TEAMS } from './config.js';
import { clampToPitch, formation } from './pitch.js';
import { ballSpeed, farCorner, kickBall } from './ball.js';

let nextId = 1;

export function createPlayers() {
  const players = [];
  for (const team of ['blue', 'red']) {
    const spots = formation(team);
    spots.forEach((spot, i) => {
      players.push({
        id: nextId++,
        team,
        role: spot.role,
        num: i + 1,
        radius: PLAYER.radius,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        angle: team === 'blue' ? 0 : Math.PI,
        stamina: 100,
        sprinting: false,
        hasBall: false,
        stealCd: 0,
        distributeT: 0,
        targetX: spot.x,
        targetY: spot.y,
      });
    });
  }
  return players;
}

export function resetPositions(players, kickoffTeam) {
  for (const team of ['blue', 'red']) {
    const spots = formation(team);
    const teamPlayers = players.filter((p) => p.team === team);
    teamPlayers.forEach((p, i) => {
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.vx = 0;
      p.vy = 0;
      p.angle = team === 'blue' ? 0 : Math.PI;
      p.stamina = 100;
      p.sprinting = false;
      p.hasBall = false;
      p.stealCd = 0;
      p.distributeT = 0;
    });
  }
  // The kicking team's forward starts on the ball.
  const fw = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (fw) fw.hasBall = true;
  return fw;
}

/** Steer a player toward (tx, ty). Sprinting drains stamina; jogging restores it. */
export function moveToward(player, tx, ty, sprint, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    player.vx = 0;
    player.vy = 0;
    player.sprinting = false;
    player.stamina = Math.min(100, player.stamina + PLAYER.staminaRecover);
    return;
  }
  const wantSprint = sprint && player.stamina > 5;
  // Dribbling the ball is slower than running free.
  const dribble = player.hasBall ? 0.85 : 1;
  const speed = PLAYER.speed * (wantSprint ? PLAYER.sprintMultiplier : 1)
    * (0.7 + 0.3 * (player.stamina / 100)) * dribble;
  const step = Math.min(dist, speed);
  player.vx = (dx / dist) * step;
  player.vy = (dy / dist) * step;
  player.x += player.vx;
  player.y += player.vy;
  player.angle = Math.atan2(player.vy, player.vx);
  player.sprinting = wantSprint;
  if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain);
  else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRecover);
  const clamped = clampToPitch(player.x, player.y, PLAYER.radius);
  player.x = clamped.x;
  player.y = clamped.y;
}

/** Gently push overlapping players apart so they never stack. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** The ball carrier for a team, or null. */
export function carrierOf(players, team) {
  return players.find((p) => p.team === team && p.hasBall) ?? null;
}

/** Nearest player of a team to a point. */
export function nearestTo(players, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Tackling and loose-ball capture. Returns 'steal' | 'capture' | null.
 * A defender touching the carrier has a small chance per step to win it; a loose
 * ball slow enough is trapped by the first player close enough.
 */
export function resolveBallContacts(match) {
  const { ball, players, time, rng } = match;
  if (ball.owner) {
    const carrier = ball.owner;
    for (const p of players) {
      if (p.team === carrier.team) continue;
      if (p.stealCd > 0) continue;
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      if (d < PLAYER.tackleRadius + 2) {
        if (rng.next() < PLAYER.tackleChance) {
          carrier.hasBall = false;
          ball.owner = null;
          kickBall(ball, p.x - carrier.x, p.y - carrier.y, 2.5);
          p.stealCd = 30;
          return 'steal';
        }
        p.stealCd = 12;
      }
    }
    return null;
  }
  // Loose ball: trap it if it is slow, deflect it off a player if it is fast.
  // The intended receiver traps even a firm pass; nobody deflects it during
  // the grace window right after a kick (so a shot is not blocked by its
  // own shooter's pressers).
  const speed = ballSpeed(ball);
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d > PLAYER.radius + BALL.radius + 4) continue;
    const trapSpeed = p === ball.intendedReceiver ? 9.5 : BALL.captureMaxSpeed;
    if (speed < trapSpeed) {
      p.hasBall = true;
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      ball.intendedReceiver = null;
      if (p.role === 'GK') p.distributeT = 45; // keeper holds it, then plays it out
      return 'capture';
    }
    if (ball.graceT > 0) continue;
    if (ball.lastHit !== p.id || time - ball.lastHitT > 8) {
      // A fast ball bounces off a body and loses half its pace.
      const nx = (ball.x - p.x) / (d || 1);
      const ny = (ball.y - p.y) / (d || 1);
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        if (p.role === 'GK' && speed > 7) match.events.push('save');
        ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
      }
      ball.lastHit = p.id;
      ball.lastHitT = time;
    }
  }
  return null;
}

/** Pick the best teammate to pass to, in roughly the wanted direction. */
export function choosePassTarget(match, passer, dirX, dirY) {
  const mates = match.players.filter((p) => p.team === passer.team && p !== passer);
  let best = null;
  let bestScore = -Infinity;
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  for (const mate of mates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 20) continue;
    const align = (dx * nx + dy * ny) / dist; // 1 = straight that way
    if (align < -0.2) continue;
    // How open is this mate? Distance to the nearest opponent.
    let nearestOpp = Infinity;
    for (const opp of match.players) {
      if (opp.team === passer.team) continue;
      nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }
    const forward = (mate.x - passer.x) * TEAMS[passer.team].attack;
    const score = align * 2 + Math.min(nearestOpp, 160) / 80 + forward / 200 - dist / 600;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function doPass(match, passer, dirX, dirY) {
  const target = choosePassTarget(match, passer, dirX, dirY);
  if (!target) return false;
  return passToTeammate(match, passer, target);
}

/** Pass straight to a named teammate (a lay-off, any direction). */
export function passToTeammate(match, passer, target) {
  // Lead the receiver a little so the ball meets them running.
  const lead = 0.35;
  const tx = target.x + target.vx * lead * 30 - passer.x;
  const ty = target.y + target.vy * lead * 30 - passer.y;
  passer.hasBall = false;
  kickBall(match.ball, tx, ty, BALL.passSpeed);
  match.ball.intendedReceiver = target;
  match.events.push('kick');
  return true;
}

/** The teammate with the most space around them (for a lay-off under pressure). */
export function mostOpenMate(match, passer) {
  let best = null;
  let bestSpace = -Infinity;
  for (const mate of match.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dist = Math.hypot(mate.x - passer.x, mate.y - passer.y);
    if (dist < 20) continue;
    let nearestOpp = Infinity;
    for (const opp of match.players) {
      if (opp.team === passer.team) continue;
      nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }
    const space = Math.min(nearestOpp, 200) - dist;
    if (space > bestSpace) {
      bestSpace = space;
      best = mate;
    }
  }
  return best;
}

export function doShoot(match, shooter) {
  const keeper = match.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  const aim = farCorner(shooter.team, keeper ? keeper.y : 314, match.rng);
  // Shots are not perfect: a little error, so some go at the keeper or wide.
  aim.y += match.rng.range(-18, 18);
  shooter.hasBall = false;
  kickBall(match.ball, aim.x - shooter.x, aim.y - shooter.y, BALL.shotSpeed, 0.14);
  match.events.push('kick');
  return true;
}
