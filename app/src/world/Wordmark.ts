import * as THREE from 'three';
import { gsap } from 'gsap';

// Draw the mark in one-unit cap heights. The P bowls and O share a circular profile.
export function glyph(letter: string) {
  const s = new THREE.Shape();
  if (letter === 'O') {
    s.absellipse(0.56, 0.5, 0.56, 0.51, 0, Math.PI * 2, false, 0);
    const counter = new THREE.Path();
    counter.absellipse(0.56, 0.5, 0.245, 0.25, 0, Math.PI * 2, true, 0);
    s.holes.push(counter);
  } else if (letter === 'P') {
    s.moveTo(0, 0);
    s.lineTo(0.32, 0);
    s.lineTo(0.32, 0.25);
    s.lineTo(0.6, 0.25);
    s.absarc(0.6, 0.625, 0.375, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, 1);
    const counter = new THREE.Path();
    counter.moveTo(0.32, 0.75);
    counter.lineTo(0.53, 0.75);
    counter.absarc(0.53, 0.625, 0.125, Math.PI / 2, -Math.PI / 2, true);
    counter.lineTo(0.32, 0.5);
    counter.closePath();
    s.holes.push(counter);
  } else {
    const outline = letter === 'H'
      ? [[0,0],[0.32,0],[0.32,0.37],[0.71,0.37],[0.71,0],[1.03,0],[1.03,1],[0.71,1],[0.71,0.63],[0.32,0.63],[0.32,1],[0,1]]
      : [[0,0],[0.32,0],[0.32,1],[0,1]];
    for (const [x, y] of outline) s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

const rows = 16;

// Cut the extruded triangles once. Each strip can then move independently
// without separate draw calls or a full-screen masking pass.
function sliceGlyph(shape: THREE.Shape, width: number) {
  const source = new THREE.ExtrudeGeometry(shape, { depth: 0.15, bevelEnabled: false, curveSegments: 48 });
  source.translate(-width / 2, -0.5, -0.15);
  const positions: number[] = [];
  const strips: number[] = [];
  const vertices = source.getAttribute('position');
  function clip(polygon: THREE.Vector3[], y: number, sign: number) {
    const result: THREE.Vector3[] = [];
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const inside = sign * (a.y - y) >= 0;
      if (inside) result.push(a);
      if (inside !== (sign * (b.y - y) >= 0)) {
        result.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y)));
      }
    });
    return result;
  }
  const pitch = 1.02 / rows;
  for (let i = 0; i < vertices.count; i += 3) {
    const triangle = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(vertices, i + j));
    const ys = triangle.map(p => p.y);
    const min = Math.min(...ys), max = Math.max(...ys);
    for (let row = 0; row < rows; row++) {
      const bottom = row * pitch - 0.51;
      if (max < bottom || min > bottom + pitch) continue;
      const cut = clip(clip(triangle, bottom, 1), bottom + pitch, -1);
      for (let j = 2; j < cut.length; j++) {
        for (const v of [cut[0], cut[j - 1], cut[j]]) {
          positions.push(v.x, v.y, v.z);
          strips.push(row);
        }
      }
    }
  }
  source.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('strip', new THREE.Float32BufferAttribute(strips, 1));
  return geo;
}

function silver() {
  return new THREE.ShaderMaterial({
    uniforms: { travel: { value: 0 }, pointer: { value: new THREE.Vector2(-10, -10) } },
    vertexShader: /* glsl */ `
      attribute float strip;
      uniform float travel;
      uniform vec2 pointer;
      varying vec3 surface;
      varying float row;
      void main() {
        row = strip;
        surface = position;
        vec3 p = position;
        float h = (row + 0.5) / ${rows}.0;
        float wave = sin(h * 6.283 + 0.3);
        float lag = 0.22 * (1.0 - h) + 0.07 * mod(row, 2.0);
        float remaining = 1.0 - smoothstep(lag, 1.0, travel);
        p.x += p.y * 0.1 - p.z * 0.24;
        p.y += p.z * 0.42;
        p.x += remaining * (0.57 + wave * 0.27);
        p.z += 0.20 * wave * remaining * (1.0 - remaining);
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        vec2 delta = clip.xy / clip.w - pointer;
        float ripple = exp(-dot(delta, delta) * 30.0);
        p.x += ripple * 0.043 * sin(h * 9.42);
        p.z += ripple * 0.09;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 surface;
      varying float row;
      uniform float travel;
      void main() {
        float y = (surface.y + 0.51) * ${rows}.0 / 1.02 - row;
        float h = row / ${rows - 1}.0;
        float gap = 0.025 + 0.36 * pow(1.0 - h, 4.0) + 0.25 * (1.0 - travel);
        float aa = max(fwidth(y), 0.001);
        float seam = smoothstep(gap - aa * 0.5, gap + aa * 0.5, y);
        float satin = 0.84 + h * 0.68 + 0.22 * sin(surface.x * 4.0 + h * 5.0);
        float face = satin * (0.62 + 0.62 * smoothstep(0.0, 0.6, y));
        float edge = 0.018 + 0.22 * pow(0.5 + 0.5 * cos(surface.z * 124.0), 4.0);
        float ink = mix(edge, face, step(-0.0001, surface.z));
        gl_FragColor = vec4(vec3(mix(0.003, ink, seam)), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

export class Wordmark extends THREE.Group {
  readonly opening = new THREE.Vector2();
  ready = false;
  private readonly letters: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; center: number; progress: number }[] = [];
  private readonly span: number;
  private timeline?: gsap.core.Tween;

  constructor(private reduced: boolean) {
    super();
    this.name = 'HIPPO';
    let x = 0;
    const gap = 0.055;
    for (const letter of 'HIPPO') {
      const shape = glyph(letter);
      const w = new THREE.Box2().setFromPoints(shape.getPoints(48)).max.x;
      const mesh = new THREE.Mesh(sliceGlyph(shape, w), silver());
      mesh.name = letter;
      this.letters.push({ mesh, center: x + w / 2, progress: reduced ? 1 : 0 });
      this.add(mesh);
      x += w + gap;
    }
    this.span = x - gap;
  }

  play() {
    this.timeline?.kill();
    this.timeline = gsap.fromTo(this.letters, { progress: 0 }, {
      progress: 1, duration: 1.22, stagger: 0.26, ease: 'none',
    });
  }

  layout(camera: THREE.PerspectiveCamera, height: number, scrollY: number, pointer: THREE.Vector2, dt: number) {
    this.visible = scrollY < height * 0.65;
    if (!this.visible) return;
    const distance = 2.5;
    const frame = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const width = frame * camera.aspect;
    const cap = frame * Math.min(0.29, camera.aspect * 0.31);
    const scaleX = width * 0.89 / this.span;
    this.scale.set(scaleX, cap, Math.min(scaleX, cap));
    const top = Math.max(0.115, Math.min(0.22, 84 / height));
    this.position.set(0, frame * (0.5 - top + scrollY / height) - cap / 2, -distance);
    for (const { mesh, center, progress } of this.letters) {
      const target = center - this.span / 2;
      const remaining = (1 - progress) ** 3;
      mesh.position.x = THREE.MathUtils.lerp(target, this.span * 0.76, remaining);
      mesh.rotation.y = remaining * -1.18;
      mesh.material.uniforms.travel.value = progress;
      if (!this.reduced) mesh.material.uniforms.pointer.value.lerp(pointer, 1 - Math.exp(-dt * 12));
      if (mesh.name === 'O') {
        this.ready = progress === 1;
        this.opening.set((0.5 + mesh.position.x * scaleX / width) * height * camera.aspect,
          (0.5 - this.position.y / frame) * height);
      }
    }
  }
}
