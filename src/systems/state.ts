import { AVATARS, DEFAULT_AVATAR, avatarName, isAvatarId } from './avatars';
import {
  CAGES,
  CRATES,
  CURRENCY,
  GIFTS,
  KEYS,
  PLANET,
  PLAYER,
  SCREECH,
  SHARDS,
  TRAPS,
  WEAPON_ORDER,
  WEAPONS,
  WW3,
  type Campaign,
  type MonsterStats,
  type WeaponId,
} from './config';

export type UpgradeId =
  | 'vitality'
  | 'edge'
  | 'swiftness'
  | 'frenzy'
  | 'armour'
  | 'crates'
  | 'earmuffs'
  | 'avatar'
  | 'greed'
  | 'harvest'
  | 'revenant';

export type Tier = 'coin' | 'galaxy';

export interface Upgrade {
  id: UpgradeId;
  name: string;
  tier: Tier;
  maxLevel: number;
  /** Cost of the *next* level, given how many you already own. */
  cost: (level: number) => number;
  /** Shown in the shop, describing what buying the next level gets you. */
  describe: (level: number) => string;
}

/**
 * Damage taken off per level of Armour. maxLevel keeps the total at 40%, and
 * damageMultiplier floors it regardless, so no amount of it can make you immune.
 */
const ARMOUR_PER_LEVEL = 0.08;

export const UPGRADES: Upgrade[] = [
  {
    id: 'vitality',
    name: 'Vitality',
    tier: 'coin',
    maxLevel: 10,
    cost: (l) => 150 + l * 120,
    describe: (l) => `+15 max HP  (${PLAYER.baseMaxHp + l * 15} -> ${PLAYER.baseMaxHp + (l + 1) * 15})`,
  },
  {
    id: 'edge',
    name: 'Edge',
    tier: 'coin',
    maxLevel: 10,
    cost: (l) => 200 + l * 165,
    describe: (l) => `+5 damage  (${PLAYER.baseDamage + l * 5} -> ${PLAYER.baseDamage + (l + 1) * 5})`,
  },
  {
    id: 'swiftness',
    name: 'Swiftness',
    tier: 'coin',
    maxLevel: 6,
    cost: (l) => 220 + l * 190,
    describe: () => '+8% movement speed',
  },
  {
    id: 'frenzy',
    name: 'LESS',
    tier: 'coin',
    maxLevel: 6,
    cost: (l) => 260 + l * 210,
    describe: () => '-7% swing cooldown',
  },
  {
    id: 'armour',
    name: 'Armour',
    tier: 'coin',
    maxLevel: 5,
    cost: (l) => 280 + l * 240,
    describe: (l) =>
      `Every hit hurts ${ARMOUR_PER_LEVEL * 100}% less  (${Math.round(l * ARMOUR_PER_LEVEL * 100)}% -> ${Math.round((l + 1) * ARMOUR_PER_LEVEL * 100)}% off)`,
  },
  {
    id: 'crates',
    name: 'Crate',
    tier: 'coin',
    maxLevel: 3,
    cost: () => 4000,
    describe: (l) =>
      `Carry one more crate per floor  (${CRATES.startingCount + l} -> ${CRATES.startingCount + l + 1})`,
  },
  {
    id: 'earmuffs',
    name: 'Cute Fluffy Earmuffs',
    tier: 'coin',
    maxLevel: 1,
    cost: () => 6000,
    describe: () => 'Demon screeches cannot weaken your swing at all',
  },
  {
    id: 'avatar',
    name: 'Avatar',
    tier: 'coin',
    maxLevel: 1,
    cost: () => 9000,
    describe: () => `Be anything you like — unlocks all ${AVATARS.length} looks`,
  },
  {
    id: 'greed',
    name: 'MORE!',
    tier: 'galaxy',
    maxLevel: 3,
    cost: (l) => 1 + l,
    describe: () => '+25% coins from every kill',
  },
  {
    id: 'harvest',
    name: 'TAKE THAT!',
    tier: 'galaxy',
    maxLevel: 2,
    cost: (l) => 2 + l * 2,
    describe: (l) => `Kills drop ${l + 2} key fragments instead of ${l + 1}`,
  },
  {
    id: 'revenant',
    name: 'Revenant',
    tier: 'galaxy',
    maxLevel: 1,
    cost: () => 3,
    describe: () => 'Survive one lethal hit per floor at 30% HP',
  },
];

export interface SaveData {
  coins: number;
  galaxyCoins: number;
  floor: number;
  deepestFloor: number;
  upgrades: Partial<Record<UpgradeId, number>>;
  avatar: string;
  /** Whether the theme tune is switched off. Remembered between sessions. */
  musicOff: boolean;
  /** ????? Shards earned. Missing from saves made before shards existed. */
  shards?: number;
  /** The last tenth floor whose shard was picked up, so a replay cannot pay twice. */
  shardFloor?: number;
  /** Active rifle/gun in Dungeons of Demons 2. */
  weapon?: WeaponId;
}

const SAVE_KEY = 'dungeons-of-demons/save/v1';
const WW3_SAVE_KEY = 'dungeons-of-demons/save/dnd2/v1';
/** The game was briefly called "Dungeons and Demons" — adopt saves left under that name. */
const LEGACY_SAVE_KEYS = ['dungeons-and-demons/save/v1'];

function saveKeyFor(campaign: Campaign): string {
  return campaign === 2 ? WW3_SAVE_KEY : SAVE_KEY;
}

function isWeaponId(v: unknown): v is WeaponId {
  return typeof v === 'string' && v in WEAPONS;
}

function emptySave(): SaveData {
  return {
    coins: 0,
    galaxyCoins: 0,
    floor: 1,
    deepestFloor: 1,
    upgrades: {},
    avatar: DEFAULT_AVATAR,
    musicOff: false,
  };
}

/**
 * Everything that belongs to one person: their health, their gear, their look.
 *
 * Split out of GameState because co-op needs two of them, and shaped for where this
 * is going: in a networked game each player arrives from a different computer
 * carrying their own upgrades, so nothing on this class is shared by design. What
 * the party shares — coins, keys, which floor you are on — lives on GameState.
 */
export class PlayerState {
  /** Carried between floors so the shop can heal you and the HUD stays honest. */
  hp = PLAYER.baseMaxHp;
  upgrades: Partial<Record<UpgradeId, number>> = {};
  /** What you look like. Cosmetic only — every avatar has the same hitbox. */
  avatar = DEFAULT_AVATAR;
  revenantUsed = false;
  /** Seconds left on a demon's screech. Run-scoped, and never saved. */
  screechTimer = 0;
  /** Crates in hand. Restocked at the start of every floor, never saved. */
  crates = 0;
  /** Holding the Star Sword (D&D 1) or Hyper Railgun (D&D 2). Floor-101 only. */
  hasStarSword = false;
  /** Active firearm in Dungeons of Demons 2: World War 3. */
  weapon: WeaponId = 'gun';
  /** ????? Shards. One per Demon Lord / Glitch beaten; progress, so saved. */
  shards = 0;
  /**
   * Out of health and lying on the floor, waiting to be picked up. Only ever true
   * in co-op: a lone player has nobody to rescue them, so they simply die.
   */
  downed = false;
  /** Seconds of rescuing done so far. Resets the moment nobody is standing over you. */
  rescueProgress = 0;

  /** 0 is the player this computer belongs to; 1 is whoever joined them. */
  constructor(readonly index: number) {}

  level(id: UpgradeId): number {
    return this.upgrades[id] ?? 0;
  }

  get maxHp(): number {
    return PLAYER.baseMaxHp + this.level('vitality') * 15;
  }

  /** Down or dead, either way you are not fighting. */
  get isPlaying(): boolean {
    return !this.downed && this.hp > 0;
  }

  /**
   * What a swing hits for. The Star Sword replaces your damage outright rather than
   * adding to it, so it is worth exactly the same to a new player as to a maxed one.
   * A screech still takes its cut — earmuffs matter even holding a star.
   */
  get damage(): number {
    const base = this.hasStarSword
      ? PLANET.swordDamage
      : PLAYER.baseDamage + this.level('edge') * 5 + this.shards * SHARDS.damagePerShard;
    return Math.round(base * this.screechDamageMultiplier);
  }

  /** All ten shards: the massive power-up. */
  get hasMassivePower(): boolean {
    return this.shards >= SHARDS.forMassive;
  }

  /** What a swing does to this particular demon. Only Thanos / Omega Glitch feel the massive power. */
  damageAgainst(target: MonsterStats): number {
    const isFinal = target.kind === 'thanos' || target.kind === 'omegaglitch';
    const boost = isFinal && this.hasMassivePower ? SHARDS.thanosMultiplier : 1;
    return this.damage * boost;
  }

  /** Per-bullet damage for your active gun/rifle in Dungeons of Demons 2. */
  bulletDamage(target?: MonsterStats): number {
    if (this.hasStarSword) {
      const base = Math.round(WW3.gunDamage * this.screechDamageMultiplier);
      const isFinal = target && (target.kind === 'thanos' || target.kind === 'omegaglitch');
      return isFinal && this.hasMassivePower ? base * SHARDS.thanosMultiplier : base;
    }
    const spec = WEAPONS[this.weapon];
    const perShot = Math.max(1, Math.round(this.damage * spec.damageScale));
    const isFinal = target && (target.kind === 'thanos' || target.kind === 'omegaglitch');
    return isFinal && this.hasMassivePower ? perShot * SHARDS.thanosMultiplier : perShot;
  }

  /** Cooldown between shots in Dungeons of Demons 2, accounting for weapon rate. */
  get fireCooldown(): number {
    if (this.hasStarSword) return this.attackCooldown;
    return this.attackCooldown * WEAPONS[this.weapon].cooldownScale;
  }

  setWeapon(id: WeaponId): void {
    this.weapon = id;
  }

  cycleWeapon(): WeaponId {
    const idx = WEAPON_ORDER.indexOf(this.weapon);
    this.weapon = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
    return this.weapon;
  }

  /** Earmuffs are all-or-nothing: one pair and screeches stop mattering. */
  get blocksScreech(): boolean {
    return this.level('earmuffs') > 0;
  }

  get isScreeched(): boolean {
    return this.screechTimer > 0 && !this.blocksScreech;
  }

  get screechDamageMultiplier(): number {
    return this.isScreeched ? 1 - SCREECH.attackReduction : 1;
  }

  /**
   * What is left of a hit after armour. Clamped at 0.2 so that raising Armour's
   * maxLevel later can never reach zero — or go negative and heal you.
   */
  get damageMultiplier(): number {
    return Math.max(0.2, 1 - this.level('armour') * ARMOUR_PER_LEVEL);
  }

  get speed(): number {
    return PLAYER.baseSpeed * (1 + this.level('swiftness') * 0.08);
  }

  get attackCooldown(): number {
    return PLAYER.baseAttackCooldown * Math.pow(0.93, this.level('frenzy'));
  }

  get coinMultiplier(): number {
    return 1 + this.level('greed') * 0.25;
  }

  get fragmentsPerKill(): number {
    return 1 + this.level('harvest');
  }

  /** How many crates you walk onto each new floor with. */
  get cratesPerFloor(): number {
    return CRATES.startingCount + this.level('crates');
  }

  /** The wardrobe is one purchase; after that every look is free to switch to. */
  get canChangeAvatar(): boolean {
    return this.level('avatar') > 0;
  }

  get avatarName(): string {
    return avatarName(this.avatar);
  }

  get hasRevenant(): boolean {
    return this.level('revenant') > 0;
  }

  /** Everything a new floor resets, whoever you are. */
  refreshForFloor(): void {
    this.revenantUsed = false;
    this.screechTimer = 0;
    this.crates = this.cratesPerFloor;
    this.hasStarSword = false;
    this.downed = false;
    this.rescueProgress = 0;
  }
}

/**
 * Everything that survives between floors, plus who is playing. Run-scoped things
 * (monsters left alive, where the doors are) live on the dungeon scene, not here.
 */
export class GameState {
  /** Which game is loaded: 1 = Dungeons of Demons, 2 = Dungeons of Demons 2 (WW3). */
  campaign: Campaign = 1;
  coins = 0;
  galaxyCoins = 0;
  floor = 1;
  deepestFloor = 1;
  /** Fragments left over after the last whole key was assembled. Shared by the party. */
  fragments = 0;
  /** Whole keys in hand. Run-scoped: spent on locked doors, never saved. */
  keys = 0;
  /** Cage pieces toward the next cage, and whole cages in hand. Run-scoped, like keys. */
  cagePieces = 0;
  cages = 0;
  /** Theme tune off. A setting rather than progress, so a save wipe leaves it alone. */
  musicOff = false;
  /**
   * The last tenth floor whose ????? Shard was picked up or left lying. One number
   * answers "is this floor's shard gone?" for every floor below it too.
   */
  shardFloor = 0;

  /** One entry per person playing. Index 0 owns the save on this computer. */
  players: PlayerState[] = [new PlayerState(0)];

  constructor() {
    this.load();
    this.me.hp = this.me.maxHp;
  }

  /** The player this computer belongs to — the one whose save is on disk. */
  get me(): PlayerState {
    return this.players[0];
  }

  get isCoop(): boolean {
    return this.players.length > 1;
  }

  get isWW3(): boolean {
    return this.campaign === 2;
  }

  /**
   * Switches between Dungeons of Demons 1 and Dungeons of Demons 2: World War 3.
   * Each campaign keeps its own save slot so nothing in D&D 1 is ever overwritten.
   */
  setCampaign(c: Campaign): void {
    if (this.campaign === c) return;
    const muted = this.musicOff;
    this.campaign = c;
    this.fragments = 0;
    this.keys = 0;
    this.cagePieces = 0;
    this.cages = 0;
    this.players = [new PlayerState(0)];
    this.load();
    this.musicOff = muted;
    this.me.refreshForFloor();
    this.me.hp = this.me.maxHp;
  }

  /** Everyone still on their feet. Empty means the run is over. */
  get living(): PlayerState[] {
    return this.players.filter((p) => p.isPlaying);
  }

  /**
   * Sets how many people are playing.
   *
   * Player two inherits a copy of player one's upgrades. There is only one save on
   * this computer, so there is nothing else for them to inherit — and a second
   * player who swung for 20 while you swung for 70 would be a liability rather than
   * a help. Once the game is networked each player brings their own save instead,
   * which is why upgrades live on PlayerState and not here.
   */
  setPlayerCount(n: number): void {
    const count = Math.max(1, Math.min(2, Math.floor(n)));
    while (this.players.length > count) this.players.pop();
    while (this.players.length < count) {
      const joiner = new PlayerState(this.players.length);
      joiner.upgrades = { ...this.me.upgrades };
      joiner.avatar = this.me.avatar;
      joiner.weapon = this.me.weapon;
      joiner.shards = this.me.shards;
      joiner.hp = joiner.maxHp;
      this.players.push(joiner);
    }
  }

  /** Coins needed for the next galaxy coin, and how far along you are. */
  get galaxyProgress(): number {
    return (this.coins % CURRENCY.coinsPerGalaxyCoin) / CURRENCY.coinsPerGalaxyCoin;
  }

  canConvert(): boolean {
    return this.coins >= CURRENCY.coinsPerGalaxyCoin;
  }

  /** Trades coins for a single galaxy coin. Returns false if you can't afford it. */
  convertToGalaxyCoin(): boolean {
    if (!this.canConvert()) return false;
    this.coins -= CURRENCY.coinsPerGalaxyCoin;
    this.galaxyCoins += 1;
    this.save();
    return true;
  }

  costOf(u: Upgrade, who: PlayerState = this.me): number {
    return u.cost(who.level(u.id));
  }

  canAfford(u: Upgrade, who: PlayerState = this.me): boolean {
    if (who.level(u.id) >= u.maxLevel) return false;
    const cost = this.costOf(u, who);
    return u.tier === 'coin' ? this.coins >= cost : this.galaxyCoins >= cost;
  }

  /** The party pays; the player standing at the pad is the one who gets the upgrade. */
  buy(u: Upgrade, who: PlayerState = this.me): boolean {
    if (!this.canAfford(u, who)) return false;
    const cost = this.costOf(u, who);
    if (u.tier === 'coin') this.coins -= cost;
    else this.galaxyCoins -= cost;
    who.upgrades[u.id] = who.level(u.id) + 1;
    if (u.id === 'vitality') who.hp = who.maxHp;
    this.save();
    return true;
  }

  /** Refuses unknown looks, and refuses everything until the wardrobe is bought. */
  setAvatar(id: string, who: PlayerState = this.me): boolean {
    if (!who.canChangeAvatar || !isAvatarId(id)) return false;
    who.avatar = id;
    this.save();
    return true;
  }

  /** Loot is shared, but it is the killer's own MORE! that decides how much drops. */
  addCoins(n: number, by: PlayerState = this.me): void {
    this.coins += Math.round(n * by.coinMultiplier);
  }

  /**
   * Whether this floor still has a ????? Shard to give: a tenth floor whose shard
   * nobody has picked up yet. False once you leave — a shard left lying is gone.
   */
  get shardOnThisFloor(): boolean {
    return this.floor % SHARDS.everyNFloors === 0 && this.floor > this.shardFloor;
  }

  /**
   * Somebody picked up this floor's shard. Everyone gets it, once — dying after
   * picking it up and killing the boss again on the replay does not pay twice.
   */
  earnShard(): boolean {
    if (!this.shardOnThisFloor) return false;
    this.shardFloor = this.floor;
    for (const p of this.players) p.shards += 1;
    this.save();
    return true;
  }

  /**
   * Moves the party to floor n: through the portal, or a trap or a giving tile.
   * A shard still lying on the floor you leave is gone for good, whichever way you go,
   * so a trap that brings you back does not give that Demon Lord a second one to drop.
   */
  goToFloor(n: number, shardLeftLying: boolean): void {
    if (shardLeftLying) this.shardFloor = Math.max(this.shardFloor, this.floor);
    this.floor = Math.max(1, n);
    this.deepestFloor = Math.max(this.deepestFloor, this.floor);
    this.save();
  }

  /**
   * A coin tile: a trap takes TRAPS.coinLoss of the party's coins, a giving tile adds
   * GIFTS.coinGain. Returns how many coins moved.
   */
  tileCoins(good: boolean): number {
    const n = Math.round(this.coins * (good ? GIFTS.coinGain : TRAPS.coinLoss));
    this.coins += good ? n : -n;
    this.save();
    return n;
  }

  /** Picks up one cage piece. Returns true if that one finished a cage. */
  addCagePiece(): boolean {
    this.cagePieces += 1;
    if (this.cagePieces < CAGES.piecesPerCage) return false;
    this.cagePieces -= CAGES.piecesPerCage;
    this.cages += 1;
    return true;
  }

  /** Adds fragments, rolling every full set over into a whole key. */
  addFragments(n: number): { keysGained: number } {
    this.fragments += n;
    const keysGained = Math.floor(this.fragments / KEYS.fragmentsPerKey);
    this.fragments -= keysGained * KEYS.fragmentsPerKey;
    return { keysGained };
  }

  save(): void {
    // Only player one is written down: this is their computer and their save. A
    // second player on the same keyboard is a guest for the length of the run.
    const data: SaveData = {
      coins: this.coins,
      galaxyCoins: this.galaxyCoins,
      floor: this.floor,
      deepestFloor: this.deepestFloor,
      upgrades: this.me.upgrades,
      avatar: this.me.avatar,
      musicOff: this.musicOff,
      shards: this.me.shards,
      shardFloor: this.shardFloor,
      weapon: this.me.weapon,
    };
    try {
      localStorage.setItem(saveKeyFor(this.campaign), JSON.stringify(data));
    } catch {
      /* private browsing, quota, etc. — the run still works, it just won't persist. */
    }
  }

  load(): void {
    let data = emptySave();
    const key = saveKeyFor(this.campaign);
    try {
      let raw = localStorage.getItem(key);

      // Nothing under the current name — adopt a save from an older one and move it
      // across, so a rename never costs anyone their progress (D&D 1 only).
      if (raw === null && this.campaign === 1) {
        for (const legacy of LEGACY_SAVE_KEYS) {
          const old = localStorage.getItem(legacy);
          if (old !== null) {
            raw = old;
            localStorage.setItem(SAVE_KEY, old);
            localStorage.removeItem(legacy);
            break;
          }
        }
      }

      if (raw) data = { ...data, ...(JSON.parse(raw) as SaveData) };
    } catch {
      /* corrupt or unreadable save — start fresh rather than crash. */
    }
    this.coins = data.coins;
    this.galaxyCoins = data.galaxyCoins;
    this.floor = data.floor;
    this.deepestFloor = data.deepestFloor;
    this.me.upgrades = data.upgrades ?? {};
    // A look from an older save that no longer exists falls back to the delver.
    this.me.avatar = isAvatarId(data.avatar) ? data.avatar : DEFAULT_AVATAR;
    this.me.weapon = isWeaponId(data.weapon) ? data.weapon : 'gun';
    this.musicOff = data.musicOff === true;
    // A save from before shards existed: you already beat every Demon Lord above the
    // deepest floor you reached, so you are given those shards.
    const beaten = Math.max(0, Math.floor((data.deepestFloor - 1) / SHARDS.everyNFloors));
    const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    this.me.shards = count(data.shards) ? Math.floor(data.shards) : beaten;
    this.shardFloor = count(data.shardFloor) ? Math.floor(data.shardFloor) : beaten * SHARDS.everyNFloors;
  }

  reset(): void {
    const fresh = emptySave();
    // Deliberately not reset: whether you want the tune on is a preference, not
    // progress, and wiping a save to start again should not start it blaring.
    this.coins = fresh.coins;
    this.galaxyCoins = fresh.galaxyCoins;
    this.floor = fresh.floor;
    this.deepestFloor = fresh.deepestFloor;
    this.fragments = 0;
    this.keys = 0;
    this.cagePieces = 0;
    this.cages = 0;
    this.shardFloor = 0;
    // A wipe drops back to one player: co-op is chosen fresh from the title screen.
    this.players = [new PlayerState(0)];
    this.me.upgrades = {};
    this.me.avatar = DEFAULT_AVATAR;
    this.me.weapon = 'gun';
    this.me.refreshForFloor();
    this.me.hp = this.me.maxHp;
    this.save();
  }
}

/** Single shared instance — scenes read and mutate this directly. */
export const gameState = new GameState();
