/**
 * Storyboard script for the post-credits stinger teasing Dungeons of Demons 2.
 *
 * Kept as plain data (like `stories.ts` and `credits.ts`) so the pacing, captions,
 * and teaser title can be checked in tests and tuned without hunting through scene code.
 */

export type StingerAct = 'exit' | 'years' | 'ww3' | 'resolve' | 'title';

export interface StingerBeat {
  /** Seconds from the start of the stinger when this beat triggers. */
  at: number;
  act: StingerAct;
  /** Subtitle shown in the lower cinema letterbox bar (empty clears it). */
  caption: string;
}

export const STINGER_BEATS: StingerBeat[] = [
  {
    at: 0.6,
    act: 'exit',
    caption: 'After 101 floors, you push open the heavy castle door...',
  },
  {
    at: 4.3,
    act: 'years',
    caption: 'Vines cover the stone. Broken clocks. Rust everywhere.',
  },
  {
    at: 7.4,
    act: 'years',
    caption: 'Wait... how long were you down there? It has been YEARS!',
  },
  {
    at: 10.6,
    act: 'ww3',
    caption: 'Red clouds fill the sky. Jets roar over the mountains.',
  },
  {
    at: 13.9,
    act: 'ww3',
    caption: 'While you were fighting demons... WORLD WAR 3 began.',
  },
  {
    at: 17.0,
    act: 'resolve',
    caption: 'One fight ended. A bigger one just started.',
  },
  {
    at: 19.6,
    act: 'title',
    caption: '',
  },
];

export const STINGER_TITLE = {
  title: 'DUNGEONS',
  subtitle: 'of DEMONS 2',
  tagline: '— WORLD WAR 3 —',
  comingSoon: 'NOW PLAYABLE!',
};

export const STINGER_PROPS = {
  signText: 'CLOSED\n50 YRS',
  alertHeading: 'ALERT',
  alertBody: 'WORLD WAR 3',
};
