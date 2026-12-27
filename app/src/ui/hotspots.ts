// Projected 3D labels ("hotspots") for the machine parts, shown while the anatomy section is exploded.
import * as THREE from 'three';
import type { Kinetic } from '../world/Kinetic';
import { PARTS } from '../content';
import type { PartId } from '../types';

export class Hotspots {
  readonly layer: HTMLElement;
  private items: { id: PartId; el: HTMLButtonElement; pos: THREE.Vector3 }[] = [];
  private v = new THREE.Vector3();
  visible = false;

  constructor(private hippo: Kinetic, private onSelect: (id: PartId) => void) {
    this.layer = document.getElementById('hotspots')!;
    for (const p of PARTS) {
      if (p.id === 'frame' || p.id === 'tail') continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hotspot';
      b.textContent = p.name;
      b.addEventListener('click', () => this.onSelect(p.id));
      this.layer.append(b);
      this.items.push({ id: p.id, el: b, pos: new THREE.Vector3() });
    }
  }

  setShow(on: boolean) {
    this.visible = on;
    if (!on) for (const i of this.items) i.el.classList.remove('show');
  }

  setActive(id: PartId | null) {
    for (const i of this.items) i.el.setAttribute('aria-pressed', String(i.id === id));
  }

  /** minX keeps labels out of the DOM panel; navH keeps them below the fixed navigation bar. */
  update(camera: THREE.Camera, w: number, h: number, exploded: number, minX = 0, navH = 72) {
    if (!this.visible) return;
    for (const it of this.items) {
      this.hippo.anchorWorld(it.id, this.v);
      this.v.project(camera);
      const behind = this.v.z > 1;
      const x = (this.v.x * 0.5 + 0.5) * w;
      const y = (-this.v.y * 0.5 + 0.5) * h;
      const show = !behind && exploded > 0.45 && x > minX + 70 && x < w - 70 && y > navH + 70 && y < h - 40;
      it.el.classList.toggle('show', show);
      if (show) it.el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${(y - 28).toFixed(1)}px)`;
    }
  }
}
