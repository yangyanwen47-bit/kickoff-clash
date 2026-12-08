// The screenshot scenes behind ?shot=kickoff|play|goal|fulltime. Each one plays
// the real rules forward from a fresh match — the AI drives both teams — so the
// frame is what a real game looks like, and the same seed always gives the
// same frame. Every scene paints twice and sets window.__shotReady.
import { createMatch, startMatch, stepMatch, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY } from './match.js';
import { doShoot } from './players.js';

/** Stage `name` on `match` and return the screen the renderer should draw. */
export function stageShot(name, match) {
  if (name === 'play') {
    // Play ~16 seconds of real football; skip through any goal/kickoff break
    // so the frame lands in open play. If the match ends first, restart it.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      startMatch(match);
      let played = 0;
      let ended = false;
      for (let i = 0; i < 9000 && played < 960; i += 1) {
        stepMatch(match, null, false);
        if (match.phase === PHASE_FULLTIME) {
          ended = true;
          break;
        }
        if (match.phase === PHASE_PLAY) played += 1;
      }
      if (!ended && match.phase === PHASE_PLAY) return PHASE_PLAY;
    }
    return PHASE_PLAY;
  }
  if (name === 'goal') {
    startMatch(match);
    // Let a real match run until blue scores (up to 80 seconds of play).
    let scored = false;
    for (let i = 0; i < 4800 && !scored; i += 1) {
      stepMatch(match, null, false);
      if (match.phase === PHASE_GOAL && match.lastScorer === 'blue') scored = true;
    }
    if (!scored) {
      // Force one: blue forward alone in the box, keeper caught at the far post.
      match.phase = PHASE_PLAY;
      const fw = match.players.find((p) => p.team === 'blue' && p.role === 'FW');
      const gk = match.players.find((p) => p.team === 'red' && p.role === 'GK');
      fw.x = 700;
      fw.y = 314;
      fw.hasBall = true;
      match.ball.owner = fw;
      match.ball.x = fw.x + 14;
      match.ball.y = fw.y;
      if (gk) {
        gk.x = 914;
        gk.y = 380;
      }
      doShoot(match, fw);
      for (let i = 0; i < 240 && match.phase !== PHASE_GOAL; i += 1) {
        stepMatch(match, null, false);
      }
    }
    // A beat into the celebration, confetti in the air.
    for (let i = 0; i < 45; i += 1) stepMatch(match, null, false);
    return PHASE_GOAL;
  }
  if (name === 'fulltime') {
    // Fast-forward whole matches until one ends with blue ahead.
    for (let seed = 1; seed <= 10; seed += 1) {
      const trial = createMatch(seed);
      startMatch(trial);
      for (let i = 0; i < 22000 && trial.phase !== PHASE_FULLTIME; i += 1) {
        stepMatch(trial, null, false);
      }
      if (trial.phase === PHASE_FULLTIME && trial.winner === 'blue') {
        Object.assign(match, trial);
        return PHASE_FULLTIME;
      }
    }
    // Fallback: the first trial, whatever it says.
    const trial = createMatch(1);
    startMatch(trial);
    for (let i = 0; i < 22000 && trial.phase !== PHASE_FULLTIME; i += 1) {
      stepMatch(trial, null, false);
    }
    Object.assign(match, trial);
    return PHASE_FULLTIME;
  }
  // Anything else (kickoff): the title screen over the kickoff formation.
  return 'title';
}
