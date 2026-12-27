// Section props with real geometry: the ROI funnel bars, the journey stations and the quotation scale
// whose titanium blocks stack (with spring dynamics) as services are selected.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Materials } from './materials';
import { DisplayTexture, makePhaseLabel } from './textures';
import { damp } from '../core/math';

const BAR_LABELS = ['Impressions', 'Clicks', 'Conversions', 'Revenue', 'ROAS'];

export class RoiBars {
  readonly group = new THREE.Group();
  private bars: { bar: THREE.Mesh; cap: THREE.Mesh; target: number; h: number }[] = [];

  constructor(M: Materials) {
    this.group.position.set(3.5, 0, 1.6);
    this.group.rotation.y = -0.35;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 0.7), M.dark);
    rail.position.set(1.05, 0.04, 0);
    rail.receiveShadow = true;
    this.group.add(rail);
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new RoundedBoxGeometry(0.36, 1, 0.5, 3, 0.04), M.shell);
      bar.position.set(i * 0.5, 0.5, 0);
      bar.castShadow = true;
      bar.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.44), M.glow);
      cap.position.set(i * 0.5, 1, 0);
      this.group.add(bar, cap);
      this.bars.push({ bar, cap, target: 1, h: 1 });
    }
  }

  /** Heights as ratios relative to the default planning scenario (1 = default). */
  setRatios(ratios: number[]) {
    this.bars.forEach((b, i) => (b.target = Math.max(0.15, Math.min(3.2, ratios[i] ?? 1))));
  }

  update(dt: number) {
    this.bars.forEach((b) => {
      b.h = damp(b.h, Math.sqrt(b.target) * 1.1, 5, dt);
      b.bar.scale.y = b.h;
      b.bar.position.y = 0.08 + b.h / 2;
      b.cap.position.y = 0.08 + b.h + 0.02;
    });
  }
}

export class Stations {
  readonly group = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  private blocks: THREE.Mesh[] = [];
  private lit = 0;
  private pulse = 0;

  constructor(M: Materials) {
    this.group.position.set(-3.6, 0, 0.4);
    this.group.rotation.y = 0.55;
    const track = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.06, 0.9), M.dark);
    track.position.set(0, 0.03, 0);
    track.receiveShadow = true;
    this.group.add(track);
    const names = ['Foundation', 'Build', 'Scale'];
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 2.3;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.72, 0.5, 36), M.shell);
      base.position.set(x, 0.28, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 48), M.glow.clone());
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.54, 0);
      const label = new THREE.MeshStandardMaterial({ map: makePhaseLabel(`0${i + 1}`, names[i]), roughness: 0.6, metalness: 0.2 });
      const block = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.7), [M.dark, M.dark, M.dark, M.dark, label, M.dark]);
      block.position.set(x, 0.82, 0);
      block.castShadow = true;
      this.group.add(base, ring, block);
      this.rings.push(ring);
      this.blocks.push(block);
    }
  }

  /** Light stations in sequence (0..3). */
  setLit(n: number) {
    if (n !== this.lit) {
      this.lit = n;
      this.pulse = 1;
    }
  }

  update(dt: number, t: number) {
    this.pulse = Math.max(0, this.pulse - dt);
    this.rings.forEach((r, i) => {
      const m = r.material as THREE.MeshStandardMaterial;
      const on = i < this.lit;
      const target = on ? 2.2 + Math.sin(t * 2 + i) * 0.4 : 0.15;
      m.emissiveIntensity = damp(m.emissiveIntensity, target, 4, dt);
      m.color.set(on ? 0xff5a1a : 0x3a3b3f);
    });
    this.blocks.forEach((b, i) => {
      const lift = i < this.lit ? 0.08 : 0;
      b.position.y = damp(b.position.y, 0.82 + lift + (i === this.lit - 1 ? this.pulse * 0.25 : 0), 6, dt);
    });
  }
}

interface ScaleBlock {
  mesh: THREE.Mesh;
  y: number;
  vy: number;
  target: number;
}

export class QuoteScale {
  readonly group = new THREE.Group();
  readonly display: DisplayTexture;
  private blocks: ScaleBlock[] = [];
  private pool: THREE.Mesh[] = [];
  private tierH = 0.5;

  constructor(private M: Materials) {
    this.group.position.set(3.9, 0, -3.7);
    this.group.rotation.y = 0.75;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.32, 48), M.dark);
    base.position.y = 0.16;
    base.castShadow = true;
    base.receiveShadow = true;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.1, 48), M.shell);
    plate.position.y = 0.37;
    plate.castShadow = true;
    plate.receiveShadow = true;
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), M.dark);
    column.position.set(-1.9, 1.3, -0.6);
    this.display = new DisplayTexture(512, 192);
    const screenMat = new THREE.MeshStandardMaterial({ map: this.display.texture, emissive: 0xffffff, emissiveMap: this.display.texture, emissiveIntensity: 0.9, roughness: 0.4 });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.66, 0.08), [M.dark, M.dark, M.dark, M.dark, screenMat, M.dark]);
    screen.position.set(-1.9, 2.45, -0.6);
    screen.rotation.y = 0.35;
    this.group.add(base, plate, column, screen);
  }

  /** Each selected line becomes one block; count = number of lines, tier scales the block height. */
  setQuote(count: number, tier: 'essential' | 'advanced' | 'heavyweight', totalLabel: string) {
    this.tierH = tier === 'essential' ? 0.42 : tier === 'advanced' ? 0.55 : 0.68;
    while (this.pool.length < count) {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(1.25, 1, 0.85, 3, 0.05), this.M.shell);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push(mesh);
    }
    this.blocks = this.pool.slice(0, count).map((mesh, i) => {
      const existing = this.blocks.find((b) => b.mesh === mesh);
      mesh.visible = true;
      return { mesh, y: existing ? existing.y : 3 + i * 0.6, vy: existing ? existing.vy : 0, target: 0.42 + (i + 0.5) * this.tierH };
    });
    this.pool.slice(count).forEach((m) => (m.visible = false));
    this.display.draw(totalLabel, 'PER MONTH · INDICATIVE');
  }

  update(dt: number) {
    for (const b of this.blocks) {
      // critically-damped-ish spring with a bounce
      const k = 60;
      const c = 7;
      const ay = (b.target - b.y) * k - b.vy * c;
      b.vy += ay * dt;
      b.y += b.vy * dt;
      b.mesh.position.y = b.y;
      b.mesh.scale.y = this.tierH;
      const wob = Math.min(0.04, Math.abs(b.vy) * 0.004);
      b.mesh.rotation.y = Math.sin(b.y * 3) * wob;
    }
  }
}
