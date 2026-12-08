// Boot and the one loop: input is read once per frame, the match advances in
// fixed 1/60 s steps, and the renderer paints what is there. The match moves
// between title, kickoff, play, goal, full-time and paused.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|fulltime (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createMatch, stepMatch } from './match.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { playSound, unlockAudio } from './sound.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(seed);
window.__match = match; // debug handle (also used by the screenshot/playtest scripts)
const renderer = createRenderer(canvas);

// Any uncaught error lands on <html data-error> so a headless check can see it.
window.addEventListener('error', (event) => {
  document.documentElement.setAttribute('data-error', String(event.message || event.error));
});

function drainEvents() {
  for (const ev of match.events) playSound(ev);
  match.events.length = 0;
}

function runShot(name) {
  const screen = stageShot(name, match);
  drainEvents();
  window.__match = match; // for the screenshot script to read the scene
  let painted = 0;
  function paint() {
    renderer.draw(match, screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, unlockAudio);
  let accumulator = 0;
  let last = performance.now();
  let lastPhase = match.phase;

  function announce(message) {
    status.textContent = message;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const snap = input.snapshot();
    let first = true;
    while (accumulator >= STEP) {
      stepMatch(match, first ? snap : input.heldOnly(snap), true);
      accumulator -= STEP;
      first = false;
    }
    drainEvents();
    if (match.phase !== lastPhase) {
      lastPhase = match.phase;
      if (match.phase === 'play') announce('Playing.');
      else if (match.phase === 'goal') announce(`Goal! ${match.goalText} ${match.score.blue} - ${match.score.red}.`);
      else if (match.phase === 'fulltime') announce(`Full time. ${match.score.blue} - ${match.score.red}.`);
      else if (match.phase === 'paused') announce('Paused.');
    }
    renderer.draw(match, null);
  }

  // Leaving the tab pauses a running game rather than letting play run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && match.phase === 'play') match.phase = 'paused';
  });

  announce('Kickoff Clash. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
