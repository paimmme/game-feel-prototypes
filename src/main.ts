// ── Game Feel Prototypes — Entry Point ──

import { Engine, Scene } from '@core/engine';
import { Input } from '@core/input';
import { DebugPanel } from '@core/debug';
import { CelesteScene } from '@prototypes/celeste/index';
import { HadesScene } from '@prototypes/hades/index';
import { KirbyScene } from '@prototypes/kirby/index';

// ── Bootstrap ──
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const gl = canvas.getContext('2d')!;
const input = new Input(canvas);
const debug = new DebugPanel();

const engine = new Engine(canvas, gl, input, debug);

// ── Prototype registry ──
type ProtoFactory = () => Scene;

const prototypes: Record<string, { name: string; factory: ProtoFactory }> = {
  celeste: { name: 'Celeste', factory: () => new CelesteScene() },
  hades: { name: 'Hades', factory: () => new HadesScene() },
  kirby: { name: 'Kirby', factory: () => new KirbyScene() },
};

// ── Prototype switch via top-bar buttons ──
let currentProto = 'celeste';

function switchTo(id: string): void {
  if (id === currentProto) return;
  currentProto = id;
  const factory = prototypes[id]?.factory;
  if (factory) {
    engine.setScene(factory());
    debug.visible = true;
  }
  // Update active button
  document.querySelectorAll('.proto-btn').forEach(btn => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.proto === id);
  });
}

// Wire buttons
document.querySelectorAll('.proto-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    switchTo((btn as HTMLElement).dataset.proto!);
  });
});

// Keyboard shortcut to switch: 1=Celeste, 2=Hades, 3=Kirby
window.addEventListener('keydown', (e) => {
  if (e.key === '1') switchTo('celeste');
  else if (e.key === '2') switchTo('hades');
  else if (e.key === '3') switchTo('kirby');
});

// ── Start ──
engine.setScene(new CelesteScene());
engine.start();
