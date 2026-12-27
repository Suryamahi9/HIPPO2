// Procedurally generated textures (no external image assets): brushed-metal roughness/normal maps,
// surface smudges, a studio floor grid, soft contact-shadow blobs, case posters and nameplates.
import * as THREE from 'three';

function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4) {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * valueNoise(x * f, y * f);
    f *= 2.1;
    amp *= 0.5;
  }
  return v;
}

export interface BrushedMaps {
  roughness: THREE.DataTexture;
  normal: THREE.DataTexture;
  smudge: THREE.DataTexture;
}

/** Anisotropic brushed-metal maps: streaks along U, fine noise across V, sparse scratches. */
export function makeBrushedMaps(size = 1024): BrushedMaps {
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const smudge = new Uint8Array(size * size * 4);
  const rnd = mulberry(7);
  // Sparse scratches: short random strokes.
  const scratches: { x: number; y: number; len: number; ang: number; w: number }[] = [];
  for (let i = 0; i < 180; i++) {
    scratches.push({ x: rnd() * size, y: rnd() * size, len: 30 + rnd() * 220, ang: (rnd() - 0.5) * 0.25, w: 1 + rnd() * 1.5 });
  }
  for (let y = 0; y < size; y++) {
    const rowBase = hash2(1, y) * 0.35 + hash2(2, y) * 0.2;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      // Long streaks: noise stretched heavily along X.
      const streak = fbm(x / 90 + rowBase * 3, y / 1.6, 3);
      const fine = hash2(x * 3.1, y * 7.3) * 0.35;
      const h = streak * 0.8 + fine * 0.2;
      height[i] = h;
      const r = 0.3 + h * 0.3; // roughness 0.30 .. 0.60
      const rv = Math.round(r * 255);
      rough[i * 4] = rv;
      rough[i * 4 + 1] = rv;
      rough[i * 4 + 2] = rv;
      rough[i * 4 + 3] = 255;
      const s = fbm(x / 220 + 10, y / 220 + 20, 4);
      const sv = Math.round(s * 255);
      smudge[i * 4] = sv;
      smudge[i * 4 + 1] = sv;
      smudge[i * 4 + 2] = sv;
      smudge[i * 4 + 3] = 255;
    }
  }
  // Scratches into height + roughness.
  for (const sc of scratches) {
    const steps = Math.round(sc.len);
    for (let s = 0; s < steps; s++) {
      const px = Math.round(sc.x + Math.cos(sc.ang) * s);
      const py = Math.round(sc.y + Math.sin(sc.ang) * s + (hash2(s, sc.x) - 0.5) * 0.8);
      const xx = ((px % size) + size) % size;
      const yy = ((py % size) + size) % size;
      for (let w = 0; w < sc.w; w++) {
        const idx = (((yy + w) % size) * size + xx);
        height[idx] = Math.min(1, height[idx] + 0.35);
        rough[idx * 4] = Math.min(255, rough[idx * 4] + 60);
        rough[idx * 4 + 1] = rough[idx * 4];
        rough[idx * 4 + 2] = rough[idx * 4];
      }
    }
  }
  // Normal map from height (finite differences, wrap-around).
  const normal = new Uint8Array(size * size * 4);
  const strength = 2.2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const hl = height[y * size + ((x - 1 + size) % size)];
      const hr = height[y * size + ((x + 1) % size)];
      const hd = height[((y - 1 + size) % size) * size + x];
      const hu = height[((y + 1) % size) * size + x];
      const nx = (hl - hr) * strength;
      const ny = (hd - hu) * strength * 0.35; // streaks run along X so cross-grain slope is softened
      const nz = 1;
      const len = Math.hypot(nx, ny, nz);
      normal[i * 4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      normal[i * 4 + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      normal[i * 4 + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normal[i * 4 + 3] = 255;
    }
  }
  const mk = (data: Uint8Array, srgb = false) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { roughness: mk(rough), normal: mk(normal), smudge: mk(smudge) };
}

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dark studio floor with a subtle 1 m grid; tiles every 4 m. Returns map + roughness map. */
export function makeFloorMaps(size = 1024): { map: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rnd = mulberry(11);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = fbm(x / 64, y / 64, 3) * 6 + rnd() * 3;
      img.data[i] = 9 + n;
      img.data[i + 1] = 9 + n;
      img.data[i + 2] = 10 + n;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const cell = size / 4;
  ctx.strokeStyle = 'rgba(201,204,209,0.10)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
    ctx.stroke();
  }
  // Tile boundary brighter.
  ctx.strokeStyle = 'rgba(201,204,209,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const rc = document.createElement('canvas');
  rc.width = rc.height = 256;
  const rctx = rc.getContext('2d')!;
  const rimg = rctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const v = 110 + fbm(x / 30, y / 30, 3) * 80;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = v;
      rimg.data[i + 3] = 255;
    }
  }
  rctx.putImageData(rimg, 0, 0);
  const roughness = new THREE.CanvasTexture(rc);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  return { map, roughness };
}

/** Radial soft shadow blob used for contact shadows under heavy objects. */
export function makeBlobTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export const DISPLAY_FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
export const MONO_FONT = '"SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/** Typographic case poster rendered on canvas (placeholder artwork for the 3D gallery slabs). */
export function makePoster(title: string, client: string, sector: string, index: number, accent: string) {
  const w = 1024;
  const h = 1280;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  // Warm ivory print stock with ink type: the slab reads as a lit physical object in a dark hangar.
  const paper = ctx.createLinearGradient(0, 0, w, h);
  paper.addColorStop(0, '#f4eee2');
  paper.addColorStop(1, '#d6cdbd');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  // Titanium band
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#6b6f75');
  g.addColorStop(0.5, '#d9dce1');
  g.addColorStop(1, '#5f6369');
  ctx.fillStyle = g;
  ctx.fillRect(80, 150, w - 160, 14);
  // Big index numeral
  ctx.fillStyle = '#15161a';
  ctx.font = `900 460px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(String(index + 1).padStart(2, '0'), 60, 170);
  // Accent block
  ctx.fillStyle = accent;
  ctx.fillRect(80, 690, 180, 180);
  // Client + title
  ctx.fillStyle = '#15161a';
  ctx.font = `700 86px ${DISPLAY_FONT}`;
  ctx.fillText(client.toUpperCase(), 80, 920);
  ctx.fillStyle = 'rgba(21,22,26,0.74)';
  ctx.font = `400 44px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'top';
  wrapText(ctx, title, 80, 1030, w - 160, 54);
  ctx.fillStyle = 'rgba(21,22,26,0.56)';
  ctx.font = `500 28px ${MONO_FONT}`;
  ctx.fillText(sector.toUpperCase(), 80, 1180);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

/** Small engraved nameplate texture. */
export function makeNameplate(text: string, sub: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1a1b1e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = 'rgba(201,204,209,0.5)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#f4eee3';
  ctx.font = `800 58px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 28, 50);
  ctx.fillStyle = 'rgba(255,90,26,0.9)';
  ctx.font = `500 30px ${MONO_FONT}`;
  ctx.fillText(sub, 30, 98);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Canvas display for the quote scale (updated in place when the quote changes). */
export class DisplayTexture {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  constructor(w = 512, h = 192) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw('€0', 'PER MONTH');
  }
  draw(value: string, label: string) {
    const { ctx, canvas } = this;
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ff5a1a';
    ctx.font = `800 92px ${MONO_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, 28, 82);
    ctx.fillStyle = 'rgba(244,238,227,0.7)';
    ctx.font = `600 30px ${MONO_FONT}`;
    ctx.fillText(label, 30, 152);
    this.texture.needsUpdate = true;
  }
}

/** Phase numeral plates for the journey stations. */
export function makePhaseLabel(numeral: string, label: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15161a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#f4eee3';
  ctx.font = `900 150px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(numeral, 36, 118);
  ctx.fillStyle = 'rgba(244,238,227,0.75)';
  ctx.font = `700 40px ${DISPLAY_FONT}`;
  ctx.fillText(label.toUpperCase(), 36, 212);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
