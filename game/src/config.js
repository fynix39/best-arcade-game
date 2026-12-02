// GLOWTIDE — configuration: the world, the contracts, the suits.
// Every number that tunes the game lives here so the rest of the code
// reads like the rules, not like a bag of magic constants.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2560;
export const WORLD_H = 1440;
export const STEP = 1 / 60;

// The surface band (y < SURFACE_Y) refills oxygen: the safe shallows
// where no salvage spawns. Everything worth points is deeper.
export const SURFACE_Y = 150;
export const FLOOR_Y = WORLD_H - 90;

// Diver physics.
export const DIVER_RADIUS = 16;
export const DIVER_ACCEL = 900;
export const DIVER_MAX_SPEED = 250;
export const DIVER_DRAG = 3.2;
export const BOOST_MULT = 1.7;
export const BOOST_OXYGEN_MULT = 2.0;

// Oxygen: seconds of air in a full tank, per suit. Drain scales with
// depth: 1x at the surface, up to 2x on the floor.
export const OXYGEN_DRAIN_BASE = 1.0;
export const OXYGEN_DRAIN_DEPTH = 1.0;
export const OXYGEN_LOW_WARN = 0.3;

// Light: radius in px of the lit circle around the diver.
export const LIGHT_BASE = 330;
export const LIGHT_MIN_FRACTION = 0.45;

// Harpoon: reach, cooldown, stun time, mine-defuse bonus.
export const HARPOON_RANGE = 260;
export const HARPOON_COOLDOWN = 0.8;
export const HARPOON_STUN = 2.5;
export const MINE_DEFUSE_BONUS = 50;

// Salvage values. Deep salvage (y > DEEP_Y) pays the deep bonus.
export const DEEP_Y = 1000;
export const DEEP_BONUS_MULT = 1.5;
export const SALVAGE = {
  pearl: { value: 100, radius: 10 },
  crate: { value: 250, radius: 14 },
  golden: { value: 500, radius: 12 },
};

// Combo: pickups within COMBO_WINDOW seconds of each other chain.
// Multiplier = 1 + 0.25 * min(combo, 8), so a hot streak pays up to 3x.
export const COMBO_WINDOW = 3.0;
export const COMBO_STEP = 0.25;
export const COMBO_MAX = 8;

// Damage: losing a life costs a knockback and a short invulnerability.
export const INVULN_TIME = 2.0;
export const KNOCKBACK = 420;
export const MAX_LIVES = 3;

// Eels.
export const EEL_RADIUS = 18;
export const EEL_PATROL_SPEED = 90;
export const EEL_CHASE_SPEED = 205;
export const EEL_CHASE_RANGE = 190;
export const EEL_TOUCH_DAMAGE = 1;

// Mines.
export const MINE_RADIUS = 20;
export const MINE_TRIGGER = 42;

// Leviathan (contract 8 only).
export const LEVIATHAN_RADIUS = 46;
export const LEVIATHAN_SPEED = 235;

// Air pockets refill the tank to full on touch.
export const AIR_POCKET_RADIUS = 26;

// Contract completion: stars from oxygen left + time used.
export const STAR_TIME = { 3: 75, 2: 120 }; // seconds for 3 / 2 stars
export const STAR_OXYGEN = 0.4; // 3 stars needs 40%+ oxygen left too

// The eight salvage contracts. Each is a dive with a quota, a twist and
// a line from Captain Marla, the harbourmaster who radios you down.
export const CONTRACTS = [
  {
    id: 1, name: 'FIRST LIGHT', quota: 800,
    brief: 'The reef woke up glowing. Bring back 800 in salvage — gentle water, no surprises.',
    marla: 'Easy does it, diver. The reef likes you already.',
    mines: 6, eels: 0, currents: 1, night: false, depthDrain: 1.0, golden: 0,
    pearls: 22, crates: 4, air: 5,
  },
  {
    id: 2, name: 'THE SHALLOWS RUN', quota: 1200,
    brief: 'Currents picked up along the shelf. Ride them, don\'t fight them — 1,200 in salvage.',
    marla: 'Current\'s running east today. Let it carry you, save your air.',
    mines: 8, eels: 1, currents: 3, night: false, depthDrain: 1.0, golden: 0,
    pearls: 24, crates: 5, air: 5,
  },
  {
    id: 3, name: 'MINEFIELD MILE', quota: 1500,
    brief: 'Old war mines drifted into the mile. Harpoon them from range — defusing pays 50 each.',
    marla: 'Mines, diver. Don\'t kiss them. Harpoon does the kissing for you.',
    mines: 16, eels: 1, currents: 2, night: false, depthDrain: 1.0, golden: 0,
    pearls: 26, crates: 6, air: 5,
  },
  {
    id: 4, name: 'EEL HOLLOW', quota: 1800,
    brief: 'Four eels nest in the hollow. Stun them with the harpoon, grab the crates, get out.',
    marla: 'Eels are all teeth and no manners. A harpoon to the snout buys you seconds.',
    mines: 10, eels: 4, currents: 2, night: false, depthDrain: 1.1, golden: 0,
    pearls: 26, crates: 7, air: 5,
  },
  {
    id: 5, name: 'NIGHT DIVE', quota: 2000,
    brief: 'No moon tonight. Your lamp is half as wide and the reef is twice as dark. 2,000.',
    marla: 'Dark as a pocket down there. Trust the lamp, trust your air gauge.',
    mines: 12, eels: 3, currents: 2, night: true, depthDrain: 1.1, golden: 1,
    pearls: 26, crates: 7, air: 6,
  },
  {
    id: 6, name: 'THE TRENCH', quota: 2500,
    brief: 'Down the trench it gets deep and the air goes fast. Golden pearls sleep on the floor.',
    marla: 'The trench drinks air like it\'s free. Watch the gauge, not the gold.',
    mines: 12, eels: 3, currents: 3, night: false, depthDrain: 1.5, golden: 2,
    pearls: 24, crates: 7, air: 6,
  },
  {
    id: 7, name: 'STORM SURGE', quota: 3000,
    brief: 'A storm is pushing the whole sea sideways. Strong currents, drifting mines, 3,000.',
    marla: 'Storm surge! The water\'s got opinions today. Hold your line, diver.',
    mines: 16, eels: 4, currents: 5, night: false, depthDrain: 1.2, golden: 1,
    pearls: 28, crates: 8, air: 6,
  },
  {
    id: 8, name: 'LEVIATHAN\'S LAIR', quota: 3500,
    brief: 'Something big nests in the lair, and it guards the golden pearl. Finish the season.',
    marla: 'That\'s the big one, diver. Bring me the gold and come home in one piece.',
    mines: 14, eels: 2, currents: 3, night: true, depthDrain: 1.3, golden: 2,
    pearls: 28, crates: 8, air: 6, leviathan: true,
  },
];

// The three suits. Pearls earned in-session buy them; progression is the
// diver getting better gear as the season goes on.
export const SUITS = [
  {
    id: 'scout', name: 'SNORKEL SCOUT', cost: 0,
    desc: 'Fast fins, small tank. For divers who never stop moving.',
    tank: 60, speed: 1.15, light: 1.0, harpoonRange: 1.0,
  },
  {
    id: 'pro', name: 'SCUBA PRO', cost: 800,
    desc: 'The working diver\'s rig. Balanced tank, steady light.',
    tank: 95, speed: 1.0, light: 1.15, harpoonRange: 1.15,
  },
  {
    id: 'titan', name: 'ABYSSAL TITAN', cost: 2000,
    desc: 'Heavy plate, huge tank, long harpoon. Slow, unstoppable.',
    tank: 150, speed: 0.85, light: 1.3, harpoonRange: 1.5,
  },
];

// Upgrades, bought with pearls, two levels each.
export const UPGRADES = [
  { id: 'tank', name: 'BIG TANK', costs: [400, 900], desc: '+25s air per level' },
  { id: 'light', name: 'BRIGHT LAMP', costs: [350, 800], desc: '+15% light per level' },
  { id: 'fins', name: 'SWIFT FINS', costs: [350, 800], desc: '+10% speed per level' },
];

export const MARLA_LOW_OXYGEN = 'Air\'s getting thin, diver — find bubbles or come up!';
export const MARLA_HALF_QUOTA = 'Half the quota in the bag. Keep it coming.';
export const MARLA_QUOTA_DONE = 'Quota made! Surface when you\'re ready, hero.';
export const MARLA_DEATH = 'Diver down! Shake it off — the reef still owes us.';
export const MARLA_STUN = 'Nice shot! That eel won\'t bother you for a while.';
