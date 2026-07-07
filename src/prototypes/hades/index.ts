// ── Hades Combat Feel Prototype Scene ──

import { Scene, SceneContext } from '@core/engine';
import { Vec2, clamp } from '@core/math';
import { Camera } from '@core/camera';
import { Input } from '@core/input';

// ── Mutable feel params ──
export const HADES_FEEL = {
  // Player
  moveSpeed: 3.5,
  dashSpeed: 14,
  dashDuration: 0.15,
  dashInvuln: 0.2,

  // Combat
  attack1Startup: 0.05,
  attack1Active: 0.08,
  attack1Recovery: 0.1,
  attack1Damage: 10,
  attack1Knockback: 200,

  attack2Startup: 0.07,
  attack2Active: 0.1,
  attack2Recovery: 0.12,
  attack2Damage: 15,
  attack2Knockback: 250,

  attack3Startup: 0.15,
  attack3Active: 0.12,
  attack3Recovery: 0.2,
  attack3Damage: 25,
  attack3Knockback: 350,

  chainWindow: 0.25,       // time window to input next attack

  // Hitstop
  hitstopDuration: 0.06,

  // Dash
  dashAttackWindow: 0.2,  // can attack briefly after dash
  dashLeniency: 0.1,

  // Enemy
  enemySpeed: 1.2,
  enemyHP: 30,
  enemyHitReaction: 0.12,  // stun duration on hit
} as const;

// ── Types ──
type PlayerState = 'idle' | 'running' | 'attacking' | 'dashing' | 'dashAttacking';
type AttackSlot = 0 | 1 | 2; // 3-hit combo

interface ComboState {
  slot: AttackSlot;
  timer: number;          // time since combo started, resets on chain
  chainTimer: number;     // window to input next attack
  active: boolean;
  hitConnected: boolean;
}

interface HitStopState {
  timer: number;
}

interface FloatingText {
  x: number; y: number;
  text: string;
  life: number;
  vy: number;
  color: string;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number; maxLife: number;
  color: string;
  size: number;
}

class Player {
  pos = new Vec2(200, 300);
  vel = new Vec2(0, 0);
  size = new Vec2(20, 32);
  facing = 1;
  state: PlayerState = 'idle';
  invulnTimer = 0;

  combo: ComboState = { slot: 0, timer: 0, chainTimer: 0, active: false, hitConnected: false };
  dashing = false;
  dashTimer = 0;
  dashDir = new Vec2(0, 0);
  dashAttackTimer = 0;
  isHitstopFrozen = false;

  // VFX
  attackSwingAngle = 0;

  reset(x: number, y: number): void {
    this.pos.set(x, y);
    this.vel.set(0, 0);
    this.state = 'idle';
    this.dashing = false;
    this.dashTimer = 0;
    this.invulnTimer = 0;
  }
}

class Enemy {
  pos = new Vec2(600, 280);
  vel = new Vec2(0, 0);
  size = new Vec2(24, 34);
  hp: number;
  maxHP: number;
  hitTimer = 0;
  alive = true;

  constructor() {
    this.maxHP = HADES_FEEL.enemyHP;
    this.hp = this.maxHP;
  }

  reset(x: number, y: number): void {
    this.pos.set(x, y);
    this.vel.set(0, 0);
    this.hp = this.maxHP;
    this.hitTimer = 0;
    this.alive = true;
  }

  takeDamage(dmg: number, knockbackDir: Vec2): void {
    this.hp -= dmg;
    this.hitTimer = HADES_FEEL.enemyHitReaction;
    this.vel.x = knockbackDir.x * HADES_FEEL.attack1Knockback / 100;
    this.vel.y = knockbackDir.y * HADES_FEEL.attack1Knockback / 100;
    if (this.hp <= 0) this.alive = false;
  }
}

function getAttackData(slot: AttackSlot) {
  switch (slot) {
    case 0: return { startup: HADES_FEEL.attack1Startup, active: HADES_FEEL.attack1Active, recovery: HADES_FEEL.attack1Recovery, dmg: HADES_FEEL.attack1Damage, kb: HADES_FEEL.attack1Knockback };
    case 1: return { startup: HADES_FEEL.attack2Startup, active: HADES_FEEL.attack2Active, recovery: HADES_FEEL.attack2Recovery, dmg: HADES_FEEL.attack2Damage, kb: HADES_FEEL.attack2Knockback };
    case 2: return { startup: HADES_FEEL.attack3Startup, active: HADES_FEEL.attack3Active, recovery: HADES_FEEL.attack3Recovery, dmg: HADES_FEEL.attack3Damage, kb: HADES_FEEL.attack3Knockback };
  }
}

function aabbOverlap(ax: number, ay: number, aw: number, ah: number,
                     bx: number, by: number, bw: number, bh: number): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// ── Scene ──
export class HadesScene implements Scene {
  private player = new Player();
  private enemy = new Enemy();
  private camera = new Camera();
  private floatingTexts: FloatingText[] = [];
  private particles: Particle[] = [];
  private restartTimer = 0;

  private hitstop: HitStopState = { timer: 0 };
  private readonly WORLD_W = 800;
  private readonly WORLD_H = 600;

  enter(ctx: SceneContext): void {
    this.player.reset(200, 300);
    this.enemy.reset(600, 280);
    this.floatingTexts = [];
    this.particles = [];

    const dp = ctx.debug;
    dp.slider('moveSpeed', 'Move Speed', 1, 8, 0.25, () => HADES_FEEL.moveSpeed, v => (HADES_FEEL as any).moveSpeed = v);
    dp.slider('dashSpeed', 'Dash Speed', 5, 25, 1, () => HADES_FEEL.dashSpeed, v => (HADES_FEEL as any).dashSpeed = v);
    dp.slider('dashDuration', 'Dash Duration', 0.05, 0.3, 0.01, () => HADES_FEEL.dashDuration, v => (HADES_FEEL as any).dashDuration = v);
    dp.slider('dashInvuln', 'Dash Invuln', 0, 0.5, 0.02, () => HADES_FEEL.dashInvuln, v => (HADES_FEEL as any).dashInvuln = v);
    dp.slider('hitstopDuration', 'Hitstop', 0, 0.15, 0.01, () => HADES_FEEL.hitstopDuration, v => (HADES_FEEL as any).hitstopDuration = v);
    dp.slider('chainWindow', 'Combo Window', 0.05, 0.5, 0.02, () => HADES_FEEL.chainWindow, v => (HADES_FEEL as any).chainWindow = v);
    dp.slider('enemySpeed', 'Enemy Speed', 0, 3, 0.2, () => HADES_FEEL.enemySpeed, v => (HADES_FEEL as any).enemySpeed = v);
    dp.slider('enemyHP', 'Enemy HP', 5, 100, 5, () => HADES_FEEL.enemyHP, v => (HADES_FEEL as any).enemyHP = v);
    dp.slider('attack1Damage', 'Atk1 Dmg', 5, 40, 2, () => HADES_FEEL.attack1Damage, v => (HADES_FEEL as any).attack1Damage = v);
    dp.slider('attack1Knockback', 'Atk1 KB', 50, 500, 25, () => HADES_FEEL.attack1Knockback, v => (HADES_FEEL as any).attack1Knockback = v);

    const hint = document.getElementById('controls-hint')!;
    hint.textContent = 'WASD=Move  J=Attack  Space=Dash  Combo: J×3';
  }

  exit(_ctx: SceneContext): void {
    const hint = document.getElementById('controls-hint')!;
    hint.textContent = '';
  }

  update(dt: number, ctx: SceneContext): void {
    const input = ctx.input;
    const debug = ctx.debug;

    // ── Hitstop ──
    if (this.hitstop.timer > 0) {
      this.hitstop.timer -= dt;
      // Freeze everything during hitstop
      debug.watch('HITSTOP', '%s', this.hitstop.timer.toFixed(3));
      return;
    }

    // ── VFX update ──
    this._updateVFX(dt);

    // ── Enemy ──
    this._updateEnemy(dt);

    // ── Player input ──
    const moveDir = input.dir();

    // Attack (J key)
    const attackPressed = input.pressed('KeyJ');
    const dashPressed = input.pressed('Space');

    // Dash
    if (dashPressed && !this.player.dashing && this.player.state !== 'dashing') {
      this._startDash(moveDir);
    }

    // Attack combo
    if (attackPressed) {
      if (this.player.state === 'dashing') {
        // Dash attack
        this.player.state = 'dashAttacking';
        this.player.combo.slot = 0;
        this.player.combo.timer = 0;
        this.player.combo.chainTimer = HADES_FEEL.dashAttackWindow;
        this.player.combo.active = false;
        this.player.combo.hitConnected = false;
      } else if (this.player.state === 'attacking') {
        // Chain input
        if (this.player.combo.chainTimer > 0) {
          this.player.combo.slot = Math.min(2, this.player.combo.slot + 1) as AttackSlot;
          this.player.combo.timer = 0;
          this.player.combo.active = false;
          this.player.combo.hitConnected = false;
          this.player.combo.chainTimer = HADES_FEEL.chainWindow;
          this.player.vel.x = 0;
          this.player.vel.y = 0;
        }
      } else if (this.player.state === 'idle' || this.player.state === 'running') {
        this.player.state = 'attacking';
        this.player.combo.slot = 0;
        this.player.combo.timer = 0;
        this.player.combo.chainTimer = HADES_FEEL.chainWindow;
        this.player.combo.active = false;
        this.player.combo.hitConnected = false;
        this.player.vel.x = 0;
        this.player.vel.y = 0;
      }
    }

    // ── State updates ──
    switch (this.player.state) {
      case 'idle':
      case 'running':
        this._updateMovement(dt, moveDir);
        // Idle → Running
        this.player.state = (moveDir.x !== 0 || moveDir.y !== 0) ? 'running' : 'idle';
        break;

      case 'dashing':
        this._updateDash(dt);
        break;

      case 'dashAttacking':
        this._updateDashAttack(dt);
        break;

      case 'attacking':
        this._updateAttack(dt);
        break;
    }

    // ── Invuln timer ──
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;

    // ── Camera ──
    this.camera.follow(this.player.pos, 0.06);
    this.camera.update(dt);

    // ── Debug ──
    debug.watch('State', '%s', this.player.state);
    debug.watch('Combo', '%s %s', this.player.combo.slot + 1, this.player.combo.hitConnected ? 'HIT' : '');
    debug.watch('ChainTimer', '%s', this.player.combo.chainTimer.toFixed(2));
    debug.watch('Enemy HP', '%s/%s', this.enemy.alive ? this.enemy.hp : 'DEAD', this.enemy.maxHP);
    debug.watch('Pos', '%s, %s', Math.round(this.player.pos.x), Math.round(this.player.pos.y));

    // Restart enemy
    if (input.pressed('KeyR')) {
      this.restartTimer = 0.5;
    }
    if (this.restartTimer > 0) {
      this.restartTimer -= dt;
      if (this.restartTimer <= 0) {
        this.enemy.reset(600, 280);
      }
    }
  }

  render(ctx: SceneContext): void {
    const c = ctx.ctx;
    const dpr = devicePixelRatio || 1;

    // ── Background ──
    c.fillStyle = '#1a1330';
    c.fillRect(0, 0, ctx.width, ctx.height);

    // Floor
    c.fillStyle = '#2a2050';
    c.fillRect(0, ctx.height / dpr - 80, ctx.width / dpr, 80);

    // ── Camera ──
    this.camera.apply(c);

    // ── Grid (subtle) ──
    c.strokeStyle = 'rgba(255,255,255,0.04)';
    c.lineWidth = 1;
    for (let x = 0; x < this.WORLD_W; x += 40) {
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, this.WORLD_H); c.stroke();
    }
    for (let y = 0; y < this.WORLD_H; y += 40) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(this.WORLD_W, y); c.stroke();
    }

    // ── Enemy ──
    this._renderEnemy(c, dpr);

    // ── Player ──
    this._renderPlayer(c, dpr);

    // ── VFX ──
    this._renderVFX(c);

    this.camera.restore(c);

    // HUD
    c.fillStyle = '#fff';
    c.font = '12px system-ui';
    c.textAlign = 'left';
    c.fillText('R = Restart Enemy', 10, ctx.height / dpr - 10);
  }

  // ── Private methods ──

  private _updateMovement(dt: number, dir: { x: number; y: number }): void {
    const speed = HADES_FEEL.moveSpeed;
    this.player.vel.x = dir.x * speed;
    this.player.vel.y = dir.y * speed;

    if (dir.x !== 0) this.player.facing = dir.x;

    // Clamp to world
    this.player.pos.x = clamp(this.player.pos.x + this.player.vel.x, 20, this.WORLD_W - 20);
    this.player.pos.y = clamp(this.player.pos.y + this.player.vel.y, 20, this.WORLD_H - 100);
  }

  private _startDash(dir: { x: number; y: number }): void {
    this.player.dashing = true;
    this.player.state = 'dashing';
    this.player.dashTimer = HADES_FEEL.dashDuration;
    this.player.invulnTimer = HADES_FEEL.dashInvuln;

    // Dash direction
    let dx = dir.x;
    let dy = dir.y;
    if (dx === 0 && dy === 0) dx = this.player.facing;

    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0) { dx /= len; dy /= len; }
    this.player.dashDir.set(dx, dy);

    // Dash trail particles
    this._emitParticles(this.player.pos.x, this.player.pos.y + this.player.size.y / 2, 8, '#66aaff', 3, 0.3);
  }

  private _updateDash(dt: number): void {
    this.player.dashTimer -= dt;
    this.player.vel.x = this.player.dashDir.x * HADES_FEEL.dashSpeed;
    this.player.vel.y = this.player.dashDir.y * HADES_FEEL.dashSpeed;
    this.player.pos.x += this.player.vel.x;
    this.player.pos.y += this.player.vel.y;

    // Trail
    if (Math.random() < 0.6) {
      this._emitParticles(this.player.pos.x, this.player.pos.y + this.player.size.y / 2, 1, '#88ccff', 2, 0.2);
    }

    if (this.player.dashTimer <= 0) {
      this.player.dashing = false;
      this.player.state = 'idle';
      this.player.vel.set(0, 0);
      this.player.dashAttackTimer = HADES_FEEL.dashAttackWindow;
    }
  }

  private _updateDashAttack(dt: number): void {
    this.player.dashAttackTimer -= dt;
    this._updateAttack(dt);

    if (this.player.dashAttackTimer <= 0 && this.player.state === 'dashAttacking') {
      if (this.player.state === 'dashAttacking') {
        this.player.state = 'idle';
      }
    }
  }

  private _updateAttack(dt: number): void {
    this.player.combo.timer += dt;
    this.player.combo.chainTimer -= dt;

    const ad = getAttackData(this.player.combo.slot);
    const totalDuration = ad.startup + ad.active + ad.recovery;

    if (this.player.combo.timer >= totalDuration) {
      // Attack finished
      this.player.state = 'idle';
      this.player.combo.active = false;
      return;
    }

    // Startup phase — no hitbox
    if (this.player.combo.timer < ad.startup) {
      this.player.combo.active = false;
      return;
    }

    // Active phase — check hit
    const activeStart = ad.startup;
    const activeEnd = ad.startup + ad.active;

    if (this.player.combo.timer >= activeStart && this.player.combo.timer < activeEnd) {
      this.player.combo.active = true;

      // Attack hitbox (in front of player)
      const hbx = this.player.pos.x + this.player.facing * 10;
      const hby = this.player.pos.y;
      const hbw = 24, hbh = 24;

      // Check vs enemy
      if (this.enemy.alive && !this.player.combo.hitConnected &&
          aabbOverlap(hbx - hbw / 2, hby, hbw, hbh,
                      this.enemy.pos.x - this.enemy.size.x / 2, this.enemy.pos.y,
                      this.enemy.size.x, this.enemy.size.y)) {
        this.player.combo.hitConnected = true;

        // ── HIT! ──
        this.enemy.takeDamage(ad.dmg, new Vec2(this.player.facing, -0.3));

        // Hitstop
        this.hitstop.timer = HADES_FEEL.hitstopDuration;

        // Screen shake
        this.camera.shake(ad.kb / 40);

        // Floating damage
        this.floatingTexts.push({
          x: this.enemy.pos.x,
          y: this.enemy.pos.y - 10,
          text: String(ad.dmg),
          life: 0.8,
          vy: -60,
          color: '#ffcc00',
        });

        // Hit particles
        this._emitParticles(this.enemy.pos.x, this.enemy.pos.y + this.enemy.size.y / 2,
                            12, '#ffdd44', 4, 0.4);

        // Attack swing visual
        this.player.attackSwingAngle = this.player.facing * Math.PI * 0.6;
      }
    } else {
      this.player.combo.active = false;
    }

    // Recovery phase — small forward step
    if (this.player.combo.timer >= activeStart && this.player.combo.timer < totalDuration) {
      // Slight forward momentum during attack
    }

    // Attack swing animation
    const progress = this.player.combo.timer / totalDuration;
    this.player.attackSwingAngle = this.player.facing * (Math.sin(progress * Math.PI) * 0.8 + 0.2) * Math.PI * 0.5;
  }

  private _updateEnemy(dt: number): void {
    if (!this.enemy.alive) return;

    // Hit reaction
    if (this.enemy.hitTimer > 0) {
      this.enemy.hitTimer -= dt;
      this.enemy.pos.x += this.enemy.vel.x * dt * 60;
      this.enemy.pos.y += this.enemy.vel.y * dt * 60;
      // Decay knockback
      this.enemy.vel.x *= 0.85;
      this.enemy.vel.y *= 0.85;
      return;
    }

    // Simple AI: move toward player
    const dx = this.player.pos.x - this.enemy.pos.x;
    const dy = this.player.pos.y - this.enemy.pos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0) {
      const speed = HADES_FEEL.enemySpeed;
      this.enemy.pos.x += (dx / dist) * speed;
      this.enemy.pos.y += (dy / dist) * speed;
    }
  }

  private _emitParticles(x: number, y: number, count: number, color: string, size: number, life: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 120,
        vy: (Math.random() - 0.5) * 120 - 40,
        life,
        maxLife: life,
        color,
        size: (Math.random() + 0.5) * size,
      });
    }
  }

  private _updateVFX(dt: number): void {
    // Floating texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt; // gravity
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private _renderPlayer(c: CanvasRenderingContext2D, dpr: number): void {
    const p = this.player.pos;
    const halfW = this.player.size.x / 2;
    const h = this.player.size.y;
    const flash = this.player.invulnTimer > 0 && Math.sin(this.player.invulnTimer * 30) > 0;

    c.save();
    c.translate(p.x, p.y);

    // Dash effect
    if (this.player.state === 'dashing' || this.player.state === 'dashAttacking') {
      c.globalAlpha = 0.3;
      c.fillStyle = '#4488ff';
      c.fillRect(-halfW - 2, 0, this.player.size.x + 4, h);
      c.globalAlpha = 1;
    }

    // Body
    c.fillStyle = flash ? '#fff' : '#e8d5b0';
    c.fillRect(-halfW, 0, this.player.size.x, h);

    // Head
    c.fillStyle = flash ? '#fff' : '#f5e8c8';
    c.beginPath();
    c.arc(0, -6, 12, 0, Math.PI * 2);
    c.fill();

    // Weapon (swing arc during attack)
    if (this.player.state === 'attacking' || this.player.state === 'dashAttacking') {
      c.strokeStyle = '#ff8844';
      c.lineWidth = 3;
      c.beginPath();
      const angle = this.player.attackSwingAngle;
      const radius = 22;
      c.arc(6 * this.player.facing, 8, radius,
            Math.PI * 0.25 * this.player.facing + angle * 0.3,
            Math.PI * 0.75 * this.player.facing + angle * 0.7);
      c.stroke();

      // Weapon tip glow
      c.fillStyle = '#ffaa44';
      c.globalAlpha = 0.6;
      const tipX = 6 * this.player.facing + Math.cos(Math.PI * 0.5 * this.player.facing + angle * 0.5) * radius;
      const tipY = 8 + Math.sin(Math.PI * 0.5 * this.player.facing + angle * 0.5) * radius;
      c.beginPath();
      c.arc(tipX, tipY, 4, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }

    // Eyes
    c.fillStyle = '#334';
    const eyeX = this.player.facing * 3;
    c.fillRect(eyeX - 1, -10, 2, 3);
    c.fillRect(eyeX + 4, -10, 2, 3);

    // Legs (walk animation)
    if (this.player.state === 'running') {
      c.fillStyle = '#4a4080';
      const legOff = Math.sin(performance.now() / 100) * 4;
      c.fillRect(-halfW + 4, h - 4, 4, 4 + legOff);
      c.fillRect(halfW - 8, h - 4, 4, 4 - legOff);
    }

    c.restore();
  }

  private _renderEnemy(c: CanvasRenderingContext2D, dpr: number): void {
    if (!this.enemy.alive) return;
    const e = this.enemy.pos;
    const halfW = this.enemy.size.x / 2;
    const h = this.enemy.size.y;

    c.save();
    c.translate(e.x, e.y);

    // Hit flash
    const flash = this.enemy.hitTimer > 0;
    const hpRatio = this.enemy.hp / this.enemy.maxHP;

    // Body
    c.fillStyle = flash ? '#fff' : hpRatio > 0.5 ? '#a04040' : hpRatio > 0.25 ? '#804040' : '#602020';
    c.fillRect(-halfW, 0, this.enemy.size.x, h);

    // Head
    c.fillStyle = flash ? '#fff' : '#603030';
    c.beginPath();
    c.arc(0, -8, 10, 0, Math.PI * 2);
    c.fill();

    // Eyes (angry)
    c.fillStyle = '#ff0';
    c.fillRect(-5, -11, 3, 2);
    c.fillRect(2, -11, 3, 2);

    // HP bar
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fillRect(-halfW, -20, this.enemy.size.x, 4);
    c.fillStyle = hpRatio > 0.5 ? '#4c4' : '#c44';
    c.fillRect(-halfW, -20, this.enemy.size.x * hpRatio, 4);

    c.restore();
  }

  private _renderVFX(c: CanvasRenderingContext2D): void {
    // Floating texts
    for (const ft of this.floatingTexts) {
      c.save();
      c.globalAlpha = ft.life / 0.8;
      c.fillStyle = ft.color;
      c.font = 'bold 18px system-ui';
      c.textAlign = 'center';
      c.fillText(ft.text, ft.x, ft.y);
      c.restore();
    }

    // Particles
    for (const p of this.particles) {
      c.save();
      c.globalAlpha = p.life / p.maxLife;
      c.fillStyle = p.color;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      c.restore();
    }
  }
}
