// Kickoff Clash — shared constants. Logical canvas is 960x600; the pitch sits
// inside it with a scoreboard strip on top. All speeds are per 1/60 s step.
export const VIEW = { width: 960, height: 600 };

// Pitch rectangle (the playing surface) and goal mouths.
export const PITCH = { x: 30, y: 64, width: 900, height: 500 };
export const GOAL = {
  mouthTop: 254,
  mouthBottom: 374,
  depth: 16,
  postRadius: 4.5,
};
export const CENTER = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

export const MATCH_SECONDS = 120; // 2-minute match
export const WIN_GOALS = 3; // first to 3 ends the match early
export const STEP = 1 / 60;

export const BALL = {
  radius: 7,
  friction: 0.986,
  passSpeed: 8.2,
  shotSpeed: 11.5,
  captureRadius: 16,
  captureMaxSpeed: 6.5,
};

export const PLAYER = {
  radius: 11,
  speed: 2.3,
  sprintMultiplier: 1.5,
  staminaDrain: 0.5,
  staminaRecover: 0.22,
  tackleRadius: 18,
  tackleChance: 0.025,
};

export const TEAMS = {
  blue: { name: 'Blue Comets', short: 'BLU', color: '#2f7fe0', dark: '#1c5cb0', light: '#8fc0f5', attack: 1 },
  red: { name: 'Red Rockets', short: 'RED', color: '#e0492f', dark: '#a92e16', light: '#f5a08f', attack: -1 },
};

export const GOAL_LINES = [
  'GOAL!',
  'What a strike!',
  'Top bins!',
  'The crowd goes wild!',
  'Clinical finish!',
  'Unstoppable!',
];
