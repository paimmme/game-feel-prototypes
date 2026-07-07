// ── Kirby enemies ──

import { Vec2, clamp } from '@core/math';
import { type AbilityType } from './ability';

export interface Enemy {
  x: number; y: number;
  w: number; h: number;
  vx: number; vy: number;
  alive: boolean;
  type: string;
  ability: AbilityType;
  color: string;
  patrolDir: number;
  patrolMin: number;
  patrolMax: number;
}

const ENEMY_DEFS: Record<string, { w: number; h: number; color: string; ability: AbilityType }> = {
  waddleDee: { w: 22, h: 26, color: '#d04040', ability: 'sword' },
  burningLeo: { w: 28, h: 24, color: '#e06820', ability: 'fire' },
};

export function createEnemy(type: string, x: number, y: number): Enemy {
  const def = ENEMY_DEFS[type];
  return {
    x, y,
    w: def.w, h: def.h,
    vx: 0, vy: 0,
    alive: true,
    type,
    ability: def.ability,
    color: def.color,
    patrolDir: Math.random() > 0.5 ? 1 : -1,
    patrolMin: x - 60,
    patrolMax: x + 60,
  };
}

export function updateEnemy(e: Enemy, dt: number): void {
  if (!e.alive) return;

  // Patrol movement
  const speed = 0.8;
  e.vx = e.patrolDir * speed;
  e.x += e.vx;

  // Bounce at patrol bounds
  if (e.x <= e.patrolMin) { e.x = e.patrolMin; e.patrolDir = 1; }
  if (e.x >= e.patrolMax) { e.x = e.patrolMax; e.patrolDir = -1; }

  // Gravity
  const floor = 500;
  e.vy += 0.4;
  e.y += e.vy;
  if (e.y >= floor - e.h) {
    e.y = floor - e.h;
    e.vy = 0;
  }

  // Respawn if fell off
  if (e.y > 600) {
    e.x = e.patrolMin + 30;
    e.y = 300;
    e.vy = 0;
    e.alive = true;
  }
}

export function renderEnemy(ctx: CanvasRenderingContext2D, e: Enemy, pulse: number): void {
  if (!e.alive) return;

  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;

  ctx.save();
  ctx.translate(cx, cy);

  const bob = Math.sin(pulse * 2 + e.x * 0.01) * 1.5;

  switch (e.type) {
    case 'waddleDee':
      // Body
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.ellipse(0, bob, e.w / 2, e.h / 2 - 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Face
      ctx.fillStyle = '#ffd8b0';
      ctx.beginPath();
      ctx.ellipse(0, bob + 2, e.w * 0.3, e.h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eyes
      ctx.fillStyle = '#222';
      ctx.fillRect(-4, bob - 2, 3, 3);
      ctx.fillRect(1, bob - 2, 3, 3);
      // Feet
      ctx.fillStyle = '#b03030';
      const footOff = e.patrolDir * 2;
      ctx.fillRect(-e.w / 3 - 1, e.h / 2 - 2 + bob, 5, 4);
      ctx.fillRect(e.w / 3 - 3 + footOff, e.h / 2 - 2 + bob, 5, 4);
      // Waddle Dee bandana
      ctx.fillStyle = '#c04040';
      ctx.fillRect(-e.w / 2, -4 + bob, e.w, 3);
      break;

    case 'burningLeo':
      // Body
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.ellipse(0, bob, e.w / 2, e.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Mane (fire)
      ctx.fillStyle = '#ff4400';
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const mx = Math.cos(angle) * (e.w / 2 + 2);
        const my = Math.sin(angle) * (e.h / 2 + 2) + bob;
        const flicker = Math.sin(pulse * 5 + i * 1.3) * 2;
        ctx.beginPath();
        ctx.ellipse(mx, my + flicker, 3, 5, angle, 0, Math.PI * 2);
        ctx.fill();
      }
      // Eyes
      ctx.fillStyle = '#ff0';
      ctx.fillRect(-5, -1 + bob, 3, 3);
      ctx.fillRect(2, -1 + bob, 3, 3);
      // Angry eyebrows
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-7, -5 + bob); ctx.lineTo(-3, -3 + bob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -5 + bob); ctx.lineTo(3, -3 + bob); ctx.stroke();
      break;
  }

  ctx.restore();
}
