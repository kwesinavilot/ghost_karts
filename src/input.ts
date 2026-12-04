// Keyboard and touch input. Touch buttons use pointer capture so several can be held at once.
import type { KartInput } from './kart/physics';

export type Action = 'left' | 'right' | 'gas' | 'brake' | 'drift' | 'item' | 'reset' | 'pause' | 'mute';

const KEY_MAP: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
  KeyE: 'item', KeyX: 'item', Enter: 'item', ControlLeft: 'item', ControlRight: 'item',
  KeyR: 'reset',
  Escape: 'pause', KeyP: 'pause',
  KeyM: 'mute',
};

export function actionForKey(code: string): Action | null {
  return KEY_MAP[code] ?? null;
}

type Held = Record<Action, boolean>;

function emptyHeld(): Held {
  return { left: false, right: false, gas: false, brake: false, drift: false, item: false, reset: false, pause: false, mute: false };
}

const TOUCH_BUTTONS: { action: Action; label: string; cls: string; size: number }[] = [
  { action: 'left', label: '<', cls: 'tb-left', size: 76 },
  { action: 'right', label: '>', cls: 'tb-right', size: 76 },
  { action: 'drift', label: 'DRIFT', cls: 'tb-drift', size: 84 },
  { action: 'item', label: 'ITEM', cls: 'tb-item', size: 76 },
  { action: 'brake', label: 'BRAKE', cls: 'tb-brake', size: 64 },
  { action: 'pause', label: 'II', cls: 'tb-pause', size: 64 },
];

const CSS = `
#touch{position:fixed;inset:0;pointer-events:none;z-index:5;font-family:'Bungee',system-ui,sans-serif}
#touch button{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;border:3px solid rgba(255,255,255,.7);background:rgba(20,30,60,.45);color:#fff;font:inherit;font-size:15px;padding:0;-webkit-tap-highlight-color:transparent;user-select:none}
#touch button.on{background:rgba(255,255,255,.4)}
#touch .tb-left{left:calc(12px + env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom))}
#touch .tb-right{left:calc(100px + env(safe-area-inset-left));bottom:calc(16px + env(safe-area-inset-bottom))}
#touch .tb-drift{right:calc(12px + env(safe-area-inset-right));bottom:calc(16px + env(safe-area-inset-bottom))}
#touch .tb-item{right:calc(104px + env(safe-area-inset-right));bottom:calc(60px + env(safe-area-inset-bottom))}
#touch .tb-brake{right:calc(12px + env(safe-area-inset-right));bottom:calc(112px + env(safe-area-inset-bottom));border-radius:14px;font-size:12px}
#touch .tb-pause{left:calc(50% - 32px);top:calc(8px + env(safe-area-inset-top));border-radius:14px}
#rotate-hint{display:none;position:fixed;inset:0;z-index:20;background:#101830;color:#fff;align-items:center;justify-content:center;text-align:center;font-family:'Space Grotesk',system-ui,sans-serif;font-size:20px;padding:24px}
@media (orientation:portrait){body.touch #rotate-hint{display:flex}}
`;

export class Controls {
  private keys = emptyHeld();
  private touch = emptyHeld();
  private itemEdge = false;
  private pauseEdge = false;
  private muteEdge = false;
  /** Gas is automatic on touch while this is set. */
  autoGas = false;
  /** When true, game keys have their browser default prevented. */
  capture = false;
  readonly touchMode: boolean;

  constructor(touchMode: boolean) {
    this.touchMode = touchMode;
    addEventListener('keydown', (e) => this.onKey(e, true));
    addEventListener('keyup', (e) => this.onKey(e, false));
    addEventListener('blur', () => this.releaseAll());
    if (touchMode) this.buildTouch();
  }

  private releaseAll(): void {
    this.keys = emptyHeld();
    this.touch = emptyHeld();
    document.querySelectorAll('#touch button.on').forEach((b) => b.classList.remove('on'));
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const a = actionForKey(e.code);
    if (!a) return;
    if (this.capture || a === 'pause' || a === 'mute') e.preventDefault();
    if (down && !e.repeat) this.press(a);
    this.keys[a] = down;
  }

  private press(a: Action): void {
    if (a === 'item') this.itemEdge = true;
    else if (a === 'pause') this.pauseEdge = true;
    else if (a === 'mute') this.muteEdge = true;
  }

  private buildTouch(): void {
    document.body.classList.add('touch');
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const hint = document.createElement('div');
    hint.id = 'rotate-hint';
    hint.textContent = 'Rotate your phone to landscape to race';
    document.body.appendChild(hint);
    const root = document.createElement('div');
    root.id = 'touch';
    for (const b of TOUCH_BUTTONS) {
      const el = document.createElement('button');
      el.className = b.cls;
      el.textContent = b.label;
      el.dataset.action = b.action;
      el.style.width = el.style.height = `${b.size}px`;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.touch[b.action]) this.press(b.action);
        this.touch[b.action] = true;
        el.classList.add('on');
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // Capture can fail for synthetic or already ended pointers. The button still works.
        }
      });
      const up = (e: PointerEvent): void => {
        this.touch[b.action] = false;
        el.classList.remove('on');
        if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      root.appendChild(el);
    }
    document.body.appendChild(root);
    // Block pull-to-refresh and pinch/double-tap zoom
    document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  /** Show or hide the touch buttons (hidden in menus). */
  setTouchVisible(v: boolean): void {
    const el = document.getElementById('touch');
    if (el) el.style.display = v ? '' : 'none';
  }

  /** Fill the kart input from the current key and touch state. */
  read(out: KartInput): void {
    const k = this.keys;
    const t = this.touch;
    out.steer = ((k.left || t.left ? 1 : 0) - (k.right || t.right ? 1 : 0));
    out.gas = k.gas || t.gas || (this.autoGas && this.touchMode);
    out.brake = k.brake || t.brake;
    out.drift = k.drift || t.drift;
  }

  get resetHeld(): boolean {
    return this.keys.reset || this.touch.reset;
  }

  takeItem(): boolean {
    const v = this.itemEdge;
    this.itemEdge = false;
    return v;
  }

  takePause(): boolean {
    const v = this.pauseEdge;
    this.pauseEdge = false;
    return v;
  }

  takeMute(): boolean {
    const v = this.muteEdge;
    this.muteEdge = false;
    return v;
  }
}
