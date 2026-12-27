import type { QualityTier } from '../types';

export interface TierConfig {
  ssao: boolean;
  dof: boolean;
  bloom: boolean;
  msaa: number;
  fxaa: boolean;
  cones: boolean;
  shadow: boolean;
}

export const TIERS: Record<QualityTier, TierConfig> = {
  // Avoid four full-size HDR samples per pixel at UHD. Mipmap bloom
  // can black out the non-multisampled render targets.
  high: { ssao: true, dof: false, bloom: false, msaa: 0, fxaa: true, cones: true, shadow: true },
  medium: { ssao: false, dof: false, bloom: false, msaa: 0, fxaa: true, cones: true, shadow: true },
  low: { ssao: false, dof: false, bloom: false, msaa: 0, fxaa: true, cones: false, shadow: true },
};

export class PerformanceMonitor {
  frameMs = 16.7;
  fps = 60;
  samples: number[] = [];

  update(dt: number) {
    const ms = dt * 1000;
    this.frameMs += (ms - this.frameMs) * 0.08;
    this.fps = Math.round(1000 / Math.max(1, this.frameMs));
    if (this.samples.length < 90) this.samples.push(ms);
    else this.samples.shift(), this.samples.push(ms);
  }
}

// Keep explicit tiers available to the screenshot harness.
export class QualityManager {
  readonly monitor = new PerformanceMonitor();
  readonly tier: QualityTier;

  constructor() {
    const override = new URLSearchParams(location.search).get('tier');
    this.tier = override === 'low' || override === 'medium' || override === 'high'
      ? override
      : matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
  }
}
