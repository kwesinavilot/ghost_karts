// Minimal DOM menu, banners, race readout and results. FEAT-005 replaces the readout with the full HUD.
import { LAP_OPTIONS } from './constants';
import { TRACKS } from './track/data';
import { KART_COLORS } from './kart/model';
import type { RaceKart, RaceSettings } from './race';

const CSS = `
#hud .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(16,24,48,.86);border:2px solid rgba(255,255,255,.35);border-radius:16px;padding:16px 20px;max-width:min(92vw,520px);max-height:92vh;overflow:auto;pointer-events:auto;font-family:'Space Grotesk',system-ui,sans-serif;text-align:center;box-sizing:border-box}
#hud .panel h1{font-family:'Bungee',system-ui,sans-serif;font-size:30px;margin:0 0 8px}
#hud .panel h2{font-size:14px;margin:10px 0 4px;opacity:.8;font-weight:600}
#hud .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#hud button.opt{min-width:64px;min-height:44px;border-radius:10px;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);color:#fff;font:600 15px 'Space Grotesk',system-ui,sans-serif;cursor:pointer;padding:6px 12px}
#hud button.opt.sel{border-color:#ffd23f;background:rgba(255,210,63,.25)}
#hud button.go{margin-top:14px;min-height:52px;min-width:160px;border-radius:12px;border:0;background:#ffd23f;color:#101830;font:22px 'Bungee',system-ui,sans-serif;cursor:pointer}
#hud .sw{width:44px;height:44px;border-radius:50%;padding:0}
#hud table{width:100%;border-collapse:collapse;margin-top:8px;font-size:15px}
#hud td{padding:3px 6px;text-align:left}
#hud tr.me{color:#ffd23f;font-weight:700}
#hud .banner{position:absolute;left:0;right:0;top:30%;text-align:center;font-size:clamp(34px,9vw,84px);text-shadow:0 4px 0 rgba(0,0,0,.4);pointer-events:none}
#hud .info{position:absolute;left:calc(12px + env(safe-area-inset-left));top:calc(8px + env(safe-area-inset-top));font-size:clamp(14px,3.2vw,22px);line-height:1.3;text-shadow:0 2px 0 rgba(0,0,0,.4);pointer-events:none}
`;

export interface HudCallbacks {
  onTrack(id: RaceSettings['track']): void;
  onColor(index: number): void;
  onLaps(n: number): void;
  onStart(): void;
  onResume(): void;
  onMenu(): void;
}

export function formatTime(t: number): string {
  if (!Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class Hud {
  private readonly menu = el('div', 'panel');
  private readonly results = el('div', 'panel');
  private readonly pauseP = el('div', 'panel');
  private readonly bannerEl = el('div', 'banner');
  private readonly info = el('div', 'info');
  private bannerLeft = 0;
  private bannerText = '';
  private infoText = '';
  private trackBtns: HTMLButtonElement[] = [];
  private colorBtns: HTMLButtonElement[] = [];
  private lapBtns: HTMLButtonElement[] = [];

  constructor(private readonly cb: HudCallbacks, settings: RaceSettings) {
    const root = document.getElementById('hud') as HTMLElement;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.buildMenu(settings);
    this.pauseP.id = 'pause-panel';
    this.pauseP.append(el('h1', '', 'Paused'));
    const resume = el('button', 'go', 'Resume');
    resume.id = 'resume';
    resume.addEventListener('click', () => cb.onResume());
    const quit = el('button', 'opt', 'Menu');
    quit.id = 'pause-menu';
    quit.style.marginLeft = '8px';
    quit.addEventListener('click', () => cb.onMenu());
    this.pauseP.append(resume, quit);
    this.results.id = 'results-panel';
    this.menu.id = 'menu-panel';
    this.bannerEl.id = 'banner';
    this.info.id = 'race-info';
    this.hide(this.pauseP);
    this.hide(this.results);
    root.append(this.info, this.bannerEl, this.menu, this.results, this.pauseP);
    this.setRaceVisible(false);
  }

  private hide(e: HTMLElement): void {
    e.style.display = 'none';
  }

  private show(e: HTMLElement): void {
    e.style.display = '';
  }

  private buildMenu(s: RaceSettings): void {
    const m = this.menu;
    m.append(el('h1', '', 'Mini Prix'));
    m.append(el('h2', '', 'Track'));
    const tr = el('div', 'row');
    for (const t of TRACKS) {
      const b = el('button', 'opt', t.name);
      b.dataset.track = t.id;
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onTrack(t.id);
        this.select(this.trackBtns, (x) => x.dataset.track === t.id);
      });
      this.trackBtns.push(b);
      tr.append(b);
    }
    m.append(tr, el('h2', '', 'Kart colour'));
    const cr = el('div', 'row');
    KART_COLORS.forEach((c, i) => {
      const b = el('button', 'opt sw');
      b.style.background = `#${c.toString(16).padStart(6, '0')}`;
      b.dataset.color = String(i);
      b.setAttribute('aria-label', `Colour ${i + 1}`);
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onColor(i);
        this.select(this.colorBtns, (x) => x.dataset.color === String(i));
      });
      this.colorBtns.push(b);
      cr.append(b);
    });
    m.append(cr, el('h2', '', 'Laps'));
    const lr = el('div', 'row');
    for (const n of LAP_OPTIONS) {
      const b = el('button', 'opt', String(n));
      b.dataset.laps = String(n);
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onLaps(n);
        this.select(this.lapBtns, (x) => x.dataset.laps === String(n));
      });
      this.lapBtns.push(b);
      lr.append(b);
    }
    const go = el('button', 'go', 'Race');
    go.id = 'start';
    go.addEventListener('click', () => this.cb.onStart());
    m.append(lr, go);
    this.syncMenu(s);
  }

  private select(list: HTMLButtonElement[], pred: (b: HTMLButtonElement) => boolean): void {
    for (const b of list) b.classList.toggle('sel', pred(b));
  }

  syncMenu(s: RaceSettings): void {
    this.select(this.trackBtns, (b) => b.dataset.track === s.track);
    this.select(this.colorBtns, (b) => b.dataset.color === String(s.color));
    this.select(this.lapBtns, (b) => b.dataset.laps === String(s.laps));
  }

  showMenu(v: boolean): void {
    if (v) {
      this.show(this.menu);
      this.hide(this.results);
    } else this.hide(this.menu);
  }

  setRaceVisible(v: boolean): void {
    this.info.style.display = v ? '' : 'none';
  }

  private pausedShown = false;

  setPaused(p: boolean): void {
    if (p === this.pausedShown) return;
    this.pausedShown = p;
    if (p) this.show(this.pauseP);
    else this.hide(this.pauseP);
  }

  banner(text: string, seconds: number): void {
    this.bannerLeft = seconds;
    if (text !== this.bannerText) {
      this.bannerText = text;
      this.bannerEl.textContent = text;
    }
  }

  /** Call every frame. Expires banners. */
  tick(dt: number): void {
    if (this.bannerLeft > 0) {
      this.bannerLeft -= dt;
      if (this.bannerLeft <= 0 && this.bannerText) {
        this.bannerText = '';
        this.bannerEl.textContent = '';
      }
    }
  }

  setRace(rank: number, total: number, lap: number, laps: number, lapTime: number, best: number, item = '-'): void {
    const t = `${rank} / ${total}\nLap ${lap} / ${laps}\n${formatTime(lapTime)}  Best ${formatTime(best)}\nItem ${item}`;
    if (t !== this.infoText) {
      this.infoText = t;
      this.info.style.whiteSpace = 'pre';
      this.info.textContent = t;
    }
  }

  showResults(order: RaceKart[], bestLap: number, record: boolean, totalLaps: number): void {
    const r = this.results;
    r.replaceChildren(el('h1', '', 'Results'));
    const table = el('table');
    order.forEach((k, i) => {
      const tr = el('tr', k.isPlayer ? 'me' : '');
      tr.append(el('td', '', String(i + 1)), el('td', '', k.name), el('td', '', k.finished ? formatTime(k.finishTime) : 'DNF'));
      table.append(tr);
    });
    r.append(table);
    r.append(el('h2', '', `${totalLaps} laps. Best lap ${formatTime(bestLap)}${record ? '  NEW RECORD' : ''}`));
    const again = el('button', 'go', 'Race again');
    again.id = 'again';
    again.addEventListener('click', () => this.cb.onStart());
    const menu = el('button', 'opt', 'Menu');
    menu.id = 'to-menu';
    menu.style.marginLeft = '8px';
    menu.addEventListener('click', () => this.cb.onMenu());
    r.append(again, menu);
    this.show(r);
  }

  hideResults(): void {
    this.hide(this.results);
  }
}
