// ── Kirby player controller: movement / float / inhale / copy abilities ──

import { Vec2, clamp, approach } from '@core/math';
import { DebugPanel } from '@core/debug';
import { Input } from '@core/input';
import { ABILITIES, type AbilityType } from './ability';

// ── Mutable feel params ──
export const KIRBY_FEEL = {
  // Movement
  speed: 2.8,
  accel: 0.6,
  friction: 0.35,
  turnSlide: 1.2,   // extra boost when turning

  // Jump
  jumpVel: 6.5,
  maxJumps: 5,
  jumpGravityMult: 0.5,
  jumpCut: 3.0,

  // Float
  floatGravity: 0.08,
  floatSpeed: 1.2,
  floatDelay: 0.03,   // time after jump peak before float activates

  // Inhale
  inhaleRange: 120,
  inhaleStrength: 6,
  inhaleDuration: 0.5, // max hold time
  inhaleCooldown: 0.15,

  // Slide
  slideSpeed: 5,
  slideDuration: 0.3,

  // Star
  starSpeed: 10,
  starRate: 0.3,

  // Gravity
  gravity: 0.5,
  maxFall: 7,
  size: 24,
} as const;

export type PlayerState = 'idle' | 'run' | 'jump' | 'float' | 'inhale' | 'swallow' |
                          'slide' | 'hurt' | 'ability';

export interface StarBullet {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
}

export class KirbyPlayer {
  pos = new Vec2(300, 300);
  vel = new Vec2(0, 0);
  size = KIRBY_FEEL.size;
  facing = 1;

  state: PlayerState = 'idle';
  jumpsLeft = KIRBY_FEEL.maxJumps;
  floatActive = false;
  jumpHold = false;

  // Inhale
  inhaleTimer = 0;
  inhaleCooldownTimer = 0;
  swallowTarget: { x: number; y: number; ability: AbilityType } | null = null;
  swallowAnimTimer = 0;

  // Slide
  slideTimer = 0;
  slideDir = 0;

  // Ability
  ability: AbilityType = 'none';
  abilityAnimTimer = 0;
  attackCooldown = 0;

  // Stars (spit / projectile)
  stars: StarBullet[] = [];

  // Visual pulse
  pulse = 0;

  reset(x: number, y: number): void {
    this.pos.set(x, y);
    this.vel.set(0, 0);
    this.state = 'idle';
    this.jumpsLeft = KIRBY_FEEL.maxJumps;
    this.floatActive = false;
    this.ability = 'none';
    this.stars = [];
    this.inhaleTimer = 0;
    this.inhaleCooldownTimer = 0;
    this.swallowTarget = null;
    this.slideTimer = 0;
    this.attackCooldown = 0;
  }

  update(dt: number, input: Input, enemies: Array<{ x: number; y: number; w: number; h: number; alive: boolean; ability: AbilityType; vx: number; vy: number }>, debug: DebugPanel): void {
    // ── Timers ──
    this.inhaleCooldownTimer = Math.max(0, this.inhaleCooldownTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.swallowAnimTimer = Math.max(0, this.swallowAnimTimer - dt);

    // ── Input ──
    const moveX = input.down('KeyA') || input.down('ArrowLeft') ? -1
                : input.down('KeyD') || input.down('ArrowRight') ? 1 : 0;
    const jumpPressed = input.pressed('KeyW') || input.pressed('ArrowUp') || input.pressed('Space');
    const jumpHeld = input.down('KeyW') || input.down('ArrowUp') || input.down('Space');
    const jumpReleased = input.released('KeyW') || input.released('ArrowUp') || input.released('Space');
    const inhalePressed = input.down('KeyJ'); // Hold J to inhale
    const inhaleJustPressed = input.pressed('KeyJ');
    const attackPressed = input.pressed('KeyK');
    const downHeld = input.down('KeyS') || input.down('ArrowDown');

    if (moveX !== 0) this.facing = moveX;

    // ── State machine ──
    switch (this.state) {
      case 'idle':
      case 'run':
        this._updateGrounded(dt, input, moveX, jumpPressed, inhalePressed, inhaleJustPressed, attackPressed, downHeld, jumpHeld);
        break;
      case 'jump':
      case 'float':
        this._updateAir(dt, input, moveX, jumpPressed, jumpReleased, jumpHeld, inhalePressed, inhaleJustPressed, attackPressed);
        break;
      case 'inhale':
        this._updateInhale(dt, input, moveX, inhalePressed, enemies, jumpPressed);
        break;
      case 'slide':
        this._updateSlide(dt, input, jumpPressed);
        break;
      case 'ability':
        this._updateAbility(dt, input, moveX, jumpPressed);
        break;
    }

    // ── Gravity (apply unless in specific states) ──
    if (this.state !== 'float' && this.state !== 'slide' && this.state !== 'inhale') {
      this.vel.y += KIRBY_FEEL.gravity;
      if (this.vel.y > KIRBY_FEEL.maxFall) this.vel.y = KIRBY_FEEL.maxFall;
    }

    // ── Apply velocity ──
    this.pos.x += this.vel.x;
    this.pos.y += this.vel.y;

    // ── Ground collision ──
    const floorY = 500;
    if (this.pos.y >= floorY) {
      this.pos.y = floorY;
      if (this.vel.y > 0) {
        this.vel.y = 0;
        if (this.state === 'jump' || this.state === 'float') {
          this.state = moveX !== 0 ? 'run' : 'idle';
          this.jumpsLeft = KIRBY_FEEL.maxJumps;
          this.floatActive = false;
        }
      }
    }

    // ── Wall wrap ──
    if (this.pos.x < -20) this.pos.x = 820;
    if (this.pos.x > 820) this.pos.x = -20;

    // ── Stars update ──
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.x += s.vx;
      s.y += s.vy;
      s.life -= dt;
      if (s.life <= 0 || s.x < -20 || s.x > 840 || s.y < -20 || s.y > 540) {
        this.stars.splice(i, 1);
      }
    }

    // ── Visual ──
    this.pulse += dt * 3;

    // ── Debug ──
    debug.watch('State', '%s', this.state);
    debug.watch('Jumps', '%s', this.jumpsLeft);
    debug.watch('Ability', '%s', this.ability);
    debug.watch('Vel', '%s, %s', this.vel.x.toFixed(1), this.vel.y.toFixed(1));
    debug.watch('Float', '%s', this.floatActive);
    debug.watch('Stars', '%s', this.stars.length);
  }

  // ── Grounded state ──
  private _updateGrounded(dt: number, input: Input, moveX: number,
    jumpPressed: boolean, inhaleHeld: boolean, inhalePressed: boolean,
    attackPressed: boolean, downHeld: boolean, jumpHeld: boolean): void {

    // Horizontal
    if (moveX !== 0) {
      const wasFacing = this.facing;
      this.facing = moveX;
      // Turn slide: if reversing direction, slide
      if (moveX !== wasFacing && this.vel.x !== 0 && Math.abs(this.vel.x) > 1) {
        // Natural momentum turn - no extra mechanic needed
      }
      this.vel.x = approach(this.vel.x, moveX * KIRBY_FEEL.speed, KIRBY_FEEL.accel);
      this.state = 'run';
    } else {
      this.vel.x = approach(this.vel.x, 0, KIRBY_FEEL.friction);
      if (Math.abs(this.vel.x) < 0.1) {
        this.vel.x = 0;
        this.state = 'idle';
      }
    }

    // Slide
    if (downHeld && moveX !== 0 && this.state === 'run') {
      this.state = 'slide';
      this.slideTimer = KIRBY_FEEL.slideDuration;
      this.slideDir = moveX;
      this.vel.x = moveX * KIRBY_FEEL.slideSpeed;
      this.vel.y = 0;
    }

    // Jump
    if (jumpPressed) {
      this.vel.y = -KIRBY_FEEL.jumpVel;
      this.jumpsLeft--;
      this.state = 'jump';
      this.floatActive = false;
    }

    // Inhale
    if (inhaleHeld && this.inhaleCooldownTimer <= 0) {
      this.state = 'inhale';
      this.inhaleTimer = KIRBY_FEEL.inhaleDuration;
      this.vel.x *= 0.8;
    }

    // Ability attack on ground
    if (attackPressed && this.ability !== 'none') {
      this._useAbilityAttack();
    }
  }

  // ── Air state ──
  private _updateAir(dt: number, input: Input, moveX: number,
    jumpPressed: boolean, jumpReleased: boolean, jumpHeld: boolean,
    inhaleHeld: boolean, inhalePressed: boolean, attackPressed: boolean): void {

    // Horizontal air control
    if (this.floatActive) {
      this.vel.x = approach(this.vel.x, moveX * KIRBY_FEEL.floatSpeed, 0.15);
    } else {
      this.vel.x = approach(this.vel.x, moveX * KIRBY_FEEL.speed * 0.7, KIRBY_FEEL.accel * 0.5);
    }

    // Jump cut (variable height)
    if (jumpReleased && !this.floatActive && this.vel.y < -KIRBY_FEEL.jumpCut) {
      this.vel.y = -KIRBY_FEEL.jumpCut;
    }

    // Float activation: when holding jump after vel.y crosses near peak
    if (jumpHeld && this.vel.y > -1 && this.vel.y < 1.5 && this.jumpsLeft < KIRBY_FEEL.maxJumps) {
      if (input.down('KeyW') || input.down('ArrowUp') || input.down('Space')) {
        this.floatActive = true;
      }
    }

    if (this.floatActive) {
      // Float physics: very slow descent
      this.state = 'float';
      this.vel.y += KIRBY_FEEL.floatGravity;
      if (this.vel.y > 1.5) this.vel.y = 1.5;
      // Can't hold jump forever; release to exit float
      if (!jumpHeld) {
        this.floatActive = false;
        this.state = 'jump';
      }
    } else {
      // Normal gravity in jump state
      this.state = 'jump';
      if (jumpHeld && this.vel.y < 0) {
        this.vel.y += KIRBY_FEEL.gravity * KIRBY_FEEL.jumpGravityMult;
      }
    }

    // Multi-jump
    if (jumpPressed && this.jumpsLeft > 0 && !this.floatActive) {
      // Inhale puff: small downward puff when starting float
      this.vel.y = -KIRBY_FEEL.jumpVel * 0.75;
      this.jumpsLeft--;
      this.floatActive = false;
      this.state = 'jump';
    }

    // Inhale in air
    if (inhaleHeld && this.inhaleCooldownTimer <= 0) {
      this.state = 'inhale';
      this.inhaleTimer = KIRBY_FEEL.inhaleDuration * 0.7;
      this.vel.x *= 0.9;
      this.vel.y = Math.min(this.vel.y, 2);
    }

    // Ability attack in air
    if (attackPressed && this.ability !== 'none') {
      this._useAbilityAttack();
    }
  }

  // ── Inhale state ──
  private _updateInhale(dt: number, input: Input, moveX: number,
    inhaleHeld: boolean, enemies: Array<{ x: number; y: number; w: number; h: number; alive: boolean; ability: AbilityType; vx: number; vy: number }>,
    jumpPressed: boolean): void {

    this.inhaleTimer -= dt;
    this.vel.x *= 0.85;
    this.vel.y = Math.max(this.vel.y - 0.3, -1); // gentle hover

    // Check for swallowed enemy
    if (this.swallowTarget && this.swallowAnimTimer <= 0) {
      this._gainAbility(this.swallowTarget.ability);
      this.swallowTarget = null;
    }

    // Inhale suction on enemies
    if (this.inhaleTimer > 0 && inhaleHeld) {
      for (const e of enemies) {
        if (!e.alive) continue;
        const dx = (e.x + e.w / 2) - this.pos.x;
        const dy = (e.y + e.h / 2) - (this.pos.y - 4);
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < KIRBY_FEEL.inhaleRange && dist > 5) {
          // Check if enemy is in front of Kirby (toward facing)
          const angle = Math.atan2(dy, dx);
          const facingAngle = this.facing > 0 ? 0 : Math.PI;
          const diff = Math.abs(angle - facingAngle);
          if (diff < Math.PI * 0.6 || diff > Math.PI * 1.4) {
            // Pull enemy toward mouth
            const pull = KIRBY_FEEL.inhaleStrength * (1 - dist / KIRBY_FEEL.inhaleRange);
            e.vx += (this.pos.x - e.x) / dist * pull * 0.3;
            e.vy += (this.pos.y - 4 - e.y) / dist * pull * 0.3;

            // Swallow if very close to mouth
            if (dist < 20) {
              this.swallowTarget = { x: e.x, y: e.y, ability: e.ability };
              this.swallowAnimTimer = 0.25;
              e.alive = false;
            }
          }
        }
      }
    }

    // End inhale
    if (!inhaleHeld || this.inhaleTimer <= 0) {
      this.inhaleCooldownTimer = KIRBY_FEEL.inhaleCooldown;
      // Spit star if had a target but didn't swallow
      if (this.swallowTarget && this.swallowAnimTimer > 0) {
        // Spit out as a star
        this._spitStar();
        this.swallowTarget = null;
        this.swallowAnimTimer = 0;
      }
      this.state = 'jump';
    }

    // Can jump out of inhale
    if (jumpPressed) {
      this.inhaleTimer = 0;
      this.inhaleCooldownTimer = KIRBY_FEEL.inhaleCooldown;
      this.state = 'jump';
      this.vel.y = -KIRBY_FEEL.jumpVel * 0.6;
    }
  }

  // ── Slide state ──
  private _updateSlide(dt: number, input: Input, jumpPressed: number | boolean): void {
    this.slideTimer -= dt;
    this.vel.x *= 0.92;

    if (this.slideTimer <= 0 || Math.abs(this.vel.x) < 0.5) {
      this.state = 'idle';
      this.vel.x = 0;
    }

    if (jumpPressed) {
      this.state = 'jump';
      this.vel.y = -KIRBY_FEEL.jumpVel * 0.7;
    }
  }

  // ── Ability state ──
  private _updateAbility(dt: number, input: Input, moveX: number, jumpPressed: boolean): void {
    this.abilityAnimTimer -= dt;

    // Can move while using ability
    if (moveX !== 0) {
      this.vel.x = approach(this.vel.x, moveX * KIRBY_FEEL.speed * 0.6, KIRBY_FEEL.accel * 0.5);
    } else {
      this.vel.x = approach(this.vel.x, 0, KIRBY_FEEL.friction * 0.5);
    }

    if (this.abilityAnimTimer <= 0) {
      this.state = 'idle';
    }
  }

  // ── Ability attacks ──
  private _useAbilityAttack(): void {
    if (this.attackCooldown > 0) return;
    if (this.ability === 'none') return;
    this.attackCooldown = 0.2;

    const atkAbility = this.ability;
    switch (atkAbility) {
      case 'sword':
        this.state = 'ability';
        this.abilityAnimTimer = 0.25;
        this.vel.x = this.facing * 3;
        // Sword slash hitbox handled in render/hit check
        break;
      case 'fire':
        // Shoot fireball
        this.stars.push({
          x: this.pos.x + this.facing * 16,
          y: this.pos.y - 8,
          vx: this.facing * 8,
          vy: 0,
          life: 0.8,
        });
        this.state = 'ability';
        this.abilityAnimTimer = 0.15;
        break;
    }
  }

  private _spitStar(): void {
    this.stars.push({
      x: this.pos.x + this.facing * 16,
      y: this.pos.y - 6,
      vx: this.facing * KIRBY_FEEL.starSpeed,
      vy: -1,
      life: 1.5,
    });
  }

  private _gainAbility(type: AbilityType): void {
    if (type === 'none') return;
    this.ability = type;
    this.abilityAnimTimer = 0.5;
    // Visual pop
  }

  // ── Render ──
  render(ctx: CanvasRenderingContext2D): void {
    const cx = this.pos.x;
    const cy = this.pos.y;
    const s = this.size;

    ctx.save();
    ctx.translate(cx, cy);

    // ── Kirby body (circle) ──
    const bodyR = s / 2;
    const bodyColor = '#f5a0b8'; // Kirby pink

    // Body shadow
    ctx.fillStyle = '#d08098';
    ctx.beginPath();
    ctx.ellipse(2, 4, bodyR, bodyR * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyR, bodyR * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    // ── Cheeks ──
    ctx.fillStyle = '#e88098';
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.ellipse(-bodyR * 0.55, bodyR * 0.15, bodyR * 0.2, bodyR * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bodyR * 0.55, bodyR * 0.15, bodyR * 0.2, bodyR * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // ── Eyes ──
    const eyeY = -bodyR * 0.1;
    const eyeSpacing = bodyR * 0.35;
    ctx.fillStyle = '#223';
    // Left eye
    ctx.beginPath();
    ctx.ellipse(-eyeSpacing, eyeY, bodyR * 0.16, bodyR * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Right eye
    ctx.beginPath();
    ctx.ellipse(eyeSpacing, eyeY, bodyR * 0.16, bodyR * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye shine
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-eyeSpacing - bodyR * 0.05, eyeY - bodyR * 0.08, bodyR * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeSpacing - bodyR * 0.05, eyeY - bodyR * 0.08, bodyR * 0.06, 0, Math.PI * 2);
    ctx.fill();

    // ── Mouth ──
    ctx.strokeStyle = '#603040';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(bodyR * 0.3, bodyR * 0.15, bodyR * 0.12, 0.1, Math.PI - 0.1);
    ctx.stroke();

    // ── Feet ──
    const footBob = this.state === 'run' || this.state === 'slide' ? Math.sin(this.pulse * 3) * 2 : 0;
    ctx.fillStyle = '#d04060';
    // Left foot
    ctx.beginPath();
    ctx.ellipse(-bodyR * 0.4, bodyR * 0.75 + footBob, bodyR * 0.3, bodyR * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Right foot
    ctx.beginPath();
    ctx.ellipse(bodyR * 0.4, bodyR * 0.75 - footBob, bodyR * 0.3, bodyR * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // ── Blush (inflate effect) ──
    if (this.state === 'float') {
      // Puffed cheeks
      ctx.fillStyle = '#e88098';
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(-bodyR * 0.6, bodyR * 0.2, bodyR * 0.15, bodyR * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(bodyR * 0.6, bodyR * 0.2, bodyR * 0.15, bodyR * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // ── Inhale effect ──
    if (this.state === 'inhale') {
      const inhaleProgress = 1 - this.inhaleTimer / KIRBY_FEEL.inhaleDuration;
      ctx.save();
      ctx.translate(this.facing * bodyR * 0.8, -bodyR * 0.1);

      // Suction cone
      ctx.fillStyle = 'rgba(200,220,255,0.15)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(this.facing * (40 + inhaleProgress * 40), -20 - inhaleProgress * 15);
      ctx.lineTo(this.facing * (40 + inhaleProgress * 40), 20 + inhaleProgress * 15);
      ctx.closePath();
      ctx.fill();

      // Sparkles in suction
      for (let i = 0; i < 4; i++) {
        const t = (this.pulse * 2 + i * 0.7) % 1;
        const sx = this.facing * (10 + t * 50);
        const sy = Math.sin(t * 6 + i) * 12;
        ctx.fillStyle = `rgba(255,255,255,${0.3 + (1 - t) * 0.4})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 2 * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // ── Slide visual ──
    if (this.state === 'slide') {
      // Squashed body
      ctx.save();
      ctx.translate(0, bodyR * 0.3);
      ctx.fillStyle = 'rgba(245,160,184,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyR * 0.9, bodyR * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ── Copy ability hat ──
    const abType = this.ability;
    if (abType !== 'none') {
      const ab = ABILITIES[abType];
      const hatY = -bodyR * 1.1;

      // Hat base
      ctx.fillStyle = ab.color;
      ctx.beginPath();
      ctx.ellipse(0, hatY, bodyR * 0.55, bodyR * 0.15, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Hat top
      ctx.fillStyle = ab.color;
      ctx.beginPath();
      switch (abType) {
        case 'sword':
          // Pointy hat
          ctx.fillRect(-bodyR * 0.2, hatY - bodyR * 0.35, bodyR * 0.4, bodyR * 0.35);
          // Brim
          ctx.fillRect(-bodyR * 0.5, hatY, bodyR * 1.0, bodyR * 0.08);
          // Star on hat
          ctx.fillStyle = '#ffd700';
          ctx.beginPath();
          ctx.arc(0, hatY - bodyR * 0.4, bodyR * 0.08, 0, Math.PI * 2);
          ctx.fill();
          // Sword detail
          ctx.strokeStyle = '#ccc';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, hatY - bodyR * 0.35);
          ctx.lineTo(0, hatY - bodyR * 0.55);
          ctx.stroke();
          break;
        case 'fire':
          // Flame crown
          ctx.fillStyle = '#ff4400';
          for (let i = 0; i < 3; i++) {
            const fx = (i - 1) * bodyR * 0.3;
            const fy = hatY - bodyR * 0.2 + Math.sin(this.pulse * 4 + i * 1.5) * bodyR * 0.1;
            ctx.beginPath();
            ctx.ellipse(fx, fy, bodyR * 0.12, bodyR * 0.2, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffaa00';
          for (let i = 0; i < 2; i++) {
            const fx = (i === 0 ? -0.25 : 0.25) * bodyR * 0.3;
            const fy = hatY - bodyR * 0.3 + Math.sin(this.pulse * 5 + i * 2) * bodyR * 0.08;
            ctx.beginPath();
            ctx.ellipse(fx, fy, bodyR * 0.07, bodyR * 0.13, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
      }
    }

    // ── Ability weapon swing ──
    if (this.state === 'ability' && this.ability === 'sword') {
      const swingProgress = 1 - this.abilityAnimTimer / 0.25;
      const angle = Math.sin(swingProgress * Math.PI) * Math.PI * 0.6;
      const swx = this.facing * Math.cos(angle) * bodyR;
      const swy = Math.sin(angle) * bodyR * 0.5;

      ctx.strokeStyle = '#aaa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bodyR * 0.3 * this.facing, -bodyR * 0.3);
      ctx.lineTo(swx + this.facing * bodyR * 0.5, swy - bodyR * 0.3);
      ctx.stroke();

      // Sword glow
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bodyR * 0.3 * this.facing, -bodyR * 0.3);
      ctx.lineTo(swx + this.facing * bodyR * 0.5, swy - bodyR * 0.3);
      ctx.stroke();
    }

    ctx.restore();
  }
}
