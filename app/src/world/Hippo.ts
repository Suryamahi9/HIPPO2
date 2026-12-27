// The mechanical titanium hippopotamus: real geometry assembled from plates, rivets, hydraulics,
// gears and a glowing core. Includes the part rig (exploded view, presentation, inspection) and the
// character brain (breathing, blinking, cursor-following eyes, head tracking, walk cycle, easter eggs).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Materials } from './materials';
import { makeNameplate } from './textures';
import type { PartId } from '../types';
import { clamp, damp, lerp, smoothstep } from '../core/math';

export interface PartGroup {
  id: PartId;
  group: THREE.Group;
  home: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  explode: THREE.Vector3;
  stagger: number; // 0..1 — when this part separates during the explosion
  present: boolean;
  center: THREE.Vector3; // visual centre relative to the pivot (for presentation)
  anchor: THREE.Vector3; // label anchor relative to the pivot
  presentWeight: number;
}

export interface BrainInput {
  cursorWorld: THREE.Vector3;
  cursorActive: boolean; // pointer recently moved
  walk: number; // 0..1 walk-cycle weight
  exploded: number; // 0..1
  presented: PartId | null;
  inspected: PartId | null;
  camera: THREE.Camera;
  panelSide: -1 | 1; // which side the DOM panel occupies (object goes to the other side)
  reduced?: boolean; // reduced-motion preference
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function gearGeometry(radius: number, teeth: number, thickness: number) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.5;
    const r1 = radius;
    const r2 = radius * 0.84;
    const pts: [number, number][] = [
      [a0, r2],
      [a0 + step * 0.12, r1],
      [a0 + step * 0.38, r1],
      [a0 + step * 0.5, r2],
      [a1 + step * 0.12, r2],
    ];
    for (const [a, r] of pts) {
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0 && a === a0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, radius * 0.22, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * radius * 0.52, Math.sin(a) * radius * 0.52, radius * 0.1, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -thickness / 2);
  return g;
}

export class Hippo {
  readonly root = new THREE.Group();
  readonly parts: PartGroup[] = [];
  readonly byId = new Map<PartId, PartGroup[]>();
  readonly body = new THREE.Group();
  readonly head = new THREE.Group();
  readonly jaw = new THREE.Group();
  readonly eyes: THREE.Group[] = [];
  readonly eyelids: THREE.Mesh[] = [];
  readonly ears: THREE.Group[] = [];
  readonly legs: THREE.Group[] = [];
  readonly tail = new THREE.Group();
  private tailSegs: THREE.Group[] = [];
  readonly core = new THREE.Group();
  readonly frame = new THREE.Group();
  readonly gears: THREE.Mesh[] = [];
  readonly interactive: THREE.Object3D[] = [];
  private nose: THREE.Object3D[] = [];
  private belly: THREE.Object3D[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpM = new THREE.Matrix4();
  private blinkNext = 2.5;
  private blinkT = -1;
  private walkPhase = 0;
  private roarT = 0;
  private happyT = 0;
  private earTwitch = 4;
  private earTwitchT = -1;
  private headYaw = 0;
  private headPitch = 0;
  private idleT = 0;
  private spin = 0;
  private headBob = 0;
  private baseScale = 1;
  onRoar: (() => void) | null = null;

  constructor(private readonly M: Materials) {
    this.root.name = 'hippo';
    this.build();
  }

  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], part: PartId | null, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (part) {
      m.userData.part = part;
      m.userData.base = mat;
      this.interactive.push(m);
    }
    parent.add(m);
    return m;
  }

  private ellipsoid(rx: number, ry: number, rz: number, mat: THREE.Material, part: PartId | null, parent: THREE.Object3D, x = 0, y = 0, z = 0, seg = 48) {
    const g = new THREE.SphereGeometry(1, seg, seg);
    g.scale(rx, ry, rz);
    return this.mesh(g, mat, part, parent, x, y, z);
  }

  private plate(rx: number, ry: number, rz: number, thetaStart: number, thetaLength: number, phiStart: number, phiLength: number, part: PartId, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const g = new THREE.SphereGeometry(1, 48, 32, phiStart, phiLength, thetaStart, thetaLength);
    g.scale(rx, ry, rz);
    return this.mesh(g, this.M.shell, part, parent, x, y, z);
  }

  /** Rivet rows on an ellipsoid segment; rivets are instanced children of the plate's group. */
  private rivets(parent: THREE.Object3D, rx: number, ry: number, rz: number, factor: number, points: [theta: number, phi: number][]) {
    const geo = new THREE.SphereGeometry(0.034, 10, 8);
    const inst = new THREE.InstancedMesh(geo, this.M.shell, points.length);
    const m = new THREE.Matrix4();
    points.forEach(([th, ph], i) => {
      const p = this.spherePoint(rx, ry, rz, factor + 0.012, th, ph);
      m.makeTranslation(p.x, p.y, p.z);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    inst.userData.part = 'plates';
    inst.userData.base = this.M.shell;
    this.interactive.push(inst);
    parent.add(inst);
    return inst;
  }

  private spherePoint(rx: number, ry: number, rz: number, factor: number, th: number, ph: number) {
    return new THREE.Vector3(-Math.cos(ph) * Math.sin(th) * rx * factor, Math.cos(th) * ry * factor, Math.sin(ph) * Math.sin(th) * rz * factor);
  }

  private ring(n: number, th: number, ph0: number, ph1: number): [number, number][] {
    const out: [number, number][] = [];
    for (let i = 0; i < n; i++) out.push([th, ph0 + ((ph1 - ph0) * i) / (n - 1)]);
    return out;
  }

  private addPart(id: PartId, group: THREE.Group, home: THREE.Vector3, explode: THREE.Vector3, stagger: number, present: boolean, center: THREE.Vector3, anchor: THREE.Vector3) {
    group.position.copy(home);
    const pg: PartGroup = { id, group, home, homeQuat: group.quaternion.clone(), explode, stagger, present, center, anchor, presentWeight: 0 };
    this.parts.push(pg);
    this.byId.set(id, [...(this.byId.get(id) ?? []), pg]);
  }

  private build() {
    const M = this.M;
    const R = this.root;
    const RX = 0.95, RY = 0.92, RZ = 1.52;
    const BC = V(0, 1.55, -0.35); // body centre
    const F = 1.015; // plate radius factor

    // ---------- inner frame ----------
    this.frame.position.copy(BC);
    R.add(this.frame);
    this.mesh(new THREE.BoxGeometry(0.16, 0.16, 2.9), M.dark, 'frame', this.frame, 0, 0.05, 0);
    for (const z of [0.45, -0.3, -1.05]) {
      const rib = this.mesh(new THREE.TorusGeometry(0.8, 0.045, 10, 36, Math.PI), M.dark, 'frame', this.frame, 0, 0.05, z);
      rib.scale.y = 0.9;
    }
    const gearGeo = gearGeometry(0.4, 18, 0.12);
    for (const [x, z] of [[0.4, 0.72], [-0.4, 0.72], [0.4, -1.25], [-0.4, -1.25]]) {
      const g = this.mesh(gearGeo, M.chrome, 'frame', this.frame, x, 1.3 - BC.y, z - BC.z);
      g.rotation.y = Math.PI / 2;
      this.gears.push(g);
    }
    // core
    this.core.position.set(0, 1.45 - BC.y, 0.4 - BC.z);
    this.frame.add(this.core);
    this.ellipsoid(0.26, 0.26, 0.26, M.glow, 'core', this.core, 0, 0, 0, 32);
    this.mesh(new THREE.TorusGeometry(0.33, 0.028, 10, 40), M.dark, 'core', this.core).rotation.x = Math.PI / 2;
    this.mesh(new THREE.TorusGeometry(0.33, 0.028, 10, 40), M.dark, 'core', this.core).rotation.y = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const bar = this.mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), M.dark, 'core', this.core);
      bar.rotation.y = (i / 4) * Math.PI * 2;
    }
    this.addPart('core', this.core, this.core.position.clone(), V(0, 1.05, 0.65), 0.55, true, V(0, 0, 0), V(0, 0.45, 0));
    this.addPart('frame', this.frame, this.frame.position.clone(), V(0, 0.3, 0), 0.3, true, V(0, 0.0, 0), V(0, 0.25, 0.3));

    // ---------- body ----------
    this.body.position.copy(BC);
    R.add(this.body);
    this.ellipsoid(RX, RY, RZ, M.dark, 'plates', this.body, 0, 0, 0, 56);
    const plateDefs = [
      { th: [0, 1.0], ph: [0, Math.PI * 2], off: V(0, 1.25, 0), rivets: this.ring(30, 0.9, 0, Math.PI * 2).concat(this.ring(20, 0.5, 0, Math.PI * 2)), tag: 'top' as const },
      { th: [1.06, 1.1], ph: [-Math.PI / 2 + 0.06, Math.PI - 0.12], off: V(-1.35, 0, 0), rivets: this.ring(12, 1.16, -Math.PI / 2 + 0.2, Math.PI / 2 - 0.2).concat(this.ring(12, 2.06, -Math.PI / 2 + 0.2, Math.PI / 2 - 0.2)), tag: 'left' as const },
      { th: [1.06, 1.1], ph: [Math.PI / 2 + 0.06, Math.PI - 0.12], off: V(1.35, 0, 0), rivets: this.ring(12, 1.16, Math.PI / 2 + 0.2, 3 * Math.PI / 2 - 0.2).concat(this.ring(12, 2.06, Math.PI / 2 + 0.2, 3 * Math.PI / 2 - 0.2)), tag: 'right' as const },
      { th: [2.22, 0.75], ph: [0, Math.PI * 2], off: V(0, -1.05, 0), rivets: this.ring(18, 2.32, 0, Math.PI * 2), tag: 'belly' as const },
    ];
    for (const d of plateDefs) {
      const g = new THREE.Group();
      this.body.add(g);
      this.plate(RX * F, RY * F, RZ * F, d.th[0], d.th[1], d.ph[0], d.ph[1], 'plates', g);
      this.rivets(g, RX, RY, RZ, F, d.rivets);
      const pg = this.addPart('plates', g, V(0, 0, 0), d.off, d.tag === 'top' ? 0.1 : d.tag === 'belly' ? 0.45 : 0.25, d.tag === 'top', V(0, RY * F, 0), V(0, RY * F + 0.15, 0));
      if (d.tag === 'belly') this.belly.push(g);
    }
    // neck collar with bolts
    const collar = this.mesh(new THREE.TorusGeometry(0.64, 0.1, 16, 56), M.dark, 'plates', this.body, 0, 0.08, RZ - 0.12);
    collar.scale.y = 0.86;
    const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), M.chrome, 10);
    const bm = new THREE.Matrix4();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * 0.64, Math.sin(a) * 0.64 * 0.86 + 0.08, RZ - 0.12 + 0.1);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
      bm.compose(p, q, new THREE.Vector3(1, 1, 1));
      bolts.setMatrixAt(i, bm);
    }
    bolts.userData.part = 'plates';
    bolts.userData.base = M.chrome;
    this.body.add(bolts);
    // nameplate
    const plateTex = makeNameplate('HIPPO', 'MK IV · HEAVYWEIGHT');
    const np = this.mesh(new THREE.BoxGeometry(0.64, 0.16, 0.03), [M.dark, M.dark, M.dark, M.dark, new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5, metalness: 0.3 }), M.dark], 'plates', this.body, 0, 0.62, RZ * 0.77);
    np.rotation.x = -0.62;
    // hydraulic hoses shoulder → jaw
    for (const sx of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V(sx * 0.42, 1.95 - BC.y, 0.62 - BC.z), V(sx * 0.7, 1.62 - BC.y, 0.95 - BC.z), V(sx * 0.5, 1.62 - BC.y, 1.28 - BC.z)]);
      this.mesh(new THREE.TubeGeometry(curve, 24, 0.038, 10, false), M.rubber, 'plates', this.body);
    }

    // ---------- head ----------
    this.head.position.set(0, 1.8, 1.05);
    R.add(this.head);
    const hinge = this.mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.05, 28), M.dark, 'jaw', this.head, 0, -0.08, -0.02);
    hinge.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const cap = this.mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20), M.chrome, 'jaw', this.head, sx * 0.56, -0.08, -0.02);
      cap.rotation.z = Math.PI / 2;
    }
    const SK = V(0.66, 0.5, 0.7);
    this.ellipsoid(SK.x, SK.y, SK.z, M.dark, 'jaw', this.head, 0, 0.12, 0.35);
    this.plate(SK.x * 1.03, SK.y * 1.03, SK.z * 1.03, 0, 1.15, 0, Math.PI * 2, 'jaw', this.head, 0, 0.12, 0.35);
    this.rivets(this.head, SK.x, SK.y, SK.z, 1.03, this.ring(14, 1.02, 0, Math.PI * 2).map(([t, p]) => [t, p] as [number, number])).position.set(0, 0.12, 0.35);
    // cheek plates
    for (const [p0, pl] of [[-0.9, 1.8], [Math.PI - 0.9, 1.8]] as [number, number][]) {
      this.plate(SK.x * 1.03, SK.y * 1.03, SK.z * 1.03, 1.2, 1.25, p0, pl, 'jaw', this.head, 0, 0.12, 0.35);
    }
    const MZ = V(0.6, 0.4, 0.62);
    this.ellipsoid(MZ.x, MZ.y, MZ.z, M.shell, 'jaw', this.head, 0, -0.1, 0.98);
    const nose = this.mesh(new RoundedBoxGeometry(0.54, 0.1, 0.7, 4, 0.04), M.shell, 'jaw', this.head, 0, 0.235, 1.08);
    nose.rotation.x = -0.3;
    this.nose.push(nose);
    for (const sx of [-1, 1]) {
      const n = this.mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 18), M.dark, 'jaw', this.head, sx * 0.19, 0.33, 1.3);
      n.rotation.x = 0.55;
      const hole = this.mesh(new THREE.CircleGeometry(0.06, 16), M.mouth, null, this.head, sx * 0.19, 0.37, 1.36);
      hole.rotation.x = -0.55;
      this.nose.push(n);
    }
    this.mesh(new THREE.BoxGeometry(1.02, 0.24, 0.95), M.mouth, 'jaw', this.head, 0, -0.3, 0.8);
    // jaw
    this.jaw.position.set(0, -0.26, 0.42);
    this.head.add(this.jaw);
    this.mesh(new RoundedBoxGeometry(1.06, 0.26, 1.05, 4, 0.1), M.shell, 'jaw', this.jaw, 0, -0.14, 0.52);
    this.mesh(new THREE.BoxGeometry(0.92, 0.03, 0.86), M.mouth, 'jaw', this.jaw, 0, -0.005, 0.52);
    for (const sx of [-1, 1]) {
      const tusk = this.mesh(new THREE.ConeGeometry(0.075, 0.38, 20), M.ivory, 'jaw', this.jaw, sx * 0.37, 0.17, 0.9);
      tusk.rotation.z = -sx * 0.12;
      const inc = this.mesh(new THREE.ConeGeometry(0.04, 0.15, 14), M.ivory, 'jaw', this.jaw, sx * 0.1, 0.07, 1.0);
      inc.rotation.z = -sx * 0.05;
      const tooth = this.mesh(new THREE.BoxGeometry(0.09, 0.05, 0.08), M.ivory, 'jaw', this.jaw, sx * 0.22, 0.015, 0.86);
      tooth.rotation.y = 0;
    }
    this.addPart('jaw', this.jaw, this.jaw.position.clone(), V(0, -0.8, 0.55), 0.7, true, V(0, -0.12, 0.5), V(0.3, -0.1, 0.9));
    // eyes
    for (const sx of [-1, 1]) {
      const socket = this.mesh(new THREE.TorusGeometry(0.125, 0.03, 10, 28), M.dark, 'eye', this.head, sx * 0.37, 0.5, 0.68);
      socket.rotation.x = Math.PI / 2 - 0.25;
      const eye = new THREE.Group();
      eye.position.set(sx * 0.37, 0.5, 0.68);
      eye.rotation.order = 'YXZ';
      this.head.add(eye);
      this.ellipsoid(0.1, 0.1, 0.1, M.glass, 'eye', eye, 0, 0, 0, 24);
      this.mesh(new THREE.CircleGeometry(0.046, 24), M.iris, 'eye', eye, 0, 0, 0.0985);
      this.mesh(new THREE.CircleGeometry(0.02, 16), M.mouth, null, eye, 0, 0, 0.1);
      const lid = this.plate(0.118, 0.118, 0.118, 0, 1.75, 0, Math.PI * 2, 'eye', eye, 0, 0, 0);
      lid.rotation.x = -0.55;
      this.eyes.push(eye);
      this.eyelids.push(lid);
      this.addPart('eye', eye, eye.position.clone(), V(sx * 0.55, 0.85, 0.3), 0.85, sx === -1, V(0, 0, 0), V(0, 0.2, 0));
    }
    // ears
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(sx * 0.5, 0.58, 0.22);
      this.head.add(ear);
      this.mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.18, 14), M.dark, 'ear', ear, 0, 0.08, 0);
      const flap = this.ellipsoid(0.17, 0.2, 0.07, M.shell, 'ear', ear, sx * 0.09, 0.24, 0, 24);
      flap.rotation.z = -sx * 0.5;
      flap.rotation.y = sx * 0.35;
      const inner = this.ellipsoid(0.1, 0.12, 0.03, M.dark, null, ear, sx * 0.11, 0.25, 0.05);
      inner.rotation.copy(flap.rotation);
      this.ears.push(ear);
      this.addPart('ear', ear, ear.position.clone(), V(sx * 0.75, 0.45, 0.1), 0.9, sx === -1, V(sx * 0.09, 0.2, 0), V(sx * 0.1, 0.38, 0));
    }
    this.addPart('jaw', this.head, this.head.position.clone(), V(0, 0.55, 1.75), 0.6, false, V(0, 0, 0.6), V(0, 0.95, 0.4));

    // ---------- legs ----------
    const legPos: [number, number][] = [[-0.58, 0.72], [0.58, 0.72], [-0.58, -1.25], [0.58, -1.25]];
    for (const [x, z] of legPos) {
      const leg = new THREE.Group();
      leg.position.set(x, 1.3, z);
      R.add(leg);
      const hip = this.mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 24), M.dark, 'legs', leg, 0, 0, 0);
      hip.rotation.z = Math.PI / 2;
      const cap = this.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20), M.chrome, 'legs', leg, Math.sign(x) * 0.28, 0, 0);
      cap.rotation.z = Math.PI / 2;
      this.mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.6, 24), M.shell, 'legs', leg, 0, -0.32, 0);
      this.mesh(new THREE.TorusGeometry(0.26, 0.05, 10, 28), M.dark, 'legs', leg, 0, -0.62, 0).rotation.x = Math.PI / 2;
      this.mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.56, 24), M.shell, 'legs', leg, 0, -0.93, 0);
      this.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 12), M.chrome, 'legs', leg, 0, -0.5, 0.27);
      this.mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 12), M.rubber, 'legs', leg, 0, -0.26, 0.27);
      const foot = new THREE.Group();
      foot.position.set(0, -1.2, 0);
      leg.add(foot);
      this.mesh(new RoundedBoxGeometry(0.62, 0.26, 0.8, 4, 0.08), M.shell, 'legs', foot, 0, -0.02, 0.1);
      for (const tx of [-0.19, 0, 0.19]) {
        this.ellipsoid(0.12, 0.11, 0.13, M.shell, 'legs', foot, tx, -0.03, 0.48, 20);
      }
      this.legs.push(leg);
      this.addPart('legs', leg, leg.position.clone(), V(Math.sign(x) * 0.5, -1.35, 0), 0.15 + (z > 0 ? 0 : 0.08), x < 0 && z > 0, V(0, -0.7, 0.1), V(0, -0.6, 0.4));
    }

    // ---------- tail ----------
    this.tail.position.set(0, 1.95, -1.8);
    R.add(this.tail);
    let parent: THREE.Object3D = this.tail;
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Group();
      seg.position.z = i === 0 ? 0 : -0.3;
      parent.add(seg);
      this.tailSegs.push(seg);
      const r = 0.085 - i * 0.01;
      this.mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.3, 14), M.shell, 'tail', seg, 0, 0, -0.15).rotation.x = Math.PI / 2;
      this.ellipsoid(r * 1.05, r * 1.05, r * 1.05, M.dark, 'tail', seg, 0, 0, 0, 12);
      parent = seg;
    }
    const paddle = this.ellipsoid(0.17, 0.05, 0.24, M.shell, 'tail', parent, 0, 0, -0.38, 20);
    paddle.rotation.x = 0.2;
    this.addPart('tail', this.tail, this.tail.position.clone(), V(0, 0.35, -1.2), 0.4, true, V(0, 0, -0.9), V(0, 0.2, -0.9));
  }

  /** Hotspot world position for a part id (first presentable group). */
  anchorWorld(id: PartId, out: THREE.Vector3) {
    const pg = (this.byId.get(id) ?? []).find((p) => p.present) ?? this.byId.get(id)?.[0];
    if (!pg) return out.set(0, 0, 0);
    return out.copy(pg.anchor).applyMatrix4(pg.group.matrixWorld);
  }

  setInspected(id: PartId | null) {
    for (const obj of this.interactive) {
      const o = obj as THREE.Mesh;
      const base = o.userData.base as THREE.Material;
      const pid = o.userData.part as PartId;
      const hotId = id === 'jaw' ? 'jaw' : id;
      if (hotId && pid === hotId) o.material = this.M.shellHot;
      else if (id) o.material = base === this.M.shell ? this.M.shellDim : base === this.M.chrome ? this.M.dark : base;
      else o.material = base;
    }
  }

  roar() {
    if (this.roarT > 0) return false;
    this.roarT = 1.6;
    this.onRoar?.();
    return true;
  }

  scratch() {
    this.happyT = 1.6;
  }

  /** Heavyweight mode: a slow full turn. */
  spinAround() {
    this.spin = Math.PI * 2;
  }

  setScale(s: number) {
    this.baseScale = s;
    this.root.scale.setScalar(s);
  }

  update(dt: number, t: number, input: BrainInput) {
    const M = this.M;
    const rm = input.reduced ?? false;
    const breath = rm ? 0 : 1;

    // --- breathing ---
    this.body.scale.y = 1 + 0.012 * Math.sin(t * 1.25) * breath;
    this.body.scale.x = 1 + 0.004 * Math.sin(t * 1.25 + 1.2) * breath;

    // --- walk cycle ---
    const w = rm ? 0 : input.walk;
    this.walkPhase += dt * 3.4 * w;
    const phases = [0, Math.PI, Math.PI, 0];
    this.legs.forEach((leg, i) => {
      leg.rotation.x = w * 0.3 * Math.sin(this.walkPhase + phases[i]);
    });
    for (const g of this.gears) g.rotation.x += dt * 3.4 * w + dt * 0.15;
    this.root.position.y = w * 0.03 * Math.abs(Math.sin(this.walkPhase));
    this.root.rotation.x = w * 0.015 * Math.sin(this.walkPhase * 2);

    // --- head tracking ---
    const local = this.root.worldToLocal(this.tmp.copy(input.cursorWorld));
    const dx = local.x - this.head.position.x;
    const dy = local.y - this.head.position.y;
    const dz = local.z - this.head.position.z;
    let ty = clamp(Math.atan2(dx, dz), -0.42, 0.42);
    let tp = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.22, 0.26);
    if (!input.cursorActive) {
      this.idleT += dt;
      ty = Math.sin(t * 0.37) * 0.08;
      tp = Math.sin(t * 0.23 + 1) * 0.03;
    }
    if (w > 0.5) {
      ty *= 0.4;
      tp = -0.05 + Math.sin(this.walkPhase * 2) * 0.02;
    }
    this.headYaw = damp(this.headYaw, ty, 3, dt);
    this.headPitch = damp(this.headPitch, tp, 3, dt);
    const roar = this.roarT > 0 ? Math.sin(Math.min(1, (1.6 - this.roarT) / 0.5) * Math.PI * 0.5) * smoothstep(0, 0.5, this.roarT) : 0;
    this.head.rotation.set(this.headPitch - roar * 0.25, this.headYaw, Math.sin(t * 38) * 0.02 * roar, 'YXZ');
    this.headBob = 0.006 * Math.sin(t * 1.25 + 0.3) * breath + w * 0.02 * Math.sin(this.walkPhase * 2 + 1);

    // --- jaw ---
    const idleOpen = 0.05 + 0.015 * Math.sin(t * 0.9);
    const jawOpen = idleOpen + roar * 0.95 + (this.happyT > 0 ? 0.12 : 0);
    this.jaw.rotation.x = damp(this.jaw.rotation.x, jawOpen, roar > 0 ? 18 : 6, dt);
    if (this.roarT > 0) this.roarT -= dt;

    // --- eyes ---
    const headLocal = this.head.worldToLocal(this.tmp.copy(input.cursorWorld));
    const presentedEye = input.presented === 'eye';
    this.eyes.forEach((eye, i) => {
      if (presentedEye && i === 0) return;
      const sx = eye.position.x;
      const ex = headLocal.x - sx;
      const ey = headLocal.y - eye.position.y;
      const ez = headLocal.z - eye.position.z;
      const yaw = clamp(Math.atan2(ex, ez), -0.55, 0.55);
      const pitch = clamp(-Math.atan2(ey, Math.hypot(ex, ez)), -0.4, 0.4);
      eye.rotation.y = damp(eye.rotation.y, input.cursorActive ? yaw : 0, 10, dt);
      eye.rotation.x = damp(eye.rotation.x, input.cursorActive ? pitch : 0, 10, dt);
    });
    // blinking
    if (rm) {
      this.eyelids.forEach((l) => (l.rotation.x = -0.55));
    } else {
      if (this.blinkT < 0 && t > this.blinkNext) this.blinkT = 0;
      if (this.blinkT >= 0) {
        this.blinkT += dt;
        const d = 0.17;
        const b = this.blinkT < d ? Math.sin((this.blinkT / d) * Math.PI) : 0;
        const open = roar > 0 ? -0.85 : -0.55;
        this.eyelids.forEach((l) => (l.rotation.x = lerp(open, 1.4, b)));
        if (this.blinkT > d) {
          this.blinkT = -1;
          this.blinkNext = t + (Math.random() < 0.18 ? 0.35 : 2.2 + Math.random() * 4);
        }
      } else {
        const open = roar > 0 ? -0.85 : -0.55;
        this.eyelids.forEach((l) => (l.rotation.x = damp(l.rotation.x, open, 8, dt)));
      }
    }

    // --- ears ---
    if (this.earTwitchT < 0 && t > this.earTwitch) {
      this.earTwitchT = 0;
      this.earTwitch = t + 3 + Math.random() * 6;
    }
    let twitch = 0;
    if (this.earTwitchT >= 0) {
      this.earTwitchT += dt;
      twitch = Math.sin((this.earTwitchT / 0.5) * Math.PI * 3) * 0.18 * (1 - this.earTwitchT / 0.5);
      if (this.earTwitchT > 0.5) this.earTwitchT = -1;
    }
    const happy = this.happyT > 0 ? Math.sin(this.happyT * 9) * 0.35 : 0;
    this.ears.forEach((ear, i) => {
      const sx = i === 0 ? -1 : 1;
      ear.rotation.z = damp(ear.rotation.z, -sx * (roar * 0.5) + twitch + happy, 8, dt);
      ear.rotation.x = damp(ear.rotation.x, -roar * 0.3 + w * 0.05 * Math.sin(this.walkPhase * 2), 8, dt);
    });
    if (this.happyT > 0) this.happyT -= dt;

    // --- tail ---
    for (let i = 0; i < this.tailSegs.length; i++) {
      const wag = Math.sin(t * 1.4 - i * 0.7) * (0.18 + (this.happyT > 0 ? 0.5 : 0)) + w * Math.sin(this.walkPhase + i) * 0.12;
      this.tailSegs[i].rotation.y = wag;
    }
    this.tail.rotation.y = Math.sin(t * 0.6) * 0.15;

    // --- core pulse ---
    const pulse = 2.2 + Math.sin(t * 2.1) * 0.5 + roar * 1.5;
    M.glow.emissiveIntensity = damp(M.glow.emissiveIntensity, pulse, 4, dt);
    this.core.rotation.y += dt * 0.6;

    // --- spin (heavyweight mode) ---
    if (this.spin > 0) {
      const step = Math.min(this.spin, dt * 2.6);
      this.root.rotation.y += step;
      this.spin -= step;
    }
    // happy wiggle
    this.root.rotation.z = damp(this.root.rotation.z, this.happyT > 0 ? Math.sin(this.happyT * 9) * 0.05 : 0, 10, dt);

    // --- explosion + presentation ---
    this.updateParts(dt, t, input);
  }

  private updateParts(dt: number, t: number, input: BrainInput) {
    const camDir = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    input.camera.getWorldDirection(camDir);
    camRight.set(1, 0, 0).applyQuaternion(input.camera.quaternion);
    camUp.set(0, 1, 0).applyQuaternion(input.camera.quaternion);
    const anchor = input.camera.position.clone().add(camDir.multiplyScalar(3.6)).add(camRight.multiplyScalar(-input.panelSide * 1.25)).add(camUp.multiplyScalar(0.15));
    const faceCam = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, 0));
    const parentQ = this.tmpQ;
    const e = input.exploded;
    for (const pg of this.parts) {
      const g = pg.group;
      const k = smoothstep(pg.stagger * 0.35, pg.stagger * 0.35 + 0.65, e);
      // exploded position
      this.tmp.copy(pg.home).addScaledVector(pg.explode, k);
      if (g === this.head) this.tmp.y += this.headBob;
      const target = input.presented === pg.id && pg.present ? 1 : 0;
      pg.presentWeight = damp(pg.presentWeight, target, 4, dt);
      if (pg.presentWeight > 0.001) {
        g.parent!.getWorldQuaternion(parentQ).invert();
        const local = g.parent!.worldToLocal(anchor.clone());
        const spinQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, t * 0.5, 0));
        const targetQ = parentQ.clone().multiply(faceCam).multiply(spinQ);
        const center = pg.center.clone().applyQuaternion(targetQ);
        local.sub(center);
        this.tmp.lerp(local, pg.presentWeight);
        g.position.copy(this.tmp);
        g.quaternion.slerp(targetQ, pg.presentWeight);
      } else {
        g.position.copy(this.tmp);
        g.quaternion.copy(pg.homeQuat);
      }
    }
  }

  getRaycastTargets() {
    return this.interactive;
  }
}
