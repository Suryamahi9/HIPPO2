// Camera choreography: smooth keyframed camera paths per section, user orbit offsets from drag,
// responsive framing for narrow viewports, and depth-of-field focus transitions.
import * as THREE from 'three';
import { clamp, damp, sampleKeyframes } from '../core/math';
import type { PostFX } from './PostFX';

export interface CamKey {
  at: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** Lateral offset (m) of the look target along the screen-right axis: positive moves the subject left. */
  shift?: number;
  focus?: number;
  range?: number;
  bokeh?: number;
}

// Section coordinate → camera pose. Pairs of identical keys (3.72→3.88, 4.5→4.62) are hidden cuts
// between the hangar zones, covered by the dip-to-black overlay driven in main.ts.
export const CAM_KEYS: CamKey[] = [
  { at: 0.0, pos: [3.3, 1.75, 7.4], look: [0, 1.55, 0.5], fov: 36, shift: -1.5, focus: 8.2, range: 5, bokeh: 2.2 },
  { at: 0.55, pos: [2.9, 1.6, 7.2], look: [0, 1.7, 0.6], fov: 36, shift: -1.4, focus: 7.4, range: 4.5, bokeh: 2.4 },
  { at: 1.0, pos: [7.8, 1.5, 1.8], look: [0, 1.45, 0.2], fov: 40, shift: 1.3, focus: 7.6, range: 5, bokeh: 1.6 },
  { at: 1.55, pos: [6.4, 2.9, -4.4], look: [0, 1.5, -0.2], fov: 40, shift: 1.3, focus: 7.9, range: 5, bokeh: 1.6 },
  { at: 2.0, pos: [7.2, 3.2, 7.2], look: [0, 2.0, 0.3], fov: 46, shift: -3.0, focus: 10.2, range: 9, bokeh: 0.8 },
  { at: 2.75, pos: [9.2, 4.2, 10.6], look: [0, 1.9, 0.5], fov: 46, shift: -1.0, focus: 13.5, range: 9, bokeh: 0.8 },
  { at: 3.0, pos: [5.4, 2.1, 7.8], look: [0, 1.6, 0.6], fov: 40, shift: 1.3, focus: 8.6, range: 6, bokeh: 1.4 },
  { at: 3.72, pos: [4.4, 2.0, 7.0], look: [0, 1.5, 0.8], fov: 38, shift: 1.3, focus: 7.6, range: 5.5, bokeh: 1.6 },
  { at: 3.88, pos: [29.3, 1.9, 0], look: [34.9, 2.0, 0], fov: 50, shift: -0.5, focus: 5.6, range: 3.0, bokeh: 2.4 },
  { at: 4.5, pos: [29.3, 1.9, 0], look: [34.9, 2.0, 0], fov: 50, shift: -0.5, focus: 5.6, range: 3.0, bokeh: 2.4 },
  { at: 4.62, pos: [6.9, 2.5, 7.6], look: [1.9, 1.3, 1.4], fov: 42, shift: -1.1, focus: 7.5, range: 6, bokeh: 1.2 },
  { at: 5.0, pos: [6.4, 2.3, 7.2], look: [1.9, 1.3, 1.4], fov: 42, shift: -1.1, focus: 7.2, range: 6, bokeh: 1.2 },
  { at: 6.0, pos: [2.4, 2.6, 7.4], look: [-2.6, 0.9, 0.5], fov: 44, shift: 1.2, focus: 8.5, range: 6, bokeh: 1.2 },
  { at: 7.0, pos: [-5.8, 2.0, 8.8], look: [0, 1.5, 0.4], fov: 40, shift: -1.3, focus: 9.8, range: 7, bokeh: 1.2 },
  { at: 8.0, pos: [8.6, 3.0, 1.6], look: [3.9, 1.0, -3.7], fov: 42, shift: 1.3, focus: 6.7, range: 5, bokeh: 1.4 },
  { at: 9.0, pos: [2.6, 3.5, 9.8], look: [0, 1.4, 0.2], fov: 40, shift: -1.3, focus: 10.2, range: 8, bokeh: 1.0 },
  { at: 10.0, pos: [-3.5, 1.7, 6.4], look: [0, 1.65, 0.9], fov: 36, shift: 1.3, focus: 7.0, range: 4.5, bokeh: 1.8 },
];

/** Dip-to-black windows that hide the hard cuts between hangar zones. */
export const CUTS: [number, number][] = [
  [3.72, 3.88],
  [4.5, 4.62],
];

const lerp3 = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);

export class CameraChoreographer {
  readonly orbit = { yaw: 0, pitch: 0 };
  readonly shake = new THREE.Vector2();
  private posKeys: { at: number; value: number[] }[];
  private lookKeys: { at: number; value: number[] }[];
  private fovKeys: { at: number; value: number }[];
  private shiftKeys: { at: number; value: number }[];
  private focusKeys: { at: number; value: number }[];
  private rangeKeys: { at: number; value: number }[];
  private bokehKeys: { at: number; value: number }[];
  smoothSection = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private right = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera, private postfx: PostFX, keys: CamKey[] = CAM_KEYS) {
    this.posKeys = keys.map((k) => ({ at: k.at, value: k.pos }));
    this.lookKeys = keys.map((k) => ({ at: k.at, value: k.look }));
    this.fovKeys = keys.map((k) => ({ at: k.at, value: k.fov }));
    this.shiftKeys = keys.map((k) => ({ at: k.at, value: k.shift ?? 0 }));
    const first = keys[0];
    this.focusKeys = keys.map((k) => ({ at: k.at, value: k.focus ?? first.focus ?? 8 }));
    this.rangeKeys = keys.map((k) => ({ at: k.at, value: k.range ?? first.range ?? 5 }));
    this.bokehKeys = keys.map((k) => ({ at: k.at, value: k.bokeh ?? first.bokeh ?? 1.5 }));
  }

  update(dt: number, section: number, narrow: number, dragging: boolean, reduced: boolean) {
    // Smoothed section coordinate (scroll-driven camera moves are eased).
    this.smoothSection = reduced ? section : damp(this.smoothSection, section, 3.2, dt);
    const s = this.smoothSection;
    const p = sampleKeyframes(this.posKeys, s, lerp3);
    const l = sampleKeyframes(this.lookKeys, s, lerp3);
    const fov = sampleKeyframes(this.fovKeys, s, lerpN);
    const focus = sampleKeyframes(this.focusKeys, s, lerpN);
    const range = sampleKeyframes(this.rangeKeys, s, lerpN);
    const bokeh = sampleKeyframes(this.bokehKeys, s, lerpN);

    this.pos.set(p[0], p[1], p[2]);
    this.look.set(l[0], l[1], l[2]);
    // Lateral composition: keep the subject clear of the DOM panel (no shift on stacked mobile layouts).
    const sh = sampleKeyframes(this.shiftKeys, s, lerpN) * (1 - narrow);
    if (sh) {
      this.tmp.copy(this.look).sub(this.pos);
      this.right.crossVectors(this.tmp, UP).normalize();
      this.look.addScaledVector(this.right, sh);
    }

    // Responsive framing: narrow viewports pull back and shift the subject upward.
    const dist = this.tmp.copy(this.pos).sub(this.look);
    const len = dist.length();
    dist.multiplyScalar((len * (1 + 0.5 * narrow)) / len);
    this.pos.copy(this.look).add(dist);
    this.look.y -= 1.1 * narrow;

    // User orbit around the look target (drag-to-explore), gently returning when released.
    if (!dragging) {
      this.orbit.yaw = damp(this.orbit.yaw, 0, 0.6, dt);
      this.orbit.pitch = damp(this.orbit.pitch, 0, 0.6, dt);
    }
    const off = this.tmp.copy(this.pos).sub(this.look);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.theta += this.orbit.yaw;
    sph.phi = clamp(sph.phi + this.orbit.pitch, 0.2, Math.PI / 2 - 0.02);
    off.setFromSpherical(sph);
    this.pos.copy(this.look).add(off);

    this.camera.position.copy(this.pos);
    this.camera.position.x += this.shake.x;
    this.camera.position.y += this.shake.y;
    this.camera.lookAt(this.look);
    this.camera.fov = fov + narrow * 6;
    this.camera.updateProjectionMatrix();
    this.shake.multiplyScalar(Math.exp(-dt * 6));
    this.postfx.setFocus(focus * (1 + 0.5 * narrow), range, bokeh * clamp((s - 0.55) * 2, 0, 1));
  }

  /** Camera azimuth (for dynamic environment reflections). */
  azimuth() {
    return Math.atan2(this.camera.position.x - this.look.x, this.camera.position.z - this.look.z);
  }

  /** Current look target (after responsive framing), used for pointer projection. */
  lookTarget() {
    return this.look;
  }
}
