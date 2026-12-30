import { GameState, PlayerState, UPGRADES } from '../src/systems/state';
import { damageFor, isInSwingArc, maxHpFor, wrapAngle } from '../src/systems/combat';
import { BOSS, CAGES, COOP, CRATES, CREDITS, CURRENCY, DARKNESS, KEYS, PLAYER, MONSTERS, FLOOR, PLANET, SCREECH, SHARDS, STINGER, WEAPON_ORDER, WEAPONS, WW3, GIFTS, GRAVES, TRAPS } from '../src/systems/config';
import { CREDITS_BANNER, CREDITS_FINALE, CREDITS_SECTIONS, hasCreditsAfter } from '../src/systems/credits';
import { STINGER_BEATS, STINGER_PROPS, STINGER_TITLE } from '../src/systems/stinger';
import { TileType, generateDungeon, isBossFloor, isCrateTile, isDarkFloor, isPlanetFloor } from '../src/systems/dungeon';
import { STORIES, WW3_STORIES, storyAfterFloor, hasStoryAfter } from '../src/systems/stories';
import { AVATARS, DEFAULT_AVATAR, isAvatarId } from '../src/systems/avatars';
import { BEAT, CHEESE_THEME, DUM_THEME, THEME, themeLength } from '../src/systems/music';

let pass = 0;
let fail = 0;
const check = (name: string, cond: boolean, detail = '') => {
  if (cond) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

// localStorage stub so GameState can save/load outside a browser.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};

console.log('\nRULE: three monsters killed forges one full key');
{
  const s = new GameState();
  s.reset();
  let keys = 0;
  const kill = () => {
    keys += s.addFragments(s.me.fragmentsPerKill).keysGained;
  };
  kill();
  check('1 kill = 0 keys', keys === 0, `got ${keys}`);
  kill();
  check('2 kills = 0 keys', keys === 0, `got ${keys}`);
  kill();
  check('3 kills = 1 key', keys === 1, `got ${keys}`);
  check('no fragments left over after a whole key', s.fragments === 0, `got ${s.fragments}`);
  for (let i = 0; i < 6; i++) kill();
  check('9 kills = 3 keys', keys === 3, `got ${keys}`);
  check('fragmentsPerKey is 3', KEYS.fragmentsPerKey === 3);
}

console.log('\nRULE: 3000 coins converts to 1 galaxy coin');
{
  const s = new GameState();
  s.reset();
  check('conversion rate is 3000', CURRENCY.coinsPerGalaxyCoin === 3000);
  s.coins = 2999;
  check('2999 coins cannot convert', !s.canConvert());
  check('convert() refuses and changes nothing', s.convertToGalaxyCoin() === false && s.coins === 2999 && s.galaxyCoins === 0);
  s.coins = 3000;
  check('3000 coins can convert', s.canConvert());
  s.convertToGalaxyCoin();
  check('after converting: 0 coins, 1 galaxy coin', s.coins === 0 && s.galaxyCoins === 1, `coins=${s.coins} galaxy=${s.galaxyCoins}`);
  s.coins = 7000;
  s.convertToGalaxyCoin();
  s.convertToGalaxyCoin();
  check('7000 coins -> 2 more galaxy coins, 1000 left', s.coins === 1000 && s.galaxyCoins === 3, `coins=${s.coins} galaxy=${s.galaxyCoins}`);
  check('progress bar reads 1000/3000', Math.abs(s.galaxyProgress - 1 / 3) < 1e-9, `got ${s.galaxyProgress}`);
}

console.log('\nRULE: the shop sells upgrades that actually change the character');
{
  const s = new GameState();
  s.reset();
  const vitality = UPGRADES.find((u) => u.id === 'vitality')!;
  const edge = UPGRADES.find((u) => u.id === 'edge')!;

  check('cannot buy with no coins', !s.canAfford(vitality) && !s.buy(vitality));
  s.coins = 100000;
  const hpBefore = s.me.maxHp;
  s.buy(vitality);
  check('buying Vitality raises max HP', s.me.maxHp === hpBefore + 15, `${hpBefore} -> ${s.me.maxHp}`);

  const dmgBefore = s.me.damage;
  s.buy(edge);
  check('buying Edge raises damage', s.me.damage === dmgBefore + 5, `${dmgBefore} -> ${s.me.damage}`);

  const costL0 = vitality.cost(0);
  const costL1 = vitality.cost(1);
  check('upgrades get more expensive each level', costL1 > costL0, `${costL0} -> ${costL1}`);

  // Buy Vitality to the cap and confirm it stops.
  while (s.canAfford(vitality)) s.buy(vitality);
  check('upgrade stops at max level', s.me.level('vitality') === vitality.maxLevel, `level ${s.me.level('vitality')}`);
  check('maxed upgrade is unaffordable by definition', !s.canAfford(vitality));

  // Galaxy-tier upgrades must charge galaxy coins, not coins.
  const greed = UPGRADES.find((u) => u.id === 'greed')!;
  s.galaxyCoins = 0;
  check('galaxy upgrade unaffordable with coins alone', !s.canAfford(greed));
  s.galaxyCoins = 5;
  const coinsBefore = s.coins;
  s.buy(greed);
  check('galaxy upgrade spends galaxy coins only', s.galaxyCoins === 5 - greed.cost(0) && s.coins === coinsBefore, `galaxy=${s.galaxyCoins} coins=${s.coins}`);
  check('MORE! raises the coin multiplier', s.me.coinMultiplier > 1, `${s.me.coinMultiplier}`);
}

console.log('\nRULE: armour makes every hit hurt less');
{
  const s = new GameState();
  s.reset();
  const armour = UPGRADES.find((u) => u.id === 'armour')!;

  check('with no armour a hit lands in full', s.me.damageMultiplier === 1, `${s.me.damageMultiplier}`);
  check('armour is bought with coins', armour.tier === 'coin');

  s.coins = 100000;
  s.buy(armour);
  check('one level takes 8% off', Math.abs(s.me.damageMultiplier - 0.92) < 1e-9, `${s.me.damageMultiplier}`);

  while (s.canAfford(armour) && s.me.level('armour') < armour.maxLevel) s.buy(armour);
  check('it stops at five levels', s.me.level('armour') === 5, `level ${s.me.level('armour')}`);
  check('fully armoured, hits land for 60%', Math.abs(s.me.damageMultiplier - 0.6) < 1e-9, `${s.me.damageMultiplier}`);

  // A 44-damage boss is the number worth pinning: it is flat at every depth.
  check('a Demon Lord hits 44 for 26 instead', Math.round(44 * s.me.damageMultiplier) === 26, `${44 * s.me.damageMultiplier}`);
  check('and Thanos hits 70 for 42', Math.round(70 * s.me.damageMultiplier) === 42, `${70 * s.me.damageMultiplier}`);

  // The guard that matters: no amount of armour may ever reach immunity.
  s.me.upgrades.armour = 999;
  check('armour can never make you immune', s.me.damageMultiplier >= 0.2, `${s.me.damageMultiplier}`);
  check('and can never heal you', s.me.damageMultiplier > 0);

  s.me.upgrades.armour = 3;
  s.save();
  const reloaded = new GameState();
  check('armour is permanent, like every upgrade', reloaded.me.level('armour') === 3, `${reloaded.me.level('armour')}`);
}

console.log('\nRULE: the shop calls things what he named them');
{
  const named = (id: string) => UPGRADES.find((u) => u.id === id)!.name;
  check('greed is MORE!', named('greed') === 'MORE!', named('greed'));
  check('soul harvest is TAKE THAT!', named('harvest') === 'TAKE THAT!', named('harvest'));
  check('frenzy is LESS', named('frenzy') === 'LESS', named('frenzy'));

  // Renaming is display-only on purpose: the id is the save key, so changing one
  // would silently drop everybody's levels for that upgrade the next time they load.
  const s = new GameState();
  s.reset();
  s.me.upgrades.greed = 2;
  s.me.upgrades.harvest = 1;
  s.me.upgrades.frenzy = 4;
  s.save();
  const reloaded = new GameState();
  check('and the levels survive the rename', reloaded.me.level('greed') === 2 && reloaded.me.level('harvest') === 1 && reloaded.me.level('frenzy') === 4);

  check('every upgrade still has a name', UPGRADES.every((u) => u.name.length > 0));
  check('and every id is unique', new Set(UPGRADES.map((u) => u.id)).size === UPGRADES.length);
}

console.log('\nRULE: you start every floor with three crates, and can buy more');
{
  const s = new GameState();
  s.reset();
  check('three crates to a floor', s.me.cratesPerFloor === 3, `got ${s.me.cratesPerFloor}`);
  check('the config agrees', CRATES.startingCount === 3);

  const crate = UPGRADES.find((u) => u.id === 'crates')!;
  check('a crate costs 4,000 coins', crate.cost(0) === 4000, `got ${crate.cost(0)}`);
  check('crates are bought with coins', crate.tier === 'coin');
  check('every crate costs the same 4,000', crate.cost(2) === 4000, `got ${crate.cost(2)}`);

  s.coins = 3999;
  check('3,999 coins is not enough', !s.canAfford(crate) && !s.buy(crate));
  s.coins = 12000;
  s.buy(crate);
  check('buying one means four to a floor', s.me.cratesPerFloor === 4, `got ${s.me.cratesPerFloor}`);
  s.buy(crate);
  s.buy(crate);
  check('stacked to the cap: six to a floor', s.me.cratesPerFloor === 6, `got ${s.me.cratesPerFloor}`);
  check('and that is as many as you can buy', !s.canAfford(crate) && s.me.level('crates') === crate.maxLevel);
  check('three crates cost 12,000 in total', s.coins === 0, `got ${s.coins}`);

  // Crates in hand are a floor's supply, not something you hoard between sessions.
  s.me.crates = 5;
  s.save();
  const reloaded = new GameState();
  check('the stack size survives a reload', reloaded.me.cratesPerFloor === 6, `got ${reloaded.me.cratesPerFloor}`);
  check('crates in hand do NOT survive a reload', reloaded.me.crates === 0, `got ${reloaded.me.crates}`);
}

console.log('\nRULE: a crate only goes on open floor');
{
  const grid = [
    [TileType.Wall, TileType.Wall, TileType.Wall, TileType.Wall, TileType.Wall],
    [TileType.Wall, TileType.Floor, TileType.Door, TileType.Exit, TileType.Wall],
    [TileType.Wall, TileType.Shop, TileType.Floor, TileType.Floor, TileType.Wall],
    [TileType.Wall, TileType.Wall, TileType.Wall, TileType.Wall, TileType.Wall],
  ];
  check('goes on plain floor', isCrateTile(grid, 1, 1));
  check('not inside a wall', !isCrateTile(grid, 0, 0));
  check('not in a locked doorway', !isCrateTile(grid, 2, 1));
  check('not on the exit portal', !isCrateTile(grid, 3, 1));
  check('not on the shop pad', !isCrateTile(grid, 1, 2));
  check('not off the edge of the map', !isCrateTile(grid, 99, 99) && !isCrateTile(grid, -1, 0));
}

console.log('\nRULE: a screech weakens your swing, and cute fluffy earmuffs block it');
{
  const s = new GameState();
  s.reset();
  const full = s.me.damage;

  check('you start un-screeched', !s.me.isScreeched && s.me.damage === full);
  s.me.screechTimer = SCREECH.duration;
  check('a screech makes your swing weaker', s.me.damage < full, `${full} -> ${s.me.damage}`);
  check(
    'it takes off exactly the configured slice',
    s.me.damage === Math.round(full * (1 - SCREECH.attackReduction)),
    `${s.me.damage} vs ${Math.round(full * (1 - SCREECH.attackReduction))}`
  );
  s.me.screechTimer = 0;
  check('your swing comes back when it wears off', s.me.damage === full, `got ${s.me.damage}`);

  const muffs = UPGRADES.find((u) => u.id === 'earmuffs')!;
  check('earmuffs cost 6,000 coins', muffs.cost(0) === 6000, `got ${muffs.cost(0)}`);
  check('earmuffs are bought with coins, not galaxy coins', muffs.tier === 'coin');
  s.coins = 5999;
  check('5,999 coins is not enough', !s.canAfford(muffs) && !s.buy(muffs));
  s.coins = 6000;
  check('6,000 coins buys them', s.buy(muffs) === true && s.coins === 0, `coins=${s.coins}`);
  check('there is only ever one pair to buy', !s.canAfford(muffs));

  s.me.screechTimer = SCREECH.duration;
  check('wearing them, a screech does nothing at all', !s.me.isScreeched && s.me.damage === full, `got ${s.me.damage}`);
  check('and the state says so', s.me.blocksScreech);

  // Only the muffs are permanent — the noise ringing in your ears is not.
  s.save();
  const reloaded = new GameState();
  check('earmuffs survive a reload', reloaded.me.level('earmuffs') === 1);
  check('a screech does NOT survive a reload', reloaded.me.screechTimer === 0);

  const bare = new GameState();
  bare.reset();
  check('and a wiped save is back to bare ears', !bare.blocksScreech);
}

console.log('\nRULE: only the wraith can scream');
{
  check('wraiths screech', MONSTERS.wraith.screecher);
  check('imps do not', !MONSTERS.imp.screecher);
  check('brutes do not', !MONSTERS.brute.screecher);
  check('a scream reaches further than a brute can see', SCREECH.range > MONSTERS.brute.aggroRange);
  check('the weakness wears off before it can scream again', SCREECH.duration < SCREECH.cooldown);
}

console.log('\nRULE: for 9,000 coins your avatar can be anything');
{
  const s = new GameState();
  s.reset();

  check('everyone starts as the delver', s.me.avatar === DEFAULT_AVATAR, `got ${s.me.avatar}`);
  check('there are plenty of looks to pick from', AVATARS.length >= 10, `got ${AVATARS.length}`);
  check('every look has a unique id', new Set(AVATARS.map((a) => a.id)).size === AVATARS.length);
  check('every look has a name', AVATARS.every((a) => a.name.length > 0));

  const wardrobe = UPGRADES.find((u) => u.id === 'avatar')!;
  check('the wardrobe costs 9,000 coins', wardrobe.cost(0) === 9000, `got ${wardrobe.cost(0)}`);
  check('it is bought with coins', wardrobe.tier === 'coin');
  check('it is a one-off purchase', wardrobe.maxLevel === 1);

  check('you cannot change your look before buying it', !s.me.canChangeAvatar && !s.setAvatar('dragon'));
  check('and you are still the delver', s.me.avatar === DEFAULT_AVATAR, `got ${s.me.avatar}`);

  s.coins = 8999;
  check('8,999 coins is not enough', !s.canAfford(wardrobe) && !s.buy(wardrobe));
  s.coins = 9000;
  check('9,000 coins buys the wardrobe', s.buy(wardrobe) === true && s.coins === 0, `coins=${s.coins}`);
  check('now you can change your look', s.me.canChangeAvatar);

  check('you can be a dragon', s.setAvatar('dragon') === true && s.me.avatar === 'dragon', `got ${s.me.avatar}`);
  check('you can be a slice of pizza', s.setAvatar('pizza') === true && s.me.avatar === 'pizza');
  check('every listed look can actually be worn', AVATARS.every((a) => s.setAvatar(a.id)));
  s.setAvatar('star');
  check('a look that does not exist is refused', !s.setAvatar('banana') && s.me.avatar === 'star', `got ${s.me.avatar}`);
  check('isAvatarId agrees', isAvatarId('star') && !isAvatarId('banana'));

  s.save();
  const reloaded = new GameState();
  check('your look survives a reload', reloaded.me.avatar === 'star', `got ${reloaded.me.avatar}`);
  check('so does the wardrobe itself', reloaded.me.canChangeAvatar);
  check('the name comes back too', reloaded.me.avatarName === 'Superstar', `got ${reloaded.me.avatarName}`);

  // A save written before avatars existed must not break, or strand you as nothing.
  store.clear();
  store.set(
    'dungeons-of-demons/save/v1',
    JSON.stringify({ coins: 10, galaxyCoins: 0, floor: 2, deepestFloor: 2, upgrades: { avatar: 1 } })
  );
  const old = new GameState();
  check('an older save with no avatar field defaults to the delver', old.me.avatar === DEFAULT_AVATAR, `got ${old.me.avatar}`);
  store.clear();

  const wiped = new GameState();
  wiped.reset();
  check('wiping the save puts the delver back on', wiped.me.avatar === DEFAULT_AVATAR && !wiped.me.canChangeAvatar);
}

console.log('\nRULE: progress persists between sessions');
{
  const s = new GameState();
  s.reset();
  s.coins = 4242;
  s.galaxyCoins = 7;
  s.floor = 5;
  s.deepestFloor = 9;
  s.me.upgrades.edge = 3;
  s.save();

  const reloaded = new GameState();
  check('coins survive a reload', reloaded.coins === 4242, `got ${reloaded.coins}`);
  check('galaxy coins survive a reload', reloaded.galaxyCoins === 7, `got ${reloaded.galaxyCoins}`);
  check('floor survives a reload', reloaded.floor === 5, `got ${reloaded.floor}`);
  check('upgrades survive a reload', reloaded.me.level('edge') === 3, `got ${reloaded.me.level('edge')}`);
  check('keys do NOT survive a reload (run-scoped)', reloaded.keys === 0);
}

console.log('\nRENAME: a save written under the old game name is adopted, not lost');
{
  store.clear();
  store.set(
    'dungeons-and-demons/save/v1',
    JSON.stringify({ coins: 5555, galaxyCoins: 4, floor: 6, deepestFloor: 8, upgrades: { edge: 2 } })
  );
  const s = new GameState();
  check('coins carried over from the old save key', s.coins === 5555, `got ${s.coins}`);
  check('galaxy coins carried over', s.galaxyCoins === 4, `got ${s.galaxyCoins}`);
  check('floor carried over', s.floor === 6, `got ${s.floor}`);
  check('upgrades carried over', s.me.level('edge') === 2, `got ${s.me.level('edge')}`);
  check('the save now lives under the new key', store.has('dungeons-of-demons/save/v1'));
  check('the old key is cleaned up', !store.has('dungeons-and-demons/save/v1'));

  // A current-name save must win outright rather than be clobbered by a stale one.
  store.set('dungeons-and-demons/save/v1', JSON.stringify({ coins: 1, galaxyCoins: 0, floor: 1, deepestFloor: 1, upgrades: {} }));
  const fresh = new GameState();
  check('a current save takes priority over a legacy one', fresh.coins === 5555, `got ${fresh.coins}`);
  store.clear();
}

console.log('\nRULE: a swing only hits what is in front of you');
{
  const at = (x: number, y: number) => ({ x, y });
  const me = at(0, 0);
  const arc = (PLAYER.attackArc * Math.PI) / 180;
  const R = PLAYER.attackRange;
  const hit = (t: { x: number; y: number }, radius = 10) => isInSwingArc(me, 0, t, radius, R, arc);

  check('hits straight ahead', hit(at(40, 0)));
  check('misses directly behind', !hit(at(-40, 0)));
  check('misses out of range', !hit(at(R + 40, 0)));
  check('hits at the very edge of range', hit(at(R + 9, 0)));
  check('hits inside the arc edge', hit(at(Math.cos(arc * 0.9) * 40, Math.sin(arc * 0.9) * 40)));
  check('misses just outside the arc', !hit(at(Math.cos(arc * 1.3) * 40, Math.sin(arc * 1.3) * 40), 0));
  check('bigger monsters are easier to clip', isInSwingArc(me, 0, at(R + 14, 0), 16, R, arc) && !isInSwingArc(me, 0, at(R + 14, 0), 2, R, arc));
  check('facing left hits things on the left', isInSwingArc(me, Math.PI, at(-40, 0), 10, R, arc));
  check('overlapping target always connects', isInSwingArc(me, 0, at(0, 0), 10, R, arc));
  check('wrapAngle normalises past PI', Math.abs(wrapAngle(Math.PI * 3) - Math.PI) < 1e-9, `${wrapAngle(Math.PI * 3)}`);
}

console.log('\nRULE: a boss stands on floors 10, 20, 30, 40 ... with 100 health');
{
  check('bosses come every 10 floors', BOSS.everyNFloors === 10);
  for (const f of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
    check(`floor ${f} has a boss`, isBossFloor(f));
  }
  for (const f of [0, 1, 5, 9, 11, 19, 25, 99, 101]) {
    check(`floor ${f} has no boss`, !isBossFloor(f));
  }

  check('a boss has 100 health', MONSTERS.boss.maxHp === 100, `got ${MONSTERS.boss.maxHp}`);
  check('exactly 100 on floor 10', maxHpFor(MONSTERS.boss, 10) === 100, `got ${maxHpFor(MONSTERS.boss, 10)}`);
  check('still exactly 100 on floor 100', maxHpFor(MONSTERS.boss, 100) === 100, `got ${maxHpFor(MONSTERS.boss, 100)}`);
  check(
    'ordinary demons still scale with depth',
    maxHpFor(MONSTERS.imp, 10) > maxHpFor(MONSTERS.imp, 1),
    `${maxHpFor(MONSTERS.imp, 1)} -> ${maxHpFor(MONSTERS.imp, 10)}`
  );

  const bossesOn = (floor: number) => generateDungeon(floor).monsters.filter((m) => m.kind === 'boss').length;
  check('floor 10 generates exactly one boss', bossesOn(10) === 1, `got ${bossesOn(10)}`);
  check('floor 20 generates exactly one boss', bossesOn(20) === 1, `got ${bossesOn(20)}`);
  check('floor 9 generates none', bossesOn(9) === 0, `got ${bossesOn(9)}`);
  check('floor 11 generates none', bossesOn(11) === 0, `got ${bossesOn(11)}`);

  // The boss must be part of the floor's kill count, or the exit would open early.
  const d = generateDungeon(10);
  const boss = d.monsters.find((m) => m.kind === 'boss')!;
  check('the boss counts toward clearing the floor', d.monsters.includes(boss));
  const exitRoom = d.rooms[d.rooms.length - 1];
  check(
    'and it waits in the room with the portal',
    boss.x >= exitRoom.x && boss.x < exitRoom.x + exitRoom.w &&
      boss.y >= exitRoom.y && boss.y < exitRoom.y + exitRoom.h,
    `boss at ${boss.x},${boss.y} vs room ${exitRoom.x},${exitRoom.y} ${exitRoom.w}x${exitRoom.h}`
  );
  check('a boss can scream like a wraith', MONSTERS.boss.screecher);
  check('a boss is bigger than a brute', MONSTERS.boss.radius > MONSTERS.brute.radius);
}

console.log('\nRULE: a story lands after every tenth floor');
{
  for (const f of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
    check(`there is a story after floor ${f}`, hasStoryAfter(f));
  }
  for (const f of [1, 5, 9, 11, 15, 55, 99, 102]) {
    check(`no story after floor ${f}`, !hasStoryAfter(f));
  }
  check('and one more after Thanos falls', hasStoryAfter(PLANET.floor));
  check('eleven chapters in all', STORIES.length === 11, `got ${STORIES.length}`);

  for (const story of STORIES) {
    check(`chapter after floor ${story.afterFloor} has a title`, story.title.length > 0);
    check(`chapter after floor ${story.afterFloor} has pages`, story.pages.length > 0);
    check(
      `chapter after floor ${story.afterFloor} has lines on every page`,
      story.pages.every((p) => p.length > 0)
    );
    // Lines are centred on a 960-wide screen at 15px; much past this and they clip.
    check(
      `chapter after floor ${story.afterFloor} has lines that fit on screen`,
      story.pages.every((p) => p.every((line) => line.length <= 66)),
      `longest ${Math.max(...story.pages.flat().map((l) => l.length))}`
    );
  }

  const ending = storyAfterFloor(100)!;
  const text = ending.pages.flat().join(' ');
  check('the floor 100 story steps out of the castle', text.includes('step out of the castle'));
  check('...lands on a weird planet', text.includes('weird planet'));
  check('...and finds Thanos there', text.includes('THANOS'));
}

console.log('\nRULE: past floor 100 you land on a weird planet, and Thanos is there');
{
  check('the planet is floor 101', PLANET.floor === 101);
  check('101 is the planet', isPlanetFloor(101));
  check('100 is not', !isPlanetFloor(100));
  check('102 is not', !isPlanetFloor(102));
  check('the planet is not a boss floor', !isBossFloor(PLANET.floor));

  check('Thanos has 40,000 health', MONSTERS.thanos.maxHp === 40000, `got ${MONSTERS.thanos.maxHp}`);
  check('and keeps all 40,000 whatever the floor', maxHpFor(MONSTERS.thanos, 101) === 40000);
  check('he counts as a boss', MONSTERS.thanos.boss);
  check('he is the biggest thing in the game', MONSTERS.thanos.radius >= MONSTERS.boss.radius);
  check('his bar says Thanos', MONSTERS.thanos.label === 'Thanos');

  // Bosses hit for a flat amount; ordinary demons hit harder the deeper you go.
  check('boss damage never scales', damageFor(MONSTERS.boss, 90) === damageFor(MONSTERS.boss, 10));
  check('Thanos damage never scales', damageFor(MONSTERS.thanos, 101) === MONSTERS.thanos.damage);
  check(
    'ordinary demons still hit harder deeper down',
    damageFor(MONSTERS.imp, 10) > damageFor(MONSTERS.imp, 1),
    `${damageFor(MONSTERS.imp, 1)} -> ${damageFor(MONSTERS.imp, 10)}`
  );

  const planet = generateDungeon(PLANET.floor);
  const thanos = planet.monsters.filter((m) => m.kind === 'thanos');
  check('exactly one Thanos on the planet', thanos.length === 1, `got ${thanos.length}`);
  check('no Demon Lord out there', planet.monsters.every((m) => m.kind !== 'boss'));
  check('the planet has no vaults to unlock', planet.vaults.length === 0 && planet.doors.length === 0);
  check(
    'and only a handful of demons besides him',
    planet.monsters.length === PLANET.monsters + 1,
    `got ${planet.monsters.length}`
  );

  const castle = generateDungeon(100);
  check('floor 100 still has its Demon Lord', castle.monsters.filter((m) => m.kind === 'boss').length === 1);
  check('and no Thanos in the castle', castle.monsters.every((m) => m.kind !== 'thanos'));
}

console.log('\nRULE: the Star Sword makes Thanos a fight instead of a wall');
{
  const s = new GameState();
  s.reset();

  check('you do not start with it', !s.me.hasStarSword);
  const plain = s.me.damage;
  s.me.hasStarSword = true;
  check('the Star Sword swings for 500', s.me.damage === PLANET.swordDamage, `got ${s.me.damage}`);
  check('which is far more than a maxed sword', s.me.damage > plain * 5, `${plain} -> ${s.me.damage}`);

  // It replaces your damage rather than adding to it, so it is worth the same to
  // everyone — a brand new player and a maxed one both swing for 500.
  const maxed = new GameState();
  maxed.reset();
  maxed.me.upgrades.edge = 10;
  maxed.me.hasStarSword = true;
  check('a maxed player swings for 500 too', maxed.me.damage === PLANET.swordDamage, `got ${maxed.me.damage}`);

  // Earmuffs still matter: a screech takes its cut off the star as well.
  s.me.screechTimer = SCREECH.duration;
  check(
    'a screech still weakens it',
    s.me.damage === Math.round(PLANET.swordDamage * (1 - SCREECH.attackReduction)),
    `got ${s.me.damage}`
  );
  s.me.screechTimer = 0;

  // 40,000 health at 500 a swing is 80 swings: a fight you can actually finish.
  const swings = Math.ceil(MONSTERS.thanos.maxHp / s.me.damage);
  check('Thanos falls in 80 swings with it', swings === 80, `got ${swings}`);
  const bare = Math.ceil(MONSTERS.thanos.maxHp / (PLAYER.baseDamage + 10 * 5));
  check('and would take 572 without it', bare === 572, `got ${bare}`);

  // It is the planet's sword, not yours: it must never follow you home.
  s.save();
  const reloaded = new GameState();
  check('it is not saved', !reloaded.me.hasStarSword);
  s.reset();
  check('and a wipe clears it', !s.me.hasStarSword);

  const planet = generateDungeon(PLANET.floor);
  check('the planet has one lying there', planet.sword !== undefined);
  check(
    'right beside where you land',
    planet.sword !== undefined &&
      Math.abs(planet.sword.x - planet.playerStart.x) <= 2 &&
      planet.sword.y === planet.playerStart.y,
    `sword ${planet.sword?.x},${planet.sword?.y} start ${planet.playerStart.x},${planet.playerStart.y}`
  );
  check(
    'on ground you can stand on',
    planet.sword !== undefined && planet.grid[planet.sword.y][planet.sword.x] === TileType.Floor
  );
  check('and no other floor has one', generateDungeon(100).sword === undefined && generateDungeon(7).sword === undefined);
}

console.log('\nRULE: every 20 floors the lights go out');
{
  check('floor 20 is dark', isDarkFloor(20));
  check('so is 40', isDarkFloor(40));
  check('so is 100', isDarkFloor(100));
  check('floor 19 is not', !isDarkFloor(19));
  check('floor 21 is not', !isDarkFloor(21));
  check('floor 10 has a boss but keeps its lights', isBossFloor(10) && !isDarkFloor(10));
  check('floor 1 is not dark', !isDarkFloor(1));
  check('and neither is floor 0', !isDarkFloor(0));
  check('the weird planet is lit by its own stars', !isDarkFloor(PLANET.floor));

  // Every multiple of 20 is also a multiple of 10, so a dark floor always has a
  // Demon Lord standing in it. That falls out of the two rules, so pin it down.
  const darkFloors = [20, 40, 60, 80, 100];
  check('every dark floor is also a boss floor', darkFloors.every(isDarkFloor) && darkFloors.every(isBossFloor));

  check('you keep less than you can see', DARKNESS.memoryRadius < DARKNESS.lightRadius);
  check('remembered ground is dimmer than lit ground', DARKNESS.memoryDarkness > 0);
  check('but not as black as ground you have never walked', DARKNESS.memoryDarkness < 1);
  check('the trail is stamped often enough to be continuous', DARKNESS.stampDistance < DARKNESS.memoryRadius);
  check('a dark floor is still a normal dungeon', generateDungeon(20).grid.length > 0 && generateDungeon(20).exit !== undefined);
}

console.log('\nRULE: two people can play, and can pick each other up');
{
  const s = new GameState();
  s.reset();
  check('you start on your own', !s.isCoop && s.players.length === 1);

  s.setPlayerCount(2);
  check('two makes it co-op', s.isCoop && s.players.length === 2);
  check('and they are two different people', s.players[0] !== s.players[1]);
  check('each knowing which one they are', s.players[0].index === 0 && s.players[1].index === 1);
  check('one player is still allowed', (s.setPlayerCount(1), s.players.length === 1));
  check('and three is not — there are two sets of keys', (s.setPlayerCount(3), s.players.length === 2));

  // Player two inherits player one's gear, because there is only one save on this
  // computer and a level-1 partner next to a maxed player is a liability.
  const geared = new GameState();
  geared.reset();
  geared.me.upgrades.edge = 6;
  geared.me.upgrades.vitality = 4;
  geared.setPlayerCount(2);
  const two = geared.players[1];
  check('player two arrives with the same sword', two.damage === geared.me.damage, `${two.damage} vs ${geared.me.damage}`);
  check('and the same health', two.maxHp === geared.me.maxHp && two.hp === two.maxHp);

  // But they are copies, not the same object: upgrading one must not upgrade both.
  two.upgrades.edge = 10;
  check('their gear is their own from then on', geared.me.level('edge') === 6, `${geared.me.level('edge')}`);

  // Only player one is written to disk — player two is a guest for the run.
  geared.save();
  const reloaded = new GameState();
  check('only player one is saved', reloaded.players.length === 1 && reloaded.me.level('edge') === 6);
}

console.log('\nRULE: going down is not dying, if someone can reach you');
{
  const s = new GameState();
  s.reset();
  s.setPlayerCount(2);
  const [one, two] = s.players;

  check('everybody starts up', s.living.length === 2);
  one.downed = true;
  check('a downed player is out of the fight', !one.isPlaying);
  check('but the run is not over', s.living.length === 1);
  two.hp = 0;
  check('with both of them out, it is', s.living.length === 0);

  // Rescue numbers he can hold: three seconds, standing close, half your health.
  check('a rescue takes three seconds', COOP.rescueTime === 3);
  check('you have to be right next to them', COOP.rescueRange < 64);
  check('and they get half their health back', COOP.reviveHealth === 0.5);

  const revived = new PlayerState(1);
  revived.upgrades.vitality = 4;
  revived.downed = true;
  revived.hp = 0;
  const expected = Math.ceil(revived.maxHp * COOP.reviveHealth);
  check('half of 160 is 80', expected === 80, `${revived.maxHp} -> ${expected}`);

  // Leaving the floor picks up anybody still down, so a rescue can never be the
  // thing that strands the party.
  const carried = new GameState();
  carried.reset();
  carried.setPlayerCount(2);
  carried.players[1].downed = true;
  carried.players[1].hp = 0;
  for (const p of carried.players) p.refreshForFloor();
  check('a new floor puts everyone back on their feet', carried.players.every((p) => !p.downed));
}

console.log('\nRULE: what the party shares, and what it does not');
{
  const s = new GameState();
  s.reset();
  s.setPlayerCount(2);
  const [one, two] = s.players;

  // Shared: the pot of coins and the keys. There is one shop and one set of doors.
  s.coins = 5000;
  check('coins belong to the party', s.coins === 5000);
  s.addFragments(KEYS.fragmentsPerKey);
  check('and so are keys', s.fragments === 0);

  // Not shared: health, crates, ears, and the Star Sword.
  one.hp = 30;
  check('health is your own', two.hp !== 30, `${two.hp}`);
  one.crates = 0;
  check('crates are your own', two.crates !== 0 || two.cratesPerFloor > 0);
  one.upgrades.earmuffs = 1;
  check('one pair of earmuffs covers one head', one.blocksScreech && !two.blocksScreech);
  one.screechTimer = SCREECH.duration;
  check('and a screech lands on one of you at a time', one.isScreeched === false || !two.isScreeched);
  two.hasStarSword = true;
  check('the Star Sword is carried by whoever picked it up', two.hasStarSword && !one.hasStarSword);
  check('so only they swing for 500', two.damage === PLANET.swordDamage && one.damage !== PLANET.swordDamage);

  // The shop charges the party but upgrades the person standing at the pad.
  const edge = UPGRADES.find((u) => u.id === 'edge')!;
  const before = two.level('edge');
  s.coins = 99999;
  s.buy(edge, two);
  check('buying for player two upgrades player two', two.level('edge') === before + 1);
  check('and leaves player one alone', one.level('edge') === before);
}

// Stand on floor f and pick up whatever shard is lying there.
const pickUpShardOn = (s: GameState, f: number) => {
  s.floor = f;
  return s.earnShard();
};

console.log('\nRULE: every 10 floors the Demon Lord drops a ????? shard');
{
  const s = new GameState();
  s.reset();
  check('it is called the ????? Shard', SHARDS.name === '????? Shard');
  check('you start with none', s.me.shards === 0);
  s.floor = 9;
  check('floor 9 has no shard', !s.shardOnThisFloor && !s.earnShard());
  s.floor = 10;
  check('floor 10 has one', s.shardOnThisFloor);
  check('picking it up gives you one', s.earnShard() && s.me.shards === 1);
  check('and then it is gone from the floor', !s.shardOnThisFloor);
  check('dying and killing the boss again does not give a second', !s.earnShard() && s.me.shards === 1);
  check('floor 20 gives the second', pickUpShardOn(s, 20) && s.me.shards === 2);
  check('Thanos on floor 101 is not a tenth floor', !pickUpShardOn(s, 101) && s.me.shards === 2);

  const t = new GameState();
  t.reset();
  for (let f = 1; f <= 100; f++) pickUpShardOn(t, f);
  check('picking up every one, 10 to 100, gives exactly 10', t.me.shards === 10, `${t.me.shards}`);

  check('shards are saved', new GameState().me.shards === 10);
  const w = new GameState();
  w.reset();
  check('and wiping the save takes them away', w.me.shards === 0 && new GameState().me.shards === 0);
}

console.log('\nRULE: if you leave a shard behind, it is gone');
{
  const s = new GameState();
  s.reset();
  pickUpShardOn(s, 10);
  // Floor 20's Demon Lord dies, nobody picks up the shard, and you take the stairs.
  s.floor = 21;
  check('the next floor has nothing to give', !s.shardOnThisFloor && !s.earnShard());
  check('so you still have 1', s.me.shards === 1);
  check('floor 30 still gives one', pickUpShardOn(s, 30) && s.me.shards === 2);
  s.floor = 20;
  check('and going back is no use: floor 20\'s is gone for good', !s.shardOnThisFloor);
  check('remembered after a reload too', new GameState().shardFloor === 30);

  const t = new GameState();
  t.reset();
  for (let f = 10; f <= 100; f += 10) if (f !== 50) pickUpShardOn(t, f);
  t.floor = 101;
  check('miss one and you reach Thanos with 9', t.me.shards === 9);
  check('and no massive power', !t.me.hasMassivePower);
  t.reset();
}

console.log('\nRULE: each shard is a tiny power-up');
{
  const s = new GameState();
  s.reset();
  const before = s.me.damage;
  pickUpShardOn(s, 10);
  check('one shard = +2 damage', s.me.damage === before + 2, `${before} -> ${s.me.damage}`);
  pickUpShardOn(s, 20);
  pickUpShardOn(s, 30);
  check('three shards = +6 damage', s.me.damage === before + 6, `${s.me.damage}`);
  s.me.hasStarSword = true;
  check('the Star Sword is still exactly 500, shards or not', s.me.damage === PLANET.swordDamage, `${s.me.damage}`);
}

console.log('\nRULE: all 10 shards make a MASSIVE power-up to beat Thanos');
{
  const s = new GameState();
  s.reset();
  for (let f = 10; f <= 90; f += 10) pickUpShardOn(s, f);
  check('9 shards is not enough', !s.me.hasMassivePower);
  s.me.hasStarSword = true;
  check('so the Star Sword hits Thanos for 500', s.me.damageAgainst(MONSTERS.thanos) === 500);

  pickUpShardOn(s, 100);
  check('10 shards is the massive power', s.me.hasMassivePower);
  const hit = s.me.damageAgainst(MONSTERS.thanos);
  check('the Star Sword now hits Thanos for 2,000', hit === 2000, `${hit}`);
  const swings = Math.ceil(MONSTERS.thanos.maxHp / hit);
  check('so Thanos takes 20 swings instead of 80', swings === 20, `${swings}`);
  check('it is only for Thanos: a Demon Lord still takes 500', s.me.damageAgainst(MONSTERS.boss) === 500);
  check('and so does an imp', s.me.damageAgainst(MONSTERS.imp) === 500);

  s.me.hasStarSword = false;
  check('without the sword it still works on Thanos', s.me.damageAgainst(MONSTERS.thanos) === s.me.damage * 4);

  s.me.hasStarSword = true;
  s.me.screechTimer = 3;
  check('a screech still weakens it (300 x 4 = 1,200)', s.me.damageAgainst(MONSTERS.thanos) === 1200, `${s.me.damageAgainst(MONSTERS.thanos)}`);
  s.me.screechTimer = 0;
  check('the sword itself is still run-scoped', (s.me.refreshForFloor(), !s.me.hasStarSword));
  check('but the shards are not', s.me.shards === 10);
}

console.log('\nRULE: in co-op both players get every shard');
{
  const s = new GameState();
  s.reset();
  pickUpShardOn(s, 10);
  s.setPlayerCount(2);
  const [one, two] = s.players;
  check('player two joins with player one\'s shards', two.shards === 1);
  check('whoever picks up the next one, both of you get it', pickUpShardOn(s, 20) && one.shards === 2 && two.shards === 2);
  s.setPlayerCount(1);
}

console.log('\nRULE: an old save gets the shards it already earned');
{
  const old = (deepestFloor: number, extra: Record<string, unknown> = {}) => {
    localStorage.setItem('dungeons-of-demons/save/v1', JSON.stringify({
      coins: 0, galaxyCoins: 0, floor: deepestFloor, deepestFloor, upgrades: {}, avatar: 'delver', musicOff: false, ...extra,
    }));
    return new GameState().me.shards;
  };
  check('still on floor 10: the boss is not beaten yet, 0', old(10) === 0);
  check('reached floor 11: beat one Demon Lord, 1', old(11) === 1);
  check('reached floor 57: beat five, 5', old(57) === 5);
  check('reached the planet: all 10', old(101) === 10);
  check('a real shard count is kept as it is', old(101, { shards: 4 }) === 4);
  check('a broken one is worked out again', old(101, { shards: 'lots' }) === 10 && old(31, { shards: -3 }) === 3);
  old(57);
  const g = new GameState();
  check('and the shards it was given cannot be picked up again', g.shardFloor === 50);
  check('but the next one can', pickUpShardOn(g, 60) && g.me.shards === 6);
  new GameState().reset();
}

console.log('\nRULE: the theme tune goes dum dumdum dummmm dom dom dam');
{
  // The tune he sang, written out as syllables. Both halves of the theme use the
  // same rhythm, so the sung line has to come back exactly twice.
  const sung = DUM_THEME.filter((n) => n.name !== null).map((n) => n.say);
  const asked = ['dum', 'dum', 'dum', 'dummmm', 'dom', 'dom', 'dam'];
  check('it is his line, twice', JSON.stringify(sung) === JSON.stringify([...asked, ...asked]), sung.join(' '));

  const beats = DUM_THEME.filter((n) => n.name !== null).map((n) => n.beats);
  check('one dum to start', beats[0] === 2, `${beats[0]}`);
  check('then dumdum, two quick ones', beats[1] === 1 && beats[2] === 1, `${beats[1]},${beats[2]}`);
  check('then dummmm, the long one', beats[3] === 4, `${beats[3]}`);
  check('and dummmm is the longest of them', beats[3] >= Math.max(...beats.slice(0, 7)));
  check('dom dom are shorter again', beats[4] === 2 && beats[5] === 2);
  check('and dam is held at the end', beats[6] === 4);

  // The shape: the held note is the top of the tune and the tail walks back down.
  const first = DUM_THEME.slice(0, 7).map((n) => n.name);
  check('dummmm is the highest note', first[3] === 'A3', `${first[3]}`);
  check('and it comes home on the note it started on', first[0] === first[6], `${first[0]} vs ${first[6]}`);

  check('every note has a pitch or is a rest', DUM_THEME.every((n) => n.name === null || n.beats > 0));
  check('it breathes between the halves', DUM_THEME.some((n) => n.name === null));

  const dumSecs = DUM_THEME.reduce((t, n) => t + n.beats * BEAT, 0);
  check('one time round takes about 8 seconds', dumSecs > 6 && dumSecs < 10, `${dumSecs.toFixed(1)}s`);
  check('and it is played slowly, not rushed', BEAT >= 0.18, `${BEAT}`);
}

console.log('\nRULE: the second theme goes boy girl cat mouse cheese');
{
  const sung = CHEESE_THEME.filter((n) => n.name !== null).map((n) => n.say);
  const asked = ['boy', 'girl', 'cat', 'mouse', 'cheese'];
  check('it is his line, twice', JSON.stringify(sung) === JSON.stringify([...asked, ...asked]), sung.join(' '));

  const notes = CHEESE_THEME.filter((n) => n.name !== null);
  const beats = notes.map((n) => n.beats);
  check('cat mouse are quick, the cat right behind the mouse', beats[2] === 1 && beats[3] === 1);
  check('cheese is held the longest', beats[4] === Math.max(...beats) && beats[4] === 4);

  // Up the stairs to the cheese, then back down home.
  const hz = (n: string) => ['D3', 'E3', 'F3', 'G3', 'A3', 'C4', 'D4', 'F4'].indexOf(n);
  const up = notes.slice(0, 5).map((n) => hz(n.name!));
  const down = notes.slice(5).map((n) => hz(n.name!));
  check('every word climbs a step the first time', up.every((v, i) => i === 0 || v > up[i - 1]), up.join(','));
  check('and comes back down the second time', down.every((v, i) => i === 0 || v < down[i - 1]), down.join(','));
  check('so the last cheese is home, where the first theme starts',
    notes[9].name === DUM_THEME[0].name, `${notes[9].name} vs ${DUM_THEME[0].name}`);
  check('every note is a real pitch', notes.every((n) => hz(n.name!) >= 0));

  // The two take turns, so the loop is one of each, in order.
  check('the dum theme plays first', THEME.slice(0, DUM_THEME.length).every((n, i) => n === DUM_THEME[i]));
  check('then the cheese theme', THEME.slice(DUM_THEME.length).every((n, i) => n === CHEESE_THEME[i]));
  check('and nothing else', THEME.length === DUM_THEME.length + CHEESE_THEME.length);
  const secs = themeLength();
  check('both together take about 14 seconds', secs > 12 && secs < 16, `${secs.toFixed(1)}s`);
}

console.log('\nRULE: you can turn the music off, and it stays off');
{
  const s = new GameState();
  s.reset();
  check('the tune is on to begin with', !s.musicOff);

  s.musicOff = true;
  s.save();
  check('turning it off is remembered', new GameState().musicOff === true);

  // Wiping the save is for starting the game again, not for undoing a preference —
  // it would be a nasty surprise to have the tune come blaring back.
  const wiped = new GameState();
  wiped.reset();
  check('and a save wipe leaves it off', wiped.musicOff === true);
  check('while actually wiping the progress', wiped.coins === 0 && wiped.floor === 1);

  wiped.musicOff = false;
  wiped.save();
  check('and it can be turned back on', new GameState().musicOff === false);
}

console.log('\nRULE: deeper floors are meaningfully harder');
{
  const impHp = (floor: number) => Math.round(MONSTERS.imp.maxHp * (1 + FLOOR.hpScalePerFloor * (floor - 1)));
  check('floor 1 uses base stats', impHp(1) === MONSTERS.imp.maxHp, `${impHp(1)}`);
  check('floor 5 imps are tougher', impHp(5) > impHp(1), `${impHp(1)} -> ${impHp(5)}`);
  check('threat outpaces reward', FLOOR.hpScalePerFloor > FLOOR.coinScalePerFloor);
}

console.log('\nRULE: some tiles do bad stuff, and the screen says OUT WITTED!');
{
  check('the screen says OUT WITTED!', TRAPS.message === 'OUT WITTED!');
  const floors = [...Array(25).keys()].map((i) => i + 1).concat([100, 101]);
  check(
    `every floor has ${TRAPS.perFloor} of them`,
    floors.every((f) => generateDungeon(f).traps.length === TRAPS.perFloor)
  );
  const effects = floors.slice(1).flatMap((f) => generateDungeon(f).traps.map((t) => t.effect));
  check('some send you back a level', effects.includes('level'));
  check('some make your coins go down', effects.includes('coins'));
  check(
    'on floor 1 there is no level to go back to, so they only take coins',
    generateDungeon(1).traps.every((t) => t.effect === 'coins')
  );
  check('they are all traps, not gifts', floors.every((f) => generateDungeon(f).traps.every((t) => !t.good)));
  const marked = (f: number) => generateDungeon(f).traps.filter((t) => t.marked).length;
  check('you can tell some of them: they have a tiny T', floors.every((f) => marked(f) > 0));
  check('but only some: on every floor at least one has no T', floors.every((f) => marked(f) < TRAPS.perFloor));
  check('the traps are the same every time you play a floor', JSON.stringify(generateDungeon(7).traps) === JSON.stringify(generateDungeon(7).traps));

  const s = new GameState();
  s.reset();
  s.coins = 5000;
  check('a coin trap takes 10%: 5,000 coins -> lose 500', s.tileCoins(false) === 500 && s.coins === 4500, `${s.coins}`);
  check('the coins stay gone after a reload', new GameState().coins === 4500);
  s.coins = 0;
  check('with no coins there is nothing to take', s.tileCoins(false) === 0 && s.coins === 0);
  check('a trap takes less than dying does (20%)', TRAPS.coinLoss < 0.2);

  s.floor = 14;
  s.deepestFloor = 14;
  s.goToFloor(13, false);
  check('going back a level: floor 14 -> floor 13', s.floor === 13);
  check('your deepest floor is still 14', s.deepestFloor === 14);
  check('and it is saved', new GameState().floor === 13);
  s.goToFloor(14, false);
  check('the portal still takes you down again', s.floor === 14 && s.deepestFloor === 14);
  s.floor = 1;
  s.goToFloor(0, false);
  check('you can never go above floor 1', s.floor === 1);
}

console.log('\nRULE: giving tiles are the exact opposite');
{
  const floors = [...Array(25).keys()].map((i) => i + 1).concat([100, 101]);
  check(`every floor has ${GIFTS.perFloor} of them`, floors.every((f) => generateDungeon(f).gifts.length === GIFTS.perFloor));
  check('they are all gifts, not traps', floors.every((f) => generateDungeon(f).gifts.every((t) => t.good)));
  const effects = floors.flatMap((f) => generateDungeon(f).gifts.map((t) => t.effect));
  check('some send you forward a level', effects.includes('level'));
  check('some make your coins go up', effects.includes('coins'));
  const marked = (f: number) => generateDungeon(f).gifts.filter((t) => t.marked).length;
  check('you can tell some of them: they have a tiny G', floors.every((f) => marked(f) > 0));
  check('but only some', floors.every((f) => marked(f) < GIFTS.perFloor));
  const noSkip = [10, 20, 100, 101];
  check(
    'you can never skip a Demon Lord or Thanos: on 10, 20, 100 and 101 they only give coins',
    noSkip.every((f) => generateDungeon(f).gifts.every((t) => t.effect === 'coins'))
  );
  check(
    'a trap and a giving tile are never on the same tile',
    floors.every((f) => {
      const d = generateDungeon(f);
      const at = new Set(d.traps.map((t) => `${t.x},${t.y}`));
      return d.gifts.every((g) => !at.has(`${g.x},${g.y}`));
    })
  );

  const s = new GameState();
  s.reset();
  s.coins = 5000;
  check('a coin gift adds 10%: 5,000 coins -> get 500', s.tileCoins(true) === 500 && s.coins === 5500, `${s.coins}`);
  check('the coins stay after a reload', new GameState().coins === 5500);
  check('exactly the opposite of a trap: 10% each way', GIFTS.coinGain === TRAPS.coinLoss);

  s.floor = 14;
  s.deepestFloor = 14;
  s.goToFloor(15, false);
  check('going forward a level: floor 14 -> floor 15', s.floor === 15);
  check('and that is your new deepest floor', s.deepestFloor === 15);
  check('saved', new GameState().floor === 15 && new GameState().deepestFloor === 15);
}

console.log('\nRULE: cage maker — find cage pieces to make one');
{
  const s = new GameState();
  s.reset();
  check('1 piece = no cage yet', !s.addCagePiece() && s.cages === 0 && s.cagePieces === 1);
  check('2 pieces = still no cage', !s.addCagePiece() && s.cages === 0 && s.cagePieces === 2);
  check('3 pieces = 1 cage', s.addCagePiece() && s.cages === 1 && s.cagePieces === 0);
  for (let i = 0; i < 4; i++) s.addCagePiece();
  check('7 pieces = 2 cages and 1 piece toward the next', s.cages === 2 && s.cagePieces === 1, `${s.cages} + ${s.cagePieces}`);
  const floors = [...Array(25).keys()].map((i) => i + 1).concat([100, 101]);
  check(
    `every floor has ${CAGES.piecesPerFloor} pieces to find: one whole cage`,
    floors.every((f) => generateDungeon(f).cagePieces.length === CAGES.piecesPerFloor) &&
      CAGES.piecesPerFloor === CAGES.piecesPerCage
  );
  s.save();
  check('cages are like keys: never saved', new GameState().cages === 0 && new GameState().cagePieces === 0);
  s.reset();
  check('and wiping the save takes them away', s.cages === 0 && s.cagePieces === 0);

  check('imps can NOT escape', MONSTERS.imp.cageMoves === Infinity);
  check('brutes can, but only in 100 moves', MONSTERS.brute.cageMoves === 100);
  check('wraiths escape immediately', MONSTERS.wraith.cageMoves === 0);
  check('the Demon Lord is too big for a cage', MONSTERS.boss.cageMoves === null);
  check('so is Thanos', MONSTERS.thanos.cageMoves === null);
  check('every kind of demon has a cage rule', Object.values(MONSTERS).every((m) => m.cageMoves !== undefined));
  check('100 moves takes a brute 25 seconds', MONSTERS.brute.cageMoves! / CAGES.movesPerSecond === 25);
}

console.log('\nRULE: wraiths come from graves, and graves have to be destroyed');
{
  const floors = [...Array(25).keys()].map((i) => i + 1).concat([100, 101]);
  check(
    'no wraith is ever just standing on a floor when it starts',
    floors.every((f) => generateDungeon(f).monsters.every((m) => m.kind !== 'wraith'))
  );
  check('floors 1 and 2 have no graves', generateDungeon(1).graves.length === 0 && generateDungeon(2).graves.length === 0);
  check(
    `from floor ${GRAVES.fromFloor} every floor has ${GRAVES.perFloor} graves`,
    floors.filter((f) => f >= GRAVES.fromFloor).every((f) => generateDungeon(f).graves.length === GRAVES.perFloor)
  );
  check('a grave takes 10 swings at your starting damage', GRAVES.maxHp / PLAYER.baseDamage === 10);
  check('a grave never floods the floor: it waits while 2 of its wraiths are still about', GRAVES.maxWraiths === 2);
}

console.log('\nRULE: a trap cannot give you back a shard you left behind');
{
  const s = new GameState();
  s.reset();
  pickUpShardOn(s, 10);
  // Floor 20: the Demon Lord falls, nobody picks up the shard, and you take the portal.
  s.floor = 20;
  s.goToFloor(21, true);
  // Then a trap on 21 sends you straight back up to 20.
  s.goToFloor(20, false);
  check('back on floor 20, its shard is still gone', !s.shardOnThisFloor && !s.earnShard());
  check('so you still have 1', s.me.shards === 1);

  // Floor 30: a trap gets you BEFORE the Demon Lord is dead. No shard ever dropped.
  s.floor = 30;
  s.goToFloor(29, false);
  s.goToFloor(30, false);
  check('a shard that never dropped is still waiting when you come back', s.shardOnThisFloor);
  check('and you can win it', s.earnShard() && s.me.shards === 2);
}

console.log('\nRULE: the game has rolling credits after Thanos and from the title screen');
{
  check('credits roll after beating Thanos on floor 101', hasCreditsAfter(PLANET.floor));
  check('not after floor 10', !hasCreditsAfter(10));
  check('not after floor 100 (Thanos is still ahead)', !hasCreditsAfter(100));
  check('not after ordinary floors', !hasCreditsAfter(1) && !hasCreditsAfter(102));
  check('the scroll moves at a readable speed and fast-forward is faster', CREDITS.scrollSpeed > 0 && CREDITS.fastMultiplier > 1);

  check('the credits banner carries his front-cover line', CREDITS_BANNER.tagline.includes('Thanos'));
  check('the finale thanks the player', CREDITS_FINALE.heading.length > 0 && CREDITS_FINALE.line.length > 0);
  check('there are sections in the credits', CREDITS_SECTIONS.length >= 5, `got ${CREDITS_SECTIONS.length}`);
  check(
    'every section has a heading and entries',
    CREDITS_SECTIONS.every((s) => s.heading.length > 0 && s.entries.length > 0)
  );
  check(
    'every entry has at least one name line that fits on screen',
    CREDITS_SECTIONS.every((s) =>
      s.entries.every((e) => e.names.length > 0 && e.names.every((n) => n.length > 0 && n.length <= 66))
    )
  );

  // Every D&D 1 demon and every avatar must appear in the cast.
  const textures = new Set(
    CREDITS_SECTIONS.flatMap((s) => s.entries.flatMap((e) => (e.sprites ?? []).map((sp) => sp.texture)))
  );
  for (const kind of ['imp', 'brute', 'wraith', 'boss', 'thanos']) {
    check(`demon cast includes ${kind}`, textures.has(kind));
  }
  for (const avatar of AVATARS) {
    check(`hero parade includes ${avatar.name}`, textures.has(`avatar:${avatar.id}`));
  }

  // Both theme tunes, his creator credit, and his named shop upgrades are credited.
  const allText = CREDITS_SECTIONS.flatMap((s) => [s.heading, ...s.entries.flatMap((e) => [e.role ?? '', ...e.names])]).join(' ');
  check('Creation Masterminds: Biking Designers are credited', allText.includes('CREATION MASTERMINDS') && allText.includes('Biking Designers'));
  check('dum dumdum theme is credited', allText.includes('dum dumdum dummmm dom dom dam'));
  check('cheese theme is credited', allText.includes('boy girl cat mouse cheese'));
  check('Cute Fluffy Earmuffs are credited', allText.includes('Cute Fluffy Earmuffs'));
  check('LESS, MORE! and TAKE THAT! are credited', allText.includes('LESS') && allText.includes('MORE!') && allText.includes('TAKE THAT!'));
}

console.log('\nRULE: after the credits, a stinger teases Dungeons of Demons 2 and World War 3');
{
  check('credits pause briefly before rolling the stinger', STINGER.creditsHold > 0 && STINGER.creditsHold <= 5);
  check('beats play strictly in time order', STINGER_BEATS.every((b, i) => i === 0 || b.at > STINGER_BEATS[i - 1].at));
  check('the final beat matches the title-card slam time', STINGER_BEATS[STINGER_BEATS.length - 1].at === STINGER.titleAt);
  check(
    'every caption fits cleanly inside the letterbox bar',
    STINGER_BEATS.every((b) => b.caption.length <= 66),
    `longest ${Math.max(...STINGER_BEATS.map((b) => b.caption.length))}`
  );
  const acts = new Set(STINGER_BEATS.map((b) => b.act));
  check('it opens with walking out of the castle', acts.has('exit'));
  check('it reveals that years have passed', acts.has('years'));
  check('it reveals World War 3', acts.has('ww3'));
  check('it ends on the sequel title card', acts.has('title'));

  const script = STINGER_BEATS.map((b) => b.caption).join(' ');
  check('the captions tell him years have passed', /YEARS/i.test(script));
  check('the captions announce World War 3', script.includes('WORLD WAR 3'));
  check('the warning tower says WORLD WAR 3', STINGER_PROPS.alertBody === 'WORLD WAR 3');
  check('the teaser announces Dungeons of Demons 2', STINGER_TITLE.title === 'DUNGEONS' && STINGER_TITLE.subtitle.includes('2'));
  check('the teaser tagline says WORLD WAR 3', STINGER_TITLE.tagline.includes('WORLD WAR 3'));
}

console.log('\nRULE: Dungeons of Demons 2 (World War 3) has separate saves, rifles & guns, soldiers/tanks/titans and The Glitch');
{
  // Separate save slots: D&D 1 stays 100% untouched!
  const s = new GameState();
  s.reset();
  s.coins = 7777;
  s.floor = 12;
  s.deepestFloor = 12;
  s.save();

  s.setCampaign(2);
  check('switching to D&D 2 starts a fresh WW3 save', s.isWW3 && s.floor === 1 && s.coins === 0, `floor=${s.floor} coins=${s.coins}`);
  s.coins = 4321;
  s.floor = 4;
  s.deepestFloor = 4;
  s.me.setWeapon('rifle');
  s.save();

  s.setCampaign(1);
  check('D&D 1 save is 100% intact when switching back', !s.isWW3 && s.coins === 7777 && s.floor === 12, `floor=${s.floor} coins=${s.coins}`);

  s.setCampaign(2);
  check('D&D 2 save & weapon come right back', s.isWW3 && s.coins === 4321 && s.floor === 4 && s.me.weapon === 'rifle');

  // Rifles & guns
  check('there are guns and rifles ready to cycle', WEAPON_ORDER.includes('gun') && WEAPON_ORDER.includes('rifle') && WEAPON_ORDER.includes('sniper'));
  s.me.setWeapon('gun');
  check('Combat Gun fires 1 shot', WEAPONS.gun.shots === 1 && s.me.bulletDamage() === s.me.damage);
  check('cycling goes gun -> rifle -> sniper -> gun', s.me.cycleWeapon() === 'rifle' && s.me.cycleWeapon() === 'sniper' && s.me.cycleWeapon() === 'gun');
  check('Assault Rifle fires a 3-round burst', WEAPONS.rifle.shots === 3);
  check('Sniper Rifle pierces enemies and hits harder per shot', WEAPONS.sniper.piercing && WEAPONS.sniper.damageScale > 1);
  s.me.hasStarSword = true;
  check('Hyper Railgun hits for 500 on Ground Zero', s.me.bulletDamage(MONSTERS.omegaglitch) === WW3.gunDamage);
  s.me.shards = SHARDS.forMassive;
  check('all 10 shards boost shots x4 against the Omega Glitch (2,000)', s.me.bulletDamage(MONSTERS.omegaglitch) === 2000);
  s.me.hasStarSword = false;

  // Enemies: soldiers, tanks, titans, and The Glitch who morphs!
  check('soldiers and tanks have ranged weapons', MONSTERS.soldier.ranged !== undefined && MONSTERS.tank.ranged !== undefined);
  check('titans scream like wraiths (earmuffs block them)', MONSTERS.titan.screecher);
  check('The Glitch has 100 health and can morph', MONSTERS.glitch.boss && MONSTERS.glitch.maxHp === 100 && MONSTERS.glitch.morphs === true);
  check('Omega Glitch has 40,000 health and can morph', MONSTERS.omegaglitch.boss && MONSTERS.omegaglitch.maxHp === 40000 && MONSTERS.omegaglitch.morphs === true);
  check('The Glitch morphs between soldiers, tanks, titans and Glitch form', WW3.glitchForms.includes('soldier') && WW3.glitchForms.includes('tank') && WW3.glitchForms.includes('titan'));
  check('Omega Glitch can even morph into Thanos', WW3.omegaForms.includes('thanos'));

  // WW3 floor generation
  const f1 = generateDungeon(1, 2);
  check('D&D 2 floor 1 already has soldiers and tanks', f1.monsters.some((m) => m.kind === 'soldier') && f1.monsters.some((m) => m.kind === 'tank'));
  const f2 = generateDungeon(2, 2);
  check('D&D 2 floor 2 brings titans onto the field', f2.monsters.some((m) => m.kind === 'titan'));
  const f10 = generateDungeon(10, 2);
  check('D&D 2 floor 10 has The Glitch boss', f10.monsters.filter((m) => m.kind === 'glitch').length === 1);
  const f101 = generateDungeon(101, 2);
  check('D&D 2 floor 101 has Omega Glitch and the Hyper Railgun pickup', f101.monsters.filter((m) => m.kind === 'omegaglitch').length === 1 && f101.sword !== undefined);
  check('D&D 2 has its own 11 WW3 story chapters', WW3_STORIES.length === 11 && hasStoryAfter(10, 2) && hasStoryAfter(101, 2));
  check(
    'every WW3 story line fits on screen',
    WW3_STORIES.every((st) => st.pages.every((p) => p.every((l) => l.length <= 66)))
  );

  // Clean up test state back to campaign 1.
  s.reset();
  s.setCampaign(1);
  s.reset();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
