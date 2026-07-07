// ── Kirby feel prototype scene ──

import { Scene, SceneContext } from '@core/engine';
import { Camera } from '@core/camera';
import { KirbyPlayer, KIRBY_FEEL } from './player';
import { Enemy, createEnemy, updateEnemy, renderEnemy } from './enemy';

export class KirbyScene implements Scene {
  private player = new KirbyPlayer();
  private enemies: Enemy[] = [];
  private camera = new Camera();

  enter(ctx: SceneContext): void {
    this.player.reset(300, 300);
    this.enemies = [
      createEnemy('waddleDee', 120, 400),
      createEnemy('waddleDee', 520, 380),
      createEnemy('burningLeo', 680, 400),
    ];

    // Register sliders
    const dp = ctx.debug;
    dp.slider('speed', 'Move Speed', 1, 6, 0.25, () => KIRBY_FEEL.speed, v => (KIRBY_FEEL as any).speed = v);
    dp.slider('jumpVel', 'Jump Vel', 3, 10, 0.25, () => KIRBY_FEEL.jumpVel, v => (KIRBY_FEEL as any).jumpVel = v);
    dp.slider('maxJumps', 'Max Jumps', 1, 8, 1, () => KIRBY_FEEL.maxJumps, v => (KIRBY_FEEL as any).maxJumps = v);
    dp.slider('floatGravity', 'Float Gravity', 0.01, 0.3, 0.01, () => KIRBY_FEEL.floatGravity, v => (KIRBY_FEEL as any).floatGravity = v);
    dp.slider('floatSpeed', 'Float Speed', 0.3, 3, 0.2, () => KIRBY_FEEL.floatSpeed, v => (KIRBY_FEEL as any).floatSpeed = v);
    dp.slider('inhaleRange', 'Inhale Range', 40, 200, 5, () => KIRBY_FEEL.inhaleRange, v => (KIRBY_FEEL as any).inhaleRange = v);
    dp.slider('inhaleStrength', 'Inhale Power', 1, 15, 0.5, () => KIRBY_FEEL.inhaleStrength, v => (KIRBY_FEEL as any).inhaleStrength = v);
    dp.slider('gravity', 'Gravity', 0.2, 1, 0.05, () => KIRBY_FEEL.gravity, v => (KIRBY_FEEL as any).gravity = v);
    dp.slider('starSpeed', 'Star Speed', 3, 18, 1, () => KIRBY_FEEL.starSpeed, v => (KIRBY_FEEL as any).starSpeed = v);
    dp.slider('slideSpeed', 'Slide Speed', 2, 10, 1, () => KIRBY_FEEL.slideSpeed, v => (KIRBY_FEEL as any).slideSpeed = v);

    const hint = document.getElementById('controls-hint')!;
    hint.textContent = 'A/D=Move  W/Space=Jump(hold=float)  J=Inhale(hold)  K=Attack(with ability)  S+Move=Slide';
  }

  exit(_ctx: SceneContext): void {
    const hint = document.getElementById('controls-hint')!;
    hint.textContent = '';
  }

  update(_dt: number, ctx: SceneContext): void {
    const input = ctx.input;
    const debug = ctx.debug;

    // Update enemies
    for (const e of this.enemies) {
      updateEnemy(e, _dt);
    }

    // Respawn dead enemies after delay (keep it interesting)
    for (const e of this.enemies) {
      if (!e.alive) {
        // Respawn after brief delay (handled in updateEnemy via fall-respawn)
      }
    }

    // Check star vs enemy collision
    for (let si = this.player.stars.length - 1; si >= 0; si--) {
      const star = this.player.stars[si];
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (star.x > e.x && star.x < e.x + e.w &&
            star.y > e.y && star.y < e.y + e.h) {
          e.alive = false;
          this.player.stars.splice(si, 1);
          break;
        }
      }
    }

    // Update player
    this.player.update(_dt, input, this.enemies, debug);

    // Camera
    this.camera.follow(this.player.pos, 0.07);
    this.camera.update(_dt);
  }

  render(ctx: SceneContext): void {
    const c = ctx.ctx;
    const dpr = devicePixelRatio || 1;

    // ── Background sky ──
    const grad = c.createLinearGradient(0, 0, 0, ctx.height);
    grad.addColorStop(0, '#87ceeb');
    grad.addColorStop(0.6, '#b0d8f0');
    grad.addColorStop(1, '#90c8e0');
    c.fillStyle = grad;
    c.fillRect(0, 0, ctx.width, ctx.height);

    // ── Clouds ──
    c.fillStyle = 'rgba(255,255,255,0.3)';
    const cloudBob = Math.sin(Date.now() / 3000) * 3;
    this._drawCloud(c, 100 + cloudBob, 80, 1.2);
    this._drawCloud(c, 350 - cloudBob * 0.5, 50, 0.8);
    this._drawCloud(c, 600 + cloudBob * 0.7, 90, 1);
    this._drawCloud(c, 750 - cloudBob, 40, 0.6);

    // ── Ground ──
    c.fillStyle = '#7ab86a';
    c.fillRect(0, ctx.height / dpr - 100, ctx.width / dpr, 100);
    // Grass line
    c.fillStyle = '#5a9a4a';
    c.fillRect(0, ctx.height / dpr - 100, ctx.width / dpr, 4);
    // Dirt
    c.fillStyle = '#8b6b4a';
    c.fillRect(0, ctx.height / dpr - 20, ctx.width / dpr, 20);

    // ── Camera transform ──
    this.camera.apply(c);

    // ── Ground in world coords ──
    c.fillStyle = '#7ab86a';
    c.fillRect(-200, 400, 1200, 200);
    c.fillStyle = '#5a9a4a';
    c.fillRect(-200, 400, 1200, 4);
    c.fillStyle = '#8b6b4a';
    c.fillRect(-200, 480, 1200, 20);

    // ── Enemies ──
    for (const e of this.enemies) {
      renderEnemy(c, e, this.player.pulse);
    }

    // ── Player stars ──
    for (const star of this.player.stars) {
      c.save();
      c.translate(star.x, star.y);

      // Star glow
      c.fillStyle = 'rgba(255,255,100,0.3)';
      c.beginPath();
      c.arc(0, 0, 8, 0, Math.PI * 2);
      c.fill();

      // Star shape
      c.fillStyle = '#fff';
      c.shadowColor = '#ffdd44';
      c.shadowBlur = 6;
      const sz = 4;
      c.beginPath();
      c.moveTo(0, -sz);
      c.lineTo(sz * 0.3, -sz * 0.3);
      c.lineTo(sz, 0);
      c.lineTo(sz * 0.3, sz * 0.3);
      c.lineTo(0, sz);
      c.lineTo(-sz * 0.3, sz * 0.3);
      c.lineTo(-sz, 0);
      c.lineTo(-sz * 0.3, -sz * 0.3);
      c.closePath();
      c.fill();
      c.shadowBlur = 0;

      c.restore();
    }

    // ── Player ──
    this.player.render(c);

    this.camera.restore(c);

    // ── HUD ──
    c.fillStyle = '#fff';
    c.font = '12px system-ui';
    c.textAlign = 'left';
    c.fillText('R = Reset position', 10, ctx.height / dpr - 10);

    // Ability indicator
    if (this.player.ability !== 'none') {
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(ctx.width / dpr / 2 - 40, 10, 80, 24);
      c.fillStyle = '#fff';
      c.font = '13px system-ui';
      c.textAlign = 'center';
      c.fillText(`${this.player.ability.toUpperCase()}`, ctx.width / dpr / 2, 27);
    }

    // Reset
    if (ctx.input.pressed('KeyR')) {
      this.player.reset(300, 300);
    }
  }

  private _drawCloud(c: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    c.beginPath();
    c.arc(x, y, 20 * scale, 0, Math.PI * 2);
    c.arc(x + 15 * scale, y - 5 * scale, 15 * scale, 0, Math.PI * 2);
    c.arc(x + 30 * scale, y, 18 * scale, 0, Math.PI * 2);
    c.arc(x + 15 * scale, y + 3 * scale, 12 * scale, 0, Math.PI * 2);
    c.fill();
  }
}
