import type { Look } from './looks';
import { t } from '../i18n';

// Кадр: камера через образ, струны со свечением, ореол в несколько проходов размытия, зерно.

export interface VideoFit {
  scale: number;
  ox: number;
  oy: number;
}

export interface StringDraw {
  // Точки вдоль струны в CSS-пикселях: x0, y0, x1, y1, ...
  pts: Float32Array;
  rgb: [number, number, number];
  env: number;
  alpha: number;
  lit: number;
  amp: number;
}

export interface GLFrame {
  video: HTMLVideoElement | null;
  fit: VideoFit | null;
  look: Look;
  time: number;
  strings: StringDraw[];
}

const VS_FULL = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS_BACKGROUND = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D uTex;
uniform bool uHasVideo;
uniform vec4 uMap;
uniform vec3 uShadow, uHigh;
uniform float uDuo, uDim, uContrast, uSat, uAspect;
void main() {
  vec3 c;
  if (uHasVideo) {
    vec2 t = vec2(uMap.x + uMap.y * uv.x, uMap.z + uMap.w * uv.y);
    c = texture(uTex, t).rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 natural = mix(vec3(l), c, uSat);
    vec3 duo = mix(uShadow, uHigh, smoothstep(0.03, 0.92, l));
    c = mix(natural, duo, uDuo);
    c = (c - 0.5) * uContrast + 0.5;
    c *= uDim;
  } else {
    // Черный лак с теплым светом сверху.
    vec2 q = (uv - vec2(0.5, 1.05)) * vec2(uAspect, 1.0);
    float glow = exp(-dot(q, q) * 2.2);
    c = mix(vec3(0.018, 0.017, 0.022), vec3(0.075, 0.062, 0.05), glow);
  }
  vec2 v = (uv - 0.5) * vec2(uAspect, 1.0);
  c *= 1.0 - smoothstep(0.35, 1.05, length(v)) * 0.55;
  o = vec4(max(c, 0.0), 1.0);
}`;

const VS_STRIP = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aNormal;
layout(location = 2) in float aSide;
layout(location = 3) in float aU;
uniform vec2 uRes;
uniform float uHalf;
uniform float uSpindle;
out float vSide;
void main() {
  float w = uHalf * mix(1.0, sin(3.14159 * aU), uSpindle);
  vec2 p = aPos + aNormal * aSide * w;
  vSide = aSide;
  gl_Position = vec4(p / uRes * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const FS_STRIP = `#version 300 es
precision highp float;
in float vSide;
out vec4 o;
uniform vec3 uColor;
uniform float uAlpha, uSharp;
void main() {
  float a = exp(-vSide * vSide * uSharp) * uAlpha;
  o = vec4(uColor * a, a);
}`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec4 s = texture(uTex, uv) * 0.2270270;
  s += (texture(uTex, uv + uDir * 1.3846) + texture(uTex, uv - uDir * 1.3846)) * 0.3162162;
  s += (texture(uTex, uv + uDir * 3.2308) + texture(uTex, uv - uDir * 3.2308)) * 0.0702703;
  o = s;
}`;

const FS_COMPOSE = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D uScene, uBloomA, uBloomB;
uniform float uBloom, uGrain, uTime;
uniform vec2 uRes;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec3 c = texture(uScene, uv).rgb;
  vec3 b = texture(uBloomA, uv).rgb * 0.9 + texture(uBloomB, uv).rgb * 0.7;
  c += b * uBloom;
  c = c / (1.0 + max(c - 0.85, 0.0));
  float n = hash(floor(uv * uRes / 1.5) + fract(uTime) * 91.7) - 0.5;
  c += n * uGrain;
  o = vec4(c, 1.0);
}`;

interface Target {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export class GLRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private progBg: WebGLProgram;
  private progStrip: WebGLProgram;
  private progBlur: WebGLProgram;
  private progCompose: WebGLProgram;
  private videoTex: WebGLTexture;
  private vao: WebGLVertexArrayObject;
  private vbo: WebGLBuffer;
  private empty: WebGLVertexArrayObject;
  private scene!: Target;
  private glow!: Target;
  private a1!: Target;
  private a2!: Target;
  private b1!: Target;
  private b2!: Target;
  private w = 1;
  private h = 1;
  private uni = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private stripData = new Float32Array(0);
  private videoTime = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error(t('err.webgl'));
    this.gl = gl;
    this.progBg = this.program(VS_FULL, FS_BACKGROUND);
    this.progStrip = this.program(VS_STRIP, FS_STRIP);
    this.progBlur = this.program(VS_FULL, FS_BLUR);
    this.progCompose = this.program(VS_FULL, FS_COMPOSE);
    this.videoTex = this.texture();
    this.empty = gl.createVertexArray()!;
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const stride = 6 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 20);
    gl.bindVertexArray(null);
  }

  resize(w: number, h: number, scale: number) {
    this.w = w;
    this.h = h;
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    for (const t of [this.scene, this.glow, this.a1, this.a2, this.b1, this.b2]) {
      if (!t) continue;
      this.gl.deleteFramebuffer(t.fb);
      this.gl.deleteTexture(t.tex);
    }
    this.scene = this.target(pw, ph);
    this.glow = this.target(pw >> 1, ph >> 1);
    this.a1 = this.target(pw >> 2, ph >> 2);
    this.a2 = this.target(pw >> 2, ph >> 2);
    this.b1 = this.target(pw >> 3, ph >> 3);
    this.b2 = this.target(pw >> 3, ph >> 3);
  }

  render(f: GLFrame) {
    const gl = this.gl;
    const L = f.look;
    const hasVideo = !!(f.video && f.fit && f.video.readyState >= 2 && f.video.videoWidth);

    // 1. Фон: камера через образ или черный лак.
    this.bind(this.scene);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progBg);
    gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    if (hasVideo) {
      const v = f.video!;
      // Кадр камеры копируется в видеокарту, только когда он новый: камера дает 30 кадров, экран больше.
      if (v.currentTime !== this.videoTime) {
        this.videoTime = v.currentTime;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
      }
      const { scale, ox, oy } = f.fit!;
      const vw = v.videoWidth * scale;
      const vh = v.videoHeight * scale;
      // Камера зеркалится, как в зеркале: точка экрана x берет пиксель видео справа налево.
      this.set4(this.progBg, 'uMap', (this.w - ox) / vw, -this.w / vw, (this.h - oy) / vh, -this.h / vh);
    }
    this.set1i(this.progBg, 'uTex', 0);
    this.set1i(this.progBg, 'uHasVideo', hasVideo ? 1 : 0);
    this.set3(this.progBg, 'uShadow', L.shadow);
    this.set3(this.progBg, 'uHigh', L.highlight);
    this.set1(this.progBg, 'uDuo', L.duo);
    this.set1(this.progBg, 'uDim', L.dim);
    this.set1(this.progBg, 'uContrast', L.contrast);
    this.set1(this.progBg, 'uSat', L.saturation);
    this.set1(this.progBg, 'uAspect', this.w / this.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Струны: тонкая сердцевина и мягкий ореол прямо в сцену.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.progStrip);
    gl.bindVertexArray(this.vao);
    this.set2(this.progStrip, 'uRes', this.w, this.h);
    for (const s of f.strings) {
      this.upload(s.pts);
      const n = s.pts.length;
      const white: [number, number, number] = [0.5 + 0.5 * s.rgb[0], 0.5 + 0.5 * s.rgb[1], 0.5 + 0.5 * s.rgb[2]];
      if (s.amp > 0.6) this.strip(n, s.amp * 1.15, 1, s.rgb, 0.1 * s.env * s.alpha, 1.2);
      this.strip(n, 7 + 3 * s.env, 0, s.rgb, (0.14 + 0.32 * s.env + 0.2 * s.lit) * s.alpha, 2.5);
      this.strip(n, 1.6 + 0.6 * s.env, 0, white, (0.9 + 0.1 * s.env) * s.alpha, 2.2);
    }

    // 3. Источник свечения в половинном разрешении.
    this.bind(this.glow);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const s of f.strings) {
      this.upload(s.pts);
      this.strip(s.pts.length, 6 + 10 * s.env, 0, s.rgb, (0.35 + 0.9 * s.env + 0.4 * s.lit) * s.alpha, 2);
    }

    // 4. Ореол: два масштаба размытия, узкий и широкий.
    gl.disable(gl.BLEND);
    this.blur(this.glow, this.a1, this.a2);
    this.blur(this.a2, this.b1, this.b2);

    // 5. Сборка кадра.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.progCompose);
    gl.bindVertexArray(this.empty);
    this.tex(0, this.scene.tex, this.progCompose, 'uScene');
    this.tex(1, this.a2.tex, this.progCompose, 'uBloomA');
    this.tex(2, this.b2.tex, this.progCompose, 'uBloomB');
    this.set1(this.progCompose, 'uBloom', L.bloom);
    this.set1(this.progCompose, 'uGrain', hasVideo ? L.grain : L.grain * 0.5);
    this.set1(this.progCompose, 'uTime', f.time);
    this.set2(this.progCompose, 'uRes', this.canvas.width, this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private blur(src: Target, mid: Target, dst: Target) {
    const gl = this.gl;
    gl.useProgram(this.progBlur);
    gl.bindVertexArray(this.empty);
    this.bind(mid);
    this.tex(0, src.tex, this.progBlur, 'uTex');
    this.set2(this.progBlur, 'uDir', 1 / mid.w, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.bind(dst);
    this.tex(0, mid.tex, this.progBlur, 'uTex');
    this.set2(this.progBlur, 'uDir', 0, 1 / dst.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Полоса вдоль ломаной: на каждую точку две вершины по нормали.
  private upload(pts: Float32Array) {
    const n = pts.length / 2;
    const need = n * 2 * 6;
    if (this.stripData.length < need) this.stripData = new Float32Array(need);
    const d = this.stripData;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(n - 1, i + 1);
      let tx = pts[i1 * 2] - pts[i0 * 2];
      let ty = pts[i1 * 2 + 1] - pts[i0 * 2 + 1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const u = n > 1 ? i / (n - 1) : 0;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 6;
        d[o] = pts[i * 2];
        d[o + 1] = pts[i * 2 + 1];
        d[o + 2] = -ty;
        d[o + 3] = tx;
        d[o + 4] = k ? 1 : -1;
        d[o + 5] = u;
      }
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, need), gl.DYNAMIC_DRAW);
  }

  private strip(ptsLen: number, half: number, spindle: number, rgb: [number, number, number], alpha: number, sharp: number) {
    const gl = this.gl;
    const p = this.progStrip;
    this.set1(p, 'uHalf', half);
    this.set1(p, 'uSpindle', spindle);
    this.set3(p, 'uColor', rgb);
    this.set1(p, 'uAlpha', Math.min(1, alpha));
    this.set1(p, 'uSharp', sharp);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, ptsLen);
  }

  private bind(t: Target) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, t.fb);
    this.gl.viewport(0, 0, t.w, t.h);
  }

  private tex(unit: number, tex: WebGLTexture, prog: WebGLProgram, name: string) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    this.set1i(prog, name, unit);
  }

  private texture(): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  }

  private target(w: number, h: number): Target {
    const gl = this.gl;
    const tex = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, Math.max(1, w), Math.max(1, h), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w: Math.max(1, w), h: Math.max(1, h) };
  }

  private program(vs: string, fs: string): WebGLProgram {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    return p;
  }

  private loc(p: WebGLProgram, name: string) {
    let m = this.uni.get(p);
    if (!m) {
      m = new Map();
      this.uni.set(p, m);
    }
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name));
    return m.get(name)!;
  }

  private set1(p: WebGLProgram, n: string, v: number) {
    this.gl.uniform1f(this.loc(p, n), v);
  }
  private set1i(p: WebGLProgram, n: string, v: number) {
    this.gl.uniform1i(this.loc(p, n), v);
  }
  private set2(p: WebGLProgram, n: string, a: number, b: number) {
    this.gl.uniform2f(this.loc(p, n), a, b);
  }
  private set3(p: WebGLProgram, n: string, v: [number, number, number]) {
    this.gl.uniform3f(this.loc(p, n), v[0], v[1], v[2]);
  }
  private set4(p: WebGLProgram, n: string, a: number, b: number, c: number, d: number) {
    this.gl.uniform4f(this.loc(p, n), a, b, c, d);
  }
}
