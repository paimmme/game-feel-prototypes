// ── Unified input (keyboard + mouse) ──
// Cache key state per frame to avoid event-order issues.

type KeyMap = Map<string, boolean>;

export class Input {
  private _down: KeyMap = new Map();
  private _pressed: KeyMap = new Map();
  private _released: KeyMap = new Map();
  private _anyPressed = false;

  mouseX = 0;
  mouseY = 0;

  private _boundKeyDown: (e: KeyboardEvent) => void;
  private _boundKeyUp: (e: KeyboardEvent) => void;
  private _boundMouseMove: (e: MouseEvent) => void;
  private _boundMouseDown: (e: MouseEvent) => void;
  private _boundMouseUp: (e: MouseEvent) => void;

  constructor(private canvas: HTMLCanvasElement) {
    this._boundKeyDown = (e) => {
      if (e.repeat) return;
      const key = e.code;
      if (!this._down.get(key)) this._pressed.set(key, true);
      this._down.set(key, true);
      this._anyPressed = true;
    };
    this._boundKeyUp = (e) => {
      const key = e.code;
      this._down.set(key, false);
      this._released.set(key, true);
    };
    this._boundMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.mouseX = (e.clientX - rect.left) * scaleX;
      this.mouseY = (e.clientY - rect.top) * scaleY;
    };
    this._boundMouseDown = (e) => {
      const btn = `Mouse${e.button}`;
      if (!this._down.get(btn)) this._pressed.set(btn, true);
      this._down.set(btn, true);
    };
    this._boundMouseUp = (e) => {
      const btn = `Mouse${e.button}`;
      this._down.set(btn, false);
      this._released.set(btn, true);
    };

    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);
    canvas.addEventListener('mousemove', this._boundMouseMove);
    canvas.addEventListener('mousedown', this._boundMouseDown);
    canvas.addEventListener('mouseup', this._boundMouseUp);
  }

  /** Check if a key is currently held */
  down(code: string): boolean {
    return this._down.get(code) ?? false;
  }

  /** True exactly the frame the key was first pressed */
  pressed(code: string): boolean {
    return this._pressed.get(code) ?? false;
  }

  /** True exactly the frame the key was released */
  released(code: string): boolean {
    return this._released.get(code) ?? false;
  }

  /** True if any key/mouse was pressed this frame */
  get anyPressed(): boolean {
    return this._anyPressed;
  }

  /** Directional vector from WASD / arrows */
  dir(): { x: number; y: number } {
    let x = 0, y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    return { x, y };
  }

  /** Call at end of every frame */
  endFrame(): void {
    this._pressed.clear();
    this._released.clear();
    this._anyPressed = false;
  }

  destroy(): void {
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
    this.canvas.removeEventListener('mousemove', this._boundMouseMove);
    this.canvas.removeEventListener('mousedown', this._boundMouseDown);
    this.canvas.removeEventListener('mouseup', this._boundMouseUp);
  }
}
