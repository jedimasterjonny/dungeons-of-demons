/**
 * The story, told a piece at a time. One chapter lands after every tenth floor —
 * right after a boss falls — and the last two are the ending: out of the castle, onto
 * a strange planet, and the thing that is waiting there.
 *
 * Keyed by the floor you have just finished, so `storyAfterFloor(10)` is what you read
 * on your way down to floor 11.
 */

import { type Campaign } from './config';

export interface Story {
  /** The floor you just cleared. */
  afterFloor: number;
  title: string;
  /** Each page is shown on its own, a few lines at a time. */
  pages: string[][];
}

export const STORIES: Story[] = [
  {
    afterFloor: 10,
    title: 'THE FIRST CROWN',
    pages: [
      [
        'The Demon Lord falls, and its crown cracks in half.',
        '',
        'From somewhere far below, something laughs.',
        '"That was the first of us," it says. "There are nine more."',
      ],
    ],
  },
  {
    afterFloor: 20,
    title: 'THE WARM WALLS',
    pages: [
      [
        'The second crown crumbles to dust in your hand.',
        '',
        'You notice the walls are warm. Not hot — warm,',
        'like something asleep.',
        '',
        'The castle breathes in. Then out. Then in again.',
      ],
    ],
  },
  {
    afterFloor: 30,
    title: 'THE OTHERS',
    pages: [
      [
        'Behind the third crown you find scratches in the stone.',
        '',
        'Names. Hundreds of them. Everyone who came down here',
        'before you and did not come back up.',
      ],
      [
        'At the very bottom, freshly cut, there is a space.',
        '',
        'It is exactly the size of your name.',
        'You keep going.',
      ],
    ],
  },
  {
    afterFloor: 40,
    title: 'WHAT THE KEYS ARE MADE OF',
    pages: [
      [
        'You have been forging keys from demon dust for forty floors.',
        '',
        'Tonight one of them turns in your hand, on its own,',
        'and points down.',
        '',
        'The keys want to go deeper too.',
      ],
    ],
  },
  {
    afterFloor: 50,
    title: 'HALFWAY',
    pages: [
      [
        'The fifth crown does not crack. It opens, like a mouth.',
        '',
        '"Halfway," it says. "Turn around and I will let you out.',
        'You can keep the coins. You can keep the crates."',
      ],
      [
        'You think about it for exactly one second.',
        '',
        'Then you shut the mouth with your boot',
        'and take the stairs down.',
      ],
    ],
  },
  {
    afterFloor: 60,
    title: 'THE CASTLE IS NOT A CASTLE',
    pages: [
      [
        'Floor sixty has a window.',
        '',
        'Sixty floors underground, and a window.',
        '',
        'Through it you see stars going past. Fast.',
        'The castle is not sitting on the ground at all.',
        'It is moving.',
      ],
    ],
  },
  {
    afterFloor: 70,
    title: 'THE DEMONS ARE RUNNING',
    pages: [
      [
        'Something is wrong with the demons on this floor.',
        '',
        'They are not chasing you. They are running past you,',
        'going up, climbing over each other to get out.',
      ],
      [
        'One of them stops. Looks at you. Points down.',
        '',
        '"Not us," it says. "It. It is down there."',
        'Then it runs.',
      ],
    ],
  },
  {
    afterFloor: 80,
    title: 'THE SKY UNDERNEATH',
    pages: [
      [
        'The eighth crown breaks and the ceiling breaks with it.',
        '',
        'Above you: rock, as always.',
        'Below you, through the cracks in the floor: sky.',
        '',
        'Purple sky. Two suns. You are nearly through.',
      ],
    ],
  },
  {
    afterFloor: 90,
    title: 'THE LAST DOOR',
    pages: [
      [
        'Ninety floors. Nine crowns. One door left.',
        '',
        'It is not locked. It has never been locked.',
        'It has a handle on your side and nothing on the other.',
      ],
      [
        'Behind it you can hear the tenth Demon Lord',
        'sharpening something very large.',
        '',
        'You put your hand on the handle.',
      ],
    ],
  },
  {
    afterFloor: 100,
    title: 'OUT OF THE CASTLE',
    pages: [
      [
        'The tenth crown falls. And then it is quiet.',
        '',
        'No more stairs down. No more floors.',
        'Just a door, standing open, with light coming through it.',
        '',
        'You step out of the castle.',
      ],
      [
        'There is no ground.',
        '',
        'You fall for a long, long time — past the castle,',
        'past the stars, past two suns —',
        '',
        'and you land on a weird planet.',
      ],
      [
        'Purple sand. Orange rock. A sky full of broken moons.',
        '',
        'And standing in the middle of it, waiting,',
        'as if he has been waiting the whole hundred floors:',
        '',
        'THANOS.',
      ],
      [
        'He is enormous. He does not chase. He does not scream.',
        'He simply starts walking towards you.',
        '',
        'His health bar goes all the way across the sky.',
        '40,000.',
        '',
        'Good luck.',
      ],
    ],
  },
  {
    afterFloor: 101,
    title: 'THE TITAN FALLS',
    pages: [
      [
        'Forty thousand. You took it down twenty at a time.',
        '',
        'Thanos goes to one knee, and then to no knees at all,',
        'and the purple sand blows over where he was standing.',
      ],
      [
        'The broken moons come back together.',
        'The two suns come up at once.',
        '',
        'And far above you, small and dark against the light,',
        'the castle turns around and starts coming back.',
      ],
      [
        'It lands beside you and opens its door.',
        '',
        'There are more floors inside. There are always more floors.',
        '',
        'You dust off your sword and walk back in.',
      ],
    ],
  },
];

export const WW3_STORIES: Story[] = [
  {
    afterFloor: 10,
    title: 'SIGNAL LOST',
    pages: [
      [
        'The Glitch dissolves into static, leaving a glowing Shard.',
        '',
        'A cracked radio beside the bunker sputters to life:',
        '"Soldiers, tanks, titans... something is bending them all."',
      ],
    ],
  },
  {
    afterFloor: 20,
    title: 'BLACKOUT ZONE',
    pages: [
      [
        'The power grid dies across the entire sector.',
        '',
        'In the dark, you hear heavy tank treads grinding closer',
        'and the hum of something flickering between shapes.',
      ],
    ],
  },
  {
    afterFloor: 30,
    title: 'FIFTY YEARS',
    pages: [
      [
        'Pinned to a bunker wall is a faded newspaper.',
        'The date is fifty years after you entered the castle.',
        '',
        'The war did not start with people.',
        'It started the day the sky tore open.',
      ],
    ],
  },
  {
    afterFloor: 40,
    title: 'BROKEN RADAR',
    pages: [
      [
        'Every radar screen in the command room shows one dot.',
        '',
        'One second it looks like a soldier. The next, a tank.',
        'Then a towering titan. Then nothing at all.',
      ],
    ],
  },
  {
    afterFloor: 50,
    title: 'HALFWAY TO GROUND ZERO',
    pages: [
      [
        'Fifty warzones cleared. Your rifle barrel is still warm.',
        '',
        'Across the smoke, a neon crack splits the red clouds.',
        'Whatever is morphing the army is waiting right below it.',
      ],
    ],
  },
  {
    afterFloor: 60,
    title: 'TITAN FOUNDRY',
    pages: [
      [
        'You find rows of empty Titan shells, frozen mid-step.',
        '',
        'One of them flickers purple for half a second —',
        'like the memory of a demon from a hundred floors ago.',
      ],
    ],
  },
  {
    afterFloor: 70,
    title: 'STATIC IN THE SKY',
    pages: [
      [
        'The fighter jets above suddenly stop in mid-air,',
        'pixelate into neon squares, and vanish.',
        '',
        'The Glitch is not just fighting the war.',
        'It is rewriting the whole world.',
      ],
    ],
  },
  {
    afterFloor: 80,
    title: 'THE CRACKED HORIZON',
    pages: [
      [
        'Behind the eightieth bunker, the ground turns to wireframes',
        'and glowing cyan dust.',
        '',
        'Two suns flicker through the static. Almost there.',
      ],
    ],
  },
  {
    afterFloor: 90,
    title: 'LAST LINE OF DEFENCE',
    pages: [
      [
        'Ninety sectors down. Nine shards humming in your pocket.',
        '',
        'Ahead stands a blast door flickering red, blue and green.',
        'You check your rifle and kick it open.',
      ],
    ],
  },
  {
    afterFloor: 100,
    title: 'GROUND ZERO',
    pages: [
      [
        'The tenth Glitch shatters — and the entire battlefield',
        'folds inside out like a broken television screen.',
      ],
      [
        'You drop into Ground Zero: shattered concrete floating',
        'in a storm of neon static and broken code.',
        '',
        'Standing in the middle, shifting from Soldier to Tank',
        'to Titan to a flickering purple shadow of Thanos:',
        '',
        'THE OMEGA GLITCH.',
      ],
      [
        '40,000 health. Every form it has ever stolen.',
        '',
        'Beside your boots glows the Hyper Railgun.',
        'Lock and load.',
      ],
    ],
  },
  {
    afterFloor: 101,
    title: 'SIGNAL RESTORED',
    pages: [
      [
        'The Omega Glitch freezes in a burst of cyan sparks,',
        'shatters into a million pixels, and disappears.',
      ],
      [
        'Above Ground Zero, the red clouds part.',
        'The sirens fall silent. The sky turns blue again.',
      ],
      [
        'World War 3 is over.',
        'You sling your rifle over your shoulder and grin.',
        '',
        'Ready for whatever comes next.',
      ],
    ],
  },
];

export function storyAfterFloor(floor: number, campaign: Campaign = 1): Story | undefined {
  const list = campaign === 2 ? WW3_STORIES : STORIES;
  return list.find((s) => s.afterFloor === floor);
}

export function hasStoryAfter(floor: number, campaign: Campaign = 1): boolean {
  return storyAfterFloor(floor, campaign) !== undefined;
}
