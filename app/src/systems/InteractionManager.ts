// Interaction management: pointer → world projection, drag-to-explore camera orbit, hover + click
// raycasting against interactive 3D objects, and the cursor-following studio light.
import * as THREE from 'three';
import type { CameraChoreographer } from './CameraChoreographer';
import type { Environment } from '../world/Environment';
import type { PartId } from '../types';
import { clamp } from '../core/math';

export type Pick =
  | { kind: 'part'; part: PartId }
  | { kind: 'gallery'; index: number }
  | null;

export class InteractionManager {
  readonly pointerNdc = new THREE.Vector2(-10, -10);
  readonly pointerWorld = new THREE.Vector3(0, 1.6, 3);
  pointerClient = { x: 0, y: 0 };
  cursorActive = false;
  pointerPresent = false;
  dragging = false;
  hovered: Pick = null;
  onPick: (p: Exclude<Pick, null>) => void = () => {};
  onDrag: (dx: number, dy: number) => void = () => {};
  onDragState: (dragging: boolean) => void = () => {};
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane();
  private camDir = new THREE.Vector3();
  private down: { x: number; y: number; t: number; pointerId: number } | null = null;
  private last = { x: 0, y: 0 };
  private moved = 0;
  private dirty = true;
  private lastMoveT = 0;
  private galleryMode = false;

  constructor(private canvas: HTMLCanvasElement, private camera: THREE.PerspectiveCamera, private choreographer: CameraChoreographer, private env: Environment, private targets: () => THREE.Object3D[]) {
    canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', () => (this.cursorActive = false));
    document.documentElement.addEventListener('pointerleave', () => { this.pointerPresent = false; });
    window.addEventListener('blur', () => {
      this.pointerPresent = false;
      this.onDragState(false);
    });
  }

  setGalleryMode(on: boolean) {
    this.galleryMode = on;
  }

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // A touch tap can arrive without a preceding pointermove.
    this.pointerPresent = true;
    this.pointerNdc.set(2 * e.clientX / window.innerWidth - 1, 1 - 2 * e.clientY / window.innerHeight);
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), pointerId: e.pointerId };
    this.last = { x: e.clientX, y: e.clientY };
    this.moved = 0;
    this.canvas.setPointerCapture?.(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    this.pointerPresent = true;
    const now = performance.now();
    this.pointerClient.x = e.clientX;
    this.pointerClient.y = e.clientY;
    this.pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.cursorActive = true;
    this.lastMoveT = now;
    this.dirty = true;
    if (this.down && e.pointerId === this.down.pointerId) {
      if (e.pointerType === 'touch' && !this.dragging &&
          Math.abs(e.clientY - this.down.y) > Math.abs(e.clientX - this.down.x)) return;
      const dx = e.clientX - this.last.x;
      const dy = e.clientY - this.last.y;
      this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.moved > 6) {
        if (!this.dragging) {
          this.dragging = true;
          this.onDragState(true);
        }
        this.choreographer.orbit.yaw -= dx * 0.0045;
        this.choreographer.orbit.pitch = clamp(this.choreographer.orbit.pitch + dy * 0.0025, -0.5, 0.5);
        this.onDrag(dx, dy);
      }
      this.last = { x: e.clientX, y: e.clientY };
    }
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.type === 'pointercancel') this.pointerPresent = false;
    if (!this.down || e.pointerId !== this.down.pointerId) return;
    const dt = performance.now() - this.down.t;
    if (e.type !== 'pointercancel' && !this.dragging && this.moved <= 6 && dt < 700) {
      const hit = this.pick();
      if (hit) this.onPick(hit);
    }
    this.down = null;
    if (this.dragging) {
      this.dragging = false;
      this.onDragState(false);
    }
  };

  private pick(): Pick {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.targets(), false);
    for (const h of hits) {
      const o = h.object;
      if (o.userData.caseIndex !== undefined) return { kind: 'gallery', index: o.userData.caseIndex as number };
      const part = o.userData.part as PartId | undefined;
      if (!part) continue;
      return { kind: 'part', part };
    }
    return null;
  }


  update(dt: number, t: number) {
    // Pointer → world on a camera-facing plane through the current look target.
    this.camera.getWorldDirection(this.camDir);
    this.plane.setFromNormalAndCoplanarPoint(this.camDir, this.choreographer.lookTarget());
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.plane, new THREE.Vector3());
    if (hit) this.pointerWorld.copy(hit);
    if (t * 1000 - this.lastMoveT > 3200) this.cursorActive = false;

    // Cursor-following studio light.
    const l = this.env.cursorLight;
    l.position.x += (this.pointerWorld.x - l.position.x) * (1 - Math.exp(-dt * 6));
    l.position.z += (this.pointerWorld.z + 1.2 - l.position.z) * (1 - Math.exp(-dt * 6));
    l.position.y += (Math.max(1.2, this.pointerWorld.y + 1.6) - l.position.y) * (1 - Math.exp(-dt * 6));

    // Hover raycast (only when the pointer moved).
    if (this.dirty && !this.dragging) {
      this.dirty = false;
      const hitPick = this.galleryMode ? this.pick() : this.pick();
      this.hovered = hitPick;
      this.canvas.style.cursor = hitPick ? 'pointer' : this.galleryMode ? 'grab' : 'grab';
    }
    if (this.dragging) this.canvas.style.cursor = 'grabbing';
  }
}
