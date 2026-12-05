import { AudioEngine } from './audio/engine';
import { INSTRUMENT_IDS, SAMPLE_HUE, SAMPLE_PREFIX, instrumentById } from './audio/instruments';
import { library, playable } from './audio/library';
import { Gestures, type Mode } from './core/gestures';
import { LAYOUTS, songLayout } from './core/layouts';
import { Looper, type LoopNote } from './core/looper';
import { midiToFreq, noteLabel, noteParts, scaleById, type Tuning } from './core/notes';
import { decodeLayout, encodeLayout } from './core/share';
import { SONGS, SongGuide } from './core/songs';
import { StringSet, fromSaved, toSaved, type Str, type StringSpec } from './core/strings';
import { clamp, type HandInput } from './core/types';
import { PointerInput } from './input/touch';
import { WEB_URL, hasAds, haptic, isNative, keepAwake, openAppSettings, setHaptics } from './platform';
import { isLocked } from './premium';
import { Recorder } from './record/recorder';
import { GLRenderer, type StringDraw, type VideoFit } from './render/gl';
import { lookById } from './render/looks';
import { Overlay, type HoldRing, type LabelDraw, type Ripple } from './render/overlay';
import * as S from './state';
import { HandTracker } from './vision/tracker';
import { t } from './i18n';

const HOLD_MODE_MS = 700;
const HOLD_RECORD_MS = 1000;
const HOLD_LOOP_MS = 700;
const TICK_MS = 110;
// Ступени внутреннего разрешения картинки для автоподстройки под телефон.
const QUALITY = [1, 0.8, 0.65, 0.5];
const SLOW_FRAME_MS = 22;
const FAST_FRAME_MS = 17.5;

type Rgb = [number, number, number];

function hsl(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

export class Stage {
  W = window.innerWidth;
  H = window.innerHeight;
  readonly strings: StringSet;
  readonly gestures: Gestures;
  readonly engine = new AudioEngine();
  readonly tracker = new HandTracker();
  readonly looper = new Looper(
    (n) => this.playLoopNote(n),
    () => this.syncLoop(),
  );
  private pointer: PointerInput;
  private gl: GLRenderer;
  private overlay: Overlay;
  private recorder = new Recorder();
  private ripples: Ripple[] = [];
  private guide: SongGuide | null = null;
  private songBackup: { specs: StringSpec[]; tuning: Tuning } | null = null;
  private holds = new Map<string, { gesture: string; since: number; fired: boolean; at: { x: number; y: number } }>();
  private lastTick = new Map<number, number>();
  private undoSpecs: StringSpec[] | null = null;
  private phase = new Map<number, number>();
  private last = performance.now();
  private lastSaved = '';
  private saveAt = 0;
  private audioInit: Promise<void> | null = null;
  private quality = 0;
  private perf = { sum: 0, n: 0, good: 0, changedAt: 0 };

  constructor(glCanvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement) {
    this.strings = new StringSet(() => ({ w: this.W, h: this.H }));
    this.gl = new GLRenderer(glCanvas);
    this.overlay = new Overlay(overlayCanvas);
    this.pointer = new PointerInput(overlayCanvas);
    this.gestures = new Gestures(this.strings, { tuning: () => this.tuning, inst: () => S.settings.value.inst }, {
      pluck: (s, vel, pos, at, delayMs) => this.onPluck(s, vel, pos, at, delayMs),
      damp: (s) => this.engine.damp(s.voice),
      retune: (s, changed) => this.onRetune(s, changed),
      created: (s) => {
        this.play(s, 0.42, 0.4);
        S.tip('created');
      },
      removed: (s, reason) => {
        this.engine.stop(s.voice);
        this.undoSpecs = [...this.strings.specs(), { a: s.a, b: s.b, inst: s.inst }];
        S.showToast(reason === 'trash' ? t('toast.stringRemoved') : t('toast.stringSquashed'), t('toast.undo'), () => this.undo());
      },
      moved: () => S.tip('moved'),
      select: (s) => {
        S.selected.value = s.id;
        S.sheet.value = 'string';
      },
      snap: () => haptic('snap'),
      full: () => S.showToast(t('toast.full')),
    });

    this.recorder.onAutoStop = () => void this.stopRecording();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || S.camera.value !== 'on') return;
      this.tracker.ensureCamera().catch((e) => {
        this.tracker.stopCamera();
        this.cameraFailed((e as Error)?.name);
      });
    });

    const saved = S.savedLayout.value;
    if (saved) this.strings.replace(fromSaved(saved, this.W, this.H), this.tuning, -1000);
    S.stringCount.value = this.strings.alive.length;
    // Приложение всегда открывается в Сборке: сразу можно создавать и двигать струны.
    S.mode.value = 'build';
    this.gestures.setMode(S.mode.value);
    // Открытые на время звуки закрылись: новые струны снова берут Нейлон.
    if (isLocked(S.settings.value.inst)) S.patch({ inst: 'nylon' });
    setHaptics(S.settings.value.haptics);
    void this.loadSounds();
    requestAnimationFrame((t) => this.frame(t));
  }

  get tuning(): Tuning {
    const s = S.settings.value;
    return { scale: scaleById(s.scale), key: s.key };
  }

  // ---------- Звук ----------

  initAudio(): Promise<void> {
    if (!this.audioInit) {
      this.audioInit = this.engine.init().then(async () => {
        this.engine.setMuted(S.settings.value.muted);
        for (const s of await library.list()) this.engine.sounds.set(s.id, playable(this.engine.ctx, s));
      });
    }
    this.engine.resume();
    return this.audioInit;
  }

  async loadSounds() {
    const list = await library.list().catch(() => []);
    S.sounds.value = list.map((s) => ({ id: s.id, name: s.name, pitched: s.pitched, root: s.rootFreq }));
    if (this.engine.ready) for (const s of list) if (!this.engine.sounds.has(s.id)) this.engine.sounds.set(s.id, playable(this.engine.ctx, s));
  }

  freqOf(s: Str) {
    return midiToFreq(s.midi + this.engine.transposeOf(s.inst));
  }

  private pan(s: Str) {
    return (((s.a.x + s.b.x) / 2 / this.W) * 2 - 1) * 0.7;
  }

  private play(s: Str, vel: number, pos: number) {
    this.engine.pluck(s.voice, s.inst, this.freqOf(s), vel, pos, this.pan(s));
  }

  private onPluck(s: Str, vel: number, pos: number, at: { x: number; y: number }, delayMs: number) {
    const go = () => this.play(s, vel, pos);
    delayMs > 1 ? setTimeout(go, delayMs) : go();
    const now = performance.now();
    this.looper.note({ id: s.id, inst: s.inst, freq: this.freqOf(s), vel, pos, pan: this.pan(s) }, now + delayMs);
    this.ripples.push({ at, t0: now + delayMs, rgb: this.rgbOf(s.inst), vel });
    if (S.camera.value !== 'on') haptic('pluck');
    S.tip('played');
    if (this.guide && !this.guide.done && this.guide.hit(s.midi)) {
      this.ripples.push({ at, t0: now + delayMs, rgb: this.rgbOf(s.inst), vel, gold: true });
      this.syncSong();
    }
  }

  private onRetune(s: Str, changed: boolean) {
    this.engine.retune(s.voice, this.freqOf(s));
    // Тихий щипок на каждой новой ноте, не чаще 110 мс: при быстром растяжении не трещит.
    const now = performance.now();
    if (changed && now - (this.lastTick.get(s.id) ?? 0) > TICK_MS) {
      this.lastTick.set(s.id, now);
      this.play(s, 0.14, 0.3);
      S.tip('resized');
    }
  }

  // ---------- Камера ----------

  async enableCamera() {
    S.camera.value = 'loading';
    try {
      await this.initAudio();
      await this.tracker.startCamera();
    } catch (e) {
      this.cameraFailed((e as Error)?.name);
      return;
    }
    try {
      await this.tracker.init();
    } catch {
      this.tracker.stopCamera();
      S.camera.value = 'error';
      S.showToast(t('toast.handsFailed'), t('toast.retry'), () => void this.enableCamera());
      return;
    }
    S.camera.value = 'on';
    S.patch({ camera: true });
    // Запуск модели дает разовый рывок: автоподстройка его не учитывает.
    this.perf.changedAt = performance.now() + 2000;
    void keepAwake();
  }

  private cameraFailed(name: string | undefined) {
    S.patch({ camera: false });
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      S.camera.value = 'denied';
      if (isNative) S.showToast(t('toast.noCamera'), t('toast.openSettings'), openAppSettings);
      else S.showToast(t('toast.allowCameraSite'));
    } else if (name === 'NotReadableError' || name === 'AbortError') {
      S.camera.value = 'error';
      S.showToast(t('toast.cameraBusy'), t('toast.retry'), () => void this.enableCamera());
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      S.camera.value = 'error';
      S.showToast(t('toast.noFrontCamera'));
    } else {
      S.camera.value = 'error';
      S.showToast(t('toast.cameraFailed'), t('toast.retry'), () => void this.enableCamera());
    }
  }

  disableCamera() {
    this.tracker.stopCamera();
    S.camera.value = 'off';
    S.patch({ camera: false });
  }

  // ---------- Действия интерфейса ----------

  setMode(m: Mode) {
    if (S.mode.value === m) return;
    S.mode.value = m;
    this.gestures.setMode(m);
    S.selected.value = null;
    if (S.sheet.value === 'string') S.sheet.value = null;
    haptic('mode');
    if (m === 'play') S.tip('mode-play');
  }

  setInst(id: string) {
    S.patch({ inst: id });
    void this.initAudio().then(() => this.preview(id));
  }

  preview(inst: string) {
    const s = this.strings.alive[Math.floor(this.strings.alive.length / 2)];
    const midi = s ? s.midi : 57;
    this.engine.pluck(31, inst, midiToFreq(midi + this.engine.transposeOf(inst)), 0.5, 0.35, 0);
  }

  // Все струны разом получают один звук: так проще всего сменить инструмент целиком.
  applyInstToAll(id: string) {
    for (const s of this.strings.alive) {
      this.engine.stop(s.voice);
      s.inst = id;
    }
    S.patch({ inst: id });
    void this.initAudio().then(() => this.preview(id));
  }

  setTuning(key: number, scaleId: string) {
    S.patch({ key, scale: scaleId });
    this.strings.retuneAll(this.tuning);
  }

  private snapshot() {
    this.undoSpecs = this.strings.specs();
  }

  applyPreset(id: string) {
    const p = LAYOUTS.find((l) => l.id === id);
    if (!p) return;
    this.exitSong(false);
    this.snapshot();
    for (const s of this.strings.alive) this.engine.stop(s.voice);
    this.looper.clear();
    this.strings.replace(p.build(this.W, this.H, this.tuning, S.settings.value.inst), this.tuning, performance.now());
    this.strumAll();
    this.setMode('play');
    if (this.undoSpecs?.length) S.showToast(t('toast.layout', { name: p.name }), t('toast.undoLayout'), () => this.undo());
  }

  applySaved(layout: ReturnType<typeof toSaved>, name: string) {
    this.exitSong(false);
    this.snapshot();
    for (const s of this.strings.alive) this.engine.stop(s.voice);
    this.looper.clear();
    this.strings.replace(fromSaved(layout, this.W, this.H), this.tuning, performance.now());
    this.strumAll();
    this.setMode('play');
    S.showToast(t('toast.layout', { name }), t('toast.undoLayout'), () => this.undo());
  }

  saveMine(name: string) {
    const layout = toSaved(this.strings.specs(), this.W, this.H);
    S.myLayouts.value = [{ id: crypto.randomUUID().slice(0, 8), name, layout }, ...S.myLayouts.value];
    S.showToast(t('toast.saved', { name }));
  }

  private strumAll() {
    void this.initAudio().then(() => {
      const list = [...this.strings.alive].sort((a, b) => a.midi - b.midi);
      list.forEach((s, i) => setTimeout(() => this.play(s, 0.33, 0.4), 260 + i * 70));
    });
  }

  clear() {
    if (!this.strings.alive.length) return;
    this.exitSong(false);
    this.snapshot();
    for (const s of this.strings.alive) this.engine.stop(s.voice);
    this.looper.clear();
    this.strings.killAll(performance.now());
    this.setMode('build');
    S.showToast(t('toast.allRemoved'), t('toast.undo'), () => this.undo());
  }

  undo() {
    if (!this.undoSpecs) return;
    for (const s of this.strings.alive) this.engine.stop(s.voice);
    this.looper.clear();
    this.strings.replace(this.undoSpecs, this.tuning, performance.now());
    this.undoSpecs = null;
    S.toast.value = null;
  }

  setStringInst(id: number, inst: string) {
    const s = this.strings.byId(id);
    if (!s) return;
    this.engine.stop(s.voice);
    s.inst = inst;
    void this.initAudio().then(() => this.play(s, 0.5, 0.35));
  }

  duplicate(id: number) {
    const s = this.strings.byId(id);
    if (!s) return;
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const len = Math.hypot(dx, dy) || 1;
    const off = { x: (-dy / len) * 36, y: (dx / len) * 36 };
    const c = this.strings.add({ a: { x: s.a.x + off.x, y: s.a.y + off.y }, b: { x: s.b.x + off.x, y: s.b.y + off.y }, inst: s.inst }, this.tuning, performance.now());
    if (c) S.selected.value = c.id;
    else S.showToast(t('toast.full'));
  }

  remove(id: number) {
    const s = this.strings.byId(id);
    if (!s) return;
    this.snapshot();
    this.engine.stop(s.voice);
    this.strings.kill(s, performance.now());
    S.selected.value = null;
    S.sheet.value = null;
    S.showToast(t('toast.stringRemoved'), t('toast.undo'), () => this.undo());
  }

  // ---------- Песни ----------

  startSong(id: string) {
    const song = SONGS.find((s) => s.id === id);
    if (!song) return;
    if (!this.songBackup) this.songBackup = { specs: this.strings.specs(), tuning: this.tuning };
    for (const s of this.strings.alive) this.engine.stop(s.voice);
    // Песня строится на всех нотах подряд, чтобы струны попали точно в мелодию.
    S.patch({ scale: 'chrom' });
    this.looper.clear();
    this.strings.replace(songLayout(song.notes, S.settings.value.inst, this.W, this.H), this.tuning, performance.now());
    this.guide = new SongGuide(song);
    this.setMode('play');
    this.syncSong();
    void this.initAudio();
  }

  exitSong(restore = true) {
    if (!this.guide) return;
    this.guide = null;
    S.song.value = null;
    const b = this.songBackup;
    this.songBackup = null;
    if (restore && b) {
      for (const s of this.strings.alive) this.engine.stop(s.voice);
      S.patch({ key: b.tuning.key, scale: b.tuning.scale.id });
      this.looper.clear();
      this.strings.replace(b.specs, this.tuning, performance.now());
    }
  }

  restartSong() {
    if (!this.guide) return;
    this.guide.index = 0;
    this.syncSong();
  }

  private syncSong() {
    const g = this.guide;
    if (!g) return;
    S.song.value = { id: g.song.id, title: g.song.title, index: g.index, total: g.song.notes.length, done: g.done };
  }

  // ---------- Петля ----------

  loopTap() {
    void this.initAudio();
    this.looper.tap(performance.now());
    haptic('mode');
  }

  loopToggle() {
    this.looper.toggle(performance.now());
  }

  loopUndo() {
    this.looper.undo(performance.now());
  }

  loopClear() {
    this.looper.clear();
  }

  // Струна, убранная после записи, в петле молчит.
  private playLoopNote(n: LoopNote) {
    const s = this.strings.byId(n.id);
    if (!s || s.dying) return;
    this.engine.pluck(s.voice, n.inst, n.freq, n.vel, n.pos, n.pan);
    const at = { x: s.a.x + (s.b.x - s.a.x) * n.pos, y: s.a.y + (s.b.y - s.a.y) * n.pos };
    this.ripples.push({ at, t0: performance.now(), rgb: this.rgbOf(n.inst), vel: n.vel * 0.7 });
  }

  private syncLoop() {
    const l = this.looper;
    S.loop.value = { state: l.state, layers: l.layerCount, start: l.start, length: l.length };
    if (l.state === 'playing') S.tip('looped');
  }

  // ---------- Ссылки ----------

  shareUrl(): string {
    const code = encodeLayout(toSaved(this.strings.specs(), this.W, this.H), this.tuning, INSTRUMENT_IDS);
    return `${WEB_URL}?l=${code}`;
  }

  loadFromUrl(url: string): boolean {
    let code: string | null = null;
    try {
      code = new URL(url).searchParams.get('l');
    } catch {
      return false;
    }
    if (!code) return false;
    const d = decodeLayout(code, INSTRUMENT_IDS);
    if (!d) return false;
    this.exitSong(false);
    this.snapshot();
    S.patch({ key: d.key, scale: d.scaleId });
    this.looper.clear();
    this.strings.replace(fromSaved(d.layout, this.W, this.H), this.tuning, performance.now());
    this.setMode('play');
    S.showToast(t('toast.linkLoaded'), this.undoSpecs?.length ? t('toast.undoMine') : undefined, () => this.undo());
    return true;
  }

  // ---------- Запись ----------

  async requestRecording() {
    const r = S.recording.value;
    if (r.state === 'recording') return this.stopRecording();
    if (r.state === 'countdown') return;
    await this.initAudio();
    for (let n = 3; n > 0; n--) {
      S.recording.value = { state: 'countdown', count: n, started: 0 };
      haptic('snap');
      await new Promise((res) => setTimeout(res, 800));
    }
    this.recorder.start(this.engine.recordStream, this.W > this.H, hasAds);
    S.recording.value = { state: 'recording', count: 0, started: performance.now() };
    haptic('mode');
  }

  async stopRecording() {
    if (S.recording.value.state !== 'recording') return;
    S.recording.value = { state: 'idle', count: 0, started: 0 };
    const rec = await this.recorder.stop();
    if (!rec) return;
    const prev = S.lastVideo.value;
    if (prev) URL.revokeObjectURL(prev.url);
    S.lastVideo.value = { blob: rec.blob, ext: rec.ext, url: URL.createObjectURL(rec.blob), clean: rec.clean };
    S.sheet.value = 'preview';
    S.tip('recorded');
  }

  // ---------- Кадр ----------

  rgbOf(inst: string): Rgb {
    if (inst.startsWith(SAMPLE_PREFIX)) return hsl(SAMPLE_HUE, 0.85, 0.66);
    const i = instrumentById(inst);
    return i ? hsl(i.hue, i.sat / 100, 0.64) : hsl(40, 0.8, 0.64);
  }

  private resize() {
    const nw = window.innerWidth;
    const nh = window.innerHeight;
    if (nw !== this.W || nh !== this.H) {
      this.strings.rescale(nw / this.W, nh / this.H);
      this.W = nw;
      this.H = nh;
      this.strings.retuneAll(this.tuning);
    }
    const dpr = window.devicePixelRatio || 1;
    // Бюджет около 2,4 млн пикселей на кадр: на телефонах с экраном 3x не греем GPU зря.
    // Слабому телефону автоподстройка снижает внутреннее разрешение еще сильнее.
    const q = QUALITY[this.quality];
    const scale = Math.min(dpr, 2, Math.sqrt(2.4e6 / (this.W * this.H))) * q;
    this.gl.resize(this.W, this.H, Math.max(0.75, scale));
    this.overlay.resize(this.W, this.H, Math.max(1, Math.min(dpr, 2) * q));
    this.gestures.trash.pos = { x: this.W / 2, y: Math.max(96, this.H * 0.12) };
  }

  // Автоподстройка: если кадры не успевают (меньше 45 в секунду), разрешение картинки
  // снижается на ступень; после 10 секунд с запасом пробует вернуть ступень обратно.
  private adapt(now: number, interval: number) {
    if (document.hidden || interval > 250) return;
    const p = this.perf;
    p.sum += interval;
    if (++p.n < 60) return;
    const avg = p.sum / p.n;
    p.sum = 0;
    p.n = 0;
    if (now - p.changedAt < 3000) return;
    if (avg > SLOW_FRAME_MS && this.quality < QUALITY.length - 1) {
      this.quality++;
      p.good = 0;
    } else if (avg < FAST_FRAME_MS && this.quality > 0 && ++p.good >= 10) {
      this.quality--;
      p.good = 0;
    } else return;
    p.changedAt = now;
    this.resize();
  }

  private videoFit(): VideoFit | null {
    const v = this.tracker.video;
    if (S.camera.value !== 'on' || !v.videoWidth) return null;
    const scale = Math.max(this.W / v.videoWidth, this.H / v.videoHeight);
    return { scale, ox: (this.W - v.videoWidth * scale) / 2, oy: (this.H - v.videoHeight * scale) / 2 };
  }

  // Жесты удержания: ✌ переключает режим, 🤟 ведет петлю, большой палец вверх запускает запись.
  private holdGestures(now: number, hands: HandInput[]): HoldRing[] {
    const rings: HoldRing[] = [];
    const seen = new Set<string>();
    for (const h of hands) {
      if (h.kind !== 'hand' || !h.present || h.grip || !h.landmarks) continue;
      const g = h.gesture === 'victory' || h.gesture === 'thumbs_up' || h.gesture === 'rock' ? h.gesture : 'none';
      seen.add(h.id);
      let st = this.holds.get(h.id);
      if (!st || st.gesture !== g) {
        st = { gesture: g, since: now, fired: false, at: h.landmarks[9] };
        this.holds.set(h.id, st);
      }
      st.at = h.landmarks[9];
      if (g === 'none' || st.fired) continue;
      const need = g === 'victory' ? HOLD_MODE_MS : g === 'rock' ? HOLD_LOOP_MS : HOLD_RECORD_MS;
      const progress = (now - st.since) / need;
      if (progress >= 1) {
        st.fired = true;
        if (g === 'victory') this.setMode(S.mode.value === 'play' ? 'build' : 'play');
        else if (g === 'rock') this.loopTap();
        else void this.requestRecording();
      } else if (progress > 0.2) {
        rings.push({ at: { x: st.at.x, y: st.at.y - 70 }, progress, icon: g === 'victory' ? 'mode' : g === 'rock' ? 'loop' : 'record' });
      }
    }
    for (const id of this.holds.keys()) if (!seen.has(id)) this.holds.delete(id);
    return rings;
  }

  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.adapt(now, now - this.last);
    this.last = now;

    const fit = this.videoFit();
    const inputs: HandInput[] = [];
    if (fit) {
      const v = this.tracker.video;
      const W = this.W;
      inputs.push(...this.tracker.update(now, (x, y) => ({ x: W - (fit.ox + x * v.videoWidth * fit.scale), y: fit.oy + y * v.videoHeight * fit.scale })));
    }
    const ui = S.sheet.value !== null && S.sheet.value !== 'string';
    if (!ui) inputs.push(...this.pointer.update());
    else this.pointer.update();

    const rings = this.holdGestures(now, inputs);
    this.gestures.update(now, dt, inputs);
    this.engine.updateEnv();
    this.strings.sweep(now);
    while (this.ripples.length && now - this.ripples[0].t0 > 800) this.ripples.shift();

    const naming = S.settings.value.naming;
    const bends = new Map(this.gestures.bends.map((b) => [b.id, b]));
    const target = this.guide?.expected ?? null;
    const next = this.guide?.upcoming ?? null;
    const draws: StringDraw[] = [];
    const labels: LabelDraw[] = [];
    let targetId: number | null = null;
    let nextId: number | null = null;

    for (const s of this.strings.list) {
      const env = this.engine.env[s.voice] ?? 0;
      const rgb = this.rgbOf(s.inst);
      const k = s.dying ? 1 - clamp((now - s.dying) / 320, 0, 1) : 1;
      const appear = clamp((now - s.born) / 260, 0, 1);
      const alpha = k * (0.35 + 0.65 * appear);
      const cx = (s.a.x + s.b.x) / 2;
      const cy = (s.a.y + s.b.y) / 2;
      const shrink = s.dying ? 0.4 + 0.6 * k : 1;
      const A = { x: cx + (s.a.x - cx) * shrink, y: cy + (s.a.y - cy) * shrink };
      const B = { x: cx + (s.b.x - cx) * shrink, y: cy + (s.b.y - cy) * shrink };
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const amp = env * clamp(len * 0.03, 2.5, 15);
      const ph = (this.phase.get(s.id) ?? Math.random() * 6) + dt * (6 + 3 * Math.log2(1 + Math.max(0, s.midi - 28) / 12)) * Math.PI * 2;
      this.phase.set(s.id, ph);

      let pts: Float32Array;
      const bend = bends.get(s.id);
      if (bend) {
        pts = new Float32Array([A.x, A.y, A.x + (dx * bend.t) + nx * bend.d, A.y + (dy * bend.t) + ny * bend.d, B.x, B.y]);
      } else {
        const N = 48;
        pts = new Float32Array((N + 1) * 2);
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const off = amp * (Math.sin(Math.PI * u) * Math.cos(ph) + 0.3 * Math.sin(2 * Math.PI * u) * Math.sin(1.73 * ph));
          pts[i * 2] = A.x + dx * u + nx * off;
          pts[i * 2 + 1] = A.y + dy * u + ny * off;
        }
      }
      const isTarget = !s.dying && target !== null && Math.round(s.midi) === target;
      if (isTarget) targetId = s.id;
      if (!s.dying && next !== null && Math.round(s.midi) === next && next !== target) nextId = s.id;
      const lit = s.held ? 0.6 : isTarget ? 0.5 + 0.5 * Math.sin(now / 170) : 0;
      draws.push({ pts, rgb, env, alpha, lit, amp: bend ? 0 : amp });

      const sounding = s.midi + this.engine.transposeOf(s.inst);
      labels.push({ s, a: A, b: B, text: noteLabel(sounding, naming), rgb, alpha, env, big: s.held > 0 && !s.dying && naming !== 'off', cents: noteParts(sounding).cents });
    }
    for (const id of this.phase.keys()) if (!this.strings.byId(id)) this.phase.delete(id);

    this.gl.render({ video: fit ? this.tracker.video : null, fit, look: lookById(S.settings.value.look), time: now / 1000, strings: draws });
    this.overlay.draw({
      now,
      build: S.mode.value === 'build',
      labels,
      hovers: this.gestures.hovers,
      selected: S.selected.value,
      target: targetId,
      next: nextId,
      guides: this.gestures.guides,
      pendings: this.gestures.pendings,
      trash: this.gestures.trash,
      ripples: this.ripples,
      hands: inputs.filter((h) => h.kind === 'hand'),
      rings,
    });
    this.recorder.frame([this.gl.canvas, this.overlay.canvas]);

    const count = this.strings.alive.length;
    if (S.stringCount.value !== count) S.stringCount.value = count;
    if (S.selected.value !== null && !this.strings.byId(S.selected.value)) S.selected.value = null;
    this.persist(now);
  }

  // Набор сохраняется, когда струны отпущены; песня не перетирает свой набор.
  private persist(now: number) {
    if (now < this.saveAt || this.guide || this.strings.alive.some((s) => s.held)) return;
    this.saveAt = now + 500;
    const layout = toSaved(this.strings.specs(), this.W, this.H);
    const key = JSON.stringify(layout);
    if (key === this.lastSaved) return;
    this.lastSaved = key;
    S.savedLayout.value = layout;
  }
}
