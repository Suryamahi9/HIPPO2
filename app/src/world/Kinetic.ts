import * as THREE from 'three';
import type { PartId } from '../types';
import type { Materials } from './materials';
import { mercury } from './Mercury';
import { damp } from '../core/math';

const ids: PartId[] = ['plates', 'legs', 'jaw', 'eye', 'ear', 'core', 'frame', 'tail'];
// Spread the parts across the inspection camera's diagonal view.
const stations = [
  [-1.55, 1.95], [1.55, 1.95], [-1.55, .18], [1.55, -1.65],
  [-1.55, -1.65], [1.55, .18], [0, 1.35], [0, -1.2],
];

export class Kinetic {
  readonly root = new THREE.Group();
  private parts = new Map<PartId, {
    group: THREE.Group; anchor: THREE.Vector3; offset: THREE.Vector3;
    material: THREE.ShaderMaterial;
  }>();
  private targets: THREE.Mesh[] = [];
  private phase = 0;
  private boost = 0;
  private tilt = 0;
  private inspected: PartId | null = null;

  constructor(private M: Materials) {
    this.root.position.y = 1.55;
    // Each segment pivots around its own centre when the wheel opens.
    const arc = Math.PI / ids.length - .045;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 1.94, -arc, arc, false);
    shape.absarc(0, 0, 1.15, arc, -arc, true);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: .42, bevelSize: .045, bevelThickness: .055, bevelSegments: 5,
    });
    geometry.translate(-1.54, 0, -.21);
    ids.forEach((id, i) => {
      const group = new THREE.Group();
      const anchor = new THREE.Vector3();
      const main = mercury(geometry);
      const material = main.material;
      material.uniforms.amplitude.value = 0;
      main.position.copy(anchor);
      group.add(main);
      for (const mesh of group.children) {
        mesh.userData.part = id;
        this.targets.push(mesh as THREE.Mesh);
      }
      const [across, up] = stations[i];
      const right = across * Math.SQRT1_2;
      const offset = new THREE.Vector3(right, up, -right).sub(anchor);
      this.parts.set(id, { group, anchor, offset, material });
      this.root.add(group);
    });
  }

  anchorWorld(id: PartId, out: THREE.Vector3) {
    const p = this.parts.get(id)!;
    return p.group.localToWorld(out.copy(p.anchor));
  }

  getRaycastTargets() { return this.targets; }
  spinAround() { this.boost = 5; }
  setInspected(id: PartId | null) { this.inspected = id; }

  update(dt: number, input: {
    cursorWorld: THREE.Vector3; cursorActive: boolean; walk: number; exploded: number;
    presented: PartId | null; reduced: boolean;
  }) {
    const { cursorActive, cursorWorld, reduced, exploded, presented } = input;
    this.boost = damp(this.boost, 0, 1.6, dt);
    if (!reduced) this.phase += dt * (0.29 + input.walk + this.boost) * (1 - exploded);
    this.tilt = damp(this.tilt, cursorActive && !reduced ? Math.tanh(cursorWorld.x) * 0.33 : 0, 4, dt);
    const selected = this.inspected ?? presented;
    let index = 0;
    for (const [id, p] of this.parts) {
      const turn = index++ * Math.PI / 4 + this.phase*(1-exploded);
      const yaw = .78 + (this.tilt + .24*Math.sin(this.phase))*(1-exploded);
      p.group.rotation.set(.16, yaw, turn*(1-exploded) + .24*exploded, 'YXZ');
      p.group.scale.setScalar(1 - .22*exploded);
      p.group.position.set(1.54, 0, 0).applyQuaternion(p.group.quaternion).lerp(p.offset, exploded);
      if (id === presented) p.group.position.z += 0.8;
      const u = p.material.uniforms;
      p.group.position.y += .08 * Math.sin(this.phase*2);
      u.phase.value = 2.1 * this.phase + p.anchor.x;
      u.tint.value.copy(this.M.shell.color);
      u.gloss.value = .78 * this.M.shell.metalness;
      u.intensity.value = damp(u.intensity.value, selected ? (id === selected ? 1.8 : 0.12) : .58, 6, dt);
    }
  }
}
