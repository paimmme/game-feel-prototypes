// ── Tile-based level ──

import { Rect } from '@core/math';

const T = 16; // tile size (pixels)

const MAP = [
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '       K                                                  ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '           MMMMMMMMMMMMM                                  ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '    MMMMMM                    MMMMM                       ',
  '                                                          ',
  '                                                          ',
  '                        MMMMMMM    MMMMM                  ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '                     MMMMMMMMMM            MMM            ',
  '                                                          ',
  '                                                          ',
  '                                                          ',
  '  MMMMMMMMMMM                             MMMMMMMMMMMMM   ',
  'MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM',
];

/** Solid tile bitmask – 1 = ground, 2 = spike (future) */
type TileFlags = number;
const GROUND = 1;

export class Level {
  cols: number;
  rows: number;
  tiles: TileFlags[][];
  spawnX = 0;
  spawnY = 0;

  constructor() {
    this.rows = MAP.length;
    this.cols = MAP[0].length;
    this.tiles = [];

    for (let r = 0; r < this.rows; r++) {
      this.tiles[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const ch = MAP[r][c];
        let flags = 0;
        if (ch === 'M') {
          flags = GROUND;
        } else if (ch === 'K') {
          // player spawn
          this.spawnX = c * T + T / 2;
          this.spawnY = r * T;
        }
        this.tiles[r][c] = flags;
      }
    }
  }

  getTile(col: number, row: number): TileFlags {
    if (row < 0 || row >= this.rows) return 0;
    if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
      return this.tiles[row][col];
    }
    return 0;
  }

  isSolid(col: number, row: number): boolean {
    return (this.getTile(col, row) & GROUND) !== 0;
  }

  /** Convert a tile-space AABB into world-space solid rects (max 4) */
  getSolidRects(tx: number, ty: number, tw: number, th: number): Rect[] {
    const rects: Rect[] = [];
    const startCol = Math.floor(tx);
    const endCol = Math.floor(tx + tw - 0.01);
    const startRow = Math.floor(ty);
    const endRow = Math.floor(ty + th - 0.01);

    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        if (this.isSolid(c, r)) {
          rects.push({ x: c * T, y: r * T, w: T, h: T });
        }
      }
    }
    return rects;
  }

  /** Resolve AABB collision: returns resolved position and collision flags */
  resolveCollision(pos: { x: number; y: number }, w: number, h: number, vel: { x: number; y: number }): {
    x: number; y: number; hitGround: boolean; hitCeiling: boolean; hitLeft: boolean; hitRight: boolean;
  } {
    let px = pos.x;
    let py = pos.y;
    let hitGround = false, hitCeiling = false, hitLeft = false, hitRight = false;

    // Horizontal
    px += vel.x;
    const hRects = this.getSolidRects(px / T, py / T, w / T, h / T);
    for (const r of hRects) {
      if (px + w > r.x && px < r.x + r.w && py + h > r.y && py < r.y + r.h) {
        if (vel.x > 0) { px = r.x - w; hitRight = true; }
        else if (vel.x < 0) { px = r.x + r.w; hitLeft = true; }
        vel.x = 0;
      }
    }

    // Vertical
    py += vel.y;
    const vRects = this.getSolidRects(px / T, py / T, w / T, h / T);
    for (const r of vRects) {
      if (px + w > r.x && px < r.x + r.w && py + h > r.y && py < r.y + r.h) {
        if (vel.y > 0) { py = r.y - h; hitGround = true; }
        else if (vel.y < 0) { py = r.y + r.h; hitCeiling = true; }
        vel.y = 0;
      }
    }

    return { x: px, y: py, hitGround, hitCeiling, hitLeft, hitRight };
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const flags = this.tiles[r][c];
        if (flags & GROUND) {
          const isTop = !this.isSolid(c, r - 1);
          const isBottom = !this.isSolid(c, r + 1);
          const isLeft = !this.isSolid(c - 1, r);
          const isRight = !this.isSolid(c + 1, r);

          ctx.fillStyle = isTop ? '#3a5068' : '#2c3e50';
          ctx.fillRect(c * T, r * T, T, T);

          // Edge highlights
          ctx.strokeStyle = '#4a7090';
          ctx.lineWidth = 1;
          if (isTop) {
            ctx.beginPath();
            ctx.moveTo(c * T, r * T + 0.5);
            ctx.lineTo((c + 1) * T, r * T + 0.5);
            ctx.stroke();
          }
          if (isLeft) {
            ctx.beginPath();
            ctx.moveTo(c * T + 0.5, r * T);
            ctx.lineTo(c * T + 0.5, (r + 1) * T);
            ctx.stroke();
          }
        }
      }
    }
  }
}

export { T };
