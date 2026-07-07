// ── Simple 2D camera with smoothing ──

import { Vec2 } from './math';

export class Camera {
  pos = new Vec2(0, 0);
  zoom = 1;
  shakeAmount = 0;
  shakeDecay = 5;

  private _shakeOffset = new Vec2(0, 0);

  /** Apply camera transforms for rendering */
  apply(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(ctx.canvas.width / 2, ctx.canvas.height / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.pos.x, -this.pos.y);
    ctx.translate(this._shakeOffset.x, this._shakeOffset.y);
  }

  restore(ctx: CanvasRenderingContext2D): void {
    ctx.restore();
  }

  /** Track a target position with optional lerp smoothing */
  follow(target: Vec2, smooth: number = 0.08): void {
    this.pos = this.pos.lerp(target, smooth);
  }

  /** Trigger a screen shake */
  shake(intensity: number = 4): void {
    this.shakeAmount = intensity;
  }

  update(dt: number): void {
    // Shake decay
    if (this.shakeAmount > 0) {
      this.shakeAmount -= this.shakeDecay * dt;
      if (this.shakeAmount < 0) this.shakeAmount = 0;
      this._shakeOffset.set(
        (Math.random() - 0.5) * this.shakeAmount * 2,
        (Math.random() - 0.5) * this.shakeAmount * 2,
      );
    } else {
      this._shakeOffset.set(0, 0);
    }
  }
}
