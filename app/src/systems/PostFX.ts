// Post-processing chain: MSAA or FXAA, optional SSAO, selective bloom (HDR threshold), cinematic
// depth of field, film grain + vignette and ACES tone mapping. Effects are rebuilt per quality tier.
import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  FXAAEffect,
  NoiseEffect,
  NormalPass,
  RenderPass,
  SMAAEffect,
  SSAOEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { TIERS } from './QualityManager';
import type { QualityTier } from '../types';

export class PostFX {
  composer!: EffectComposer;
  private dof: DepthOfFieldEffect | null = null;
  private smaa: SMAAEffect | null = null;
  private tier: QualityTier = 'high';
  private focusDistance = 8;
  private focusRange = 4;
  private targetFocus = 8;
  private targetRange = 4;
  private bokehTarget = 0;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.build();
  }

  private build() {
    const cfg = TIERS[this.tier];
    // Keep render targets, depth textures and effects together across MSAA changes.
    this.composer?.dispose();
    const composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: cfg.msaa });
    this.composer = composer;
    composer.addPass(new RenderPass(this.scene, this.camera));
    if (cfg.ssao) {
      const normalPass = new NormalPass(this.scene, this.camera);
      composer.addPass(normalPass);
      const ssao = new SSAOEffect(this.camera, normalPass.texture, {
        worldDistanceThreshold: 28,
        worldDistanceFalloff: 12,
        worldProximityThreshold: 0.2,
        worldProximityFalloff: 0.4,
        luminanceInfluence: 0.6,
        radius: 0.06,
        intensity: 1.6,
        bias: 0.02,
        samples: 16,
        rings: 7,
      });
      composer.addPass(new EffectPass(this.camera, ssao));
    }
    const final: object[] = [];
    if (cfg.bloom) {
      final.push(new BloomEffect({ luminanceThreshold: 1.6, luminanceSmoothing: 0.3, intensity: 0.45, mipmapBlur: true, radius: 0.7, levels: 7 }));
    }
    if (cfg.dof) {
      this.dof = new DepthOfFieldEffect(this.camera, { focusDistance: this.focusDistance, focusRange: this.focusRange, bokehScale: this.bokehTarget });
      final.push(this.dof);
    } else {
      this.dof = null;
    }
    const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: true });
    grain.blendMode.opacity.value = 0.015;
    final.push(
      grain,
      new VignetteEffect({ darkness: 0.55, offset: 0.32 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    );
    composer.addPass(new EffectPass(this.camera, ...(final as never[])));
    if (cfg.fxaa) composer.addPass(new EffectPass(this.camera, new FXAAEffect()));
    this.smaa = null;
    composer.setSize(this.renderer.getSize(new THREE.Vector2()).x, this.renderer.getSize(new THREE.Vector2()).y, true);
  }

  setTier(tier: QualityTier) {
    if (tier === this.tier && this.composer.passes.length) return;
    this.tier = tier;
    this.build();
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  /** Cinematic focus transition: the lens racks focus toward a new subject. */
  setFocus(distance: number, range = 4, bokeh = 2.5) {
    this.targetFocus = distance;
    this.targetRange = range;
    this.bokehTarget = bokeh;
  }

  render(dt: number) {
    if (this.dof) {
      const k = 1 - Math.exp(-dt * 2.2);
      this.focusDistance += (this.targetFocus - this.focusDistance) * k;
      this.focusRange += (this.targetRange - this.focusRange) * k;
      const coc = this.dof.circleOfConfusionMaterial;
      coc.worldFocusDistance = this.focusDistance;
      coc.worldFocusRange = this.focusRange;
      this.dof.bokehScale += (this.bokehTarget - this.dof.bokehScale) * k;
    }
    this.composer.render(dt);
  }
}
