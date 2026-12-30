import Phaser from 'phaser';
import { avatarTexture } from '../systems/avatars';
import { COOP, CREDITS, STINGER, WORLD } from '../systems/config';
import { CREDITS_BANNER, CREDITS_FINALE, CREDITS_SECTIONS, type CreditSprite } from '../systems/credits';
import { gameState } from '../systems/state';

const FONT = 'system-ui, sans-serif';

/**
 * Movie-style rolling credits for Dungeons of Demons.
 *
 * Played automatically right after Chapter 11 when Thanos falls (returning to floor
 * 102 in the dungeon), and watchable any time from the title screen by pressing C.
 */
export class CreditsScene extends Phaser.Scene {
  private returnTo = 'Title';
  private roll!: Phaser.GameObjects.Container;
  private stopY = 0;
  private finished = false;
  private leaving = false;
  /** Blocks the keypress that opened the credits from immediately closing them. */
  private ready = false;
  private finalePrompt!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private stingerTimer?: Phaser.Time.TimerEvent;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyDown!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Credits');
  }

  init(data?: { returnTo?: string }): void {
    this.returnTo = data?.returnTo ?? 'Title';
    this.finished = false;
    this.leaving = false;
    this.ready = false;
  }

  create(): void {
    const W = WORLD.viewWidth;
    const H = WORLD.viewHeight;

    this.cameras.main.setBackgroundColor(0x07060d);
    this.cameras.main.fadeIn(500, 0, 0, 0);

    // Subtle twinkling stars behind the credits.
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 197 + 43) % (W - 20)) + 10;
      const sy = ((i * 131 + 29) % (H - 60)) + 14;
      const r = i % 5 === 0 ? 1.8 : 1.1;
      const star = this.add.circle(sx, sy, r, i % 4 === 0 ? 0xc8a2ff : 0xffffff, 0.25 + (i % 3) * 0.15);
      this.tweens.add({
        targets: star,
        alpha: { from: star.alpha, to: 0.08 },
        duration: 1400 + (i % 7) * 350,
        yoyo: true,
        repeat: -1,
        delay: (i % 9) * 200,
      });
    }

    // Same drifting embers as the title and story screens.
    this.add.particles(0, H + 10, 'spark', {
      x: { min: 0, max: W },
      speedY: { min: -16, max: -42 },
      speedX: { min: -10, max: 10 },
      lifespan: 7500,
      scale: { start: 0.5, end: 0 },
      alpha: { start: 0.35, end: 0 },
      tint: [0xff6b4a, 0xffc93c, 0x9b5de5],
      frequency: 260,
      blendMode: Phaser.BlendModes.ADD,
    });

    this.roll = this.add.container(0, H + 44);
    this.buildRoll(W, H);

    // Top and bottom soft masks so rolling lines glide cleanly behind the hint strip.
    this.add.rectangle(W / 2, 10, W, 20, 0x07060d, 0.85).setDepth(20);
    this.add.rectangle(W / 2, 26, W, 14, 0x07060d, 0.4).setDepth(20);
    this.add.rectangle(W / 2, H - 48, W, 18, 0x07060d, 0.45).setDepth(20);
    this.add.rectangle(W / 2, H - 19, W, 40, 0x07060d, 0.96).setDepth(20);

    this.hintText = this.add
      .text(14, H - 16, 'HOLD SPACE / ↓ — fast forward · ESC — skip', {
        fontFamily: FONT,
        fontSize: '11px',
        color: '#7d7a8c',
      })
      .setOrigin(0, 0.5)
      .setDepth(25);

    this.add
      .text(W - 14, H - 16, 'M — music on/off', {
        fontFamily: FONT,
        fontSize: '11px',
        color: '#5c5868',
      })
      .setOrigin(1, 0.5)
      .setDepth(25);

    const kb = this.input.keyboard!;
    this.keySpace = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyDown = kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
    this.keyS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);

    kb.on('keydown-ESC', this.leave, this);
    kb.on('keydown-ENTER', this.onConfirm, this);
    kb.on('keydown-SPACE', this.onSpaceDown, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stingerTimer?.remove(false);
      this.stingerTimer = undefined;
      this.input.keyboard?.removeAllListeners();
    });

    this.time.delayedCall(300, () => {
      this.ready = true;
    });
  }

  private buildRoll(W: number, H: number): void {
    const cx = W / 2;
    let y = 16;

    const addText = (
      x: number,
      atY: number,
      text: string,
      style: Phaser.Types.GameObjects.Text.TextStyle
    ): Phaser.GameObjects.Text => {
      const t = this.add.text(x, atY, text, { fontFamily: FONT, ...style }).setOrigin(0.5);
      this.roll.add(t);
      return t;
    };

    const addBobSprite = (x: number, atY: number, spec: CreditSprite, phaseIndex: number): Phaser.GameObjects.Image => {
      const img = this.add.image(x, atY, spec.texture).setScale(spec.scale ?? 2);
      if (spec.tint !== undefined) img.setTint(spec.tint);
      this.roll.add(img);
      this.tweens.add({
        targets: img,
        y: atY - 5,
        duration: 820,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        delay: (phaseIndex % 6) * 140,
      });
      return img;
    };

    // --- Opening banner ---
    addText(cx, y, CREDITS_BANNER.tagline, { fontSize: '15px', fontStyle: 'bold', color: '#c8a2ff' });
    y += 46;
    addText(cx, y, CREDITS_BANNER.title, { fontSize: '52px', fontStyle: 'bold', color: '#ffffff' });
    y += 44;
    addText(cx, y, CREDITS_BANNER.subtitle, { fontSize: '30px', fontStyle: 'bold', color: '#ff6b4a' });
    y += 72;

    // --- Sections ---
    let spriteIndex = 0;
    for (const section of CREDITS_SECTIONS) {
      const rule = this.add.rectangle(cx, y, 220, 2, 0xffd15c, 0.3);
      this.roll.add(rule);
      y += 28;

      addText(cx, y, section.heading, { fontSize: '20px', fontStyle: 'bold', color: '#ffd15c' });
      y += 44;

      for (const entry of section.entries) {
        if (entry.role) {
          addText(cx, y, entry.role, { fontSize: '12px', fontStyle: 'bold', color: '#c8a2ff' });
          y += 24;
        }

        entry.names.forEach((line, idx) => {
          addText(cx, y, line, {
            fontSize: idx === 0 ? '18px' : '15px',
            fontStyle: idx === 0 ? 'bold' : 'normal',
            color: idx === 0 ? '#f6f3ff' : '#d2cce6',
          });
          y += idx === 0 ? 25 : 22;
        });

        if (entry.sprites && entry.sprites.length > 0) {
          if (entry.parade) {
            const perRow = 5;
            const colStep = 140;
            for (let rowStart = 0; rowStart < entry.sprites.length; rowStart += perRow) {
              const row = entry.sprites.slice(rowStart, rowStart + perRow);
              y += 32;
              const startX = cx - ((row.length - 1) * colStep) / 2;
              row.forEach((spec, col) => {
                const sx = startX + col * colStep;
                addBobSprite(sx, y, spec, spriteIndex++);
                if (spec.caption) {
                  addText(sx, y + 40, spec.caption, { fontSize: '12px', color: '#c8c2d8' });
                }
              });
              y += 66;
            }
          } else {
            const maxHalfH = Math.max(
              ...entry.sprites.map((spec) => {
                const frame = this.textures.get(spec.texture).get();
                return Math.ceil((frame.height * (spec.scale ?? 2)) / 2);
              })
            );
            y += maxHalfH + 14;
            const gap = 96;
            const startX = cx - ((entry.sprites.length - 1) * gap) / 2;
            entry.sprites.forEach((spec, idx) => {
              addBobSprite(startX + idx * gap, y, spec, spriteIndex++);
            });
            y += maxHalfH + 22;
          }
        }

        y += 24;
      }

      y += 40;
    }

    // --- Finale card: scrolls to the centre of the screen and stops there ---
    // Leave enough space so the previous section glides fully off the top first.
    y += 190;
    const finaleTop = y;

    // Show whoever is playing, wearing their own avatar (and earmuffs if owned!).
    const heroGap = 88;
    const heroStartX = cx - ((gameState.players.length - 1) * heroGap) / 2;
    gameState.players.forEach((p, idx) => {
      const hx = heroStartX + idx * heroGap;
      if (gameState.isCoop) {
        const ring = this.add
          .image(hx, y + 26, 'footring')
          .setScale(2.2)
          .setTint(p.index === 0 ? COOP.playerOneTint : COOP.playerTwoTint);
        this.roll.add(ring);
      }
      const heroScale = 2.8;
      const hero = this.add.image(hx, y, avatarTexture(p.avatar)).setScale(heroScale);
      this.roll.add(hero);
      const bob = {
        duration: 780,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        delay: idx * 200,
      };
      this.tweens.add({ targets: hero, y: y - 6, ...bob });
      if (p.blocksScreech) {
        const muffsY = y - Math.round(9 * heroScale);
        const muffs = this.add.image(hx, muffsY, 'earmuffs').setScale(0.85 * heroScale);
        this.roll.add(muffs);
        this.tweens.add({ targets: muffs, y: muffsY - 6, ...bob });
      }
    });

    // Flank the hero(es) with the Star Sword and a ????? Shard.
    const flankOffset = gameState.isCoop ? 156 : 116;
    addBobSprite(cx - flankOffset, y + 2, { texture: 'starsword', scale: 2.3 }, 0);
    addBobSprite(cx + flankOffset, y + 2, { texture: 'shard', scale: 2.3 }, 3);

    y += 66;
    addText(cx, y, CREDITS_FINALE.heading, { fontSize: '34px', fontStyle: 'bold', color: '#ffd15c' });
    y += 40;
    addText(cx, y, CREDITS_FINALE.line, { fontSize: '16px', color: '#ded9ec' });
    y += 46;

    this.finalePrompt = addText(
      cx,
      y,
      gameState.isWW3
        ? this.returnTo === 'Title'
          ? 'ENTER — back to title'
          : `ENTER — onward to sector ${gameState.floor}`
        : 'ENTER — stay after the credits...',
      {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#8affc9',
      }
    ).setAlpha(0);

    // Centre the finale block vertically on screen when scrolling finishes.
    const finaleMid = finaleTop + 68;
    this.stopY = Math.round(H / 2 - finaleMid);
  }

  override update(_time: number, delta: number): void {
    if (this.finished || this.leaving) return;
    const dt = Math.min(delta / 1000, 0.1);
    const fast = this.keySpace.isDown || this.keyDown.isDown || this.keyS.isDown;
    const speed = CREDITS.scrollSpeed * (fast ? CREDITS.fastMultiplier : 1);

    this.roll.y -= speed * dt;
    if (this.roll.y <= this.stopY) {
      this.roll.y = this.stopY;
      this.onReachedEnd();
    }
  }

  private onReachedEnd(): void {
    this.finished = true;
    const hasStinger = !gameState.isWW3;
    this.hintText.setText(hasStinger ? 'ENTER — post-credits scene · ESC — skip' : 'ENTER / ESC — continue');
    this.tweens.add({
      targets: this.finalePrompt,
      alpha: { from: 0, to: 1 },
      duration: 500,
      onComplete: () => {
        this.tweens.add({
          targets: this.finalePrompt,
          alpha: { from: 1, to: 0.35 },
          duration: 850,
          yoyo: true,
          repeat: -1,
        });
      },
    });
    if (hasStinger) {
      // Just like a movie: wait a moment on THANKS FOR PLAYING!, then roll the stinger.
      this.stingerTimer = this.time.delayedCall(STINGER.creditsHold * 1000, () => {
        this.startStinger();
      });
    }
  }

  private onConfirm(): void {
    if (!this.ready || !this.finished) return;
    if (gameState.isWW3) this.leave();
    else this.startStinger();
  }

  private onSpaceDown(): void {
    // Only advance on a fresh SPACE press once the finale is already parked on screen,
    // so holding SPACE to fast-forward never skips past THANKS FOR PLAYING!.
    if (!this.ready || !this.finished) return;
    if (gameState.isWW3) this.leave();
    else this.startStinger();
  }

  private startStinger(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.stingerTimer?.remove(false);
    this.stingerTimer = undefined;
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('Stinger', { returnTo: this.returnTo });
    });
  }

  private leave(): void {
    if (!this.ready || this.leaving) return;
    this.leaving = true;
    this.stingerTimer?.remove(false);
    this.stingerTimer = undefined;
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(this.returnTo);
    });
  }
}
