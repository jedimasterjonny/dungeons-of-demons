import Phaser from 'phaser';
import { damageFor, maxHpFor } from '../systems/combat';
import { FLOOR, MONSTERS, SCREECH, WW3, type EnemyRanged, type MonsterKind, type MonsterStats } from '../systems/config';

export class Monster extends Phaser.Physics.Arcade.Sprite {
  readonly stats: MonsterStats;
  readonly kind: MonsterKind;
  hp: number;
  maxHp: number;
  damage: number;
  coinValue: number;

  /** Current visual & combat form. Only changes on morphing bosses (The Glitch). */
  activeForm: MonsterKind;
  /** Set while knocked back, so AI steering doesn't fight the impulse. */
  private stunTimer = 0;
  private hitFlash = 0;
  private aggro = false;
  private bobSeed: number;
  /** Counts down to the next scream. Staggered at spawn so a room never screams in unison. */
  private screechCooldown: number;
  /** Counts down to the next ranged shot (WW3 soldiers, tanks, glitch forms). */
  private fireCooldown: number;
  /** Counts down to the next Glitch morph. */
  private morphTimer: number;

  /** In a cage: it cannot move or hurt anybody, but it can still be hit through the bars. */
  caged = false;

  declare body: Phaser.Physics.Arcade.Body;

  constructor(scene: Phaser.Scene, x: number, y: number, kind: MonsterKind, floor: number) {
    super(scene, x, y, kind);
    this.kind = kind;
    this.activeForm = kind;
    this.stats = MONSTERS[kind];

    const coinScale = 1 + FLOOR.coinScalePerFloor * (floor - 1);

    this.maxHp = maxHpFor(this.stats, floor);
    this.hp = this.maxHp;
    this.damage = damageFor(this.stats, floor);
    this.coinValue = Math.round(
      Phaser.Math.Between(this.stats.coinDrop[0], this.stats.coinDrop[1]) * coinScale
    );
    this.bobSeed = Math.random() * Math.PI * 2;
    this.screechCooldown = 1.5 + Math.random() * SCREECH.cooldown;
    this.fireCooldown = 1.0 + Math.random() * 1.5;
    this.morphTimer = WW3.morphEvery;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setTint(this.stats.tint);
    this.body.setCircle(
      this.stats.radius,
      this.width / 2 - this.stats.radius,
      this.height / 2 - this.stats.radius + 2
    );
    this.body.setCollideWorldBounds(true);
    this.body.setBounce(0.2);
  }

  get isAggro(): boolean {
    return this.aggro;
  }

  get canScreech(): boolean {
    return this.stats.screecher;
  }

  /** Shown on the boss health bar — includes The Glitch's current morphed form! */
  get displayLabel(): string {
    if (!this.stats.morphs || this.activeForm === this.kind) return this.stats.label;
    return `${this.stats.label} [${MONSTERS[this.activeForm].label}]`;
  }

  private get activeStats(): MonsterStats {
    return MONSTERS[this.activeForm];
  }

  private get activeRanged(): EnemyRanged | undefined {
    return this.activeStats.ranged;
  }

  /** Morphs The Glitch into a new form from its pool, changing sprite and tactics. */
  morph(): MonsterKind {
    const pool = this.kind === 'omegaglitch' ? WW3.omegaForms : WW3.glitchForms;
    const choices = pool.filter((f) => f !== this.activeForm);
    const next = choices[Math.floor(Math.random() * choices.length)] ?? this.kind;
    this.activeForm = next;
    this.setTexture(next);
    // Keep boss-sized presence even when morphed into a smaller soldier/tank/titan.
    this.setScale(next === this.kind || next === 'thanos' ? 1 : 1.35);
    this.morphTimer = WW3.morphEvery;
    this.fireCooldown = 0.8;
    this.scene.events.emit('morph', this, next);
    return next;
  }

  /**
   * Plants its feet and screams. The scene listens for this and decides what the
   * noise does to the player — that way earmuffs are checked in exactly one place.
   */
  private screech(): void {
    this.screechCooldown = SCREECH.cooldown;
    // Reuse the stun timer: it stops steering, so the scream is also your opening.
    this.stunTimer = SCREECH.windUp;
    this.body.setVelocity(0, 0);
    this.scene.events.emit('screech', this);
  }

  /** Returns true if this hit killed it. */
  takeDamage(amount: number, fromAngle: number): boolean {
    this.hp -= amount;
    this.hitFlash = 0.12;
    this.stunTimer = 0.18;
    this.aggro = true;

    // A boss barely rocks; a brute/tank rocks a little; everything else flies. Unless it is
    // in a cage, where the bars stop it going anywhere.
    const heavy = this.kind === 'brute' || this.kind === 'tank' || this.activeForm === 'tank';
    const knock = this.caged ? 0 : this.stats.boss ? 55 : heavy ? 150 : 280;
    this.body.setVelocity(Math.cos(fromAngle) * knock, Math.sin(fromAngle) * knock);
    return this.hp <= 0;
  }

  tick(dt: number, target: Phaser.Math.Vector2): void {
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.screechCooldown = Math.max(0, this.screechCooldown - dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.stats.morphs && this.aggro && !this.caged) {
      this.morphTimer -= dt;
      if (this.morphTimer <= 0) this.morph();
    }

    // FILL flashes a solid silhouette, which reads on full-colour sprites too. Since
    // Phaser 4, setTint() no longer drops you out of FILL, so the mode is put back
    // to MULTIPLY explicitly — otherwise every demon stays a white blob after a hit.
    if (this.hitFlash > 0) this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else {
      this.setTintMode(Phaser.TintModes.MULTIPLY);
      if (this.stats.morphs && this.activeForm !== this.kind) {
        // Neon glitch shimmer while morphed so you can tell it is The Glitch in disguise!
        const pulse = Math.floor(this.scene.time.now / 180) % 2 === 0 ? 0x9ef8ff : 0xffb3ff;
        this.setTint(pulse);
      } else if (this.stats.tint === 0xffffff) this.clearTint();
      else this.setTint(this.stats.tint);
    }

    if (this.caged) {
      this.body.setVelocity(0, 0);
      return;
    }

    const dist = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);
    // Aggro is sticky: once it has seen you, it keeps coming.
    if (dist < this.stats.aggroRange) this.aggro = true;

    if (this.stunTimer > 0) return;

    if (this.aggro) {
      if (this.activeStats.screecher && this.screechCooldown <= 0 && dist < SCREECH.range) {
        this.screech();
        return;
      }

      const angle = Math.atan2(target.y - this.y, target.x - this.x);
      const ranged = this.activeRanged;
      if (ranged && this.fireCooldown <= 0 && dist < ranged.range && dist > 48) {
        this.fireCooldown = ranged.fireRate;
        this.scene.events.emit('enemyFire', this, angle, ranged);
      }

      // Wraiths weave rather than beeline, which makes them harder to corner.
      const weave = this.kind === 'wraith' ? Math.sin(this.scene.time.now / 260 + this.bobSeed) * 0.5 : 0;
      const heading = angle + weave;
      const moveSpeed = this.stats.morphs ? this.activeStats.speed : this.stats.speed;
      this.body.setVelocity(
        Math.cos(heading) * moveSpeed,
        Math.sin(heading) * moveSpeed
      );
      this.setFlipX(target.x < this.x);
    } else {
      // Idle drift so a sleeping room still feels alive.
      const drift = Math.sin(this.scene.time.now / 900 + this.bobSeed);
      this.body.setVelocity(drift * 18, Math.cos(this.scene.time.now / 1100 + this.bobSeed) * 18);
    }

    this.setDepth(20 + this.y / 1000);
  }
}
