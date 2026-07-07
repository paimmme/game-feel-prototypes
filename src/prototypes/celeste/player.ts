// ── Celeste-style player controller ──

import { Vec2 } from '@core/math';
import { DebugPanel } from '@core/debug';
import { Input } from '@core/input';
import { Level, T } from './level';

// ── All feel parameters — mutable for live tuning ──
export const FEEL = {
  // Movement
  accel: 0.55,
  maxSpeed: 2.8,
  decel: 0.65,
  airMult: 0.65,

  // Gravity
  gravity: 0.45,
  maxFall: 6.0,
  jumpGravityMult: 0.58,
  jumpCutLimit: 3.0,

  // Jump
  jumpVel: 5.35,
  jumpBufferFrames: 6,
  coyoteFrames: 5,

  // Dash
  dashSpeed: 24,
  dashDuration: 0.12,
  dashRefractory: 0.03,

  // Wall
  wallSlideGravity: 0.2,
  wallSlideMaxFall: 1.5,
  wallJumpH: 6.5,
  wallJumpV: 5.0,

  // Player size
  playerW: 8,
  playerH: 10,
};

type PlayerState = 'normal' | 'dashing' | 'dead';

interface DashTrail {
  x: number;
  y: number;
  life: number;
}

export class Player {
  pos = new Vec2(0, 0);
  vel = new Vec2(0, 0);
  w = FEEL.playerW;
  h = FEEL.playerH;

  // Facing
  facing = 1; // 1 = right, -1 = left

  // State
  state: PlayerState = 'normal';

  // Collision flags (set by level)
  grounded = false;
  onWall = false;
  wallDir = 0;  // -1 left wall, 1 right wall

  // Jump
  jumpBufferTimer = 0;
  coyoteTimer = 0;
  jumpHold = false;
  jumpReleased = false;

  // Dash
  dashTimer = 0;
  dashRefractTimer = 0;
  dashDir = new Vec2(0, 0);
  dashesLeft = 1;
  maxDashes = 1;

  // Visual
  trails: DashTrail[] = [];
  squash = 1;
  stretch = 1;

  private _prevGrounded = false;

  reset(x: number, y: number): void {
    this.pos.set(x, y);
    this.vel.set(0, 0);
    this.state = 'normal';
    this.grounded = false;
    this.onWall = false;
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    this.dashTimer = 0;
    this.dashRefractTimer = 0;
    this.dashesLeft = this.maxDashes;
    this.trails = [];
    this.squash = 1;
    this.stretch = 1;
  }

  update(dt: number, input: Input, level: Level, debug: DebugPanel): void {
    // ── Timers ──
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - 1);
    this.coyoteTimer = Math.max(0, this.coyoteTimer - 1);
    this.dashRefractTimer = Math.max(0, this.dashRefractTimer - dt);

    // ── Input ──
    const moveX = input.down('KeyA') || input.down('ArrowLeft') ? -1
                : input.down('KeyD') || input.down('ArrowRight') ? 1 : 0;
    const jumpPressed = input.pressed('KeyW') || input.pressed('ArrowUp') || input.pressed('Space');
    const jumpHeld = input.down('KeyW') || input.down('ArrowUp') || input.down('Space');
    const jumpReleased = input.released('KeyW') || input.released('ArrowUp') || input.released('Space');
    const dashPressed = input.pressed('KeyJ') || input.pressed('KeyL'); // J = dash

    if (moveX !== 0) this.facing = moveX;

    // ── Jump buffer ──
    if (jumpPressed) this.jumpBufferTimer = FEEL.jumpBufferFrames;

    // ── Coyote ──
    if (this.grounded) this.coyoteTimer = FEEL.coyoteFrames;

    // ── Dash input ──
    if (dashPressed && this.state === 'normal' && this.dashesLeft > 0 && this.dashRefractTimer <= 0) {
      this._startDash(input);
    }

    // ── State-specific update ──
    switch (this.state) {
      case 'normal': this._updateNormal(dt, input, level, jumpHeld, jumpReleased, moveX); break;
      case 'dashing': this._updateDash(dt, level); break;
    }

    // ── Collision resolve (resolveCollision mutates vel in-place) ──
    const vel = { x: this.vel.x, y: this.vel.y };
    const result = level.resolveCollision(
      { x: this.pos.x - this.w / 2, y: this.pos.y - this.h },
      this.w, this.h,
      vel,
    );

    this.pos.x = result.x + this.w / 2;
    this.pos.y = result.y + this.h;
    this.vel.x = vel.x;
    this.vel.y = vel.y;
    this.grounded = result.hitGround;
    this.onWall = result.hitLeft || result.hitRight;
    this.wallDir = result.hitLeft ? -1 : result.hitRight ? 1 : 0;

    // ── Dash refresh on ground or wall touch ──
    if (this.grounded || this.onWall) {
      if (this.state !== 'dashing') {
        this.dashesLeft = this.maxDashes;
      }
    }

    // ── End dash on ground/wall ──
    if (this.state === 'dashing' && (this.grounded || (this.onWall && this.dashTimer > 0.02))) {
      this._endDash();
    }

    // ── Jump execution ──
    if (this.jumpBufferTimer > 0) {
      if (this.grounded) {
        this._doJump();
        this.jumpBufferTimer = 0;
      } else if (this.onWall) {
        this._doWallJump();
        this.jumpBufferTimer = 0;
      } else if (this.coyoteTimer > 0) {
        this._doJump();
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
      }
    }

    // ── Jump release (variable height) ──
    if (jumpReleased && this.vel.y < -FEEL.jumpCutLimit) {
      this.vel.y = -FEEL.jumpCutLimit;
    }

    // ── Kill floor ──
    if (this.pos.y > level.rows * T + 100) {
      this.reset(level.spawnX, level.spawnY);
    }

    // ── Visual squash/stretch ──
    const targetSquash = this.grounded ? 0.7 : 1;
    const targetStretch = this.grounded ? 1.3 : 1;
    this.squash += (targetSquash - this.squash) * 0.3;
    this.stretch += (targetStretch - this.stretch) * 0.3;

    // ── Debug ──
    debug.watch('State', '%s', this.state);
    debug.watch('Grounded', '%s', this.grounded);
    debug.watch('OnWall', '%s', this.onWall);
    debug.watch('Vel', '%s, %s', this.vel.x, this.vel.y);
    debug.watch('Dashes', '%s', this.dashesLeft);
    debug.watch('Coyote', '%s', this.coyoteTimer);
    debug.watch('JumpBuf', '%s', this.jumpBufferTimer);
    debug.watch('WallDir', '%s', this.wallDir);
  }

  private _updateNormal(dt: number, input: Input, level: Level, jumpHeld: boolean, jumpReleased: boolean, moveX: number): void {
    // ── Horizontal movement ──
    if (moveX !== 0) {
      const mult = this.grounded ? 1 : FEEL.airMult;
      this.vel.x += moveX * FEEL.accel * mult;
      if (Math.abs(this.vel.x) > FEEL.maxSpeed) {
        this.vel.x = FEEL.maxSpeed * Math.sign(this.vel.x);
      }
    } else {
      if (this.grounded) {
        this.vel.x = Math.abs(this.vel.x) > FEEL.decel
          ? this.vel.x - Math.sign(this.vel.x) * FEEL.decel
          : 0;
      } else {
        this.vel.x *= 0.94;
      }
    }

    // ── Wall slide (uses onWall from previous frame's collision) ──
    const onWallSlide = this.onWall && !this.grounded && this.vel.y >= 0;
    let grav = FEEL.gravity;
    if (onWallSlide) {
      grav = FEEL.wallSlideGravity;
      if (this.vel.y > FEEL.wallSlideMaxFall) this.vel.y = FEEL.wallSlideMaxFall;
    } else {
      if (jumpHeld && this.vel.y < 0) grav *= FEEL.jumpGravityMult;
    }
    this.vel.y += grav;
    if (this.vel.y > FEEL.maxFall) this.vel.y = FEEL.maxFall;
  }

  private _updateDash(dt: number, level: Level): void {
    this.dashTimer -= dt;
    if (this.dashTimer <= 0) {
      this._endDash();
      return;
    }

    // Maintain dash velocity
    this.vel.x = this.dashDir.x;
    this.vel.y = this.dashDir.y;

    // Trail
    this.trails.push({ x: this.pos.x, y: this.pos.y, life: 1 });
    if (this.trails.length > 20) this.trails.shift();
  }

  private _startDash(input: Input): void {
    const dir = input.dir();
    // Default to facing direction if no input
    let dx = dir.x;
    let dy = dir.y;

    // If no direction input, dash in facing direction
    if (dx === 0 && dy === 0) {
      dx = this.facing;
    }

    // Normalize to diagonal directions (no half-speed diagonals)
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    }

    this.state = 'dashing';
    this.dashesLeft--;
    this.dashDir.set(dx * FEEL.dashSpeed, dy * FEEL.dashSpeed);
    this.vel.set(this.dashDir.x, this.dashDir.y);
    this.dashTimer = FEEL.dashDuration;
    this.dashRefractTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
  }

  private _endDash(): void {
    this.state = 'normal';
    this.dashTimer = 0;
    this.dashRefractTimer = FEEL.dashRefractory;
    if (this.onWall) {
      this.vel.x = 0;
    }
  }

  private _doJump(): void {
    this.vel.y = -FEEL.jumpVel;
    this.grounded = false;
    this.coyoteTimer = 0;
  }

  private _doWallJump(): void {
    this.vel.set(
      -this.wallDir * FEEL.wallJumpH,
      -FEEL.wallJumpV,
    );
    this.facing = -this.wallDir;
    this.onWall = false;
    this.wallDir = 0;
    this.coyoteTimer = 0;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const cx = this.pos.x;
    const cy = this.pos.y;

    // ── Dash trail ──
    for (let i = 0; i < this.trails.length; i++) {
      const t = this.trails[i];
      t.life -= 0.05;
      const alpha = t.life * 0.4;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff';
      ctx.fillRect(t.x - this.w / 2, t.y - this.h, this.w, this.h);
    }
    ctx.globalAlpha = 1;
    // Trim dead trails
    this.trails = this.trails.filter(t => t.life > 0);

    // ── Player body ──
    const sw = this.w * (this.squash < 1 ? this.stretch : 1);
    const sh = this.h * (this.squash < 1 ? this.squash : 1);

    ctx.save();
    ctx.translate(cx, cy - this.h / 2);

    // Body
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-sw / 2, -sh / 2, sw, sh);

    // Hair (Celeste's hair)
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-sw / 2 + 1, -sh / 2 - 2, sw - 2, 3);

    // Eyes
    ctx.fillStyle = '#fff';
    ctx.fillRect(this.facing > 0 ? 1 : -3, -3, 2, 2);

    // Dash indicator
    if (this.dashesLeft > 0 && this.state !== 'dashing') {
      ctx.fillStyle = '#4fc';
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(0, -sh / 2 - 5, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }
}
