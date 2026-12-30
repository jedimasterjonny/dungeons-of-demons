import Phaser from 'phaser';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';
import { isInSwingArc } from '../systems/combat';
import {
  BOSS,
  CAGES,
  COOP,
  CRATES,
  DARKNESS,
  GIFTS,
  GRAVES,
  KEYS,
  MONSTERS,
  PLANET,
  PLAYER,
  SCREECH,
  SHARDS,
  TILE,
  TRAPS,
  WEAPONS,
  WORLD,
  WW3,
  type EnemyRanged,
  type MonsterKind,
  type WeaponId,
} from '../systems/config';
import {
  TileType,
  generateDungeon,
  isCrateTile,
  isDarkFloor,
  isPlanetFloor,
  tileToWorld,
  worldToTile,
  type DungeonData,
  type SpecialTile,
} from '../systems/dungeon';
import { hasCreditsAfter } from '../systems/credits';
import { gameState, type PlayerState } from '../systems/state';
import { hasStoryAfter } from '../systems/stories';

interface DoorSprite extends Phaser.Physics.Arcade.Sprite {
  tileX: number;
  tileY: number;
}

/** A grave: it raises wraiths until it is smashed. */
interface GraveSprite extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  /** Seconds to its next wraith. Only counts down while it is under its limit. */
  timer: number;
  /** The wraiths it raised, so it knows how many are still about. */
  risen: Monster[];
}

/** A dropped crate. It wears down, so being walled in is always temporary. */
interface CrateSprite extends Phaser.Physics.Arcade.Sprite {
  hp: number;
}

/** A bullet or tank shell flying across a World War 3 floor. */
interface BulletSprite extends Phaser.Physics.Arcade.Sprite {
  owner?: Player;
  damage: number;
  piercing: boolean;
  hitSet?: Set<unknown>;
  life: number;
  angleRad: number;
  color: number;
}

/** The tiny T and G: a shade lighter than the flagstone, so you only see them if you look. */
const TILE_LETTER = 0xa89ccc;

export class DungeonScene extends Phaser.Scene {
  private dungeon!: DungeonData;
  /** One per person playing. Index 0 is player one; the array is the whole party. */
  players: Player[] = [];
  private monsters!: Phaser.Physics.Arcade.Group;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private doors!: Phaser.Physics.Arcade.StaticGroup;
  private pickups!: Phaser.Physics.Arcade.Group;
  private chests!: Phaser.Physics.Arcade.StaticGroup;
  private crates!: Phaser.Physics.Arcade.StaticGroup;
  private graves!: Phaser.Physics.Arcade.StaticGroup;
  private playerBullets!: Phaser.Physics.Arcade.Group;
  private enemyBullets!: Phaser.Physics.Arcade.Group;
  private gravesLeft = 0;
  private cagePieces!: Phaser.Physics.Arcade.Group;
  /** Every caged demon: its bars, its countdown if it has one, and moves left to go. */
  private cageBars = new Map<Monster, { bars: Phaser.GameObjects.Image; count?: Phaser.GameObjects.Text; movesLeft: number }>();
  /** Set on boss floors only, so the HUD can show its health bar. */
  private boss?: Monster;
  /** The Star Sword lying on the planet, until someone walks over it. */
  private sword?: Phaser.Physics.Arcade.Sprite;
  /** This floor's ????? Shard, lying where its Demon Lord fell, until picked up. */
  private shardPickup?: Phaser.Physics.Arcade.Sprite;
  private exitPortal!: Phaser.GameObjects.Sprite;
  private shopPad!: Phaser.GameObjects.Sprite;
  /** One per player who owns a pair — it rides along on their head. */
  private playerMuffs = new Map<Player, Phaser.GameObjects.Sprite>();
  /** The coloured ring under each player's feet. Co-op only. */
  private footRings = new Map<Player, Phaser.GameObjects.Image>();
  /**
   * What the camera actually follows. With two players it sits at their midpoint,
   * because a camera cannot follow two things at once.
   */
  private camAnchor!: Phaser.GameObjects.Zone;

  /** Set on dark floors only. Undefined everywhere else, which is what turns it off. */
  private dark?: {
    /** Full black. Only ever erased, so the trail you walk stays open for good. */
    seen: Phaser.GameObjects.RenderTexture;
    /** Thinner black, refilled every frame, with the hole that follows you. */
    near: Phaser.GameObjects.RenderTexture;
    /**
     * The same surface as `near`, typed as what it actually is. The RenderTexture
     * wrapper only exposes a whole-sheet clear(); clearing a sub-rectangle is what
     * keeps the per-frame repaint cheap, and only DynamicTexture offers it.
     */
    nearTex: Phaser.Textures.DynamicTexture;
    /** Off the display list: it exists only to be erased with. */
    brush: Phaser.GameObjects.Image;
    /** Where the trail was last stamped, so standing still stops eating the edge. */
    lastStamp: Phaser.Math.Vector2[];
    /** Per player, the box their hole was punched in last frame, to fill back in. */
    lit: Phaser.Geom.Rectangle[];
  };

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  /** Player two: arrows to move, ENTER to swing, SHIFT to drop a crate. */
  private keyEnter!: Phaser.Input.Keyboard.Key;

  private prompt!: Phaser.GameObjects.Text;
  /** The rescue bar drawn over a fallen player. Redrawn from scratch every frame. */
  private rescueUi!: Phaser.GameObjects.Graphics;
  private monstersLeft = 0;
  private transitioning = false;
  /** Traps and giving tiles that have not gone off yet, by "x,y" tile. */
  private specialTiles = new Map<string, SpecialTile>();
  /** The tiny T or G on the ones that have one, by the same key. */
  private tileMarks = new Map<string, Phaser.GameObjects.Image>();
  /** Recomputed each frame; the E handler acts on whatever is currently in reach. */
  private nearShop = false;
  private nearExit = false;
  /** Whichever player is standing on the thing E would act on. */
  private interactor?: Player;

  constructor() {
    super('Dungeon');
  }

  create(): void {
    this.transitioning = false;
    // A new floor starts with clear ears, a full stack of crates and everybody back
    // on their feet, whatever the last one did to you. The Star Sword belongs to the
    // planet and is picked up there, never carried in.
    for (const p of gameState.players) p.refreshForFloor();
    this.playerMuffs.clear();
    this.footRings.clear();
    this.cageBars.clear();
    // The scene object is reused floor to floor, so last floor's darkness would
    // otherwise linger as a handle to render textures this floor has already destroyed.
    this.dark = undefined;
    this.dungeon = generateDungeon(gameState.floor, gameState.campaign);
    const special = [...this.dungeon.traps, ...this.dungeon.gifts];
    this.specialTiles = new Map(special.map((t) => [`${t.x},${t.y}`, t]));
    this.tileMarks = new Map(
      special
        .filter((t) => t.marked)
        .map((t) => [
          `${t.x},${t.y}`,
          this.add.image(tileToWorld(t.x), tileToWorld(t.y), t.good ? 'giftG' : 'trapT').setTint(TILE_LETTER).setDepth(1),
        ])
    );

    const worldW = WORLD.cols * TILE;
    const worldH = WORLD.rows * TILE;
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBackgroundColor(gameState.isWW3 ? WW3.sky : 0x0a0a0f);

    this.buildTiles(worldW, worldH);
    this.spawnEntities();
    this.bindInput();
    // After spawnEntities: the first stamp needs the player to already exist.
    if (isDarkFloor(gameState.floor)) this.buildDarkness(worldW, worldH);

    this.prompt = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        color: '#ffe9a8',
        backgroundColor: '#00000099',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(200)
      .setVisible(false);

    // Above the world and the darkness, below the prompt.
    this.rescueUi = this.add.graphics().setDepth(199);

    // An invisible point rather than a player: in co-op it tracks the midpoint of
    // the party, and following it keeps the existing smoothing for free.
    this.camAnchor = this.add.zone(this.players[0].x, this.players[0].y, 1, 1);
    this.cameras.main.startFollow(this.camAnchor, true, 0.12, 0.12);
    this.cameras.main.setZoom(1);
    this.trackCamera(1);
    this.cameras.main.fadeIn(350, 0, 0, 0);

    this.scene.launch('Hud');
    this.emitStats();

    this.events.on('screech', this.onScreech, this);
    this.events.on('enemyFire', this.onEnemyFire, this);
    this.events.on('morph', this.onMorph, this);
    // You may have changed your look in the shop's wardrobe while we were paused.
    this.events.on(Phaser.Scenes.Events.RESUME, this.onResume, this);

    this.events.on('revenant', (who: Player) => {
      this.cameras.main.flash(400, 255, 210, 90);
      this.floatText(who.x, who.y - 30, 'REVENANT!', '#ffd15c');
    });

    this.events.on('downed', (who: Player) => {
      this.cameras.main.shake(280, 0.01);
      this.floatText(who.x, who.y - 30, 'DOWN! — stand over them to help', '#ff8a8a');
    });

    // The HUD is a separate scene; make sure it dies with this one.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.stop('Hud');
      this.events.off('revenant');
      this.events.off('downed');
      this.events.off('screech', this.onScreech, this);
      this.events.off('enemyFire', this.onEnemyFire, this);
      this.events.off('morph', this.onMorph, this);
      this.events.off(Phaser.Scenes.Events.RESUME, this.onResume, this);
      this.input.keyboard?.off('keydown-E', this.onInteract, this);
      this.input.keyboard?.off('keydown-Q', this.onDropCrateOne, this);
      this.input.keyboard?.off('keydown-SHIFT', this.onDropCrateTwo, this);
      this.input.keyboard?.off('keydown-C', this.onCageOne, this);
      this.input.keyboard?.off('keydown-FORWARD_SLASH', this.onCageTwo, this);
      this.input.keyboard?.off('keydown-ONE', this.onWeapon1, this);
      this.input.keyboard?.off('keydown-TWO', this.onWeapon2, this);
      this.input.keyboard?.off('keydown-THREE', this.onWeapon3, this);
      this.input.keyboard?.off('keydown-F', this.onCycleWeaponOne, this);
      this.input.keyboard?.off('keydown-PERIOD', this.onCycleWeaponTwo, this);
    });
  }

  private onResume(): void {
    // You may have changed your look in the wardrobe while we were paused.
    for (const p of this.players) p.refreshAvatar();
  }

  // --- world construction -------------------------------------------------

  private buildTiles(worldW: number, worldH: number): void {
    const { grid } = this.dungeon;

    // Stamp the floor only where you can actually walk. A world-sized tileSprite
    // would paint the solid rock too, making rooms and corridors invisible.
    // One render texture keeps it to a single draw call instead of ~1000 sprites.
    // Phaser 4 queues stamps and batches them itself; render() runs the queue.
    const floorTex = gameState.isWW3 ? 'ww3floor' : 'floor';
    const wallTex = gameState.isWW3 ? 'ww3wall' : 'wall';
    const ground = this.add.renderTexture(0, 0, worldW, worldH).setOrigin(0).setDepth(0);
    const topLeft = { originX: 0, originY: 0 };
    for (let y = 0; y < WORLD.rows; y++) {
      for (let x = 0; x < WORLD.cols; x++) {
        if (grid[y][x] !== TileType.Wall) ground.stamp(floorTex, undefined, x * TILE, y * TILE, topLeft);
      }
    }
    ground.render();

    this.walls = this.physics.add.staticGroup();
    this.doors = this.physics.add.staticGroup();

    const isWall = (x: number, y: number) =>
      grid[y]?.[x] === undefined || grid[y][x] === TileType.Wall;

    for (let y = 0; y < WORLD.rows; y++) {
      for (let x = 0; x < WORLD.cols; x++) {
        const t = grid[y][x];
        if (t !== TileType.Wall) continue;

        // Only build wall tiles that border walkable space. The solid interior is
        // unreachable and unseen, so skipping it saves ~2000 sprites per floor.
        let borders = false;
        for (let dy = -1; dy <= 1 && !borders; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!isWall(x + dx, y + dy)) {
              borders = true;
              break;
            }
          }
        }
        if (!borders) continue;

        this.walls
          .create(tileToWorld(x), tileToWorld(y), wallTex)
          .setDepth(10)
          .refreshBody();
      }
    }

    for (const d of this.dungeon.doors) {
      const sprite = this.doors
        .create(tileToWorld(d.x), tileToWorld(d.y), 'door')
        .setDepth(11) as DoorSprite;
      sprite.tileX = d.x;
      sprite.tileY = d.y;
      sprite.refreshBody();
    }

    if (isPlanetFloor(gameState.floor)) {
      if (gameState.isWW3) this.dressGroundZero(ground, worldW, worldH);
      else this.dressThePlanet(ground, worldW, worldH);
    }

    this.shopPad = this.add
      .sprite(tileToWorld(this.dungeon.shop.x), tileToWorld(this.dungeon.shop.y), 'shoppad')
      .setDepth(1);

    this.exitPortal = this.add
      .sprite(tileToWorld(this.dungeon.exit.x), tileToWorld(this.dungeon.exit.y), 'portal')
      .setDepth(2)
      .setTint(0xff4a5e);
    this.tweens.add({
      targets: this.exitPortal,
      scale: { from: 0.85, to: 1.1 },
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /**
   * Repaints the floor for the one level that is not in the castle: alien ground,
   * violet rock, and stars showing through the empty space around the arena.
   */
  private dressThePlanet(ground: Phaser.GameObjects.RenderTexture, worldW: number, worldH: number): void {
    this.cameras.main.setBackgroundColor(PLANET.sky);
    ground.setTint(PLANET.ground);
    for (const w of this.walls.getChildren() as Phaser.GameObjects.Sprite[]) w.setTint(PLANET.walls);

    // Behind the ground, so stars only show in the void between the rocks.
    const stars = this.add.graphics().setDepth(-1);
    for (let i = 0; i < 260; i++) {
      const a = Phaser.Math.FloatBetween(0.25, 0.95);
      stars
        .fillStyle(0xffffff, a)
        .fillCircle(Phaser.Math.Between(0, worldW), Phaser.Math.Between(0, worldH), a > 0.8 ? 1.6 : 1);
    }
  }

  /** Repaints Floor 101 in World War 3: Ground Zero, cracked open with neon glitch static. */
  private dressGroundZero(ground: Phaser.GameObjects.RenderTexture, worldW: number, worldH: number): void {
    this.cameras.main.setBackgroundColor(WW3.finalSky);
    ground.setTint(WW3.finalGround);
    for (const w of this.walls.getChildren() as Phaser.GameObjects.Sprite[]) w.setTint(WW3.finalWalls);

    const bits = this.add.graphics().setDepth(-1);
    const colors = [0x00f5ff, 0xff2ce6, 0x6bff4a, 0xffffff];
    for (let i = 0; i < 240; i++) {
      bits
        .fillStyle(colors[i % colors.length], Phaser.Math.FloatBetween(0.2, 0.85))
        .fillRect(
          Phaser.Math.Between(0, worldW),
          Phaser.Math.Between(0, worldH),
          Phaser.Math.Between(2, 10),
          Phaser.Math.Between(2, 4)
        );
    }
  }

  /**
   * Two sheets of black over the whole floor.
   *
   * `seen` is opaque and is only ever erased, so every step burns a permanent hole
   * in it — that is the map you build by walking. `near` is thinner, wiped and
   * refilled every frame, and carries the hole that travels with you. Ground you
   * have never reached shows both (black), ground you remember shows only `near`
   * (dim), and ground you are standing on shows neither.
   *
   * Both sit above the world and below the prompt at depth 200, so text stays
   * readable in the dark.
   */
  private buildDarkness(worldW: number, worldH: number): void {
    const seen = this.add.renderTexture(0, 0, worldW, worldH).setOrigin(0).setDepth(100);
    seen.fill(0x000000, 1).render();

    const near = this.add.renderTexture(0, 0, worldW, worldH).setOrigin(0).setDepth(101);

    // Constructed, not add()ed: a brush on the display list would be a white blob
    // following the player around.
    const brush = new Phaser.GameObjects.Image(this, 0, 0, 'light').setOrigin(0.5);

    this.dark = {
      seen,
      near,
      nearTex: near.texture as Phaser.Textures.DynamicTexture,
      brush,
      lastStamp: this.players.map(() => new Phaser.Math.Vector2(Infinity, Infinity)),
      lit: this.players.map((p) => new Phaser.Geom.Rectangle(p.x, p.y, 0, 0)),
    };
    this.paintDarkness();
  }

  /** Points the shared brush at one glow profile and erases it out of one sheet. */
  private eraseLight(
    target: Phaser.GameObjects.RenderTexture,
    key: 'light' | 'lighttrail',
    radius: number,
    x: number,
    y: number
  ): void {
    const brush = this.dark!.brush;
    const size = this.textures.get(key).getSourceImage().width;
    brush.setTexture(key).setPosition(x, y).setScale((radius * 2) / size);
    // render() straight away, every time. Phaser 4 queues the brush itself, not where
    // it was, so without this every erase this frame would land wherever the brush
    // ended up last. Flushing also runs any clear/fill queued before it, in order.
    target.erase(brush).render();
  }

  private paintDarkness(): void {
    if (!this.dark) return;
    const { seen, near, nearTex, lastStamp, lit } = this.dark;
    const r = DARKNESS.lightRadius;

    this.players.forEach((player, i) => {
      // Erasing is subtractive, so re-stamping the same spot every frame would keep
      // eating into the soft rim until the trail was as wide as the whole brush.
      // Only stamping once you have actually moved keeps the trail a fixed width.
      const last = lastStamp[i];
      if (Phaser.Math.Distance.Between(last.x, last.y, player.x, player.y) >= DARKNESS.stampDistance) {
        this.eraseLight(seen, 'lighttrail', DARKNESS.memoryRadius, player.x, player.y);
        last.set(player.x, player.y);
      }
    });

    // Only the box a light can reach is repainted, unioned with the box it reached
    // last frame so the hole punched then gets filled back in behind it. Redoing the
    // whole 1920x1408 sheet every frame instead costs about two thirds of the frame
    // rate. Two players get a box each rather than one box around both: apart, a
    // single box spanning them would cover most of the floor and cost the same.
    //
    // Every fill happens before any erase, because one player's fill box can overlap
    // the other's light and would otherwise paint their hole black again.
    const boxes = this.players.map((player, i) => {
      const was = lit[i];
      const box = new Phaser.Geom.Rectangle();
      box.x = Math.max(0, Math.min(player.x - r, was.x));
      box.y = Math.max(0, Math.min(player.y - r, was.y));
      box.width = Math.min(near.width, Math.max(player.x + r, was.right)) - box.x;
      box.height = Math.min(near.height, Math.max(player.y + r, was.bottom)) - box.y;
      was.setTo(player.x - r, player.y - r, r * 2, r * 2);
      return box;
    });

    for (const box of boxes) {
      // clear() first: fill() blends, so filling a region twice would darken it.
      nearTex.clear(box.x, box.y, box.width, box.height);
      nearTex.fill(0x000000, DARKNESS.memoryDarkness, box.x, box.y, box.width, box.height);
    }
    for (const player of this.players) {
      this.eraseLight(near, 'light', r, player.x, player.y);
    }
  }

  private spawnEntities(): void {
    const start = this.dungeon.playerStart;
    this.players = gameState.players.map((sheet, i) => {
      // Player two lands one tile to the side. The start tile is always floor and
      // rooms are never one tile wide, so there is room; if the neighbour happened
      // to be rock, the collider simply pushes them back out onto the start tile.
      const p = new Player(this, tileToWorld(start.x + (i === 0 ? 0 : 1)), tileToWorld(start.y), sheet);
      // A coloured ring under the feet, so two people wearing the same avatar are
      // still tellable apart at a glance. Only in co-op — on your own it is clutter.
      if (gameState.isCoop) {
        this.footRings.set(
          p,
          this.add
            .image(p.x, p.y + 11, 'footring')
            .setTint(i === 0 ? COOP.playerOneTint : COOP.playerTwoTint)
            .setDepth(3)
        );
      }
      if (sheet.blocksScreech) {
        this.playerMuffs.set(p, this.add.sprite(p.x, p.y - 9, 'earmuffs').setScale(0.85));
      }
      return p;
    });

    this.monsters = this.physics.add.group({ runChildUpdate: false });
    for (const m of this.dungeon.monsters) {
      this.monsters.add(new Monster(this, tileToWorld(m.x), tileToWorld(m.y), m.kind, gameState.floor));
    }

    // Wraiths come from graves in D&D 1; Titans deploy from bunkers in D&D 2.
    this.graves = this.physics.add.staticGroup();
    const spawnerTex = gameState.isWW3 ? 'bunker' : 'grave';
    for (const g of this.dungeon.graves) {
      const grave = this.graves.create(tileToWorld(g.x), tileToWorld(g.y), spawnerTex).setDepth(12) as GraveSprite;
      grave.hp = GRAVES.maxHp;
      grave.timer = GRAVES.riseEvery;
      grave.risen = [];
      grave.refreshBody();
      this.raiseWraith(grave);
    }
    this.gravesLeft = this.graves.getLength();
    this.monstersLeft = this.monsters.getLength();
    this.boss = (this.monsters.getChildren() as Monster[]).find((m) => m.stats.boss);
    this.publishBoss();

    this.pickups = this.physics.add.group();

    this.crates = this.physics.add.staticGroup();
    this.playerBullets = this.physics.add.group({ runChildUpdate: false });
    this.enemyBullets = this.physics.add.group({ runChildUpdate: false });

    this.chests = this.physics.add.staticGroup();
    for (const c of this.dungeon.chests) {
      this.chests.create(tileToWorld(c.x), tileToWorld(c.y), 'chest').setDepth(5).refreshBody();
    }

    this.cagePieces = this.physics.add.group();
    for (const c of this.dungeon.cagePieces) {
      const piece = this.cagePieces.create(tileToWorld(c.x), tileToWorld(c.y), 'cagepiece') as Phaser.Physics.Arcade.Sprite;
      piece.setTint(CAGES.tint).setDepth(5);
      this.tweens.add({ targets: piece, y: piece.y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    this.physics.add.collider(this.monsters, this.walls);
    this.physics.add.collider(this.monsters, this.monsters);
    this.physics.add.collider(this.monsters, this.doors);
    // Wraiths & Titans deploy straight out of graves/bunkers without getting wedged in them.
    this.physics.add.collider(
      this.monsters,
      this.graves,
      undefined,
      (m) => (m as Monster).kind !== 'wraith' && (m as Monster).kind !== 'titan'
    );

    // --- Bullets in Dungeons of Demons 2: World War 3 ---
    const stopBullet = (b: BulletSprite, sparkColor?: number) => {
      if (!b.active) return;
      this.spark(b.x, b.y, sparkColor ?? b.color, 5);
      b.destroy();
    };
    this.physics.add.collider(this.playerBullets, this.walls, (b) => stopBullet(b as BulletSprite));
    this.physics.add.collider(this.playerBullets, this.doors, (b) => stopBullet(b as BulletSprite));
    this.physics.add.collider(this.enemyBullets, this.walls, (b) => stopBullet(b as BulletSprite));
    this.physics.add.collider(this.enemyBullets, this.doors, (b) => stopBullet(b as BulletSprite));

    // Crates are pocket walls: they block enemy bullets and tank shells!
    this.physics.add.overlap(this.enemyBullets, this.crates, (b, c) => {
      const bullet = b as BulletSprite;
      if (!bullet.active) return;
      this.damageCrate(c as CrateSprite, bullet.damage);
      stopBullet(bullet, 0xa87a37);
    });

    // Your own shots can also blast through crates, bunkers, and enemies.
    this.physics.add.overlap(this.playerBullets, this.crates, (b, c) => {
      const bullet = b as BulletSprite;
      const crate = c as CrateSprite;
      if (!bullet.active || !crate.active || bullet.hitSet?.has(crate)) return;
      bullet.hitSet?.add(crate);
      this.damageCrate(crate, bullet.damage);
      if (!bullet.piercing) stopBullet(bullet, 0xa87a37);
    });
    this.physics.add.overlap(this.playerBullets, this.graves, (b, g) => {
      const bullet = b as BulletSprite;
      const grave = g as GraveSprite;
      if (!bullet.active || !grave.active || bullet.hitSet?.has(grave)) return;
      bullet.hitSet?.add(grave);
      this.damageGrave(grave, bullet.damage);
      if (!bullet.piercing) stopBullet(bullet, 0x8a8496);
    });
    this.physics.add.overlap(this.playerBullets, this.monsters, (b, m) => {
      const bullet = b as BulletSprite;
      const monster = m as Monster;
      if (!bullet.active || !monster.active || bullet.hitSet?.has(monster)) return;
      bullet.hitSet?.add(monster);
      const shooter = bullet.owner ?? this.players[0];
      const dmg = shooter.sheet.bulletDamage(monster.stats);
      const killed = monster.takeDamage(dmg, bullet.angleRad);
      this.spark(monster.x, monster.y, bullet.color, 6);
      if (killed) this.killMonster(monster, shooter);
      if (!bullet.piercing) bullet.destroy();
    });

    for (const player of this.players) {
      this.physics.add.overlap(player, this.enemyBullets, (_p, b) => {
        const bullet = b as BulletSprite;
        if (!bullet.active) return;
        const rescuerLeft = this.players.some((o) => o !== player && o.sheet.isPlaying);
        if (player.takeDamage(bullet.damage, bullet.x, bullet.y, rescuerLeft)) {
          this.cameras.main.shake(120, 0.006);
          this.emitStats();
          if (gameState.living.length === 0) this.onDeath();
        }
        stopBullet(bullet);
      });
    }

    for (const player of this.players) {
      this.physics.add.collider(player, this.walls);
      this.physics.add.collider(player, this.crates);
      this.physics.add.collider(player, this.graves);
      this.physics.add.collider(player, this.doors, undefined, () => {
        this.tryUnlockNearestDoor(player);
        return true;
      });
    }
    // Demons chew through what blocks them. The callback runs every frame of
    // contact, so the damage is dealt per second rather than per touch.
    this.physics.add.collider(this.monsters, this.crates, (m, c) => {
      if ((m as Monster).caged) return;
      const dt = this.game.loop.delta / 1000;
      this.damageCrate(c as CrateSprite, (m as Monster).damage * CRATES.chewRate * dt);
    });

    for (const player of this.players) {
      this.physics.add.overlap(player, this.monsters, (_p, m) => {
        const monster = m as Monster;
        // Through the bars it can neither bite you nor be reached by anything but a sword.
        if (monster.caged) return;
        // You can only be downed while somebody else is still up to come for you.
        // Alone, running out of health is simply death.
        const rescuerLeft = this.players.some((o) => o !== player && o.sheet.isPlaying);
        if (player.takeDamage(monster.damage, monster.x, monster.y, rescuerLeft)) {
          this.cameras.main.shake(120, 0.006);
          this.emitStats();
          if (gameState.living.length === 0) this.onDeath();
        }
      });

      this.physics.add.overlap(player, this.pickups, (_p, item) => {
        this.collect(item as Phaser.Physics.Arcade.Sprite, player);
      });

      this.physics.add.overlap(player, this.chests, (_p, c) => {
        this.openChest(c as Phaser.Physics.Arcade.Sprite, player);
      });

      this.physics.add.overlap(player, this.cagePieces, (_p, piece) => {
        this.takeCagePiece(piece as Phaser.Physics.Arcade.Sprite, player);
      });
    }

    if (this.dungeon.sword) {
      const { x, y } = this.dungeon.sword;
      this.sword = this.physics.add
        .sprite(tileToWorld(x), tileToWorld(y), gameState.isWW3 ? 'railgun' : 'starsword')
        .setDepth(16);
      // World gravity is zero and nothing collides with it, so it just sits there.
      this.tweens.add({
        targets: this.sword,
        y: this.sword.y - 7,
        scale: 1.15,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      for (const player of this.players) {
        this.physics.add.overlap(player, this.sword, () => this.takeSword(player));
      }
    }

    // Landing on floor 101 with every shard: say so, because it changes the fight.
    const finalBoss = (this.monsters.getChildren() as Monster[]).find(
      (m) => m.stats.kind === 'thanos' || m.stats.kind === 'omegaglitch'
    );
    if (this.players.some((p) => p.sheet.hasMassivePower) && finalBoss) {
      const p = this.players[0];
      const foe = finalBoss.stats.label.toUpperCase();
      this.time.delayedCall(900, () => this.cameras.main.flash(400, 200, 120, 255));
      this.time.delayedCall(1300, () =>
        this.floatText(p.x, p.y - 40, `${SHARDS.forMassive} SHARDS: x${SHARDS.thanosMultiplier} AGAINST ${foe}`, '#c8a2ff', 2400)
      );
    }
  }

  private bindInput(): void {
    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.keyW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keySpace = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);

    // Interact is event-driven rather than polled: a JustDown check only sees the
    // key if a frame happens to land while it is held, so a quick tap can vanish.
    kb.on('keydown-E', this.onInteract, this);
    kb.on('keydown-Q', this.onDropCrateOne, this);
    kb.on('keydown-SHIFT', this.onDropCrateTwo, this);
    kb.on('keydown-C', this.onCageOne, this);
    // Captured, or Firefox takes "/" as quick-find and steals the keyboard.
    kb.addCapture(Phaser.Input.Keyboard.KeyCodes.FORWARD_SLASH);
    kb.on('keydown-FORWARD_SLASH', this.onCageTwo, this);

    // Rifles and guns selector in Dungeons of Demons 2: 1/2/3 or F for P1, "." for P2.
    if (gameState.isWW3) {
      kb.on('keydown-ONE', this.onWeapon1, this);
      kb.on('keydown-TWO', this.onWeapon2, this);
      kb.on('keydown-THREE', this.onWeapon3, this);
      kb.on('keydown-F', this.onCycleWeaponOne, this);
      kb.on('keydown-PERIOD', this.onCycleWeaponTwo, this);
    }
  }

  private onWeapon1(): void {
    this.selectWeapon(this.players[0], 'gun');
  }

  private onWeapon2(): void {
    this.selectWeapon(this.players[0], 'rifle');
  }

  private onWeapon3(): void {
    this.selectWeapon(this.players[0], 'sniper');
  }

  private onCycleWeaponOne(): void {
    const p = this.players[0];
    if (!p || p.isDowned) return;
    this.selectWeapon(p, p.sheet.cycleWeapon());
  }

  private onCycleWeaponTwo(): void {
    const p = this.players[1];
    if (!p || p.isDowned) return;
    this.selectWeapon(p, p.sheet.cycleWeapon());
  }

  private selectWeapon(player: Player | undefined, id: WeaponId): void {
    if (!player || player.isDowned || this.transitioning) return;
    player.sheet.setWeapon(id);
    gameState.save();
    const spec = WEAPONS[id];
    const hex = `#${spec.color.toString(16).padStart(6, '0')}`;
    this.floatText(player.x, player.y - 32, spec.name.toUpperCase(), hex);
  }

  private onCageOne(): void {
    this.onCage(this.players[0]);
  }

  /** Only ever does anything in co-op, where there is a player two to throw it. */
  private onCageTwo(): void {
    if (this.players[1]) this.onCage(this.players[1]);
  }

  private onDropCrateOne(): void {
    this.onDropCrate(this.players[0]);
  }

  /** Only ever does anything in co-op, where there is a player two to drop it. */
  private onDropCrateTwo(): void {
    if (this.players[1]) this.onDropCrate(this.players[1]);
  }

  private onInteract(): void {
    if (this.transitioning) return;
    if (this.nearShop) this.openShop();
    else if (this.nearExit && this.wayOut) this.escape();
  }

  /** Which player E is acting for — whoever is standing on the pad or the portal. */
  private get shopper(): PlayerState {
    return (this.interactor ?? this.players[0]).sheet;
  }

  /** Drops a crate on the tile you are facing, if that tile is free. */
  private onDropCrate(player: Player): void {
    if (this.transitioning || player.isDowned) return;

    if (player.sheet.crates <= 0) {
      this.floatText(player.x, player.y - 30, 'NO CRATES LEFT', '#ff8a8a');
      return;
    }

    const tx = worldToTile(player.x + Math.cos(player.facing) * TILE);
    const ty = worldToTile(player.y + Math.sin(player.facing) * TILE);
    const wx = tileToWorld(tx);
    const wy = tileToWorld(ty);

    const blocked =
      !isCrateTile(this.dungeon.grid, tx, ty) ||
      // Never drop one on anybody's feet — they would be shoved out of it.
      this.players.some((o) => Phaser.Math.Distance.Between(o.x, o.y, wx, wy) < TILE * 0.75) ||
      (this.crates.getChildren() as CrateSprite[]).some((c) => c.x === wx && c.y === wy) ||
      (this.chests.getChildren() as Phaser.Physics.Arcade.Sprite[]).some(
        (c) => Phaser.Math.Distance.Between(c.x, c.y, wx, wy) < TILE * 0.75
      ) ||
      (this.monsters.getChildren() as Monster[]).some(
        (m) => Phaser.Math.Distance.Between(m.x, m.y, wx, wy) < m.stats.radius + TILE / 2
      );

    if (blocked) {
      this.floatText(player.x, player.y - 30, 'NO ROOM', '#ff8a8a');
      return;
    }

    player.sheet.crates -= 1;
    const crate = this.crates.create(wx, wy, 'crate').setDepth(12) as CrateSprite;
    crate.hp = CRATES.maxHp;
    crate.refreshBody();

    // Slam it down rather than fade it in, so it reads as solid immediately.
    crate.setScale(1.35);
    this.tweens.add({ targets: crate, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.spark(wx, wy, 0xa87a37, 8);
    this.emitStats();
  }

  /** Wears a crate down and splinters it at zero. */
  private damageCrate(crate: CrateSprite, amount: number): void {
    if (!crate.active) return;
    crate.hp -= amount;

    if (crate.hp <= 0) {
      this.spark(crate.x, crate.y, 0xa87a37, 14);
      crate.destroy();
      return;
    }
    // Fade with the damage so a nearly-gone crate looks it.
    crate.setAlpha(0.45 + 0.55 * (crate.hp / CRATES.maxHp));
  }

  // --- loop ---------------------------------------------------------------

  override update(_time: number, delta: number): void {
    if (this.transitioning) return;
    const dt = delta / 1000;

    this.players.forEach((player, i) => {
      player.move(this.readDirection(i));
      player.tick(dt);
      // Held rather than tapped: the swing/fire cooldown already paces it.
      if (this.attackHeld(i) && player.canAttack) {
        if (gameState.isWW3) this.shoot(player);
        else this.swing(player);
      }

      const muffs = this.playerMuffs.get(player);
      if (muffs) {
        // Sit just in front so they never disappear behind their own hood.
        muffs.setPosition(player.x, player.y - 9).setDepth(player.depth + 0.001);
      }

      // Just behind the feet, so it reads as standing on the ring rather than in it.
      this.footRings.get(player)?.setPosition(player.x, player.y + 11);

      if (player.sheet.isPlaying) this.checkSpecialTile(player);
    });

    for (const m of this.monsters.getChildren() as Monster[]) {
      m.tick(dt, this.threatTarget(m));
    }

    this.tickRescues(dt);
    this.trackCamera(dt);
    this.paintDarkness();
    this.publishBoss();
    this.updatePrompts();
    this.homePickups(dt);
    this.tickGraves(dt);
    this.tickCages(dt);
    this.tickBullets(dt);
  }

  /**
   * Player one is WASD and player two is the arrows — but on your own both sets
   * drive you, exactly as they did before there was a player two.
   */
  private readDirection(index: number): Phaser.Math.Vector2 {
    const wasd = new Phaser.Math.Vector2(
      (this.keyD.isDown ? 1 : 0) - (this.keyA.isDown ? 1 : 0),
      (this.keyS.isDown ? 1 : 0) - (this.keyW.isDown ? 1 : 0)
    );
    const arrows = new Phaser.Math.Vector2(
      (this.cursors.right.isDown ? 1 : 0) - (this.cursors.left.isDown ? 1 : 0),
      (this.cursors.down.isDown ? 1 : 0) - (this.cursors.up.isDown ? 1 : 0)
    );
    if (this.players.length < 2) return wasd.lengthSq() > 0 ? wasd : arrows;
    return index === 0 ? wasd : arrows;
  }

  private attackHeld(index: number): boolean {
    if (this.players.length < 2) return this.keySpace.isDown;
    return index === 0 ? this.keySpace.isDown : this.keyEnter.isDown;
  }

  /**
   * Who a demon goes for: the nearest player still on their feet. A downed player
   * stops being a target, so demons leave a body alone and turn on the rescuer —
   * which is what makes a rescue a decision rather than a formality.
   */
  private threatTarget(m: Monster): Phaser.Math.Vector2 {
    let best = this.players[0];
    let bestDist = Infinity;
    for (const p of this.players) {
      if (!p.sheet.isPlaying) continue;
      const d = Phaser.Math.Distance.Between(m.x, m.y, p.x, p.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return new Phaser.Math.Vector2(best.x, best.y);
  }

  /**
   * Standing over a fallen player brings them back. Step away and the progress is
   * lost, so it has to be three uninterrupted seconds with the demons still coming.
   */
  private tickRescues(dt: number): void {
    this.rescueUi.clear();
    if (this.players.length < 2) return;

    for (const fallen of this.players) {
      if (!fallen.isDowned) continue;

      const helper = this.players.find(
        (o) =>
          o !== fallen &&
          o.sheet.isPlaying &&
          Phaser.Math.Distance.Between(o.x, o.y, fallen.x, fallen.y) <= COOP.rescueRange
      );

      if (!helper) {
        fallen.sheet.rescueProgress = 0;
      } else {
        fallen.sheet.rescueProgress += dt;
        if (fallen.sheet.rescueProgress >= COOP.rescueTime) {
          fallen.revive();
          this.spark(fallen.x, fallen.y, 0x8affc9, 22);
          this.cameras.main.flash(260, 120, 255, 190);
          this.floatText(fallen.x, fallen.y - 30, 'BACK UP!', '#8affc9');
          this.emitStats();
          continue;
        }
      }

      // A bar over the body: the only way to know how much longer to stand there.
      const pct = Phaser.Math.Clamp(fallen.sheet.rescueProgress / COOP.rescueTime, 0, 1);
      const w = 42;
      this.rescueUi
        .fillStyle(0x000000, 0.7)
        .fillRoundedRect(fallen.x - w / 2, fallen.y - 30, w, 7, 3)
        .fillStyle(helper ? 0x8affc9 : 0x6b6478, 1)
        .fillRoundedRect(fallen.x - w / 2 + 1, fallen.y - 29, Math.max(2, (w - 2) * pct), 5, 2);
    }
  }

  /**
   * With one player the camera simply follows them. With two it sits at the midpoint
   * and pulls back far enough to hold both — down to COOP.minZoom, past which they
   * are left to separate rather than shrinking the game to nothing.
   */
  private trackCamera(dt: number): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    // Downed players count: the camera must never leave a body off screen, because
    // walking back to it is the whole rescue.
    for (const p of this.players) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    this.camAnchor.setPosition((minX + maxX) / 2, (minY + maxY) / 2);
    if (this.players.length < 2) return;

    const margin = 240;
    const want = Phaser.Math.Clamp(
      Math.min(WORLD.viewWidth / (maxX - minX + margin), WORLD.viewHeight / (maxY - minY + margin)),
      COOP.minZoom,
      1
    );
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Linear(cam.zoom, want, Math.min(1, dt * 3.5)));
  }

  private swing(player: Player): void {
    const angle = player.beginSwing();
    const star = player.sheet.hasStarSword;

    const arc = this.add
      .sprite(player.x + Math.cos(angle) * 14, player.y + Math.sin(angle) * 14, 'swing')
      .setRotation(angle)
      .setDepth(30)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(star ? 0.95 : 0.7)
      .setTint(star ? 0xfff6cf : 0xffffff);
    this.tweens.add({
      targets: arc,
      alpha: { from: 0.9, to: 0 },
      scale: star ? 1.25 : 0.95,
      duration: 160,
      onComplete: () => arc.destroy(),
    });

    const maxArc = Phaser.Math.DegToRad(PLAYER.attackArc);
    let hitAny = false;

    for (const m of [...(this.monsters.getChildren() as Monster[])]) {
      if (!m.active) continue;
      if (!isInSwingArc(player, angle, m, m.stats.radius, PLAYER.attackRange, maxArc)) continue;

      const toMonster = Math.atan2(m.y - player.y, m.x - player.x);
      hitAny = true;
      const killed = m.takeDamage(player.sheet.damageAgainst(m.stats), toMonster);
      this.spark(m.x, m.y, 0xffffff, 6);
      if (killed) this.killMonster(m, player);
    }

    for (const g of [...(this.graves.getChildren() as GraveSprite[])]) {
      if (!g.active) continue;
      if (!isInSwingArc(player, angle, g, TILE / 2, PLAYER.attackRange, maxArc)) continue;
      hitAny = true;
      this.spark(g.x, g.y, 0x8a8496, 5);
      this.damageGrave(g, player.sheet.damage);
    }

    // Your own crates are in the way of your own sword — that is the way out of a
    // box you have walled yourself into.
    for (const c of [...(this.crates.getChildren() as CrateSprite[])]) {
      if (!c.active) continue;
      if (!isInSwingArc(player, angle, c, TILE / 2, PLAYER.attackRange, maxArc)) continue;
      hitAny = true;
      this.spark(c.x, c.y, 0xa87a37, 4);
      this.damageCrate(c, player.sheet.damage);
    }

    if (hitAny) this.cameras.main.shake(80, 0.003);
  }

  /** Fires your equipped Combat Gun, Assault Rifle, Sniper Rifle, or Hyper Railgun (D&D 2). */
  private shoot(player: Player): void {
    const angle = player.beginSwing(player.sheet.fireCooldown);
    const rail = player.sheet.hasStarSword;
    const spec = WEAPONS[player.sheet.weapon];

    const shots = rail ? 1 : spec.shots;
    const spreadRad = Phaser.Math.DegToRad(rail ? 0 : spec.spreadDeg);
    const speed = rail ? 920 : spec.speed;
    const life = rail ? 0.9 : spec.lifespan;
    const piercing = rail ? true : spec.piercing;
    const color = rail ? 0x9ef8ff : spec.color;
    const scale = rail ? 1.55 : spec.scale;

    // Show the gun/rifle briefly beside the player with a muzzle flash.
    const iconKey = rail ? 'railgun' : `${player.sheet.weapon}icon`;
    const gun = this.add
      .image(player.x + Math.cos(angle) * 16, player.y + Math.sin(angle) * 16, iconKey)
      .setRotation(angle)
      .setFlipY(Math.cos(angle) < 0)
      .setScale(rail ? 0.85 : 1)
      .setDepth(player.depth + 0.01);
    this.tweens.add({ targets: gun, alpha: 0, duration: 130, onComplete: () => gun.destroy() });

    const muzzleX = player.x + Math.cos(angle) * 24;
    const muzzleY = player.y + Math.sin(angle) * 24;
    this.spark(muzzleX, muzzleY, color, rail ? 8 : 3);

    for (let i = 0; i < shots; i++) {
      const offset = shots === 1 ? 0 : (i - (shots - 1) / 2) * spreadRad;
      const a = angle + offset;
      const b = this.playerBullets.create(muzzleX, muzzleY, 'bullet') as BulletSprite;
      b.owner = player;
      b.damage = player.sheet.bulletDamage();
      b.piercing = piercing;
      b.hitSet = new Set();
      b.life = life;
      b.angleRad = a;
      b.color = color;
      b.setTint(color).setRotation(a).setScale(scale).setDepth(28);
      b.body!.setSize(8, 8);
      b.body!.velocity.set(Math.cos(a) * speed, Math.sin(a) * speed);
    }

    if (rail || spec.id === 'sniper') this.cameras.main.shake(60, 0.0025);
  }

  /** An enemy soldier, tank, or Glitch form fires toward you. */
  private onEnemyFire(m: Monster, angle: number, ranged: EnemyRanged): void {
    if (!m.active || m.caged || this.transitioning) return;
    const mx = m.x + Math.cos(angle) * (m.stats.radius + 8);
    const my = m.y + Math.sin(angle) * (m.stats.radius + 8);
    const b = this.enemyBullets.create(mx, my, 'bullet') as BulletSprite;
    b.damage = m.damage;
    b.piercing = false;
    b.life = ranged.range / ranged.speed + 0.15;
    b.angleRad = angle;
    b.color = ranged.color;
    b.setTint(ranged.color).setRotation(angle).setScale(ranged.size / 4.5).setDepth(27);
    b.body!.setSize(ranged.size, ranged.size);
    b.body!.velocity.set(Math.cos(angle) * ranged.speed, Math.sin(angle) * ranged.speed);
    this.spark(mx, my, ranged.color, 4);
  }

  /** The Glitch morphs into another enemy right before your eyes! */
  private onMorph(m: Monster, nextForm: MonsterKind): void {
    if (!m.active) return;
    this.spark(m.x, m.y, 0x00f5ff, 14);
    this.spark(m.x, m.y, 0xff2ce6, 14);
    this.tweens.add({
      targets: m,
      scaleX: m.scaleX * 1.35,
      scaleY: m.scaleY * 0.72,
      duration: 140,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
    const label = MONSTERS[nextForm].label.toUpperCase();
    this.floatText(m.x, m.y - 34, `MORPH → ${label}!`, '#00f5ff', 1300);
    this.publishBoss();
  }

  private tickBullets(dt: number): void {
    for (const group of [this.playerBullets, this.enemyBullets]) {
      for (const b of [...(group.getChildren() as BulletSprite[])]) {
        if (!b.active) continue;
        b.life -= dt;
        if (b.life <= 0) b.destroy();
      }
    }
  }

  /**
   * Your middle on a trap or a giving tile sets it off. Each one goes off once and
   * leaves its mark: a red crack for a trap, a green sparkle for a gift.
   */
  private checkSpecialTile(player: Player): void {
    if (this.transitioning) return;
    const key = `${worldToTile(player.x)},${worldToTile(player.y)}`;
    const tile = this.specialTiles.get(key);
    if (!tile) return;
    this.specialTiles.delete(key);
    this.tileMarks.get(key)?.destroy();

    const x = tileToWorld(tile.x);
    const y = tileToWorld(tile.y);
    this.add.image(x, y, tile.good ? 'gift' : 'trap').setTint(tile.good ? 0x4ade80 : 0xff3b5c).setDepth(1);
    if (tile.good) this.spark(x, y, 0x4ade80, 18);
    else this.cameras.main.shake(260, 0.012);

    const say = (detail: string) =>
      this.banner(tile.good ? GIFTS.message : TRAPS.message, tile.good ? '#4ade80' : '#ff3b5c', detail);

    if (tile.effect === 'coins') {
      say(`${tile.good ? '+' : '-'}${gameState.tileCoins(tile.good).toLocaleString()} COINS`);
      return;
    }

    // A level up or down. Everything freezes so you can read what happened, then you go.
    const to = gameState.floor + (tile.good ? 1 : -1);
    this.transitioning = true;
    this.physics.pause();
    say(`${tile.good ? 'FORWARD' : 'BACK'} TO FLOOR ${to}`);
    for (const p of gameState.players) {
      p.downed = false;
      p.rescueProgress = 0;
      p.hp = Math.max(p.hp, 1);
    }
    this.time.delayedCall(1500, () => {
      if (tile.good) this.cameras.main.fadeOut(400, 0, 30, 10);
      else this.cameras.main.fadeOut(400, 40, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        gameState.goToFloor(to, this.shardPickup?.active === true);
        this.scene.restart();
      });
    });
  }

  /** Big words in the middle of the screen, with what just happened under them. */
  private banner(message: string, color: string, detail: string): void {
    const style = { fontFamily: 'system-ui, sans-serif', fontStyle: 'bold', stroke: '#000000' };
    const words = [
      this.add.text(WORLD.viewWidth / 2, WORLD.viewHeight / 2 - 28, message, {
        ...style,
        fontSize: '60px',
        color,
        strokeThickness: 8,
      }),
      this.add.text(WORLD.viewWidth / 2, WORLD.viewHeight / 2 + 26, detail, {
        ...style,
        fontSize: '22px',
        color: '#ffd15c',
        strokeThickness: 5,
      }),
    ];
    for (const w of words) w.setOrigin(0.5).setScrollFactor(0).setDepth(300);
    this.tweens.add({ targets: words, scale: { from: 0.3, to: 1 }, duration: 280, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: words,
      alpha: 0,
      delay: 1800,
      duration: 400,
      onComplete: () => words.forEach((w) => w.destroy()),
    });
  }

  // --- graves and cages -------------------------------------------------

  /** A wraith rises from a grave in D&D 1, or a Titan deploys from a bunker in D&D 2. */
  private raiseWraith(grave: GraveSprite): void {
    const kind: MonsterKind = gameState.isWW3 ? 'titan' : 'wraith';
    const spawned = new Monster(this, grave.x, grave.y - 6, kind, gameState.floor);
    this.monsters.add(spawned);
    grave.risen.push(spawned);
    spawned.setAlpha(0);
    this.tweens.add({ targets: spawned, alpha: 1, duration: 500 });
    this.spark(grave.x, grave.y - 10, gameState.isWW3 ? 0x4ad9ff : MONSTERS.wraith.tint, 10);
    this.monstersLeft = this.monsters.getLength();
  }

  private tickGraves(dt: number): void {
    for (const grave of this.graves.getChildren() as GraveSprite[]) {
      grave.risen = grave.risen.filter((w) => w.active);
      if (grave.risen.length >= GRAVES.maxWraiths) continue;
      grave.timer -= dt;
      if (grave.timer > 0) continue;
      grave.timer = GRAVES.riseEvery;
      this.raiseWraith(grave);
      this.emitStats();
    }
  }

  /** Wears a grave down like a crate, and smashes it at zero. */
  private damageGrave(grave: GraveSprite, amount: number): void {
    grave.hp -= amount;
    if (grave.hp > 0) {
      grave.setAlpha(0.45 + 0.55 * (grave.hp / GRAVES.maxHp));
      return;
    }
    this.spark(grave.x, grave.y, 0x8a8496, 18);
    this.floatText(grave.x, grave.y - 24, gameState.isWW3 ? 'BUNKER DESTROYED' : 'GRAVE SMASHED', '#d6d1e0');
    grave.destroy();
    this.gravesLeft = this.graves.getLength();
    this.checkWayOut();
    this.emitStats();
  }

  private takeCagePiece(piece: Phaser.Physics.Arcade.Sprite, by: Player): void {
    if (!piece.active || by.isDowned) return;
    const { x, y } = piece;
    piece.destroy();
    if (gameState.addCagePiece()) {
      // Flash first, words after: words drawn under a flash are washed out unreadable.
      this.cameras.main.flash(180, 200, 210, 230);
      this.time.delayedCall(180, () => this.floatText(by.x, by.y - 34, 'CAGE MADE!  PRESS C', '#ffffff', 1800));
    } else {
      this.floatText(x, y - 16, `CAGE PIECE ${gameState.cagePieces}/${CAGES.piecesPerCage}`, '#d6dbe6');
    }
  }

  /** Drops a cage over the nearest demon that will fit in one. */
  private onCage(player: Player): void {
    if (this.transitioning || player.isDowned) return;
    if (gameState.cages <= 0) {
      this.floatText(player.x, player.y - 30, `NO CAGES — FIND ${CAGES.piecesPerCage} PIECES`, '#ff8a8a');
      return;
    }
    const away = (m: Monster) => Phaser.Math.Distance.Between(m.x, m.y, player.x, player.y);
    const near = (this.monsters.getChildren() as Monster[])
      .filter((m) => m.active && !m.caged && away(m) < CAGES.range)
      .sort((a, b) => away(a) - away(b));
    const target = near.find((m) => m.stats.cageMoves !== null);
    if (!target) {
      this.floatText(player.x, player.y - 30, near.length ? 'TOO BIG FOR A CAGE' : 'NO DEMON CLOSE ENOUGH', '#ff8a8a');
      return;
    }

    gameState.cages -= 1;
    const bars = this.add.image(target.x, target.y, 'cage').setTint(CAGES.tint).setDepth(25).setScale(1.4);
    this.tweens.add({ targets: bars, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.spark(target.x, target.y, CAGES.tint, 10);

    const moves = target.stats.cageMoves!;
    if (moves === 0) {
      // Wraiths slip straight back out, and the cage is spent.
      this.floatText(target.x, target.y - 30, 'SLIPPED OUT!', '#4ad9ff');
      this.tweens.add({ targets: bars, alpha: 0, delay: 250, duration: 300, onComplete: () => bars.destroy() });
      return;
    }

    target.caged = true;
    target.body.setVelocity(0, 0);
    target.body.setImmovable(true);
    // Brutes count down out loud. Imps are in there for good, so they get no number.
    const count = Number.isFinite(moves)
      ? this.add
          .text(target.x, target.y - 30, `${moves}`, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(26)
      : undefined;
    this.cageBars.set(target, { bars, count, movesLeft: moves });
    this.floatText(target.x, target.y - 44, 'CAGED!', '#ffffff');
  }

  /** Brutes rattle the bars, one move at a time, until they are out. */
  private tickCages(dt: number): void {
    for (const [m, cage] of this.cageBars) {
      if (!Number.isFinite(cage.movesLeft)) continue;
      cage.movesLeft -= CAGES.movesPerSecond * dt;
      cage.bars.x = m.x + Math.sin(this.time.now / 35) * 1.5;
      cage.count?.setText(`${Math.max(0, Math.ceil(cage.movesLeft))}`);
      if (cage.movesLeft > 0) continue;
      this.uncage(m);
      this.spark(m.x, m.y, CAGES.tint, 14);
      this.floatText(m.x, m.y - 30, 'BROKE OUT!', '#ff8a8a');
    }
  }

  /** Takes the bars away: it broke out, or it died in there. */
  private uncage(m: Monster): void {
    const cage = this.cageBars.get(m);
    if (!cage) return;
    this.cageBars.delete(m);
    cage.bars.destroy();
    cage.count?.destroy();
    m.caged = false;
    m.body?.setImmovable(false);
  }

  /** The portal opens once every demon is dead and every grave is smashed. */
  private get wayOut(): boolean {
    return this.monstersLeft === 0 && this.gravesLeft === 0;
  }

  private checkWayOut(): void {
    if (!this.wayOut) return;
    this.exitPortal.setTint(0x4ade80);
    this.floatText(this.exitPortal.x, this.exitPortal.y - 24, 'THE WAY OUT IS OPEN', '#4ade80');
    this.cameras.main.flash(300, 60, 200, 120);
  }

  private killMonster(m: Monster, by: Player): void {
    this.uncage(m);
    const { x, y } = m;
    const coins = m.coinValue;
    const wasBoss = m.stats.boss;
    m.destroy();
    this.monstersLeft = this.monsters.getLength();

    this.spark(x, y, m.stats.tint, wasBoss ? 40 : 14);

    if (wasBoss) {
      this.boss = undefined;
      this.publishBoss();
      this.cameras.main.shake(500, 0.012);
      this.cameras.main.flash(500, 255, 90, 120);
      this.floatText(x, y - 34, `${m.stats.label.toUpperCase()} DEFEATED!`, '#ff3b5c');
      if (gameState.shardOnThisFloor) this.dropShard(x, y);
    }

    // Every kill drops its coins plus a key fragment. Three fragments make a key.
    this.dropPickup(x, y, 'coin', { coins });
    for (let i = 0; i < by.sheet.fragmentsPerKill; i++) {
      this.dropPickup(x, y, 'fragment', { fragment: true });
    }

    this.checkWayOut();
    this.emitStats();
  }

  /**
   * The Demon Lord's ????? Shard falls where it died. It is not loot that flies to you
   * like coins: you have to walk over and take it, and if you leave the floor
   * without it, it is gone for good.
   */
  private dropShard(x: number, y: number): void {
    this.shardPickup = this.physics.add.sprite(x, y, 'shard').setDepth(16);
    this.tweens.add({ targets: this.shardPickup, scale: { from: 0, to: 1.2 }, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: this.shardPickup,
      y: y - 6,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    for (const player of this.players) {
      this.physics.add.overlap(player, this.shardPickup, () => this.takeShard(player));
    }
  }

  private takeShard(player: Player): void {
    if (!this.shardPickup?.active || player.isDowned) return;
    const { x, y } = this.shardPickup;
    this.shardPickup.destroy();
    this.shardPickup = undefined;
    if (gameState.earnShard()) this.celebrateShard(x, y);
  }

  /** The tenth shard is the massive power-up. */
  private celebrateShard(x: number, y: number): void {
    // Flash first, words after: words drawn under a flash are washed out unreadable.
    // And held for longer than a coin pickup, because this is the big moment.
    const n = gameState.me.shards;
    const hold = 2400;
    this.cameras.main.flash(400, 200, 120, 255);
    this.spark(x, y, 0xc8a2ff, 30);
    this.time.delayedCall(400, () => {
      this.floatText(x, y - 34, `${SHARDS.name.toUpperCase()}  ${n > SHARDS.forMassive ? n : `${n}/${SHARDS.forMassive}`}`, '#c8a2ff', hold);
      this.floatText(x, y - 10, `+${SHARDS.damagePerShard} DAMAGE`, '#ffd15c', hold);
    });
    if (n === SHARDS.forMassive) {
      const foe = gameState.isWW3 ? 'OMEGA GLITCH' : 'THANOS';
      this.time.delayedCall(2800, () => {
        this.cameras.main.flash(500, 255, 255, 255);
        this.cameras.main.shake(400, 0.01);
      });
      this.time.delayedCall(3300, () => {
        this.floatText(x, y - 34, 'ALL 10 SHARDS: MASSIVE POWER', '#ffffff', hold);
        this.floatText(x, y - 10, `x${SHARDS.thanosMultiplier} AGAINST ${foe}`, '#c8a2ff', hold);
      });
    }
  }

  /** Picks up the Star Sword (D&D 1) or Hyper Railgun (D&D 2): flat 500 damage on Floor 101. */
  private takeSword(player: Player): void {
    // One super-weapon, and it goes to whoever got there first.
    if (!this.sword?.active || gameState.players.some((p) => p.hasStarSword)) return;

    player.sheet.hasStarSword = true;
    const { x, y } = this.sword;
    this.sword.destroy();
    this.sword = undefined;

    const name = gameState.isWW3 ? WW3.gunName : PLANET.swordName;
    const dmg = gameState.isWW3 ? WW3.gunDamage : PLANET.swordDamage;
    this.cameras.main.flash(500, gameState.isWW3 ? 120 : 255, 246, 255);
    this.spark(x, y, gameState.isWW3 ? 0x4ad9ff : 0xfff6cf, 26);
    this.floatText(x, y - 24, name.toUpperCase(), gameState.isWW3 ? '#9ef8ff' : '#fff6cf');
    this.floatText(player.x, player.y - 40, gameState.isWW3 ? `SHOT ${dmg}` : `SWING ${dmg}`, '#ffd15c');
    this.emitStats();
  }

  /**
   * A demon screamed. The ring is always drawn — you should see the noise coming
   * either way — but earmuffs decide whether it lands on you.
   */
  private onScreech(m: Monster): void {
    const ring = this.add
      .sprite(m.x, m.y, 'screechring')
      .setTint(m.stats.tint)
      .setDepth(35)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.2);
    this.tweens.add({
      targets: ring,
      scale: (SCREECH.range * 2) / 96,
      alpha: { from: 0.85, to: 0 },
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });

    // A shout squashes the shouter.
    this.tweens.add({
      targets: m,
      scaleX: 1.3,
      scaleY: 0.78,
      duration: 130,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    this.floatText(m.x, m.y - 22, 'SCREEEECH!', '#ffffff');

    // Each player's own ears decide: one pair of earmuffs never covers two heads,
    // and standing out of earshot is its own answer.
    let landedOnAnyone = false;
    for (const player of this.players) {
      if (!player.sheet.isPlaying) continue;
      if (Phaser.Math.Distance.Between(m.x, m.y, player.x, player.y) > SCREECH.range) continue;

      if (player.sheet.blocksScreech) {
        this.floatText(player.x, player.y - 30, 'MUFFLED', '#ff9ecb');
        this.spark(player.x, player.y - 9, 0xff9ecb, 8);
        continue;
      }

      landedOnAnyone = true;
      player.sheet.screechTimer = SCREECH.duration;
      this.floatText(
        player.x,
        player.y - 30,
        `ATTACK -${Math.round(SCREECH.attackReduction * 100)}%`,
        '#ff8a8a'
      );
    }

    if (landedOnAnyone) this.cameras.main.shake(200, 0.004);
    this.emitStats();
  }

  // --- pickups ------------------------------------------------------------

  private dropPickup(
    x: number,
    y: number,
    texture: 'coin' | 'fragment',
    data: { coins?: number; fragment?: boolean }
  ): void {
    const item = this.pickups.create(x, y, texture) as Phaser.Physics.Arcade.Sprite;
    item.setDepth(15).setData(data);
    // A short scatter, then homePickups() reels them in.
    const a = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 90;
    item.body!.velocity.set(Math.cos(a) * speed, Math.sin(a) * speed);
    (item.body as Phaser.Physics.Arcade.Body).setDrag(320);
    item.setData('age', 0);
    this.tweens.add({ targets: item, scale: { from: 0, to: 1 }, duration: 180, ease: 'Back.easeOut' });
  }

  private homePickups(dt: number): void {
    for (const item of this.pickups.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      const age = (item.getData('age') as number) + dt;
      item.setData('age', age);
      if (age < 0.35) continue;

      // Nearest player still on their feet: loot should not chase a body.
      let target: Player | undefined;
      let best = Infinity;
      for (const player of this.players) {
        if (!player.sheet.isPlaying) continue;
        const d = Phaser.Math.Distance.Between(item.x, item.y, player.x, player.y);
        if (d < best) {
          best = d;
          target = player;
        }
      }

      if (target && best < 190) {
        const a = Math.atan2(target.y - item.y, target.x - item.x);
        const pull = Phaser.Math.Linear(520, 180, Math.min(1, best / 190));
        item.body!.velocity.set(Math.cos(a) * pull, Math.sin(a) * pull);
      }
    }
  }

  private collect(item: Phaser.Physics.Arcade.Sprite, by: Player): void {
    if (!item.active || by.isDowned) return;
    const coins = item.getData('coins') as number | undefined;
    const fragment = item.getData('fragment') as boolean | undefined;

    if (coins) {
      // The pot is shared, but it is the collector's own MORE! that swells it.
      gameState.addCoins(coins, by.sheet);
      this.floatText(item.x, item.y, `+${Math.round(coins * by.sheet.coinMultiplier)}`, '#ffc93c');
    }
    if (fragment) {
      const { keysGained } = gameState.addFragments(1);
      if (keysGained > 0) {
        gameState.keys += keysGained;
        this.floatText(by.x, by.y - 34, 'KEY FORGED', '#ffd15c');
        this.cameras.main.flash(180, 255, 209, 92);
      }
    }
    item.destroy();
    this.emitStats();
  }

  private openChest(chest: Phaser.Physics.Arcade.Sprite, by: Player): void {
    if (chest.getData('opened') || by.isDowned) return;
    chest.setData('opened', true);

    const loot = Phaser.Math.Between(180, 340) * (1 + 0.15 * (gameState.floor - 1));
    gameState.addCoins(loot, by.sheet);
    this.floatText(chest.x, chest.y - 16, `+${Math.round(loot * by.sheet.coinMultiplier)} coins`, '#ffc93c');
    this.spark(chest.x, chest.y, 0xffc93c, 16);

    by.heal(Math.round(by.maxHp * 0.25));
    this.floatText(chest.x, chest.y - 34, '+25% HP', '#4ade80');

    this.tweens.add({ targets: chest, alpha: 0.35, duration: 250 });
    chest.body!.enable = false;
    this.emitStats();
  }

  // --- doors, shop, exit --------------------------------------------------

  private tryUnlockNearestDoor(by: Player): void {
    if (gameState.keys <= 0 || by.isDowned) return;

    let nearest: DoorSprite | null = null;
    let best = Infinity;
    for (const d of this.doors.getChildren() as DoorSprite[]) {
      const dist = Phaser.Math.Distance.Between(d.x, d.y, by.x, by.y);
      if (dist < best) {
        best = dist;
        nearest = d;
      }
    }
    if (!nearest || best > TILE * 1.4) return;

    gameState.keys -= 1;
    this.dungeon.grid[nearest.tileY][nearest.tileX] = TileType.Floor;
    this.floatText(nearest.x, nearest.y - 20, 'UNLOCKED', '#ffd15c');
    this.spark(nearest.x, nearest.y, 0xffd15c, 12);

    const door = nearest;
    this.doors.remove(door, false, false);
    door.body!.enable = false;
    this.tweens.add({
      targets: door,
      alpha: 0,
      scaleY: 0.2,
      duration: 250,
      onComplete: () => door.destroy(),
    });
    this.emitStats();
  }

  private updatePrompts(): void {
    // In co-op either player can be the one standing on the pad, so the prompt is
    // anchored to whoever is actually in reach rather than to player one.
    const near = (target: Phaser.GameObjects.Sprite, within: number) =>
      this.players.find(
        (p) => p.sheet.isPlaying && Phaser.Math.Distance.Between(p.x, p.y, target.x, target.y) < within
      );

    const atShop = near(this.shopPad, TILE * 1.3);
    const atExit = near(this.exitPortal, TILE * 1.4);
    this.nearShop = atShop !== undefined;
    this.nearExit = atExit !== undefined;
    this.interactor = atShop ?? atExit;

    let text = '';
    let anchor = atShop ?? atExit;

    if (atShop) text = gameState.isWW3 ? 'E — Armory' : 'E — Shop';
    else if (atExit) {
      const foe = gameState.isWW3 ? 'enemy' : 'demon';
      const foes = gameState.isWW3 ? 'enemies' : 'demons';
      const spawner = gameState.isWW3 ? 'bunker' : 'grave';
      const left = [
        this.monstersLeft > 0 && `${this.monstersLeft} ${this.monstersLeft === 1 ? foe : foes} still fighting`,
        this.gravesLeft > 0 && `${this.gravesLeft} ${spawner}${this.gravesLeft === 1 ? '' : 's'} still standing`,
      ].filter(Boolean);
      text = left.length ? `Sealed — ${left.join(', ')}` : 'E — Escape to the next floor';
    } else {
      const atDoor = this.nearestDoorTo();
      if (atDoor) {
        anchor = atDoor;
        text = gameState.keys > 0 ? 'Walk into the door to unlock' : 'Locked — you need a full key';
      }
    }

    if (text && anchor) {
      this.prompt.setText(text).setPosition(anchor.x, anchor.y - 26).setVisible(true);
    } else {
      this.prompt.setVisible(false);
    }
  }

  /** The player standing next to a locked door, if anybody is. */
  private nearestDoorTo(): Player | undefined {
    for (const player of this.players) {
      if (!player.sheet.isPlaying) continue;
      for (const d of this.doors.getChildren() as DoorSprite[]) {
        if (Phaser.Math.Distance.Between(d.x, d.y, player.x, player.y) < TILE * 1.6) return player;
      }
    }
    return undefined;
  }

  private openShop(): void {
    if (this.scene.isActive('Shop')) return;
    this.scene.pause();
    // The party's coins, but the upgrade goes to whoever walked onto the pad.
    this.scene.launch('Shop', { returnTo: 'Dungeon', buyerIndex: this.shopper.index });
  }

  private escape(): void {
    if (this.transitioning) return;
    this.transitioning = true;

    const cleared = gameState.floor;
    // A chapter plays the first time you clear its floor, not again after a trap sent
    // you back up to it.
    const firstTime = cleared >= gameState.deepestFloor;
    // Escaping patches you up a little — enough to keep going, not enough to coast.
    // A player who was down when the floor ended is picked back up by leaving it.
    for (const p of gameState.players) {
      p.downed = false;
      p.rescueProgress = 0;
      p.hp = Math.min(p.maxHp, Math.max(p.hp, 1) + Math.round(p.maxHp * 0.35));
    }
    gameState.goToFloor(cleared + 1, this.shardPickup?.active === true);

    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      // Every tenth floor has a chapter waiting; after Floor 101, the credits roll too.
      if (firstTime && hasStoryAfter(cleared, gameState.campaign)) {
        const rollCredits = hasCreditsAfter(cleared);
        this.scene.start('Story', {
          afterFloor: cleared,
          campaign: gameState.campaign,
          next: rollCredits ? 'Credits' : 'Dungeon',
          nextData: rollCredits ? { returnTo: 'Dungeon' } : undefined,
        });
      } else {
        this.scene.restart();
      }
    });
  }

  private onDeath(): void {
    if (this.transitioning) return;
    this.transitioning = true;

    const lost = Math.round(gameState.coins * 0.2);
    gameState.coins -= lost;
    gameState.save();

    this.cameras.main.fadeOut(600, 40, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.stop('Hud');
      this.scene.start('GameOver', { coinsLost: lost, floor: gameState.floor });
    });
  }

  /** Publishes boss health for the HUD, only when it actually moves. */
  private publishBoss(): void {
    const hp = this.boss?.active ? Math.max(0, Math.ceil(this.boss.hp)) : 0;
    if (this.registry.get('bossHp') !== hp) this.registry.set('bossHp', hp);
    const max = this.boss?.maxHp ?? 0;
    if (this.registry.get('bossMaxHp') !== max) this.registry.set('bossMaxHp', max);
    const name = this.boss?.displayLabel ?? (gameState.isWW3 ? 'The Glitch' : BOSS.name);
    if (this.registry.get('bossName') !== name) this.registry.set('bossName', name);
  }

  // --- feedback -----------------------------------------------------------

  private spark(x: number, y: number, tint: number, count: number): void {
    const emitter = this.add.particles(x, y, 'spark', {
      speed: { min: 40, max: 170 },
      lifespan: 380,
      quantity: count,
      scale: { start: 1, end: 0 },
      tint,
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });
    emitter.setDepth(40);
    emitter.explode(count);
    this.time.delayedCall(500, () => emitter.destroy());
  }

  private floatText(x: number, y: number, message: string, color: string, duration = 900): void {
    const t = this.add
      .text(x, y, message, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5)
      .setDepth(210);
    this.tweens.add({
      targets: t,
      y: y - 30,
      alpha: { from: 1, to: 0 },
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  /**
   * The HUD reads gameState directly, so only scene-local facts need publishing.
   * Registry values are shared across scenes and survive the HUD restarting.
   */
  private emitStats(): void {
    this.registry.set('monstersLeft', this.monstersLeft);
    this.registry.set('gravesLeft', this.gravesLeft);
    this.registry.set('monstersTotal', this.dungeon.monsters.length);
    this.registry.set('fragmentsPerKey', KEYS.fragmentsPerKey);
  }
}
