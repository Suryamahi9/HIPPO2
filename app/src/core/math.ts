// Small numeric helpers used across the 3D systems.
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Frame-rate independent exponential approach. */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

export const dampAngle = (current: number, target: number, lambda: number, dt: number) => {
  let d = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return current + d * (1 - Math.exp(-lambda * dt));
};

/** Deterministic hash noise (0..1) for procedural placement. */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Catmull-Rom style cubic interpolation across an ordered list of samples keyed by `at`. */
export function sampleKeyframes<T>(keys: { at: number; value: T }[], at: number, interp: (a: T, b: T, t: number) => T): T {
  const n = keys.length;
  if (at <= keys[0].at) return keys[0].value;
  if (at >= keys[n - 1].at) return keys[n - 1].value;
  let i = 0;
  while (i < n - 2 && at > keys[i + 1].at) i++;
  const k0 = keys[Math.max(0, i - 1)];
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k3 = keys[Math.min(n - 1, i + 2)];
  const span = k2.at - k1.at || 1;
  const t = clamp((at - k1.at) / span, 0, 1);
  // Smooth the segment so camera moves ease in/out at every keyframe (no hard corners).
  const st = t * t * (3 - 2 * t);
  return interp(k1.value, k2.value, st);
}

export const formatEUR = (v: number, digits = 0) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);

export const formatNumber = (v: number, digits = 0) =>
  new Intl.NumberFormat('en-IE', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);

export const compactNumber = (v: number) => {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(v >= 10_000 ? 0 : 1)}K`;
  return Math.round(v).toString();
};
