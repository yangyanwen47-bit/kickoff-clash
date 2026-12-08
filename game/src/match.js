// The match: phases (title, kickoff, play, goal, full-time, paused), the clock,
// the score, the active player, and the kickoff reset after each goal.
import { CENTER, GOAL_LINES, MATCH_SECONDS, STEP, TEAMS, WIN_GOALS } from './config.js';
import { createRandom } from './random.js';
import { createBall, stepBall } from './ball.js';
import { carrierOf, createPlayers, doPass, doShoot, moveToward, resetPositions, resolveBallContacts, separatePlayers } from './players.js';
import { updateTeamAI } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_PAUSED = 'paused';

const KICKOFF_STEPS = 50;
const GOAL_STEPS = 150;

export function createMatch(seed) {
  const rng = createRandom(seed);
  const match = {
    seed,
    rng,
    time: 0,
    phase: PHASE_TITLE,
    phaseT: 0,
    clock: MATCH_SECONDS,
    score: { blue: 0, red: 0 },
    players: createPlayers(),
    ball: createBall(),
    activeBlue: null,
    activeOverride: null,
    kickoffTeam: 'blue',
    lastScorer: null,
    goalText: '',
    winner: null,
    particles: [],
    flash: 0,
    events: [],
    ballYHist: [], // ball y history; the keeper tracks a lagged one (reaction time)
  };
  match.activeBlue = match.players.find((p) => p.team === 'blue' && p.role === 'MF');
  return match;
}

export function startMatch(match) {
  match.score = { blue: 0, red: 0 };
  match.clock = MATCH_SECONDS;
  match.winner = null;
  match.lastScorer = null;
  match.particles = [];
  match.flash = 0;
  resetKickoff(match, 'blue');
  match.events.push('whistle');
}

export function resetKickoff(match, team) {
  match.kickoffTeam = team;
  const fw = resetPositions(match.players, team);
  match.ball = createBall();
  match.ball.owner = fw;
  if (fw) fw.hasBall = true;
  match.activeBlue = match.players.find((p) => p.team === 'blue' && p.role === 'MF');
  match.activeOverride = null;
  match.ballYHist = [];
  match.phase = PHASE_KICKOFF;
  match.phaseT = 0;
}

function endMatch(match) {
  match.phase = PHASE_FULLTIME;
  match.phaseT = 0;
  match.winner = match.score.blue > match.score.red ? 'blue'
    : match.score.red > match.score.blue ? 'red' : 'draw';
  match.events.push('fulltime');
}

function burstConfetti(match, x, y) {
  const colors = ['#ffd23f', '#ff5e78', '#4fc3f7', '#a5d6a7', '#ffab91', '#ffffff'];
  for (let i = 0; i < 120; i += 1) {
    match.particles.push({
      x,
      y: y + match.rng.range(-30, 30),
      vx: match.rng.range(-2.4, 2.4),
      vy: match.rng.range(-3.4, -0.4),
      life: match.rng.range(50, 110),
      color: match.rng.pick(colors),
      size: match.rng.range(3, 7),
    });
  }
}

function onGoal(match, scorer) {
  match.score[scorer] += 1;
  match.lastScorer = scorer;
  match.goalText = match.rng.pick(GOAL_LINES);
  const gx = scorer === 'blue' ? 930 : 30;
  burstConfetti(match, gx, 314);
  match.flash = 1;
  match.events.push('goal');
  match.phase = PHASE_GOAL;
  match.phaseT = 0;
}

function updateActive(match) {
  if (match.activeOverride && match.time < match.activeOverride.until) {
    match.activeBlue = match.activeOverride.player;
    return;
  }
  match.activeOverride = null;
  const ball = match.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== 'blue' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return;
  if (!match.activeBlue) {
    match.activeBlue = best;
    return;
  }
  const curD = Math.hypot(match.activeBlue.x - ball.x, match.activeBlue.y - ball.y);
  if (best !== match.activeBlue && bestD < curD - 25) match.activeBlue = best;
}

function updateParticles(match) {
  for (const pt of match.particles) {
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.06;
    pt.vx *= 0.99;
    pt.life -= 1;
  }
  match.particles = match.particles.filter((pt) => pt.life > 0 && pt.y < 620);
  if (match.flash > 0) match.flash = Math.max(0, match.flash - 0.03);
}

/**
 * One fixed step. `input` is the human input object (or null in shot mode, where
 * the AI drives both teams). `human` is true when a person is playing.
 */
export function stepMatch(match, input, human) {
  match.time += 1;
  for (const p of match.players) {
    if (p.stealCd > 0) p.stealCd -= 1;
  }

  if (match.phase === PHASE_TITLE) {
    if (input && input.confirmPressed) startMatch(match);
    return;
  }
  if (match.phase === PHASE_FULLTIME) {
    updateParticles(match);
    if (input && input.confirmPressed) startMatch(match);
    return;
  }
  if (match.phase === PHASE_PAUSED) {
    if (input && input.pausePressed) {
      match.phase = PHASE_PLAY;
      match.events.push('click');
    }
    return;
  }
  if (match.phase === PHASE_KICKOFF) {
    match.phaseT += 1;
    if (match.phaseT >= KICKOFF_STEPS) {
      match.phase = PHASE_PLAY;
      match.phaseT = 0;
    }
    return;
  }
  if (match.phase === PHASE_GOAL) {
    updateParticles(match);
    match.phaseT += 1;
    if (match.phaseT >= GOAL_STEPS) {
      if (match.score.blue >= WIN_GOALS || match.score.red >= WIN_GOALS || match.clock <= 0) {
        endMatch(match);
      } else {
        resetKickoff(match, match.lastScorer === 'blue' ? 'red' : 'blue');
      }
    }
    return;
  }

  // PHASE_PLAY
  if (input && input.pausePressed) {
    match.phase = PHASE_PAUSED;
    match.events.push('click');
    return;
  }
  match.clock = Math.max(0, match.clock - STEP);
  updateActive(match);

  const active = match.activeBlue;
  if (human && input && active) {
    // The person drives the active player.
    if (input.moveX !== 0 || input.moveY !== 0) {
      const len = Math.hypot(input.moveX, input.moveY) || 1;
      moveToward(active, active.x + (input.moveX / len) * 50, active.y + (input.moveY / len) * 50, input.sprint);
    } else {
      active.sprinting = false;
      active.stamina = Math.min(100, active.stamina + 0.22);
    }
    if (input.passPressed && active.hasBall) {
      const dir = input.pointerActive
        ? { x: input.pointerX - active.x, y: input.pointerY - active.y }
        : { x: input.moveX, y: input.moveY };
      if (dir.x === 0 && dir.y === 0) {
        const goalX = 930;
        doPass(match, active, goalX - active.x, 0);
      } else {
        doPass(match, active, dir.x, dir.y);
      }
    }
    if (input.shootPressed && active.hasBall) doShoot(match, active);
    if (input.pointerClicked) {
      if (active.hasBall) {
        doPass(match, active, input.pointerX - active.x, input.pointerY - active.y);
      } else {
        // Click a teammate to take control of them for a moment.
        let best = null;
        let bestD = Infinity;
        for (const p of match.players) {
          if (p.team !== 'blue' || p.role === 'GK') continue;
          const d = Math.hypot(p.x - input.pointerX, p.y - input.pointerY);
          if (d < bestD) {
            bestD = d;
            best = p;
          }
        }
        if (best && bestD < 160) match.activeOverride = { player: best, until: match.time + 90 };
      }
    }
    updateTeamAI(match, 'blue', active);
  } else {
    // No human: the AI drives both teams (screenshot mode).
    updateTeamAI(match, 'blue', null);
  }
  updateTeamAI(match, 'red', null);

  separatePlayers(match.players);
  const contact = resolveBallContacts(match);
  if (contact === 'steal') match.events.push('steal');
  const scorer = stepBall(match.ball, match.time, match.rng);
  if (scorer) {
    onGoal(match, scorer);
    return;
  }
  match.ballYHist.push(match.ball.y);
  if (match.ballYHist.length > 8) match.ballYHist.shift();
  updateParticles(match);
  if (match.clock <= 0) endMatch(match);
}

export function clockText(match) {
  const total = Math.max(0, Math.ceil(match.clock));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function resultText(match) {
  if (match.winner === 'blue') return 'YOU WIN!';
  if (match.winner === 'red') return 'RED WINS';
  return 'DRAW';
}
