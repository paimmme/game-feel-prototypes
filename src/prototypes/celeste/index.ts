// ── Celeste Feel Prototype Scene ──

import { Scene, SceneContext } from '@core/engine';
import { Level, T } from './level';
import { Player, FEEL } from './player';

export class CelesteScene implements Scene {
  private level!: Level;
  private player!: Player;
  private controlsHint = 'WASD=Move  Space=Jump  J=Dash  WallJump on walls';

  enter(ctx: SceneContext): void {
    this.level = new Level();
    this.player = new Player();

    // Pick reasonable spawn if none in map
    if (this.level.spawnX === 0 && this.level.spawnY === 0) {
      this.level.spawnX = 3 * T + T / 2;
      this.level.spawnY = this.level.rows * T - 2 * T - this.player.h;
    }

    this.player.reset(this.level.spawnX, this.level.spawnY);

    // Register feel-parameter sliders
    const dp = ctx.debug;
    dp.slider('accel', 'Accel', 0.1, 1.2, 0.05, () => FEEL.accel, v => (FEEL as any).accel = v);
    dp.slider('maxSpeed', 'Max Speed', 1, 6, 0.1, () => FEEL.maxSpeed, v => (FEEL as any).maxSpeed = v);
    dp.slider('decel', 'Decel', 0.1, 1.2, 0.05, () => FEEL.decel, v => (FEEL as any).decel = v);
    dp.slider('airMult', 'Air Ctrl %', 0.1, 1, 0.05, () => FEEL.airMult, v => (FEEL as any).airMult = v);
    dp.slider('jumpVel', 'Jump Vel', 3, 8, 0.25, () => FEEL.jumpVel, v => (FEEL as any).jumpVel = v);
    dp.slider('gravity', 'Gravity', 0.1, 0.8, 0.02, () => FEEL.gravity, v => (FEEL as any).gravity = v);
    dp.slider('jumpGravityMult', 'Jump Grav %', 0.2, 1, 0.05, () => FEEL.jumpGravityMult, v => (FEEL as any).jumpGravityMult = v);
    dp.slider('coyoteFrames', 'Coyote Frames', 0, 12, 1, () => FEEL.coyoteFrames, v => (FEEL as any).coyoteFrames = v);
    dp.slider('jumpBufferFrames', 'Jump Buffer', 0, 12, 1, () => FEEL.jumpBufferFrames, v => (FEEL as any).jumpBufferFrames = v);
    dp.slider('dashSpeed', 'Dash Speed', 8, 36, 1, () => FEEL.dashSpeed, v => (FEEL as any).dashSpeed = v);
    dp.slider('dashDuration', 'Dash Duration', 0.03, 0.3, 0.01, () => FEEL.dashDuration, v => (FEEL as any).dashDuration = v);
    dp.slider('wallSlideGravity', 'Wall Grav', 0.05, 0.5, 0.025, () => FEEL.wallSlideGravity, v => (FEEL as any).wallSlideGravity = v);
    dp.slider('wallJumpH', 'Wall Jump H', 3, 10, 0.5, () => FEEL.wallJumpH, v => (FEEL as any).wallJumpH = v);
    dp.slider('wallJumpV', 'Wall Jump V', 3, 8, 0.25, () => FEEL.wallJumpV, v => (FEEL as any).wallJumpV = v);

    // Controls hint
    const hint = document.getElementById('controls-hint')!;
    hint.textContent = this.controlsHint;
  }

  exit(_ctx: SceneContext): void {
    const hint = document.getElementById('controls-hint')!;
    hint.textContent = '';
  }

  update(_dt: number, ctx: SceneContext): void {
    this.player.update(_dt, ctx.input, this.level, ctx.debug);
  }

  render(ctx: SceneContext): void {
    const c = ctx.ctx;

    // ── Background ──
    c.fillStyle = '#1a2332';
    c.fillRect(0, 0, ctx.width, ctx.height);

    // ── Camera transform ──
    const camX = this.player.pos.x - ctx.width / 2 / (devicePixelRatio || 1) / 2;
    const camY = this.player.pos.y - ctx.height / 2 / (devicePixelRatio || 1) / 2 - 30;

    c.save();
    c.translate(-camX * (devicePixelRatio || 1), -camY * (devicePixelRatio || 1));

    // ── Level ──
    const scale = devicePixelRatio || 1;
    c.scale(scale, scale);
    this.level.render(c);

    // ── Player ──
    this.player.render(c);

    c.restore();

    // ── Respawn hint ──
    c.fillStyle = '#555';
    c.font = '11px system-ui';
    c.textAlign = 'center';
    c.fillText('Press R to respawn', ctx.width / 2 / (devicePixelRatio || 1), 20);

    // Handle respawn
    if (ctx.input.pressed('KeyR')) {
      this.player.reset(this.level.spawnX, this.level.spawnY);
    }
  }
}
