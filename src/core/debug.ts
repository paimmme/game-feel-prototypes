// ── On-screen debug panel with runtime-observable values and sliders ──

type SliderDef = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  get: () => number;
  set: (v: number) => void;
};

export class DebugPanel {
  private _values = new Map<string, string>();
  private _sliders: SliderDef[] = [];
  private _el: HTMLElement;
  private _visible = true;

  constructor() {
    this._el = document.getElementById('debug-panel')!;
  }

  /** Register a runtime-observable value */
  watch(key: string, fmt: string, ...args: unknown[]): void {
    this._values.set(key, fmt.replace(/%s/g, () => {
      const v = args.shift();
      return v != null ? (typeof v === 'number' ? v.toFixed(2) : String(v)) : '';
    }));
  }

  /** Register a live slider for tuning feel parameters */
  slider(key: string, label: string, min: number, max: number, step: number,
         get: () => number, set: (v: number) => void): void {
    // Avoid duplicates
    const idx = this._sliders.findIndex(s => s.key === key);
    const def: SliderDef = { key, label, min, max, step, get, set };
    if (idx >= 0) this._sliders[idx] = def;
    else this._sliders.push(def);
  }

  set visible(v: boolean) { this._visible = v; }
  get visible() { return this._visible; }

  endFrame(): void {
    if (!this._visible) { this._el.classList.add('hidden'); return; }
    this._el.classList.remove('hidden');

    let html = '';

    // Sliders
    for (const s of this._sliders) {
      const val = s.get();
      html += `<div class="slider-label"><span>${s.label}</span><span>${val.toFixed(s.step < 0.1 ? 2 : 1)}</span></div>`;
      html += `<input class="debug-slider" type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${val}" data-key="${s.key}">`;
    }

    // Watched values
    if (this._sliders.length > 0) html += `<hr style="border-color:#333;margin:4px 0;">`;
    for (const [key, val] of this._values) {
      html += `<div class="debug-row"><span class="debug-label">${key}</span><span class="debug-value">${val}</span></div>`;
    }
    this._el.innerHTML = html;
    this._values.clear();

    // Bind slider events
    this._el.querySelectorAll('.debug-slider').forEach(el => {
      const input = el as HTMLInputElement;
      input.addEventListener('input', () => {
        const def = this._sliders.find(s => s.key === input.dataset.key);
        def?.set(parseFloat(input.value));
      }, { once: true });
    });
  }
}
