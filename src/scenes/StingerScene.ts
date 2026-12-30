import Phaser from 'phaser';
import { avatarTexture } from '../systems/avatars';
import { COOP, STINGER, WORLD } from '../systems/config';
import { music } from '../systems/music';
import { gameState } from '../systems/state';
import { STINGER_BEATS, STINGER_PROPS, STINGER_TITLE } from '../systems/stinger';

const FONT = 'system-ui, sans-serif';
/** Panoramic width of the post-credits cutscene; the camera pans across it. */
const SCENE_W = 1600;

interface SmokePuff {
  obj: Phaser.GameObjects.Arc;
  baseY: number;
  speed: number;
  drift: number;
  baseX: number;
}

interface Jet {
  obj: Phaser.GameObjects.Container;
  startAt: number;
  duration: number;
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
}

interface CalendarPage {
  obj: Phaser.GameObjects.Container;
  startAt: number;
  duration: number;
  fromX: number;
  toX: number;
  baseY: number;
  phase: number;
}

/**
 * Post-credits animated stinger teasing Dungeons of Demons 2.
 *
 * Plays automatically right after the credits finish (and can be replayed directly
 * from the title screen with V). Built procedurally from shapes and the game's own
 * sprites, so it features your actual avatar (and Cute Fluffy Earmuffs if owned).
 */
export class StingerScene extends Phaser.Scene {
  private returnTo = 'Title';
  private elapsed = 0;
  private ready = false;
  private leaving = false;
  private titleShown = false;
  private canConfirmTitle = false;
  private nextBeat = 0;
  private fired = new Set<string>();

  private captionText!: Phaser.GameObjects.Text;
  private leftDoor!: Phaser.GameObjects.Container;
  private rightDoor!: Phaser.GameObjects.Container;
  private doorBeam!: Phaser.GameObjects.Triangle;
  private clockMinute!: Phaser.GameObjects.Rectangle;
  private clockHour!: Phaser.GameObjects.Rectangle;
  private heroGroup!: Phaser.GameObjects.Container;
  private heroSword!: Phaser.GameObjects.Image;
  private reactBubble!: Phaser.GameObjects.Container;
  private reactText!: Phaser.GameObjects.Text;
  private flashes: Phaser.GameObjects.Arc[] = [];
  private smoke: SmokePuff[] = [];
  private jets: Jet[] = [];
  private pages: CalendarPage[] = [];
  private titleLayer!: Phaser.GameObjects.Container;

  constructor() {
    super('Stinger');
  }

  init(data?: { returnTo?: string }): void {
    this.returnTo = data?.returnTo ?? 'Title';
    this.elapsed = 0;
    this.ready = false;
    this.leaving = false;
    this.titleShown = false;
    this.canConfirmTitle = false;
    this.nextBeat = 0;
    this.fired.clear();
    this.flashes = [];
    this.smoke = [];
    this.jets = [];
    this.pages = [];
  }

  create(): void {
    const W = WORLD.viewWidth;
    const H = WORLD.viewHeight;

    // Quiet the dungeon loop so the movie stinger has its own atmosphere.
    music.setDucked(true);

    this.cameras.main.setBounds(0, 0, SCENE_W, H);
    this.cameras.main.setBackgroundColor(0x12081c);
    this.cameras.main.fadeIn(500, 0, 0, 0);

    this.buildSky(W, H);
    this.buildDistantSkyline(H);
    this.buildForeground(H);
    this.buildHero();
    this.buildJets();
    this.buildCalendarPages();
    this.buildLetterbox(W, H);
    this.buildTitleCard(W, H);

    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', this.leave, this);
    kb.on('keydown-ENTER', this.onConfirm, this);
    kb.on('keydown-SPACE', this.onConfirm, this);
    kb.on('keydown-TWO', this.onPlaySequel, this);
    kb.on('keydown-NUMPAD_TWO', this.onPlaySequel, this);
    kb.on('keydown-R', this.onReplay, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      music.setDucked(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.time.delayedCall(300, () => {
      this.ready = true;
    });
  }

  // --- world layers -------------------------------------------------------

  private buildSky(W: number, H: number): void {
    // Stepped sunset-to-storm sky bands, fixed to the viewport.
    const bands: [number, number, number][] = [
      [0, 115, 0x12081c],
      [115, 70, 0x2a0d24],
      [185, 65, 0x56162a],
      [250, 62, 0x8e242b],
      [312, 58, 0xc9482c],
      [370, 170, 0xeb7e38],
    ];
    for (const [y, h, color] of bands) {
      this.add.rectangle(W / 2, y + h / 2, W, h, color, 1).setScrollFactor(0).setDepth(0);
    }

    // Drifting storm clouds (gentle parallax).
    const cloudDefs = [
      [140, 118, 220, 34],
      [440, 146, 260, 38],
      [760, 108, 240, 32],
      [1050, 140, 290, 42],
      [1240, 112, 230, 34],
    ];
    for (const [cx, cy, cw, ch] of cloudDefs) {
      const cloud = this.add.ellipse(cx, cy, cw, ch, 0x230b1f, 0.58).setScrollFactor(0.18).setDepth(2);
      this.tweens.add({
        targets: cloud,
        x: cx - 35,
        duration: 18000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Sweeping wartime searchlight beams behind the mountains.
    const beams = [
      { x: 640, startDeg: -26, endDeg: 18, ms: 3400 },
      { x: 820, startDeg: 22, endDeg: -24, ms: 4100 },
      { x: 980, startDeg: -18, endDeg: 28, ms: 3700 },
      { x: 1120, startDeg: 16, endDeg: -28, ms: 4400 },
    ];
    for (const b of beams) {
      const beam = this.add
        .triangle(b.x, H - 140, 54, 440, 0, 0, 108, 0, 0xfff3c4, 0.13)
        .setOrigin(0.5, 1)
        .setScrollFactor(0.35)
        .setDepth(4)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAngle(b.startDeg);
      this.tweens.add({
        targets: beam,
        angle: b.endDeg,
        duration: b.ms,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private buildDistantSkyline(H: number): void {
    const g = this.add.graphics().setScrollFactor(0.45).setDepth(8);

    // Distant horizon flashes (lit up on cue during Act 3).
    const flashSpots = [
      [760, 342],
      [945, 336],
      [1105, 348],
    ];
    for (const [fx, fy] of flashSpots) {
      const glow = this.add
        .circle(fx, fy, 74, 0xffc95c, 0)
        .setScrollFactor(0.45)
        .setDepth(6)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.flashes.push(glow);
    }

    // Jagged dark mountain range across the horizon.
    g.fillStyle(0x1b0d24, 1);
    const peaks = [
      [0, 385], [110, 318], [210, 360], [340, 290], [470, 355], [600, 280],
      [740, 345], [870, 275], [990, 332], [1130, 285], [1280, 340], [1400, 385],
    ];
    g.beginPath();
    g.moveTo(0, H);
    for (const [px, py] of peaks) g.lineTo(px, py);
    g.lineTo(1400, H);
    g.closePath();
    g.fillPath();

    // Silhouetted ruined city towers along the right valley.
    const towers: [number, number, number, number, boolean][] = [
      [655, 326, 26, 80, false],
      [690, 298, 34, 108, true],
      [735, 314, 28, 92, false],
      [776, 276, 40, 130, true],
      [828, 304, 30, 102, false],
      [872, 266, 44, 140, true],
      [926, 292, 34, 114, false],
      [970, 280, 38, 126, true],
      [1018, 310, 30, 96, false],
      [1060, 288, 36, 118, true],
      [1108, 318, 28, 88, false],
    ];
    for (const [tx, ty, tw, th, notched] of towers) {
      g.fillStyle(0x13091a, 1).fillRect(tx, ty, tw, th);
      if (notched) {
        // Broken rooftop bite.
        g.fillStyle(0x8e242b, 0.7).fillTriangle(tx + tw - 14, ty, tx + tw, ty, tx + tw, ty + 18);
      }
      // Tiny flickering warm windows.
      for (let wy = ty + 14; wy < ty + th - 26; wy += 16) {
        for (let wx = tx + 6; wx < tx + tw - 8; wx += 10) {
          if ((wx + wy) % 3 === 0) {
            g.fillStyle(0xff9c4a, 0.45).fillRect(wx, wy, 4, 6);
          }
        }
      }
      // Radio antenna on taller towers.
      if (th >= 120) {
        g.fillStyle(0x13091a, 1).fillRect(tx + tw / 2 - 1, ty - 26, 2, 26);
        const beacon = this.add.circle(tx + tw / 2, ty - 26, 2.4, 0xff3b4a, 0.9).setScrollFactor(0.45).setDepth(9);
        this.tweens.add({
          targets: beacon,
          alpha: 0.15,
          duration: 650,
          yoyo: true,
          repeat: -1,
          delay: tx % 500,
        });
      }
    }

    // Rising dark smoke plumes drifting above the ruined skyline.
    const smokeXs = [698, 745, 795, 845, 895, 950, 1005, 1055, 1110];
    smokeXs.forEach((sx, i) => {
      for (let k = 0; k < 2; k++) {
        const baseY = 330 - k * 65 - (i % 3) * 20;
        const puff = this.add
          .circle(sx + k * 14, baseY, 18 + ((i + k) % 3) * 7, 0x1e1326, 0.34)
          .setScrollFactor(0.45)
          .setDepth(7);
        this.smoke.push({
          obj: puff,
          baseX: sx,
          baseY: 345,
          speed: 14 + (i % 4) * 4,
          drift: 10 + (i % 3) * 6,
        });
      }
    });
  }

  private buildForeground(H: number): void {
    const g = this.add.graphics().setDepth(20);

    // --- Ground: stone courtyard -> grassy hill -> rocky cliff drop-off ---
    g.fillStyle(0x2d263b, 1).fillRect(0, 394, 460, H - 394);
    // Cracked flagstones on the courtyard.
    g.fillStyle(0x3f3654, 1);
    for (let fx = 8; fx < 448; fx += 44) {
      g.fillRect(fx, 398, 38, 12);
    }
    // Grassy cliffside extending right to x = 1045, then dropping into the valley.
    g.fillStyle(0x273324, 1);
    g.beginPath();
    g.moveTo(440, 394);
    g.lineTo(1030, 394);
    g.lineTo(1085, 428);
    g.lineTo(1140, H);
    g.lineTo(440, H);
    g.closePath();
    g.fillPath();
    g.fillStyle(0x3a4d32, 1).fillRect(448, 394, 580, 10);

    // Tufts of overgrown weeds sprouting across the old stones and hill.
    g.fillStyle(0x4f7842, 1);
    for (const wx of [48, 118, 252, 316, 396, 468, 540, 610, 710, 790, 875, 965]) {
      g.fillTriangle(wx, 395, wx - 5, 382, wx + 2, 395);
      g.fillTriangle(wx + 3, 395, wx + 8, 384, wx + 10, 395);
    }

    // --- The Overgrown Castle (left side, x = 0..330) ---
    g.fillStyle(0x221b30, 1).fillRect(0, 76, 326, 318);
    g.fillStyle(0x322947, 1).fillRect(0, 76, 326, 10);
    // Battlements across the castle top.
    for (let bx = 10; bx < 310; bx += 42) {
      g.fillStyle(0x221b30, 1).fillRect(bx, 50, 26, 28);
      g.fillStyle(0x4b3f66, 1).fillRect(bx, 50, 26, 5);
    }
    // Stone brick texture hints and cracks.
    g.fillStyle(0x161121, 1);
    for (let by = 108; by < 380; by += 34) {
      for (let bx = (by % 68 === 0 ? 18 : 42); bx < 306; bx += 64) {
        if (bx > 118 && bx < 236 && by > 240) continue;
        g.fillRect(bx, by, 34, 3);
      }
    }

    // Dark castle archway interior behind the doors.
    const doorX = 176;
    const doorTop = 266;
    const doorW = 86;
    const doorH = 128;
    g.fillStyle(0x4a3f66, 1).fillRoundedRect(doorX - doorW / 2 - 10, doorTop - 10, doorW + 20, doorH + 10, { tl: 44, tr: 44, bl: 0, br: 0 });
    g.fillStyle(0x09070f, 1).fillRoundedRect(doorX - doorW / 2, doorTop, doorW, doorH, { tl: 36, tr: 36, bl: 0, br: 0 });

    // Sunbeam spilling from the doorway once it opens.
    this.doorBeam = this.add
      .triangle(doorX - 16, 394, 0, 0, 0, 118, 156, 118, 0xffc95c, 0)
      .setOrigin(0, 1)
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Double heavy wooden castle doors (animated sliding open in Act 1).
    const makeDoorLeaf = (x: number): Phaser.GameObjects.Container => {
      const c = this.add.container(x, doorTop + doorH / 2).setDepth(25);
      const leaf = this.add.graphics();
      leaf.fillStyle(0x5c3e1c, 1).fillRect(-doorW / 4, -doorH / 2, doorW / 2, doorH);
      leaf.fillStyle(0x785226, 1).fillRect(-doorW / 4 + 3, -doorH / 2 + 4, doorW / 2 - 6, doorH - 8);
      // Iron bands.
      leaf.fillStyle(0x2a2433, 1).fillRect(-doorW / 4, -doorH / 4, doorW / 2, 7);
      leaf.fillStyle(0x2a2433, 1).fillRect(-doorW / 4, doorH / 6, doorW / 2, 7);
      c.add(leaf);
      return c;
    };
    this.leftDoor = makeDoorLeaf(doorX - doorW / 4);
    this.rightDoor = makeDoorLeaf(doorX + doorW / 4);

    // Thick creeping vines & cobwebs over the castle wall (drawn above the doors!).
    const flora = this.add.graphics().setDepth(28);
    // Cobwebs in doorway corners.
    flora.lineStyle(1, 0xc8c2d8, 0.45);
    for (let i = 0; i < 4; i++) {
      flora.lineBetween(doorX - 42, doorTop + 4, doorX - 14 - i * 6, doorTop + 14 + i * 7);
      flora.lineBetween(doorX + 42, doorTop + 4, doorX + 14 + i * 6, doorTop + 14 + i * 7);
    }
    // Hanging green ivy vines down the castle stones.
    const vines: [number, number, number][] = [
      [34, 78, 220], [88, 76, 175], [142, 76, 196], [220, 76, 185], [278, 76, 250], [312, 82, 290],
    ];
    for (const [vx, vy, len] of vines) {
      flora.lineStyle(3, 0x2f6b36, 1);
      flora.beginPath();
      flora.moveTo(vx, vy);
      for (let dy = 16; dy <= len; dy += 16) {
        flora.lineTo(vx + Math.sin(dy * 0.14 + vx) * 8, vy + dy);
      }
      flora.strokePath();
      flora.fillStyle(0x4ba14e, 1);
      for (let dy = 14; dy <= len; dy += 20) {
        const lx = vx + Math.sin(dy * 0.14 + vx) * 8;
        flora.fillEllipse(lx + (dy % 40 === 14 ? 6 : -6), vy + dy, 9, 5);
      }
    }

    // --- Overgrown Cracked Clock Pillar (x = 505): visual shorthand for "YEARS!" ---
    const clockX = 505;
    const clockY = 278;
    g.fillStyle(0x3a3548, 1).fillRect(clockX - 24, clockY + 18, 48, 102);
    g.fillStyle(0x524c66, 1).fillRect(clockX - 30, clockY + 14, 60, 10);
    g.fillStyle(0x524c66, 1).fillCircle(clockX, clockY, 34);
    g.fillStyle(0xdfd6c0, 1).fillCircle(clockX, clockY, 27);
    // Crack across the clock face.
    g.lineStyle(2, 0x3a3548, 1);
    g.lineBetween(clockX - 18, clockY - 14, clockX - 4, clockY - 2);
    g.lineBetween(clockX - 4, clockY - 2, clockX + 12, clockY + 19);
    // Tick marks.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillStyle(0x2a2433, 1).fillCircle(clockX + Math.cos(a) * 21, clockY + Math.sin(a) * 21, i % 3 === 0 ? 2 : 1.2);
    }
    // Moss climbing the clock pillar.
    g.fillStyle(0x3f8a42, 1).fillEllipse(clockX - 18, 378, 22, 12).fillEllipse(clockX + 14, 348, 16, 10);

    // Spinning clock hands (whirl fast in Act 2 then stop!).
    this.clockHour = this.add.rectangle(clockX, clockY, 3, 14, 0x1c1824).setOrigin(0.5, 0.9).setDepth(26);
    this.clockMinute = this.add.rectangle(clockX, clockY, 2.2, 21, 0x1c1824).setOrigin(0.5, 0.9).setDepth(26);
    this.add.circle(clockX, clockY, 3, 0x1c1824).setDepth(27);

    // --- Tilted Weathered Wooden Signpost ("CLOSED / 50 YRS") ---
    const signX = 656;
    const sign = this.add.container(signX, 342).setDepth(26).setAngle(-6);
    const sg = this.add.graphics();
    sg.fillStyle(0x4a331d, 1).fillRect(-4, -18, 8, 76);
    sg.fillStyle(0x6b4a29, 1).fillRoundedRect(-44, -36, 88, 42, 4);
    sg.lineStyle(2, 0x3b2612, 1).strokeRoundedRect(-44, -36, 88, 42, 4);
    sg.fillStyle(0x4ba14e, 0.9).fillEllipse(-30, -34, 18, 8).fillEllipse(28, 4, 14, 7);
    sign.add(sg);
    sign.add(
      this.add
        .text(0, -15, STINGER_PROPS.signText, {
          fontFamily: FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#efe2c6',
          align: 'center',
          lineSpacing: 2,
        })
        .setOrigin(0.5)
    );

    // --- Distant Ridge & Blinking WORLD WAR 3 Emergency Broadcast Tower (x = 1280) ---
    const ridgeG = this.add.graphics().setDepth(18);
    ridgeG.fillStyle(0x160c1f, 1);
    ridgeG.beginPath();
    ridgeG.moveTo(1110, H);
    ridgeG.lineTo(1200, 360);
    ridgeG.lineTo(1390, 344);
    ridgeG.lineTo(1600, 390);
    ridgeG.lineTo(1600, H);
    ridgeG.closePath();
    ridgeG.fillPath();

    // Steel radio mast on the ridge.
    const towerX = 1320;
    const towerTop = 148;
    ridgeG.lineStyle(3, 0x2c2238, 1);
    ridgeG.lineBetween(towerX - 24, 354, towerX, towerTop);
    ridgeG.lineBetween(towerX + 24, 354, towerX, towerTop);
    for (let ry = 188; ry <= 338; ry += 30) {
      const half = ((ry - towerTop) / (354 - towerTop)) * 24;
      ridgeG.lineBetween(towerX - half, ry, towerX + half, ry);
    }

    // Pulsing red warning beacon at top of tower.
    const beaconGlow = this.add
      .circle(towerX, towerTop, 18, 0xff3b4a, 0.35)
      .setDepth(19)
      .setBlendMode(Phaser.BlendModes.ADD);
    const beaconCore = this.add.circle(towerX, towerTop, 4.5, 0xff5a66, 1).setDepth(20);
    this.tweens.add({
      targets: [beaconGlow, beaconCore],
      alpha: 0.15,
      duration: 520,
      yoyo: true,
      repeat: -1,
    });

    // Emergency glowing billboard reading "ALERT / WORLD WAR 3".
    const board = this.add.container(1320, 266).setDepth(22);
    const bg = this.add.graphics();
    bg.fillStyle(0x160a14, 0.96).fillRoundedRect(-86, -34, 172, 68, 6);
    bg.lineStyle(2.5, 0xff4a5e, 0.95).strokeRoundedRect(-86, -34, 172, 68, 6);
    board.add(bg);
    const alertTop = this.add
      .text(0, -14, STINGER_PROPS.alertHeading, {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd15c',
      })
      .setOrigin(0.5);
    const alertMain = this.add
      .text(0, 10, STINGER_PROPS.alertBody, {
        fontFamily: FONT,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ff4a5e',
      })
      .setOrigin(0.5);
    board.add([alertTop, alertMain]);
    this.tweens.add({
      targets: [alertTop, alertMain],
      alpha: { from: 1, to: 0.65 },
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Stepped',
    });
  }

  private buildHero(): void {
    // Uses whoever is playing — wearing their chosen avatar (and earmuffs if owned!).
    this.heroGroup = this.add.container(176, 372).setDepth(40).setAlpha(0);

    const heroScale = 2.6;
    const gap = 58;
    const startX = -((gameState.players.length - 1) * gap) / 2;
    gameState.players.forEach((p, idx) => {
      const px = startX + idx * gap;
      if (gameState.isCoop) {
        const ring = this.add
          .image(px, 24, 'footring')
          .setScale(2)
          .setTint(p.index === 0 ? COOP.playerOneTint : COOP.playerTwoTint);
        this.heroGroup.add(ring);
      }
      const sprite = this.add.image(px, 0, avatarTexture(p.avatar)).setScale(heroScale);
      this.heroGroup.add(sprite);
      if (p.blocksScreech) {
        const muffs = this.add
          .image(px, -Math.round(9 * heroScale), 'earmuffs')
          .setScale(0.85 * heroScale);
        this.heroGroup.add(muffs);
      }
    });

    // Sword drawn in Act 4 (hidden until the resolve moment).
    this.heroSword = this.add
      .image(startX + (gameState.players.length - 1) * gap + 42, -6, 'starsword')
      .setScale(2.1)
      .setAngle(22)
      .setAlpha(0);
    this.heroGroup.add(this.heroSword);

    // Speech reaction bubble (? for years passed, ! for World War 3).
    this.reactBubble = this.add.container(0, -64).setScale(0);
    const bubbleG = this.add.graphics();
    bubbleG.fillStyle(0x12081c, 0.92).fillCircle(0, 0, 17);
    bubbleG.lineStyle(2, 0xffd15c, 1).strokeCircle(0, 0, 17);
    this.reactText = this.add
      .text(0, 0, '?', { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#ffd15c' })
      .setOrigin(0.5);
    this.reactBubble.add([bubbleG, this.reactText]);
    this.heroGroup.add(this.reactBubble);
  }

  private buildJets(): void {
    const makeJet = (facingRight: boolean): Phaser.GameObjects.Container => {
      const c = this.add.container(-200, -200).setScrollFactor(0.35).setDepth(15);
      const dir = facingRight ? 1 : -1;
      const g = this.add.graphics();
      // Contrail streak behind the jet.
      g.fillStyle(0xffd6b0, 0.25).fillRect(facingRight ? -76 : 16, -1.5, 60, 3);
      // Glowing engine thruster.
      g.fillStyle(0xffa83c, 0.95).fillCircle(-16 * dir, 0, 3.5);
      // Sleek delta-wing pixel fighter silhouette.
      g.fillStyle(0x160c1f, 1);
      g.fillTriangle(20 * dir, 0, -14 * dir, -10, -10 * dir, 0);
      g.fillTriangle(20 * dir, 0, -14 * dir, 10, -10 * dir, 0);
      g.fillRect(-15 * dir, -3, 28 * dir, 6);
      // Cockpit glint.
      g.fillStyle(0x8ae2ff, 0.9).fillRect(4 * dir, -2, 5 * dir, 2.5);
      c.add(g);
      return c;
    };

    // Wave 1: V-formation streaking right-to-left across the crimson sky.
    const wave1 = [
      { dy: 0, dt: 0 },
      { dy: -22, dt: 0.22 },
      { dy: 20, dt: 0.28 },
    ];
    for (const w of wave1) {
      this.jets.push({
        obj: makeJet(false),
        startAt: 10.6 + w.dt,
        duration: 3.4,
        fromX: 1320,
        toX: 260,
        fromY: 162 + w.dy,
        toY: 118 + w.dy,
      });
    }

    // Wave 2: V-formation roaring left-to-right higher up.
    const wave2 = [
      { dy: 0, dt: 0 },
      { dy: -18, dt: 0.2 },
      { dy: 18, dt: 0.25 },
    ];
    for (const w of wave2) {
      this.jets.push({
        obj: makeJet(true),
        startAt: 14.0 + w.dt,
        duration: 3.2,
        fromX: 340,
        toX: 1360,
        fromY: 138 + w.dy,
        toY: 96 + w.dy,
      });
    }
  }

  private buildCalendarPages(): void {
    for (let i = 0; i < 6; i++) {
      const c = this.add.container(-100, -100).setDepth(35);
      const pg = this.add.graphics();
      pg.fillStyle(0xf5efe0, 0.92).fillRect(-7, -9, 14, 18);
      pg.fillStyle(0xd94848, 0.92).fillRect(-7, -9, 14, 4);
      pg.fillStyle(0x6b6578, 0.7).fillRect(-4, -2, 8, 2).fillRect(-4, 2, 6, 2);
      c.add(pg);
      this.pages.push({
        obj: c,
        startAt: 4.5 + i * 0.75,
        duration: 3.4,
        fromX: 780 + (i % 3) * 70,
        toX: 240,
        baseY: 220 + (i % 4) * 38,
        phase: i * 1.4,
      });
    }
  }

  private buildLetterbox(W: number, H: number): void {
    // Classic widescreen cinema bars at top and bottom.
    this.add.rectangle(W / 2, 26, W, 52, 0x000000, 1).setScrollFactor(0).setDepth(100);
    this.add.rectangle(W / 2, H - 32, W, 64, 0x000000, 1).setScrollFactor(0).setDepth(100);

    this.captionText = this.add
      .text(W / 2, H - 40, '', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f2edf9',
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(105)
      .setAlpha(0);

    this.add
      .text(14, H - 12, 'ESC — skip', { fontFamily: FONT, fontSize: '11px', color: '#6b677a' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(130);

    this.add
      .text(W - 14, H - 12, 'M — music on/off', { fontFamily: FONT, fontSize: '11px', color: '#5c5868' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(130);
  }

  private buildTitleCard(W: number, H: number): void {
    this.titleLayer = this.add.container(0, 0).setScrollFactor(0).setDepth(120).setVisible(false);

    const black = this.add.rectangle(W / 2, H / 2, W, H, 0x050408, 1);
    this.titleLayer.add(black);

    const titleTop = this.add
      .text(W / 2, H / 2 - 96, STINGER_TITLE.title, {
        fontFamily: FONT,
        fontSize: '58px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(W / 2, H / 2 - 42, STINGER_TITLE.subtitle, {
        fontFamily: FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ff4a5e',
      })
      .setOrigin(0.5);

    const tagline = this.add
      .text(W / 2, H / 2 + 18, STINGER_TITLE.tagline, {
        fontFamily: FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffd15c',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setName('tagline');

    const soon = this.add
      .text(W / 2, H / 2 + 56, STINGER_TITLE.comingSoon, {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#c8a2ff',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setName('soon');

    const play2 = this.add
      .text(W / 2, H / 2 + 104, '2 — PLAY DUNGEONS OF DEMONS 2 NOW!', {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffd15c',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setName('play2');

    const action =
      this.returnTo === 'Title' ? 'ENTER — back to title' : `ENTER — onward to floor ${gameState.floor}`;
    const prompt = this.add
      .text(W / 2, H / 2 + 138, action, {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#8affc9',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setName('prompt');

    const replay = this.add
      .text(W / 2, H / 2 + 166, 'R — watch again', {
        fontFamily: FONT,
        fontSize: '12px',
        color: '#9c96b0',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setName('replay');

    this.titleLayer.add([titleTop, sub, tagline, soon, play2, prompt, replay]);
  }

  // --- timeline animation -------------------------------------------------

  override update(_time: number, delta: number): void {
    if (this.leaving) return;
    const dt = Math.min(delta / 1000, 0.1);
    this.elapsed += dt;
    const t = this.elapsed;

    // 1. Trigger captions on beat.
    while (this.nextBeat < STINGER_BEATS.length && t >= STINGER_BEATS[this.nextBeat].at) {
      const beat = STINGER_BEATS[this.nextBeat++];
      this.setCaption(beat.caption);
    }

    // 2. Rising smoke puffs over the distant city.
    for (const s of this.smoke) {
      const cycle = ((t * s.speed + s.baseX) % 150);
      s.obj.y = s.baseY - cycle;
      s.obj.x = s.baseX + Math.sin(t * 0.7 + s.baseX) * s.drift + cycle * 0.25;
      s.obj.alpha = 0.36 * (1 - cycle / 150);
    }

    // 3. Castle doors swing/slide open (1.1s -> 2.3s).
    const openP = Phaser.Math.Clamp((t - 1.1) / 1.2, 0, 1);
    const openEase = Phaser.Math.Easing.Cubic.Out(openP);
    if (openP > 0 && !this.fired.has('door')) {
      this.fired.add('door');
      music.playCue('door');
    }
    this.leftDoor.x = 176 - 21.5 - openEase * 32;
    this.leftDoor.scaleX = Math.max(0.18, 1 - openEase * 0.78);
    this.rightDoor.x = 176 + 21.5 + openEase * 32;
    this.rightDoor.scaleX = Math.max(0.18, 1 - openEase * 0.78);
    this.doorBeam.alpha = openEase * 0.28 * (1 - Phaser.Math.Clamp((t - 4.5) / 2, 0, 1));

    // 4. Hero walks out of the castle, pauses at the clock, then walks to the cliff overlook.
    const fadeP = Phaser.Math.Clamp((t - 1.5) / 0.5, 0, 1);
    this.heroGroup.alpha = fadeP;

    let heroX = 176;
    let walking = false;
    if (t >= 1.7 && t < 4.3) {
      const p = (t - 1.7) / 2.6;
      heroX = Phaser.Math.Linear(176, 424, Phaser.Math.Easing.Sine.InOut(p));
      walking = true;
    } else if (t >= 4.3 && t < 7.8) {
      heroX = 424;
    } else if (t >= 7.8 && t < 11.2) {
      const p = (t - 7.8) / 3.4;
      heroX = Phaser.Math.Linear(424, 936, Phaser.Math.Easing.Sine.InOut(p));
      walking = true;
    } else if (t >= 11.2) {
      heroX = 936;
    }
    const hop = walking ? Math.abs(Math.sin(t * 11)) * 7 : 0;
    const shockJump = t >= 11.3 && t < 11.65 ? Math.sin(((t - 11.3) / 0.35) * Math.PI) * 16 : 0;
    this.heroGroup.setPosition(heroX, 372 - hop - shockJump);

    // 5. Camera pans across the panorama from castle (0) to WW3 overlook (640).
    const camP = Phaser.Math.Clamp((t - 4.4) / 7.8, 0, 1);
    this.cameras.main.scrollX = Math.round(Phaser.Math.Easing.Sine.InOut(camP) * (SCENE_W - WORLD.viewWidth));

    // 6. Clock hands whirl wildly during Act 2 ("YEARS!") then halt.
    if (t >= 4.2 && t < 6.8) {
      const spin = t - 4.2;
      this.clockMinute.angle = spin * 540;
      this.clockHour.angle = spin * 95;
    }

    // 7. Fluttering calendar pages in the wind during Act 2.
    for (const p of this.pages) {
      const prog = (t - p.startAt) / p.duration;
      if (prog < 0 || prog > 1) {
        p.obj.setVisible(false);
        continue;
      }
      p.obj.setVisible(true);
      p.obj.x = Phaser.Math.Linear(p.fromX, p.toX, prog);
      p.obj.y = p.baseY + Math.sin(prog * Math.PI * 3 + p.phase) * 26;
      p.obj.angle = prog * 420 + p.phase * 40;
      p.obj.alpha = Math.sin(prog * Math.PI);
    }

    // 8. Reaction bubbles (? at 4.6s, ! at 11.3s).
    if (t >= 4.6 && !this.fired.has('question')) {
      this.fired.add('question');
      music.playCue('clock');
      this.showReaction('?', '#ffd15c');
    }
    if (t >= 8.2 && !this.fired.has('hideQ')) {
      this.fired.add('hideQ');
      this.hideReaction();
    }
    if (t >= 11.3 && !this.fired.has('alert')) {
      this.fired.add('alert');
      this.showReaction('!', '#ff4a5e');
    }
    if (t >= 16.8 && !this.fired.has('resolve')) {
      this.fired.add('resolve');
      this.hideReaction();
      music.playCue('gleam');
      this.tweens.add({ targets: this.heroSword, alpha: 1, y: -12, duration: 350, ease: 'Back.easeOut' });
      const spark = this.add.particles(this.heroGroup.x + 42, this.heroGroup.y - 16, 'spark', {
        speed: { min: 40, max: 140 },
        lifespan: 450,
        quantity: 14,
        scale: { start: 0.9, end: 0 },
        tint: [0xffffff, 0xffd15c],
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      }).setDepth(45);
      spark.explode(14);
    }

    // 9. Pixel fighter jets streaking across the crimson sky.
    for (const j of this.jets) {
      const prog = (t - j.startAt) / j.duration;
      if (prog < 0 || prog > 1) {
        j.obj.setVisible(false);
        continue;
      }
      j.obj.setVisible(true);
      j.obj.x = Phaser.Math.Linear(j.fromX, j.toX, prog);
      j.obj.y = Phaser.Math.Linear(j.fromY, j.toY, prog);
    }

    // 10. Distant horizon flashes & camera rumble in Act 3.
    const flashCues: [string, number, number][] = [
      ['flash0', 10.9, 0],
      ['flash1', 13.4, 1],
      ['flash2', 15.6, 2],
    ];
    for (const [key, at, idx] of flashCues) {
      if (t >= at && !this.fired.has(key)) {
        this.fired.add(key);
        music.playCue('rumble');
        this.cameras.main.shake(320, 0.0045);
        const f = this.flashes[idx];
        if (f) {
          this.tweens.add({
            targets: f,
            alpha: { from: 0.72, to: 0 },
            scale: { from: 0.8, to: 1.55 },
            duration: 650,
            ease: 'Cubic.easeOut',
          });
        }
      }
    }

    // 11. SLAM TO BLACK — Dungeons of Demons 2 title card!
    if (t >= STINGER.titleAt && !this.titleShown) {
      this.triggerTitleCard();
    }
  }

  private setCaption(text: string): void {
    this.tweens.killTweensOf(this.captionText);
    if (!text) {
      this.captionText.setAlpha(0).setText('');
      return;
    }
    this.captionText.setText(text).setAlpha(0);
    this.tweens.add({ targets: this.captionText, alpha: 1, duration: 350 });
  }

  private showReaction(symbol: string, color: string): void {
    this.reactText.setText(symbol).setColor(color);
    this.tweens.killTweensOf(this.reactBubble);
    this.reactBubble.setScale(0);
    this.tweens.add({ targets: this.reactBubble, scale: 1, duration: 240, ease: 'Back.easeOut' });
  }

  private hideReaction(): void {
    this.tweens.killTweensOf(this.reactBubble);
    this.tweens.add({ targets: this.reactBubble, scale: 0, duration: 180 });
  }

  private triggerTitleCard(): void {
    this.titleShown = true;
    music.playCue('bwaaam');

    const W = WORLD.viewWidth;
    const H = WORLD.viewHeight;

    this.titleLayer.setVisible(true);
    this.cameras.main.shake(340, 0.011);

    // Impact white flash fading out over the black title screen.
    const flash = this.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 0.55).setScrollFactor(0).setDepth(128);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => flash.destroy(),
    });

    // Rising crimson & gold embers behind the sequel title.
    this.add
      .particles(0, H + 10, 'spark', {
        x: { min: 0, max: W },
        speedY: { min: -24, max: -58 },
        speedX: { min: -12, max: 12 },
        lifespan: 6000,
        scale: { start: 0.6, end: 0 },
        alpha: { start: 0.55, end: 0 },
        tint: [0xff4a5e, 0xffc93c, 0xff6b4a],
        frequency: 150,
        blendMode: Phaser.BlendModes.ADD,
      })
      .setScrollFactor(0)
      .setDepth(122);

    const tagline = this.titleLayer.getByName('tagline') as Phaser.GameObjects.Text;
    const soon = this.titleLayer.getByName('soon') as Phaser.GameObjects.Text;
    const play2 = this.titleLayer.getByName('play2') as Phaser.GameObjects.Text;
    const prompt = this.titleLayer.getByName('prompt') as Phaser.GameObjects.Text;
    const replay = this.titleLayer.getByName('replay') as Phaser.GameObjects.Text;

    this.tweens.add({ targets: tagline, alpha: 1, duration: 550, delay: 750 });
    this.tweens.add({ targets: soon, alpha: 1, duration: 550, delay: 1450 });
    this.tweens.add({
      targets: play2,
      alpha: 1,
      duration: 500,
      delay: 1950,
      onComplete: () => {
        this.tweens.add({ targets: play2, alpha: 0.45, duration: 850, yoyo: true, repeat: -1 });
      },
    });
    this.tweens.add({ targets: prompt, alpha: 1, duration: 500, delay: 2050 });
    this.tweens.add({ targets: replay, alpha: 1, duration: 500, delay: 2050 });

    this.time.delayedCall(600, () => {
      this.canConfirmTitle = true;
    });
  }

  private onConfirm(): void {
    if (!this.ready || !this.canConfirmTitle) return;
    this.leave();
  }

  private onPlaySequel(): void {
    if (!this.ready || !this.titleShown || this.leaving) return;
    this.leaving = true;
    gameState.setCampaign(2);
    gameState.setPlayerCount(1);
    for (const p of gameState.players) {
      p.refreshForFloor();
      p.hp = p.maxHp;
    }
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Dungeon');
    });
  }

  private onReplay(): void {
    if (!this.ready || !this.titleShown || this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.restart({ returnTo: this.returnTo });
    });
  }

  private leave(): void {
    if (!this.ready || this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(this.returnTo);
    });
  }
}
