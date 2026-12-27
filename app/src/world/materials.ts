// Material system (ShaderManager): physically based materials plus a GLSL extension of
// MeshPhysicalMaterial that adds cast-metal displacement, anisotropic brushed streaks,
// procedural smudges/scratches and worn edges to the titanium shell.
import * as THREE from 'three';
import { FINISHES } from '../content';
import type { FinishId } from '../types';
import { damp } from '../core/math';
import { makeBrushedMaps } from './textures';

export class Materials {
  readonly maps = makeBrushedMaps(1024);
  readonly shell: THREE.MeshPhysicalMaterial;
  readonly shellDim: THREE.MeshPhysicalMaterial;
  readonly shellHot: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly ivory: THREE.MeshPhysicalMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly iris: THREE.MeshStandardMaterial;
  readonly glow: THREE.MeshStandardMaterial;
  readonly rubber: THREE.MeshStandardMaterial;
  readonly mouth: THREE.MeshStandardMaterial;
  readonly blob: THREE.MeshBasicMaterial;
  private target = FINISHES[0];

  constructor() {
    const m = this.maps;
    const base = {
      roughnessMap: m.roughness,
      normalMap: m.normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      envMapIntensity: 1.25,
    };
    this.shell = this.extend(
      new THREE.MeshPhysicalMaterial({
        color: 0xc9ccd1,
        metalness: 1,
        roughness: 0.8, // multiplied by the brushed map (0.30–0.60) → effective ~0.22–0.43, a satin brushed finish
        anisotropy: 0.6,
        anisotropyRotation: 0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.25,
        ...base,
      }),
      0,
      0.22,
      1.0,
    );
    this.shellDim = this.extend(
      new THREE.MeshPhysicalMaterial({ color: 0x3b3d42, metalness: 0.9, roughness: 0.55, anisotropy: 0.3, ...base }),
      0.0035,
      0.2,
      0.4,
    );
    this.shellHot = new THREE.MeshStandardMaterial({ color: 0xff7a3d, metalness: 0.6, roughness: 0.35, emissive: 0xff5a1a, emissiveIntensity: 0.9 });
    this.dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0.85, roughness: 0.55, envMapIntensity: 0.8 });
    this.chrome = new THREE.MeshStandardMaterial({ color: 0xf0f2f5, metalness: 1, roughness: 0.08, envMapIntensity: 1.4 });
    this.ivory = new THREE.MeshPhysicalMaterial({ color: 0xf1eadf, metalness: 0, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.3, sheen: 0.3, sheenColor: new THREE.Color(0xfff6e6) });
    this.glass = new THREE.MeshPhysicalMaterial({ color: 0x07080a, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.6, envMapIntensity: 1.6 });
    this.iris = new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff5a1a, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.2 });
    this.glow = new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff5a1a, emissiveIntensity: 2.4, roughness: 0.5 });
    this.rubber = new THREE.MeshStandardMaterial({ color: 0x0e0f10, metalness: 0.1, roughness: 0.85 });
    this.mouth = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, metalness: 0.2, roughness: 0.9 });
    this.blob = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false });
  }

  /** Inject the HIPPO titanium shading model into a physical material. */
  private extend(mat: THREE.MeshPhysicalMaterial, displace: number, smudgeStrength: number, wear: number) {
    const uniforms = {
      uDisplace: { value: displace },
      uSmudgeStrength: { value: smudgeStrength },
      uWear: { value: wear },
      uSmudge: { value: this.maps.smudge },
    };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uDisplace;
          varying vec3 vHippoPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          // Cast-metal surface irregularity: low-frequency displacement along the object normal.
          {
            vec3 hp = position * 3.1;
            float hn = sin(hp.x * 1.7 + sin(hp.y * 2.3)) * cos(hp.z * 1.9 + sin(hp.x * 1.1)) * 0.6
                     + sin(hp.y * 4.1 + hp.z * 2.7) * 0.25;
            transformed += normal * hn * uDisplace;
          }`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          #ifdef USE_INSTANCING
            vHippoPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          #else
            vHippoPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #endif`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uSmudgeStrength;
          uniform float uWear;
          uniform sampler2D uSmudge;
          varying vec3 vHippoPos;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          // Procedural surface imperfections: triplanar smudges + micro scratches, worn edges.
          {
            float smA = texture2D(uSmudge, vHippoPos.xz * 0.07).r;
            float smB = texture2D(uSmudge, vHippoPos.xy * 0.07 + 0.37).r;
            float smC = texture2D(uSmudge, vHippoPos.zy * 0.07 + 0.61).r;
            float sm = smA * 0.4 + smB * 0.3 + smC * 0.3;
            // vNormal (view-space) is available here; the perturbed normal only exists later in the shader.
            float fres = pow(1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
            roughnessFactor = clamp(roughnessFactor + (sm - 0.5) * uSmudgeStrength - fres * 0.12 * uWear, 0.05, 1.0);
            diffuseColor.rgb *= (0.9 + sm * 0.2);
            diffuseColor.rgb += fres * uWear * 0.035 * vec3(1.0, 0.95, 0.9);
          }`,
        );
      mat.userData.shader = shader;
    };
    mat.customProgramCacheKey = () => 'hippo-titanium-v1';
    return mat;
  }

  setFinish(id: FinishId) {
    this.target = FINISHES.find((f) => f.id === id) ?? FINISHES[0];
  }

  /** Frame-rate independent blend of the shell toward the selected finish. */
  update(dt: number) {
    const t = this.target;
    const k = 1 - Math.exp(-dt * 3.5);
    const s = this.shell;
    s.color.lerp(new THREE.Color(t.color), k);
    s.metalness = damp(s.metalness, t.metalness, 3.5, dt);
    s.roughness = damp(s.roughness, t.id === 'titanium' ? 0.5 : t.roughness, 3.5, dt);
    s.anisotropy = damp(s.anisotropy, t.anisotropy, 3.5, dt);
    s.clearcoat = damp(s.clearcoat, t.clearcoat, 3.5, dt);
    s.emissive.lerp(new THREE.Color(t.emissive), k);
    s.emissiveIntensity = damp(s.emissiveIntensity, t.emissiveIntensity, 3.5, dt);
    // Normal map is meaningless for the ceramic finish.
    const ns = damp(s.normalScale.x, t.id === 'ivory' ? 0.05 : 0.35, 3.5, dt);
    s.normalScale.set(ns, ns);
    const d = this.shellDim;
    d.color.copy(s.color).multiplyScalar(0.28);
    d.metalness = s.metalness;
  }

  dispose() {
    for (const t of Object.values(this.maps)) t.dispose();
    for (const m of [this.shell, this.shellDim, this.shellHot, this.dark, this.chrome, this.ivory, this.glass, this.iris, this.glow, this.rubber, this.mouth, this.blob]) m.dispose();
  }
}
