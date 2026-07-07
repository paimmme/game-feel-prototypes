// ── Fixed-timestep game loop + scene management ──

import { Input } from './input';
import { DebugPanel } from './debug';

export interface Scene {
  enter?(ctx: SceneContext): void;
  exit?(ctx: SceneContext): void;
  update(dt: number, ctx: SceneContext): void;
  render(ctx: SceneContext): void;
}

export interface SceneContext {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  input: Input;
  debug: DebugPanel;
  width: number;
  height: number;
}

export class Engine {
  private _scene: Scene | null = null;
  private _ctx: SceneContext;

  private readonly FIXED_DT = 1 / 60;
  private readonly MAX_FRAME_TIME = 0.1;

  constructor(
    private canvas: HTMLCanvasElement,
    private gl: CanvasRenderingContext2D,
    private input: Input,
    private debug: DebugPanel,
  ) {
    this._ctx = {
      canvas,
      ctx: gl,
      input,
      debug,
      width: canvas.width,
      height: canvas.height,
    };

    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  private _resize(): void {
    const scale = devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = w * scale;
    this.canvas.height = h * scale;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this._ctx.width = this.canvas.width;
    this._ctx.height = this.canvas.height;
  }

  setScene(scene: Scene): void {
    this._scene?.exit?.(this._ctx);
    this._scene = scene;
    this._scene?.enter?.(this._ctx);
  }

  start(): void {
    let lastTime = performance.now();

    const tick = (now: number) => {
      let frameTime = (now - lastTime) / 1000;
      lastTime = now;
      if (frameTime > this.MAX_FRAME_TIME) frameTime = this.MAX_FRAME_TIME;

      // Single-step update (fixed dt accumulated — for feel protos, simple is fine)
      const scene = this._scene;
      if (scene) {
        // Update
        scene.update(this.FIXED_DT, this._ctx);

        // Render
        this.gl.save();
        this.gl.setTransform(devicePixelRatio || 1, 0, 0, devicePixelRatio || 1, 0, 0);
        this.gl.clearRect(0, 0, window.innerWidth, window.innerHeight);
        this.gl.restore();

        this.gl.save();
        scene.render(this._ctx);
        this.gl.restore();
      }

      this.debug.endFrame();
      this.input.endFrame();
      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  get context(): SceneContext { return this._ctx; }
}
