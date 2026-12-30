import Phaser from 'phaser';
import { MONSTERS, WORLD, type MonsterKind } from '../systems/config';
import { gameState } from '../systems/state';

const FONT = 'system-ui, sans-serif';

/** D&D 1 demons on the front cover: [kind, x, y] on the left, mirrored on the right. */
const COVER_DND1: [MonsterKind, number, number][] = [
  ['wraith', 250, 217],
  ['brute', 160, 265],
  ['imp', 270, 300],
];

/** D&D 2 (World War 3) enemies on the front cover: soldiers, tanks, titans & The Glitch! */
const COVER_DND2: [MonsterKind, number, number][] = [
  ['titan', 246, 212],
  ['tank', 148, 268],
  ['soldier', 268, 304],
  ['glitch', 168, 178],
];

/** How each one moves on the cover. */
const BOB: Partial<Record<MonsterKind, { dy: number; ms: number }>> = {
  imp: { dy: -9, ms: 240 },
  brute: { dy: -3, ms: 620 },
  wraith: { dy: -12, ms: 1300 },
  soldier: { dy: -7, ms: 300 },
  tank: { dy: -2, ms: 720 },
  titan: { dy: -6, ms: 880 },
  glitch: { dy: -10, ms: 460 },
};

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    const W = WORLD.viewWidth;
    const H = WORLD.viewHeight;
    const ww3 = gameState.isWW3;
    this.cameras.main.setBackgroundColor(ww3 ? 0x120912 : 0x0a0a0f);

    // Drifting embers behind the title.
    this.add.particles(0, H + 10, 'spark', {
      x: { min: 0, max: W },
      speedY: { min: -26, max: -60 },
      speedX: { min: -12, max: 12 },
      lifespan: 6000,
      scale: { start: 0.55, end: 0 },
      alpha: { start: 0.5, end: 0 },
      tint: ww3 ? [0xff4a5e, 0xffc93c, 0x00f5ff] : [0xff6b4a, 0xffc93c, 0x9b5de5],
      frequency: 180,
      blendMode: Phaser.BlendModes.ADD,
    });

    // Top switcher pill: flip cleanly between D&D 1 (100% intact) and D&D 2 (WW3).
    this.add
      .rectangle(W / 2, 28, 520, 28, ww3 ? 0x26121b : 0x171326, 0.92)
      .setStrokeStyle(1.5, ww3 ? 0xff4a5e : 0x6b4a9f);
    this.add
      .text(
        W / 2,
        28,
        ww3
          ? '◄  TAB / ←→  BACK TO D&D 1   ·   D&D 2: WORLD WAR 3  ►'
          : '◄  D&D 1   ·   TAB / ←→  PLAY D&D 2: WORLD WAR 3!  ►',
        {
          fontFamily: FONT,
          fontSize: '12px',
          fontStyle: 'bold',
          color: ww3 ? '#ffd15c' : '#8affc9',
        }
      )
      .setOrigin(0.5);

    const cover = ww3 ? COVER_DND2 : COVER_DND1;
    for (const [kind, x, y] of cover) {
      const bob = BOB[kind]!;
      const scale = kind === 'glitch' ? 2.1 : kind === 'tank' || kind === 'titan' ? 2.3 : 3;
      for (const at of [x, W - x]) {
        const sprite = this.add.image(at, y, kind).setScale(scale);
        if (MONSTERS[kind].tint !== 0xffffff) sprite.setTint(MONSTERS[kind].tint);
        this.tweens.add({
          targets: sprite,
          y: y + bob.dy,
          duration: bob.ms,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
          delay: Math.random() * bob.ms,
        });
      }
    }

    // Front cover tagline + title.
    this.add
      .text(
        W / 2,
        H / 2 - 113,
        ww3
          ? 'Soldiers, Tanks, Titans & The Glitch — Lock and load!'
          : 'Earn shards, get MASSIVE power and have fun hitting Thanos!',
        {
          fontFamily: FONT,
          fontSize: '17px',
          fontStyle: 'bold',
          color: ww3 ? '#ffd15c' : '#c8a2ff',
        }
      )
      .setOrigin(0.5);

    this.add
      .text(W / 2, H / 2 - 57, 'DUNGEONS', {
        fontFamily: FONT,
        fontSize: '58px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, H / 2 - 7, ww3 ? 'of DEMONS 2' : 'of DEMONS', {
        fontFamily: FONT,
        fontSize: ww3 ? '38px' : '34px',
        fontStyle: 'bold',
        color: ww3 ? '#ff4a5e' : '#ff6b4a',
      })
      .setOrigin(0.5);

    if (ww3) {
      this.add
        .text(W / 2, H / 2 + 27, '— WORLD WAR 3 —', {
          fontFamily: FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#00f5ff',
        })
        .setOrigin(0.5);
    }

    const hasRun = gameState.deepestFloor > 1 || gameState.coins > 0;
    const startLabel = ww3
      ? hasRun
        ? `CONTINUE — SECTOR ${gameState.floor}`
        : 'ENTER TO DEPLOY'
      : hasRun
        ? `CONTINUE — FLOOR ${gameState.floor}`
        : 'ENTER TO DESCEND';
    const start = this.add
      .text(W / 2, H / 2 + 59, startLabel, {
        fontFamily: FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffd15c',
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: start, alpha: { from: 1, to: 0.35 }, duration: 900, yoyo: true, repeat: -1 });

    this.add
      .text(W / 2, H / 2 + 85, '2 — TWO PLAYERS  (player two joins on the arrow keys)', {
        fontFamily: FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#8affc9',
      })
      .setOrigin(0.5);

    if (hasRun) {
      this.add
        .text(
          W / 2,
          H / 2 + 113,
          `${ww3 ? 'Deepest sector' : 'Deepest floor'} ${gameState.deepestFloor} · ${gameState.coins.toLocaleString()} coins · ◈ ${gameState.galaxyCoins}`,
          { fontFamily: FONT, fontSize: '12px', color: '#7d7a8c' }
        )
        .setOrigin(0.5);
      this.add
        .text(W / 2, H - 22, `BACKSPACE — wipe ${ww3 ? 'D&D 2' : 'D&D 1'} save and start over`, {
          fontFamily: FONT,
          fontSize: '11px',
          color: '#5c5868',
        })
        .setOrigin(0.5);
    }

    this.add
      .text(14, H - 14, 'C — credits  ·  V — stinger', { fontFamily: FONT, fontSize: '11px', color: '#9c96b0' })
      .setOrigin(0, 0.5);

    this.add
      .text(W - 14, H - 14, 'M — music on/off', { fontFamily: FONT, fontSize: '11px', color: '#5c5868' })
      .setOrigin(1, 0.5);

    const kb = this.input.keyboard!;
    kb.addCapture(Phaser.Input.Keyboard.KeyCodes.TAB);
    const flipCampaign = () => {
      gameState.setCampaign(gameState.isWW3 ? 1 : 2);
      this.scene.restart();
    };
    kb.once('keydown-TAB', flipCampaign);
    kb.once('keydown-LEFT', flipCampaign);
    kb.once('keydown-RIGHT', flipCampaign);
    kb.once('keydown-ENTER', () => this.begin(1));
    kb.once('keydown-SPACE', () => this.begin(1));
    kb.once('keydown-TWO', () => this.begin(2));
    kb.once('keydown-NUMPAD_TWO', () => this.begin(2));
    kb.once('keydown-C', () => this.openCredits());
    kb.once('keydown-V', () => this.openStinger());
    kb.on('keydown-BACKSPACE', () => {
      gameState.reset();
      this.scene.restart();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  private openCredits(): void {
    this.input.keyboard!.removeAllListeners();
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Credits', { returnTo: 'Title' });
    });
  }

  private openStinger(): void {
    this.input.keyboard!.removeAllListeners();
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Stinger', { returnTo: 'Title' });
    });
  }

  private begin(playerCount: number): void {
    this.input.keyboard!.removeAllListeners();
    // Chosen fresh every run: nothing about how many people are playing is saved.
    gameState.setPlayerCount(playerCount);
    for (const p of gameState.players) {
      p.refreshForFloor();
      p.hp = p.maxHp;
    }
    gameState.keys = 0;
    gameState.cages = 0;
    gameState.cagePieces = 0;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Dungeon');
    });
  }
}
