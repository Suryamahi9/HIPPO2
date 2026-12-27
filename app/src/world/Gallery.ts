// Interactive 3D portfolio: six framed case slabs on a turntable ring. Drag rotates the ring with
// inertia; selecting a case pulls its slab toward the centre and dims the others.
import * as THREE from 'three';
import type { Materials } from './materials';
import type { CaseStudy } from '../content';
import { damp, dampAngle } from '../core/math';

export class Gallery {
  readonly group = new THREE.Group();
  readonly slabs: { mesh: THREE.Group; frame: THREE.Mesh; face: THREE.Mesh; base: THREE.Mesh; angle: number; radius: number; targetRadius: number }[] = [];
  readonly targets: THREE.Object3D[] = [];
  rotation = 0;
  velocity = 0;
  selected = -1;
  dragging = false;
  private lastT = 0;

  constructor(private M: Materials, cases: CaseStudy[], posters: THREE.Texture[], makePosterMat: (tex: THREE.Texture, dim: boolean) => THREE.MeshStandardMaterial) {
    this.group.position.set(30, 0, 0);
    const track = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.06, 10, 120), M.dark);
    track.rotation.x = Math.PI / 2;
    track.position.y = 0.04;
    this.group.add(track);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.14, 48), M.dark);
    hub.position.y = 0.07;
    hub.receiveShadow = true;
    this.group.add(hub);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.035, 8, 64), M.glow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    this.group.add(ring);
    const n = cases.length;
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2;
      const g = new THREE.Group();
      const radius = 6.2;
      g.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      g.lookAt(0, 0, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.7, 0.16), M.shell);
      frame.position.y = 2.05;
      frame.castShadow = true;
      frame.receiveShadow = true;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.25), makePosterMat(posters[i], false));
      face.position.set(0, 2.05, 0.085);
      face.userData.caseIndex = i;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.25, 0.02), M.dark);
      back.position.set(0, 2.05, -0.09);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), M.dark);
      base.position.y = 0.25;
      base.castShadow = true;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), M.chrome);
      neck.position.y = 0.5;
      g.add(frame, face, back, base, neck);
      this.group.add(g);
      this.targets.push(face, frame);
      this.slabs.push({ mesh: g, frame, face, base, angle, radius, targetRadius: radius });
    }
  }

  drag(dx: number) {
    // dx in CSS pixels → angular velocity (rad/s); a 300px flick spins the ring about a quarter turn.
    this.velocity += dx * 0.012;
    this.dragging = true;
    this.snapping = false;
  }

  private targetRot = 0;
  private snapping = false;

  select(i: number) {
    this.selected = i;
    this.slabs.forEach((s, k) => (s.targetRadius = k === i ? 4.9 : 6.2));
    // Bring the chosen slab in front of the camera (world +x) along the shortest arc.
    if (i >= 0) {
      const twoPi = Math.PI * 2;
      const delta = (((this.slabs[i].angle - this.rotation) % twoPi) + twoPi + Math.PI) % twoPi - Math.PI;
      this.targetRot = this.rotation + delta;
      this.snapping = true;
    } else {
      this.snapping = false;
    }
  }

  update(dt: number, t: number, active: boolean) {
    if (!active) return;
    if (this.snapping) {
      this.velocity = 0;
      this.rotation = damp(this.rotation, this.targetRot, 4, dt);
      if (Math.abs(this.targetRot - this.rotation) < 0.002) {
        this.rotation = this.targetRot;
        this.snapping = false;
      }
    } else {
      // Gentle idle drift (rad/s) plus whatever momentum the last drag left behind.
      if (!this.dragging) this.velocity = damp(this.velocity, Math.sin(t * 0.21) * 0.05, 1.5, dt);
      this.rotation += this.velocity * dt;
      if (!this.dragging) this.velocity *= Math.exp(-dt * 1.6);
    }
    this.dragging = false;
    const cx = this.group.position.x;
    this.group.rotation.y = this.rotation;
    for (let i = 0; i < this.slabs.length; i++) {
      const s = this.slabs[i];
      s.radius = damp(s.radius, s.targetRadius, 3, dt);
      s.mesh.position.set(Math.cos(s.angle) * s.radius, 0, Math.sin(s.angle) * s.radius);
      s.mesh.lookAt(cx, 0, 0);
      const isSel = i === this.selected;
      const mat = s.face.material as THREE.MeshStandardMaterial;
      const target = isSel ? 1 : this.selected >= 0 ? 0.45 : 0.9;
      mat.emissiveIntensity = damp(mat.emissiveIntensity, isSel ? 0.25 : 0, 4, dt);
      mat.color.setScalar(damp(mat.color.r, target, 4, dt));
      if (isSel) s.frame.material = this.slabHot();
      else if (this.hot && s.frame.material === this.hot) s.frame.material = this.M.shell;
    }
  }

  private hot: THREE.MeshStandardMaterial | null = null;
  private slabHot() {
    if (!this.hot) this.hot = new THREE.MeshStandardMaterial({ color: 0xff7a3d, metalness: 0.7, roughness: 0.35, emissive: 0xff5a1a, emissiveIntensity: 0.5 });
    return this.hot;
  }
}
