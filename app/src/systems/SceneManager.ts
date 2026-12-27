// Scene management: renderer, camera, the frame loop, resize handling and visibility pausing.
import * as THREE from 'three';
import type { QualityTier } from '../types';

export interface Updatable {
  update(dt: number, t: number): void;
}

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly updatables: Updatable[] = [];
  readonly canvas: HTMLCanvasElement;
  width = 1;
  height = 1;
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  onResize: (() => void)[] = [];
  /** Render hook set by the post-processing system. */
  renderFn: (dt: number) => void = () => {
    this.renderer.render(this.scene, this.camera);
  };
  frame = 0;

  constructor(canvas: HTMLCanvasElement, private readonly tier: QualityTier = 'high') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // tone mapping is applied by the post-processing chain
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was removed in three r187
    r.setClearColor(0x070708, 1);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160);
    this.camera.position.set(4, 2, 8);
    this.resize();
    const touch = matchMedia('(pointer: coarse)').matches;
    let pendingResize: number | undefined;
    window.addEventListener('resize', () => {
      window.clearTimeout(pendingResize);
      if (innerWidth === this.width && innerHeight === this.height) return;
      // Browser chrome animates during a swipe. Allocate render targets once it settles.
      if (touch && innerWidth === this.width) {
        pendingResize = window.setTimeout(() => this.resize(), 200);
      } else this.resize();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop();
      else this.start();
    });
  }

  add(u: Updatable) {
    this.updatables.push(u);
    return u;
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.width = w;
    this.height = h;
    // Fit UHD in either orientation without stretching the CSS viewport.
    const long = Math.max(w, h);
    const short = Math.min(w, h);
    const limit = this.renderer.capabilities.maxTextureSize;
    const target = this.tier === 'high'
      ? Math.min(3840 / long, 2160 / short)
      : Math.min(window.devicePixelRatio || 1, this.tier === 'medium' ? 1.5 : 1);
    this.renderer.setDrawingBufferSize(w, h, Math.min(target, limit / long));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const fn of this.onResize) fn();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.0001, (now - this.last) / 1000));
      this.last = now;
      this.time += dt;
      this.frame++;
      for (const u of this.updatables) u.update(dt, this.time);
      this.renderFn(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Test harness: simulate n fixed-step updates (no rendering), then render one frame. */
  step(n: number, dt = 1 / 30) {
    for (let i = 0; i < n; i++) {
      this.time += dt;
      this.frame++;
      for (const u of this.updatables) u.update(dt, this.time);
    }
    this.renderFn(dt);
  }

  get isRunning() {
    return this.running;
  }

  /** Average luminance sanity check used by the test harness (reads a few pixels back). */
  probe(): number[] {
    const gl = this.renderer.getContext();
    const px = new Uint8Array(4 * 9);
    let i = 0;
    const out: number[] = [];
    for (const [fx, fy] of [
      [0.25, 0.25],
      [0.5, 0.5],
      [0.75, 0.75],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.5, 0.25],
      [0.25, 0.5],
      [0.75, 0.5],
      [0.5, 0.75],
    ]) {
      gl.readPixels(Math.floor(gl.drawingBufferWidth * fx), Math.floor(gl.drawingBufferHeight * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px, i);
      i += 4;
    }
    for (let k = 0; k < 9; k++) out.push(Math.round(px[k * 4] * 0.2126 + px[k * 4 + 1] * 0.7152 + px[k * 4 + 2] * 0.0722));
    return out;
  }
}
