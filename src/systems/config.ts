/** All tunable numbers live here so balancing never means hunting through scenes. */

/** 1 = Dungeons of Demons (the castle & Thanos), 2 = Dungeons of Demons 2 (World War 3). */
export type Campaign = 1 | 2;

export const TILE = 32;

export const WORLD = {
  /** Dungeon grid size in tiles. */
  cols: 60,
  rows: 44,
  viewWidth: 960,
  viewHeight: 540,
};

export const KEYS = {
  /** Monsters you must kill for one full key. Fragments below this are partial. */
  fragmentsPerKey: 3,
};

export const CURRENCY = {
  /** Coins that convert into a single galaxy coin. */
  coinsPerGalaxyCoin: 3000,
};

export const PLAYER = {
  baseMaxHp: 100,
  baseSpeed: 190,
  baseDamage: 20,
  /** Seconds between swings. */
  baseAttackCooldown: 0.38,
  attackRange: 58,
  /** Half-angle of the swing arc, in degrees. */
  attackArc: 70,
  knockback: 260,
  /** Invulnerability after taking a hit, in seconds. */
  invulnTime: 0.7,
  radius: 11,
};

/**
 * The boss that guards the portal on every tenth floor. Its health is a flat 100 —
 * deliberately NOT scaled by floor like every other demon — so a deep boss is a glass
 * cannon: it dies in five clean swings but hits harder every ten floors.
 */
export const BOSS = {
  /** Floors that hold a boss: 10, 20, 30 and so on. */
  everyNFloors: 10,
  maxHp: 100,
  name: 'Demon Lord',
};

/**
 * Past the hundredth floor you step out of the castle and land somewhere else. The
 * planet is one floor: an arena with no vaults, a handful of demons, and Thanos.
 */
export const PLANET = {
  floor: 101,
  name: 'The Weird Planet',
  /** Thanos aside, the planet is not crowded. */
  monsters: 8,
  ground: 0xd98a5c,
  walls: 0x8a6bd6,
  sky: 0x0d0620,
  /**
   * The Star Sword, lying in the room you land in. It sets your swing to a flat 500,
   * which turns 40,000 health from 571 swings into 80 — a fight rather than a wall.
   * It belongs to the planet: you lose it the moment you leave.
   */
  swordName: 'Star Sword',
  swordDamage: 500,
};

/**
 * The ????? Shard. Every Demon Lord on every tenth floor gives you one when it falls.
 * Each is a tiny power-up on its own; all ten together make a massive one, and it is
 * aimed at exactly one enemy: Thanos.
 */
export const SHARDS = {
  name: '????? Shard',
  /** Floors whose boss gives a shard: 10, 20, 30 and so on. */
  everyNFloors: BOSS.everyNFloors,
  /** The tiny power-up: added to your own swing, per shard. */
  damagePerShard: 2,
  /** Shards that make the massive power-up. One from each Demon Lord, 10 to 100. */
  forMassive: 10,
  /** The massive power-up: every hit on Thanos counts this many times over. */
  thanosMultiplier: 4,
};

export type MonsterKind =
  | 'imp'
  | 'brute'
  | 'wraith'
  | 'boss'
  | 'thanos'
  | 'soldier'
  | 'tank'
  | 'titan'
  | 'glitch'
  | 'omegaglitch';

export interface EnemyRanged {
  /** Seconds between enemy shots. */
  fireRate: number;
  /** Maximum distance the enemy shoots from. */
  range: number;
  /** Bullet travel speed in pixels per second. */
  speed: number;
  /** Bullet tint. */
  color: number;
  /** Visual radius of the shot. */
  size: number;
}

export interface MonsterStats {
  kind: MonsterKind;
  maxHp: number;
  speed: number;
  damage: number;
  aggroRange: number;
  radius: number;
  coinDrop: [number, number];
  tint: number;
  /** Whether this demon can scream to weaken your swing. See SCREECH. */
  screecher: boolean;
  /** A boss. Its health AND damage are flat numbers that never scale with the floor. */
  boss: boolean;
  /** Shown on the boss health bar. */
  label: string;
  /**
   * Moves it takes to break out of a cage. Infinity never gets out, 0 slips straight
   * back out, and null is too big to fit in one at all.
   */
  cageMoves: number | null;
  /** Optional ranged weapon fired by World War 3 soldiers, tanks and glitch forms. */
  ranged?: EnemyRanged;
  /** Whether this boss morphs into other forms mid-fight (The Glitch). */
  morphs?: boolean;
}

export const MONSTERS: Record<MonsterKind, MonsterStats> = {
  imp: {
    kind: 'imp',
    maxHp: 30,
    speed: 130,
    damage: 8,
    aggroRange: 260,
    radius: 10,
    coinDrop: [40, 90],
    tint: 0xff6b4a,
    screecher: false,
    boss: false,
    label: 'Imp',
    cageMoves: Infinity,
  },
  brute: {
    kind: 'brute',
    maxHp: 85,
    speed: 78,
    damage: 18,
    aggroRange: 220,
    radius: 15,
    coinDrop: [110, 190],
    tint: 0x9b5de5,
    screecher: false,
    boss: false,
    label: 'Brute',
    cageMoves: 100,
  },
  wraith: {
    kind: 'wraith',
    maxHp: 45,
    speed: 175,
    damage: 12,
    aggroRange: 340,
    radius: 11,
    coinDrop: [80, 140],
    tint: 0x4ad9ff,
    screecher: true,
    boss: false,
    label: 'Wraith',
    cageMoves: 0,
  },
  boss: {
    kind: 'boss',
    maxHp: BOSS.maxHp,
    speed: 96,
    // Flat, like its health. A boss that scaled damage would one-shot you by floor 90.
    damage: 44,
    aggroRange: 460,
    radius: 20,
    coinDrop: [600, 950],
    tint: 0xff3b5c,
    screecher: true,
    boss: true,
    label: BOSS.name,
    cageMoves: null,
  },
  thanos: {
    kind: 'thanos',
    maxHp: 40000,
    speed: 76,
    damage: 70,
    /** He sees you the moment you land. */
    aggroRange: 2000,
    radius: 22,
    coinDrop: [20000, 30000],
    /** Drawn in full colour rather than white, so it is not tinted at all. */
    tint: 0xffffff,
    screecher: true,
    boss: true,
    label: 'Thanos',
    cageMoves: null,
  },
  // --- Dungeons of Demons 2: World War 3 --------------------------------
  soldier: {
    kind: 'soldier',
    maxHp: 35,
    speed: 138,
    damage: 9,
    aggroRange: 300,
    radius: 10,
    coinDrop: [45, 95],
    tint: 0xffffff,
    screecher: false,
    boss: false,
    label: 'Soldier',
    cageMoves: Infinity,
    ranged: { fireRate: 2.3, range: 265, speed: 225, color: 0xff5a4a, size: 5 },
  },
  tank: {
    kind: 'tank',
    maxHp: 95,
    speed: 74,
    damage: 20,
    aggroRange: 280,
    radius: 16,
    coinDrop: [120, 210],
    tint: 0xffffff,
    screecher: false,
    boss: false,
    label: 'Tank',
    cageMoves: 100,
    ranged: { fireRate: 3.1, range: 295, speed: 195, color: 0xffa83c, size: 8 },
  },
  titan: {
    kind: 'titan',
    maxHp: 60,
    speed: 155,
    damage: 14,
    aggroRange: 350,
    radius: 13,
    coinDrop: [95, 160],
    tint: 0xffffff,
    screecher: true,
    boss: false,
    label: 'Titan',
    cageMoves: 0,
  },
  glitch: {
    kind: 'glitch',
    maxHp: BOSS.maxHp,
    speed: 105,
    damage: 44,
    aggroRange: 460,
    radius: 20,
    coinDrop: [700, 1050],
    tint: 0xffffff,
    screecher: true,
    boss: true,
    label: 'The Glitch',
    cageMoves: null,
    ranged: { fireRate: 2.1, range: 310, speed: 250, color: 0x00f5ff, size: 6 },
    morphs: true,
  },
  omegaglitch: {
    kind: 'omegaglitch',
    maxHp: 40000,
    speed: 82,
    damage: 70,
    aggroRange: 2000,
    radius: 22,
    coinDrop: [22000, 32000],
    tint: 0xffffff,
    screecher: true,
    boss: true,
    label: 'Omega Glitch',
    cageMoves: null,
    ranged: { fireRate: 1.85, range: 360, speed: 270, color: 0xff3df0, size: 7 },
    morphs: true,
  },
};

export type WeaponId = 'gun' | 'rifle' | 'sniper';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  /** Bullets fired per trigger pull. */
  shots: number;
  /** Angle spread in degrees between burst/spread bullets. */
  spreadDeg: number;
  /** Multiplier on your base damage per bullet. */
  damageScale: number;
  /** Multiplier on your attack cooldown. */
  cooldownScale: number;
  /** Bullet travel speed in pixels per second. */
  speed: number;
  /** Seconds a bullet stays airborne before fading. */
  lifespan: number;
  /** Whether rounds pierce straight through multiple targets in a line. */
  piercing: boolean;
  /** Tracer colour. */
  color: number;
  /** Visual bullet scale. */
  scale: number;
}

/**
 * Rifles and guns for Dungeons of Demons 2: World War 3. All three are ready from
 * floor 1 (switch with 1, 2, 3 or F; player two cycles with .).
 */
export const WEAPON_ORDER: WeaponId[] = ['gun', 'rifle', 'sniper'];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  gun: {
    id: 'gun',
    name: 'Combat Gun',
    shortName: 'GUN',
    shots: 1,
    spreadDeg: 0,
    damageScale: 1,
    cooldownScale: 0.85,
    speed: 560,
    lifespan: 0.78,
    piercing: false,
    color: 0xffd15c,
    scale: 1,
  },
  rifle: {
    id: 'rifle',
    name: 'Assault Rifle',
    shortName: 'RIFLE',
    shots: 3,
    spreadDeg: 6,
    damageScale: 0.55,
    cooldownScale: 1.25,
    speed: 650,
    lifespan: 0.82,
    piercing: false,
    color: 0x7bff8a,
    scale: 0.95,
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortName: 'SNIPER',
    shots: 1,
    spreadDeg: 0,
    damageScale: 1.55,
    cooldownScale: 1.55,
    speed: 820,
    lifespan: 0.85,
    piercing: true,
    color: 0x4ad9ff,
    scale: 1.25,
  },
};

/**
 * Dungeons of Demons 2: World War 3. Same core rules, brand-new battlefield: soldiers,
 * tanks, titans from bunkers, rifles & guns, and The Glitch who morphs mid-fight.
 */
export const WW3 = {
  name: 'World War 3',
  finalName: 'Ground Zero',
  /** Floor 101 super-weapon: piercing rail beam that sets every shot to 500. */
  gunName: 'Hyper Railgun',
  gunDamage: 500,
  sky: 0x160a12,
  finalSky: 0x09061a,
  finalGround: 0x4b3880,
  finalWalls: 0x5c369e,
  /** Seconds between Glitch morphs while fighting. */
  morphEvery: 4.0,
  /** Forms The Glitch morphs through on floors 10, 20, ..., 100. */
  glitchForms: ['glitch', 'soldier', 'tank', 'titan'] as MonsterKind[],
  /** Forms the Omega Glitch morphs through on floor 101 (even a glitch-Thanos!). */
  omegaForms: ['omegaglitch', 'soldier', 'tank', 'titan', 'thanos'] as MonsterKind[],
};

/**
 * The wraith's scream. It does no damage — it makes your swing feeble for a few
 * seconds, which is worse. Cute Fluffy Earmuffs (a shop upgrade) muffle it, then
 * block it outright.
 */
export const SCREECH = {
  /** Fraction of your damage a screech takes away, before earmuffs. */
  attackReduction: 0.4,
  /** Seconds the weakness lasts, before earmuffs. */
  duration: 5,
  /** Seconds one demon waits between screams. */
  cooldown: 7,
  /** It only screams if you are this close. */
  range: 250,
  /** It plants its feet for this long to scream, which is your window to hit it. */
  windUp: 0.45,
};

/**
 * Crates. You carry a few onto every floor and drop them to make your own walls —
 * a demon has to chew through one to reach you, and so do you to get back out.
 */
export const CRATES = {
  /** Crates you start every floor with, before the shop adds more. */
  startingCount: 3,
  /** How much punishment one takes before it splinters. */
  maxHp: 100,
  /** A demon gnawing a crate deals its own damage, once per second. */
  chewRate: 1,
};

/**
 * Every twentieth floor the lights go out. The floor is pitch black except for what
 * your own light reaches, and the ground you have already walked stays dimly lit
 * behind you — so a dark floor is mapped by walking it, not by looking at it.
 */
export const DARKNESS = {
  /** Floors that go dark: 20, 40, 60 and so on. */
  everyNFloors: 20,
  /** How far your light reaches right now, in pixels. Eight tiles. */
  lightRadius: 8 * TILE,
  /**
   * How much of that you keep. Smaller than lightRadius on purpose: the far edge of
   * what you can see is not remembered, so ground has to be walked to stay lit.
   */
  memoryRadius: 6 * TILE,
  /** How black remembered ground stays. 0 is full daylight, 1 is unvisited black. */
  memoryDarkness: 0.66,
  /** Pixels the player must move before the trail is stamped again. */
  stampDistance: 6,
};

/**
 * Two players on one keyboard. Running out of health puts you on the floor rather
 * than ending the run, and the other player can pick you up — so a bad moment costs
 * the party time instead of the floor.
 */
export const COOP = {
  /** Seconds the rescuer must stand over you. Long enough to be a real decision. */
  rescueTime: 3,
  /** How close they have to be, in pixels. */
  rescueRange: 46,
  /** Health you get back, as a share of your own maximum. */
  reviveHealth: 0.5,
  /**
   * The camera pulls back to hold both players. Below 1 the world is drawn smaller,
   * and this is the furthest it will go before they are simply left to separate.
   */
  minZoom: 0.62,
  /** Ring colours under each player's feet, so two identical avatars stay apart. */
  playerOneTint: 0xffd15c,
  playerTwoTint: 0x8affc9,
};

export const FLOOR = {
  /** Monster count on floor n = base + perFloor * (n - 1), capped. */
  baseMonsters: 9,
  monstersPerFloor: 3,
  maxMonsters: 28,
  /** Monster stats scale by this much per floor beyond the first. */
  hpScalePerFloor: 0.18,
  damageScalePerFloor: 0.12,
  /** Coin rewards scale more gently than threat. */
  coinScalePerFloor: 0.1,
};

/**
 * Trap tiles. Step on one and you have been OUT WITTED: sent back up a floor, or your
 * coins go down. Each one goes off once. Some have a tiny T on them if you look; some
 * look exactly like floor.
 */
export const TRAPS = {
  perFloor: 3,
  /** How many of each floor's traps give themselves away with a tiny T. The rest don't. */
  marked: 2,
  /** Share of the party's coins a coin trap takes. Dying takes 0.2, so a trap stings less. */
  coinLoss: 0.1,
  /** What the screen says. His words. */
  message: 'OUT WITTED!',
};

/**
 * Giving tiles: the exact opposite of traps. Forward a level, or your coins go up.
 * Some have a tiny G, the rest look exactly like floor.
 */
export const GIFTS = {
  perFloor: 3,
  /** How many of each floor's giving tiles have a tiny G. */
  marked: 2,
  /** Share of the party's coins a coin gift adds. The same 10% a trap takes. */
  coinGain: 0.1,
  /** What the screen says. He has not named it yet. */
  message: 'LUCKY!',
};

/**
 * The cage maker. Cage pieces lie about the floor; find enough and they make a cage,
 * which you drop over the nearest demon. Imps never get out, brutes rattle their way
 * out in 100 moves, and wraiths slip straight back out. A caged demon cannot move or
 * hurt anybody, but you can still hit it through the bars.
 */
export const CAGES = {
  piecesPerCage: 3,
  /** Pieces lying on each floor: one cage's worth. */
  piecesPerFloor: 3,
  /** How close the nearest demon has to be for the cage to land on it. Three tiles. */
  range: 3 * TILE,
  /** How fast a brute rattles the bars. 100 moves at 4 a second is 25 seconds. */
  movesPerSecond: 4,
  /** Cold iron. Pieces, cages and the HUD all share it. */
  tint: 0xc9d1de,
};

/**
 * Wraiths come from graves. Every grave raises one when the floor starts, then another
 * every few seconds while it stands. Smash every grave or they never stop coming, and
 * the portal stays sealed while any grave is still standing.
 */
export const GRAVES = {
  /** Graves start on floor 3, where wraiths always started. */
  fromFloor: 3,
  perFloor: 2,
  /** Ten swings at your starting damage. */
  maxHp: 200,
  /** Seconds between wraiths. */
  riseEvery: 10,
  /** A grave stops raising while this many of its wraiths are still about. */
  maxWraiths: 2,
};

/**
 * Rolling movie credits: played right after beating Thanos (and Chapter 11),
 * and watchable any time from the title screen.
 */
export const CREDITS = {
  /** Floor whose ending rolls the credits after its story chapter. */
  afterFloor: PLANET.floor,
  /** Normal upward scroll speed, in pixels per second. */
  scrollSpeed: 56,
  /** Multiplier while holding SPACE or DOWN to fast-forward. */
  fastMultiplier: 5.2,
};

/**
 * Post-credits stinger teasing Dungeons of Demons 2. Rolls automatically after
 * THANKS FOR PLAYING! settles, and can be replayed directly from the title screen.
 */
export const STINGER = {
  /** Seconds THANKS FOR PLAYING! holds before the stinger begins automatically. */
  creditsHold: 3.2,
  /** Seconds into the stinger when the Dungeons of Demons 2 title card slams in. */
  titleAt: 19.6,
};
