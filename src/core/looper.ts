// Петля хранит не звук, а щипки: какая струна, каким инструментом, с какой силой и когда.
// Повтор идет через тот же движок, поэтому струны вибрируют, а ролик пишет петлю как живую игру.

export interface LoopNote {
  t: number;
  id: number;
  inst: string;
  freq: number;
  vel: number;
  pos: number;
  pan: number;
  // Щипок, записанный поверх играющей петли, уже прозвучал вживую: этот проход пропускаем.
  after: number;
}

export type LoopState = 'empty' | 'armed' | 'recording' | 'playing' | 'overdub' | 'stopped';

const TICK_MS = 25;
const LOOKAHEAD_MS = 90;
const MIN_LOOP_MS = 400;
const MAX_LOOP_MS = 30000;

// Конец петли притягивается к доле, если нажатие почти попало в нее.
// Доля: медиана промежутков между нотами первого слоя.
function fitLength(raw: number, times: number[]): number {
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((g) => g > 120)
    .sort((a, b) => a - b);
  if (gaps.length < 2) return raw;
  const beat = gaps[Math.floor(gaps.length / 2)];
  const n = Math.round(raw / beat);
  const fit = n * beat;
  return n >= 2 && Math.abs(raw - fit) < beat * 0.3 && fit > times[times.length - 1] ? fit : raw;
}

export class Looper {
  state: LoopState = 'empty';
  layers: LoopNote[][] = [];
  length = 0;
  start = 0;
  private until = 0;
  private timer = 0;
  private pending = new Set<number>();

  constructor(
    private play: (n: LoopNote) => void,
    private changed: () => void,
  ) {}

  get layerCount() {
    return this.layers.filter((l) => l.length).length;
  }

  note(n: Omit<LoopNote, 't' | 'after'>, at: number) {
    if (this.state === 'armed') {
      this.state = 'recording';
      this.start = at;
      this.layers = [[{ ...n, t: 0, after: 0 }]];
      this.run();
      this.changed();
    } else if (this.state === 'recording') {
      this.layers[0].push({ ...n, t: at - this.start, after: 0 });
    } else if (this.state === 'overdub') {
      const t = (((at - this.start) % this.length) + this.length) % this.length;
      this.layers[this.layers.length - 1].push({ ...n, t, after: at + 1 });
    }
  }

  // Одна кнопка ведет по кругу: запись, повтор, новый слой, снова повтор.
  tap(now: number) {
    switch (this.state) {
      case 'empty':
        this.state = 'armed';
        break;
      case 'armed':
        this.state = 'empty';
        break;
      case 'recording':
        this.close(now);
        break;
      case 'playing':
        this.layers.push([]);
        this.state = 'overdub';
        break;
      case 'overdub':
        if (!this.layers[this.layers.length - 1].length) this.layers.pop();
        this.state = 'playing';
        break;
      case 'stopped':
        this.resume(now);
        return;
    }
    this.changed();
  }

  toggle(now: number) {
    if (this.state === 'stopped') this.resume(now);
    else if (this.state === 'playing' || this.state === 'overdub') {
      if (this.state === 'overdub' && !this.layers[this.layers.length - 1].length) this.layers.pop();
      this.halt();
      this.state = 'stopped';
      this.changed();
    }
  }

  undo(now: number) {
    if (this.state === 'recording' || this.layerCount <= 1) return this.clear();
    while (!this.layers[this.layers.length - 1].length) this.layers.pop();
    this.layers.pop();
    if (this.state === 'overdub') this.state = 'playing';
    if (this.state === 'playing') {
      this.cancel();
      this.until = now;
    }
    this.changed();
  }

  clear() {
    if (this.state === 'empty') return;
    this.halt();
    this.state = 'empty';
    this.layers = [];
    this.length = 0;
    this.changed();
  }

  private close(now: number) {
    const notes = this.layers[0];
    const raw = Math.max(MIN_LOOP_MS, now - this.start);
    this.length = fitLength(raw, notes.map((n) => n.t));
    this.layers[0] = notes.filter((n) => n.t < this.length);
    this.until = now;
    this.state = 'playing';
  }

  private resume(now: number) {
    this.start = now;
    this.until = now;
    this.state = 'playing';
    this.run();
    this.changed();
  }

  private run() {
    if (!this.timer) this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  private cancel() {
    for (const id of this.pending) clearTimeout(id);
    this.pending.clear();
  }

  private halt() {
    clearInterval(this.timer);
    this.timer = 0;
    this.cancel();
  }

  private tick() {
    const now = performance.now();
    if (this.state === 'recording') {
      if (now - this.start >= MAX_LOOP_MS) {
        this.close(this.start + MAX_LOOP_MS);
        this.changed();
      }
      return;
    }
    // В фоне таймеры замирают: не догоняем пропущенное пачкой.
    if (document.hidden) {
      this.until = now;
      return;
    }
    const from = Math.max(this.until, now);
    const to = now + LOOKAHEAD_MS;
    this.until = to;
    const L = this.length;
    const k0 = Math.floor((from - this.start) / L);
    const k1 = Math.floor((to - this.start) / L);
    for (const layer of this.layers) {
      for (const n of layer) {
        for (let k = k0; k <= k1; k++) {
          const at = this.start + k * L + n.t;
          if (at < from || at >= to || at <= n.after) continue;
          const id = window.setTimeout(() => {
            this.pending.delete(id);
            this.play(n);
          }, at - now);
          this.pending.add(id);
        }
      }
    }
  }

  // Доля пройденного круга для кольца на кнопке.
  phase(now: number): number {
    if (this.state === 'recording') return Math.min(1, (now - this.start) / MAX_LOOP_MS);
    if (!this.length || this.state === 'stopped') return 0;
    return ((((now - this.start) % this.length) + this.length) % this.length) / this.length;
  }
}
