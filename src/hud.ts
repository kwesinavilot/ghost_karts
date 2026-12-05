// DOM HUD: menu, results, pause, banners, rank, lap, item slot, minimap, speed and drift meter.
import { DRIFT_LEVELS, LAP_OPTIONS } from './constants';
import type { TrackSamples } from './track/sampling';
import { TRACKS } from './track/data';
import { KART_COLORS } from './kart/model';
import type { Race, RaceKart, RaceSettings } from './race';
import { KARTS, statLine, type KartDef } from './karts';
import { CHAPTERS, chaptersFor, currentChapter, goalText, type Arc } from './story';
import { arcProgress, isUnlocked, type Profile } from './profile';
import { arcOf, MODES, type Mode } from './modes';
import { NAME_MAX } from './constants';

const CSS = `
#hud .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(16,24,48,.86);border:2px solid rgba(255,255,255,.35);border-radius:16px;padding:16px 20px;max-width:min(92vw,520px);max-height:92vh;overflow:auto;pointer-events:auto;font-family:'Space Grotesk',system-ui,sans-serif;text-align:center;box-sizing:border-box}
#hud .panel h1{font-family:'Bungee',system-ui,sans-serif;font-size:30px;margin:0 0 8px}
#hud .panel h1.logo{display:flex;align-items:center;gap:10px;color:#e8e4ff;text-shadow:0 0 12px #8a7cff}
#hud .ghost-logo{position:relative;flex:none;width:34px;height:38px;background:#f4f1ff;border-radius:17px 17px 3px 3px;box-shadow:0 0 14px #8a7cff;background-image:radial-gradient(circle at 10px 15px,#1a1236 3px,transparent 3.5px),radial-gradient(circle at 24px 15px,#1a1236 3px,transparent 3.5px),radial-gradient(ellipse at 17px 25px,#1a1236 3px 4px,transparent 4.5px);clip-path:polygon(0 0,100% 0,100% 100%,83% 88%,66% 100%,50% 88%,33% 100%,16% 88%,0 100%)}
#hud .panel h2{font-size:14px;margin:10px 0 4px;opacity:.8;font-weight:600}
#hud .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#hud button.opt{min-width:64px;min-height:44px;border-radius:10px;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);color:#fff;font:600 15px 'Space Grotesk',system-ui,sans-serif;cursor:pointer;padding:6px 12px}
#hud button.opt.sel{border-color:#ffd23f;background:rgba(255,210,63,.25)}
#hud input.name{box-sizing:border-box;width:100%;max-width:260px;min-height:48px;border-radius:10px;border:2px solid rgba(255,255,255,.5);background:rgba(255,255,255,.1);color:#fff;font:600 18px 'Space Grotesk',system-ui,sans-serif;text-align:center;padding:6px 10px}
#hud button.kart{width:64px;min-width:64px;height:64px;padding:2px;border-radius:12px;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);color:#fff;font:600 11px 'Space Grotesk',system-ui,sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
#hud button.kart i{display:block;width:26px;height:16px;border-radius:5px}
#hud button.kart.sel{border-color:#ffd23f;background:rgba(255,210,63,.25)}
#hud button.kart.locked{opacity:.55}
#hud .modes{display:flex;flex-direction:column;gap:10px;margin-top:10px}
#hud button.mode{width:100%;min-height:72px;border-radius:14px;border:2px solid rgba(255,255,255,.5);background:rgba(255,255,255,.1);color:#fff;font:20px 'Bungee',system-ui,sans-serif;cursor:pointer;padding:8px 12px}
#hud button.mode small{display:block;font:600 12px 'Space Grotesk',system-ui,sans-serif;opacity:.8;margin-top:2px}
#hud button.mode.last{border-color:#ffd23f}
#hud button.back{display:block;min-width:64px;min-height:48px;margin:0 0 6px;border-radius:10px;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);color:#fff;font:600 15px 'Space Grotesk',system-ui,sans-serif;cursor:pointer;padding:6px 12px}
#hud .tag{font:600 10px 'Space Grotesk',system-ui,sans-serif;margin-left:6px;padding:1px 6px;border-radius:8px;background:#7a4cff;color:#fff;vertical-align:middle}
#hud .info{font-size:13px;min-height:34px;margin:6px 0 0;opacity:.9}
#hud .story{margin-top:10px;padding:8px 10px;border-radius:12px;background:rgba(138,124,255,.18);border:1px solid rgba(138,124,255,.5);font-size:13px;line-height:1.35}
#hud .story h3{font:16px 'Bungee',system-ui,sans-serif;margin:0 0 4px}
#hud .story button.opt{min-height:64px;margin-top:6px}
#hud .notes{font-size:14px;line-height:1.35;margin:8px 0 0}
#hud .notes p{margin:4px 0}
#hud .tl .who{font:600 clamp(12px,1.9vw,16px) 'Space Grotesk',system-ui,sans-serif;color:#ffd23f}
#hud button.go{margin-top:14px;min-height:52px;min-width:160px;border-radius:12px;border:0;background:#ffd23f;color:#101830;font:22px 'Bungee',system-ui,sans-serif;cursor:pointer}
#hud .sw{width:44px;height:44px;border-radius:50%;padding:0}
#hud table{width:100%;border-collapse:collapse;margin-top:8px;font-size:15px}
#hud td{padding:3px 6px;text-align:left}
#hud tr.me{color:#ffd23f;font-weight:700}
#hud .banner{position:absolute;left:0;right:0;top:30%;text-align:center;font-size:clamp(34px,9vw,84px);text-shadow:0 4px 0 rgba(0,0,0,.4);pointer-events:none}
#hud .tl{position:absolute;left:calc(10px + env(safe-area-inset-left));top:calc(6px + env(safe-area-inset-top));text-shadow:0 2px 0 rgba(0,0,0,.45);pointer-events:none;line-height:1.1}
#hud .rank{font:clamp(26px,5vw,44px) 'Bungee',system-ui,sans-serif}
#hud .lap{font:clamp(16px,2.8vw,24px) 'Bungee',system-ui,sans-serif}
#hud .times{font:600 clamp(12px,1.9vw,17px) 'Space Grotesk',system-ui,sans-serif;margin-top:2px}
#hud .tr{position:absolute;right:calc(10px + env(safe-area-inset-right));top:calc(6px + env(safe-area-inset-top));display:flex;flex-direction:column;align-items:flex-end;gap:4px;pointer-events:none}
#hud .slot{width:clamp(44px,7vw,60px);height:clamp(44px,7vw,60px);border-radius:12px;border:3px solid rgba(255,255,255,.8);background:rgba(16,24,48,.6);display:flex}
#hud .slot canvas{width:100%;height:100%}
#hud .slot.spin canvas{animation:slotspin .4s linear infinite}
@keyframes slotspin{to{transform:rotate(360deg)}}
#hud .mini{width:clamp(84px,14vw,150px);height:clamp(84px,14vw,150px);border-radius:10px;background:rgba(16,24,48,.55);border:2px solid rgba(255,255,255,.5)}
#hud .speed{position:absolute;right:calc(12px + env(safe-area-inset-right));bottom:calc(10px + env(safe-area-inset-bottom));text-align:right;text-shadow:0 2px 0 rgba(0,0,0,.45);pointer-events:none;line-height:1}
#hud .speed b{font:clamp(30px,5vw,52px) 'Bungee',system-ui,sans-serif;font-weight:400}
#hud .speed span{font:600 13px 'Space Grotesk',system-ui,sans-serif;margin-left:4px}
body.touch #hud .speed{right:calc(184px + env(safe-area-inset-right))}
@media (orientation:portrait){body.touch #hud .speed{right:calc(12px + env(safe-area-inset-right));bottom:calc(190px + env(safe-area-inset-bottom))}}
#hud .drift{position:absolute;left:50%;bottom:calc(12px + env(safe-area-inset-bottom));transform:translateX(-50%);width:clamp(110px,22vw,260px);height:14px;border-radius:8px;border:2px solid rgba(255,255,255,.8);background:rgba(16,24,48,.6);overflow:hidden;pointer-events:none}
#hud .drift i{display:block;height:100%;width:0;background:#7fb8ff}
`;

const ROULETTE = ['turbo', 'shell', 'oil'] as const;
const DRIFT_COLORS = ['#7fb8ff', '#3a8cff', '#ff9a1f', '#b45cff'] as const;

export interface HudCallbacks {
  onTrack(id: RaceSettings['track']): void;
  onColor(index: number): void;
  onLaps(n: number): void;
  onStart(): void;
  onResume(): void;
  onMenu(): void;
  onName(raw: string): void;
  onKart(id: string): void;
  onStory(arc: Arc): void;
  onMode(mode: Mode | null): void;
  onHazards(on: boolean): void;
}

const MODE_LABEL: Record<Mode, [string, string]> = {
  story: ['Story Arc', 'Earn new karts chapter by chapter'],
  free: ['Free Play', 'Pick any track, colour and laps'],
  spooky: ['Spooky Story', 'Night tracks, ghosts and pumpkins'],
};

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
  private readonly tl = el('div', 'tl');
  private readonly whoEl = el('div', 'who');
  private readonly rankEl = el('div', 'rank');
  private readonly lapEl = el('div', 'lap');
  private readonly timesEl = el('div', 'times');
  private readonly tr = el('div', 'tr');
  private readonly slot = el('div', 'slot');
  private readonly slotCv = document.createElement('canvas');
  private readonly mini = document.createElement('canvas');
  private readonly miniBase = document.createElement('canvas');
  private readonly speedEl = el('div', 'speed');
  private readonly speedNum = el('b');
  private readonly driftBar = el('div', 'drift');
  private readonly driftFill = el('i');
  private raceShown = false;
  private slotKey = '';
  private mapScale = 1;
  private mapOx = 0;
  private mapOy = 0;
  private samples: TrackSamples | null = null;
  private bannerLeft = 0;
  private bannerText = '';
  private txtRank = '';
  private txtLap = '';
  private txtTimes = '';
  private txtSpeed = -1;
  private trackBtns: HTMLButtonElement[] = [];
  private colorBtns: HTMLButtonElement[] = [];
  private lapBtns: HTMLButtonElement[] = [];
  private kartBtns: HTMLButtonElement[] = [];
  private nameInput = el('input', 'name');
  private kartInfo = el('p', 'info');
  private storyBox = el('div', 'story');
  private readonly pickerBox = el('div', 'modes');
  private readonly backBtn = el('button', 'back', 'Back');
  private readonly nameBox = el('div');
  private readonly garageBox = el('div');
  private readonly freeBox = el('div');
  private modeBtns: HTMLButtonElement[] = [];
  private hazardBtn = el('button', 'opt', 'Hazards: on');
  private hazards = true;
  private mode: Mode | null = null;
  private readonly kartDefs: readonly KartDef[] = KARTS;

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
    this.tl.id = 'race-info';
    this.rankEl.id = 'hud-rank';
    this.lapEl.id = 'hud-lap';
    this.timesEl.id = 'hud-times';
    this.slot.id = 'hud-item';
    this.mini.id = 'hud-minimap';
    this.speedEl.id = 'hud-speed';
    this.driftBar.id = 'hud-drift';
    this.driftFill.id = 'hud-drift-fill';
    this.whoEl.id = 'hud-name';
    this.tl.append(this.whoEl, this.rankEl, this.lapEl, this.timesEl);
    this.slotCv.width = this.slotCv.height = 64;
    this.slot.append(this.slotCv);
    this.mini.className = 'mini';
    this.mini.width = this.mini.height = 150;
    this.miniBase.width = this.miniBase.height = 150;
    this.tr.append(this.slot, this.mini);
    this.speedNum.textContent = '0';
    this.speedEl.append(this.speedNum, el('span', '', 'km/h'));
    this.driftBar.append(this.driftFill);
    this.drawSlot('none');
    this.hide(this.pauseP);
    this.hide(this.results);
    root.append(this.tl, this.tr, this.speedEl, this.driftBar, this.bannerEl, this.menu, this.results, this.pauseP);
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
    const logo = el('h1', 'logo');
    logo.setAttribute('aria-label', 'Ghost Prix');
    const ghost = document.createElement('span');
    ghost.className = 'ghost-logo';
    ghost.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.textContent = 'Ghost Prix';
    logo.append(ghost, title);
    m.append(logo);
    this.pickerBox.id = 'mode-picker';
    for (const md of MODES) {
      const b = el('button', 'mode');
      b.id = `mode-${md}`;
      b.dataset.mode = md;
      b.append(document.createTextNode(MODE_LABEL[md][0]), el('small', '', MODE_LABEL[md][1]));
      b.addEventListener('click', () => this.setMode(md));
      this.modeBtns.push(b);
      this.pickerBox.append(b);
    }
    this.backBtn.id = 'menu-back';
    this.backBtn.addEventListener('click', () => this.setMode(null));
    this.nameBox.id = 'name-box';
    this.garageBox.id = 'garage-box';
    this.freeBox.id = 'free-box';
    this.storyBox.id = 'story-panel';
    this.nameBox.append(el('h2', '', 'Your name'));
    const ni = this.nameInput;
    ni.id = 'player-name';
    ni.type = 'text';
    ni.maxLength = NAME_MAX;
    ni.autocomplete = 'off';
    ni.spellcheck = false;
    ni.setAttribute('aria-label', 'Your name');
    // Save on change or blur, not on every keystroke.
    ni.addEventListener('blur', () => this.cb.onName(ni.value));
    ni.addEventListener('change', () => this.cb.onName(ni.value));
    ni.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') ni.blur();
    });
    this.nameBox.append(ni);
    this.garageBox.append(el('h2', '', 'Garage'));
    const gr = el('div', 'row');
    gr.id = 'garage';
    for (const k of this.kartDefs) {
      const b = el('button', 'kart');
      b.dataset.kart = k.id;
      const sw = document.createElement('i');
      sw.style.background = `#${KART_COLORS[k.colorIndex].toString(16).padStart(6, '0')}`;
      b.append(sw, el('span', '', k.name));
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onKart(k.id);
        this.showKartInfo(k);
      });
      this.kartBtns.push(b);
      gr.append(b);
    }
    this.kartInfo.id = 'kart-info';
    this.garageBox.append(gr, this.kartInfo);
    const f = this.freeBox;
    f.append(el('h2', '', 'Track'));
    const tr = el('div', 'row');
    for (const t of TRACKS) {
      const b = el('button', 'opt', t.name);
      if (t.spooky) b.append(el('span', 'tag', 'Spooky'));
      b.dataset.track = t.id;
      b.addEventListener('click', () => {
        b.blur();
        this.cb.onTrack(t.id);
        this.select(this.trackBtns, (x) => x.dataset.track === t.id);
      });
      this.trackBtns.push(b);
      tr.append(b);
    }
    f.append(tr, el('h2', '', 'Kart colour'));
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
    f.append(cr, el('h2', '', 'Laps'));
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
    this.hazardBtn.id = 'hazards-toggle';
    this.hazardBtn.addEventListener('click', () => {
      this.hazardBtn.blur();
      this.cb.onHazards(!this.hazards);
    });
    f.append(lr, el('h2', '', 'Spooky track hazards'), this.hazardBtn, el('div'), go);
    m.append(this.pickerBox, this.backBtn, this.nameBox, this.garageBox, this.storyBox, this.freeBox);
    this.applyMode();
    this.syncMenu(s);
  }

  private select(list: HTMLButtonElement[], pred: (b: HTMLButtonElement) => boolean): void {
    for (const b of list) b.classList.toggle('sel', pred(b));
  }

  private profile: Profile | null = null;

  private showKartInfo(k: KartDef): void {
    const owned = this.profile ? isUnlocked(this.profile, k.id) : k.id === 'wisp';
    let text = `${k.name}: ${k.blurb} ${statLine(k)}`;
    if (!owned) {
      const ch = CHAPTERS.find((c) => c.reward === k.id);
      if (ch) text = `${k.name} is locked. Clear story chapter ${ch.id} (${ch.title}) to earn it.`;
    }
    this.kartInfo.textContent = text;
  }

  /** Refresh the name box, garage and story panel from the profile. */
  syncProfile(p: Profile, typing = false): void {
    this.profile = p;
    if (!typing && this.nameInput.value !== p.name) this.nameInput.value = p.name;
    for (const b of this.kartBtns) {
      const id = b.dataset.kart ?? '';
      const owned = isUnlocked(p, id);
      b.classList.toggle('sel', p.kart === id);
      b.classList.toggle('locked', !owned);
      b.setAttribute('aria-disabled', owned ? 'false' : 'true');
      b.dataset.locked = owned ? '0' : '1';
      const def = this.kartDefs.find((k) => k.id === id);
      if (def) b.setAttribute('aria-label', owned ? def.name : `${def.name} (locked)`);
      const label = b.querySelector('span');
      if (label && def) label.textContent = owned ? def.name : `Locked`;
    }
    const sel = this.kartDefs.find((k) => k.id === p.kart);
    if (sel) this.showKartInfo(sel);
    this.buildStory(p);
  }

  private buildStory(p: Profile): void {
    const box = this.storyBox;
    box.replaceChildren();
    const arc = this.mode ? arcOf(this.mode) : null;
    if (!arc) return;
    box.dataset.arc = arc;
    const done = arcProgress(p, arc);
    const list = chaptersFor(arc);
    const ch = currentChapter(done, arc);
    if (!ch) {
      const msg =
        arc === 'story'
          ? `${p.name}, you won the Ghost Prix. All karts are yours. Free play is open.`
          : `${p.name}, you cleared every spooky chapter and hold all ${list.length} badges: ${list.map((c) => c.badge).join(', ')}.`;
      box.append(el('h3', '', arc === 'story' ? 'Story complete' : 'Spooky story complete'), el('div', '', msg));
      return;
    }
    box.append(el('h3', '', `Chapter ${ch.id} of ${list.length}: ${ch.title}`));
    box.append(el('div', '', ch.intro));
    const prize = ch.reward ? `${this.kartDefs.find((k) => k.id === ch.reward)?.name ?? ''} kart` : `${ch.badge} badge`;
    box.append(el('div', '', `Goal: ${goalText(ch.goal)}. Reward: ${prize}.`));
    if (arc === 'spooky') {
      const t = TRACKS.find((x) => x.id === ch.track);
      box.append(el('div', '', `Track: ${t?.name ?? ch.track}. Badges earned: ${done}.`));
    }
    const b = el('button', 'opt', 'Play chapter');
    b.id = 'story-start';
    b.addEventListener('click', () => this.cb.onStory(arc));
    box.append(b);
  }

  /** Show the picker (null) or the view for one mode. */
  setMode(m: Mode | null): void {
    this.mode = m;
    this.cb.onMode(m);
    this.applyMode();
  }

  /** Mark the mode used last, without opening it. */
  setLastMode(m: Mode | null): void {
    for (const b of this.modeBtns) b.classList.toggle('last', b.dataset.mode === m);
  }

  private applyMode(): void {
    const m = this.mode;
    const arc = m ? arcOf(m) : null;
    const d = (e: HTMLElement, on: boolean): void => {
      e.style.display = on ? '' : 'none';
    };
    d(this.pickerBox, m === null);
    d(this.backBtn, m !== null);
    d(this.nameBox, arc !== null);
    d(this.garageBox, arc !== null);
    d(this.storyBox, arc !== null);
    d(this.freeBox, m === 'free');
    this.menu.dataset.mode = m ?? 'picker';
    if (this.profile) this.buildStory(this.profile);
  }

  /** Update the hazards toggle label. */
  setHazards(on: boolean): void {
    this.hazards = on;
    this.hazardBtn.textContent = `Hazards: ${on ? 'on' : 'off'}`;
    this.hazardBtn.classList.toggle('sel', on);
    this.hazardBtn.setAttribute('aria-pressed', String(on));
  }

  /** Name shown in the race HUD. */
  setPlayerName(name: string): void {
    this.whoEl.textContent = name;
  }

  syncMenu(s: RaceSettings): void {
    this.select(this.trackBtns, (b) => b.dataset.track === s.track);
    this.select(this.colorBtns, (b) => b.dataset.color === String(s.color));
    this.select(this.lapBtns, (b) => b.dataset.laps === String(s.laps));
    this.setHazards(s.hazards);
    const spooky = TRACKS.find((t) => t.id === s.track)?.spooky ?? false;
    this.hazardBtn.disabled = !spooky;
    this.hazardBtn.style.opacity = spooky ? '' : '0.5';
  }

  showMenu(v: boolean): void {
    if (v) {
      this.show(this.menu);
      this.hide(this.results);
    } else this.hide(this.menu);
  }

  setRaceVisible(v: boolean): void {
    this.raceShown = v;
    const d = v ? '' : 'none';
    this.tl.style.display = this.tr.style.display = this.speedEl.style.display = d;
    if (!v) this.driftBar.style.display = 'none';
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

  /** Pre-render the track outline for the minimap. */
  setTrack(t: TrackSamples): void {
    this.samples = t;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < t.n; i++) {
      minX = Math.min(minX, t.px[i]);
      maxX = Math.max(maxX, t.px[i]);
      minZ = Math.min(minZ, t.pz[i]);
      maxZ = Math.max(maxZ, t.pz[i]);
    }
    const size = this.miniBase.width;
    const pad = 12;
    this.mapScale = (size - pad * 2) / Math.max(maxX - minX, maxZ - minZ);
    this.mapOx = (size - (maxX - minX) * this.mapScale) / 2 - minX * this.mapScale;
    this.mapOy = (size - (maxZ - minZ) * this.mapScale) / 2 - minZ * this.mapScale;
    const g = this.miniBase.getContext('2d') as CanvasRenderingContext2D;
    g.clearRect(0, 0, size, size);
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= t.n; i++) {
      const j = i % t.n;
      const x = this.mx(t.px[j]);
      const y = this.my(t.pz[j]);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 11;
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = '#2b3350';
    g.lineWidth = 3;
    g.stroke();
  }

  // Screen up is world +z, screen right is world -x so the map matches the chase view.
  private mx(x: number): number {
    return this.miniBase.width - (x * this.mapScale + this.mapOx);
  }

  private my(z: number): number {
    return this.miniBase.height - (z * this.mapScale + this.mapOy);
  }

  private drawSlot(kind: string): void {
    const g = this.slotCv.getContext('2d') as CanvasRenderingContext2D;
    g.clearRect(0, 0, 64, 64);
    g.save();
    g.translate(32, 32);
    if (kind === 'turbo') {
      g.fillStyle = '#ffd23f';
      g.beginPath();
      g.moveTo(6, -24);
      g.lineTo(-14, 4);
      g.lineTo(-1, 4);
      g.lineTo(-6, 24);
      g.lineTo(14, -6);
      g.lineTo(1, -6);
      g.closePath();
      g.fill();
    } else if (kind === 'shell') {
      g.fillStyle = '#35c46b';
      g.beginPath();
      g.arc(0, 0, 18, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, 9, 0, Math.PI * 2);
      g.stroke();
    } else if (kind === 'oil') {
      g.fillStyle = '#1b1b24';
      g.beginPath();
      g.ellipse(0, 2, 22, 15, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.beginPath();
      g.ellipse(-7, -2, 6, 3, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  /** Call every frame while a race is on screen. Only touches the DOM when text changes. */
  update(race: Race, best: number): void {
    if (!this.raceShown) return;
    const p = race.player;
    const rank = `${p.rank} / ${race.karts.length}`;
    if (rank !== this.txtRank) {
      this.txtRank = rank;
      this.rankEl.textContent = rank;
    }
    const lap = `Lap ${Math.min(race.playerLap, race.totalLaps)} / ${race.totalLaps}`;
    if (lap !== this.txtLap) {
      this.txtLap = lap;
      this.lapEl.textContent = lap;
    }
    const times = `${formatTime(race.playerLapTime)}  Best ${formatTime(best)}`;
    if (times !== this.txtTimes) {
      this.txtTimes = times;
      this.timesEl.textContent = times;
    }
    const sp = Math.round(Math.max(0, p.state.speed) * 4);
    if (sp !== this.txtSpeed) {
      this.txtSpeed = sp;
      this.speedNum.textContent = String(sp);
    }
    // Item slot: roulette cycles the icons, otherwise shows the held item.
    const it = p.item;
    let key: string = it.held;
    if (it.roulette > 0) key = ROULETTE[Math.floor(it.roulette * 12) % ROULETTE.length];
    if (key !== this.slotKey) {
      this.slotKey = key;
      this.drawSlot(key);
    }
    const label = it.roulette > 0 ? 'roulette' : it.held;
    if (this.slot.dataset.item !== label) this.slot.dataset.item = label;
    this.slot.classList.toggle('spin', it.roulette > 0);
    // Drift meter
    const s = p.state;
    if (s.drifting) {
      this.driftBar.style.display = '';
      const top = DRIFT_LEVELS[DRIFT_LEVELS.length - 1].charge;
      this.driftFill.style.width = `${Math.min(1, s.driftCharge / top) * 100}%`;
      this.driftFill.style.background = DRIFT_COLORS[s.driftLevel];
      this.driftBar.dataset.level = String(s.driftLevel);
    } else this.driftBar.style.display = 'none';
    this.drawMap(race);
  }

  private drawMap(race: Race): void {
    if (!this.samples) return;
    const g = this.mini.getContext('2d') as CanvasRenderingContext2D;
    g.clearRect(0, 0, this.mini.width, this.mini.height);
    g.drawImage(this.miniBase, 0, 0);
    const ks = race.karts;
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i];
      if (k.isPlayer) continue;
      g.fillStyle = `#${k.color.toString(16).padStart(6, '0')}`;
      g.beginPath();
      g.arc(this.mx(k.state.x), this.my(k.state.z), 6, 0, Math.PI * 2);
      g.fill();
    }
    const p = race.player;
    g.fillStyle = '#ffd23f';
    g.strokeStyle = '#101830';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(this.mx(p.state.x), this.my(p.state.z), 10, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  showResults(order: RaceKart[], bestLap: number, record: boolean, totalLaps: number, notes: string[] = []): void {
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
    if (notes.length) {
      const n = el('div', 'notes');
      n.id = 'results-notes';
      for (const t of notes) n.append(el('p', '', t));
      r.append(n);
    }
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
