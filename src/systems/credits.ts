import { AVATARS, avatarTexture } from './avatars';
import { CAGES, CREDITS, MONSTERS } from './config';

/**
 * The rolling credits for Dungeons of Demons.
 *
 * Kept as plain data here (like `stories.ts`) so changing a name, adding a credit,
 * or checking the list in tests never means digging through scene code.
 */

export interface CreditSprite {
  /** Texture key baked at boot (e.g. 'imp', 'thanos', 'starsword', 'avatar:pizza'). */
  texture: string;
  /** Runtime tint for sprites drawn white (demons, cages, cracks, sparkles). */
  tint?: number;
  /** Visual scale in the credits. */
  scale?: number;
  /** Short caption under the sprite in a parade grid. */
  caption?: string;
}

export interface CreditEntry {
  /** Small gold/violet role label above the names. */
  role?: string;
  /** Main lines under the role. */
  names: string[];
  /** Sprites shown alongside or below the entry. */
  sprites?: CreditSprite[];
  /** When true, sprites render in rows of up to 5 with captions underneath. */
  parade?: boolean;
}

export interface CreditSection {
  heading: string;
  entries: CreditEntry[];
}

export const CREDITS_BANNER = {
  title: 'DUNGEONS',
  subtitle: 'of DEMONS',
  tagline: 'Earn shards, get MASSIVE power and have fun hitting Thanos!',
};

export const CREDITS_SECTIONS: CreditSection[] = [
  {
    heading: 'CREATED BY',
    entries: [
      {
        role: 'CREATION MASTERMINDS',
        names: ['Biking Designers'],
      },
      {
        role: 'PARENT, CO-PILOT & TECH SUPPORT',
        names: ['Dad'],
      },
      {
        role: 'OFFICIAL SHOP NAMING COMMITTEE',
        names: ['LESS · MORE! · TAKE THAT!', 'Cute Fluffy Earmuffs'],
      },
    ],
  },
  {
    heading: 'STARRING THE DEMONS',
    entries: [
      {
        role: 'THE IMP',
        names: ['Hopping Trouble · Stuck in a Cage Forever'],
        sprites: [{ texture: 'imp', tint: MONSTERS.imp.tint, scale: 2.5 }],
      },
      {
        role: 'THE BRUTE',
        names: ['Heavy Stomper · Escapes a Cage in 100 Moves'],
        sprites: [{ texture: 'brute', tint: MONSTERS.brute.tint, scale: 2.1 }],
      },
      {
        role: 'THE WRAITH & THE GRAVES',
        names: ['Loudest Screamer · Slips Straight Out of Cages'],
        sprites: [
          { texture: 'wraith', tint: MONSTERS.wraith.tint, scale: 2.4 },
          { texture: 'grave', scale: 1.9 },
        ],
      },
      {
        role: 'THE DEMON LORD',
        names: ['Keeper of the Ten Crowns · 100 Health'],
        sprites: [{ texture: 'boss', tint: MONSTERS.boss.tint, scale: 1.8 }],
      },
      {
        role: 'AND INTRODUCING...',
        names: ['THANOS', '40,000 Health on the Weird Planet'],
        sprites: [{ texture: 'thanos', tint: MONSTERS.thanos.tint, scale: 2.1 }],
      },
    ],
  },
  {
    heading: 'THE HEROES',
    entries: [
      {
        role: 'ALL TEN WARDROBE LOOKS',
        names: ['Every One a Champion'],
        parade: true,
        sprites: AVATARS.map((a) => ({
          texture: avatarTexture(a.id),
          scale: 2.2,
          caption: a.name,
        })),
      },
    ],
  },
  {
    heading: 'STUNT PROPS & GEAR',
    entries: [
      {
        role: 'THE STAR SWORD',
        names: ['500 Damage · Forged on the Weird Planet'],
        sprites: [{ texture: 'starsword', scale: 2.3 }],
      },
      {
        role: 'THE ????? SHARDS',
        names: ['Collect All 10 for MASSIVE Power'],
        sprites: [{ texture: 'shard', scale: 2.4 }],
      },
      {
        role: 'CUTE FLUFFY EARMUFFS',
        names: ['6,000 Coins · Official Anti-Screech Dept.'],
        sprites: [{ texture: 'earmuffs', scale: 2.4 }],
      },
      {
        role: 'POCKET WALLS & THE CAGE MAKER',
        names: ['Crates (Q) · Cages (C)'],
        sprites: [
          { texture: 'crate', scale: 1.6 },
          { texture: 'cage', tint: CAGES.tint, scale: 1.25 },
        ],
      },
      {
        role: 'OUT WITTED! TRAPS & GIVING TILES',
        names: ['Watch Close for the Tiny T and Tiny G'],
        sprites: [
          { texture: 'trap', tint: 0xff4a5e, scale: 1.5 },
          { texture: 'gift', tint: 0x4ade80, scale: 1.5 },
        ],
      },
    ],
  },
  {
    heading: 'MUSIC & SOUND',
    entries: [
      {
        role: 'THEME ONE',
        names: ['"dum dumdum dummmm dom dom dam"'],
      },
      {
        role: 'THEME TWO',
        names: ['"boy girl cat mouse cheese"'],
      },
      {
        role: 'PERFORMED BY',
        names: ['Pure Maths & Computer Waves (Zero MP3s)'],
      },
    ],
  },
  {
    heading: 'BUILT WITH',
    entries: [
      {
        role: 'ENGINE & PIXELS',
        names: ['Phaser · TypeScript · Vite', 'Zero Art Files — Every Sprite Drawn in Code'],
      },
    ],
  },
  {
    heading: 'SPECIAL THANKS',
    entries: [
      {
        role: 'TWO PLAYERS ON ONE KEYBOARD',
        names: ['Player One & Player Two'],
      },
      {
        role: 'AND MOST OF ALL',
        names: ['YOU — for brave dungeon delving!'],
      },
    ],
  },
];

export const CREDITS_FINALE = {
  heading: 'THANKS FOR PLAYING!',
  line: 'The castle always has more floors.',
};

/** Whether clearing this floor rolls the credits after its story chapter. */
export function hasCreditsAfter(floor: number): boolean {
  return floor === CREDITS.afterFloor;
}
