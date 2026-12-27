import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glyph } from './Wordmark';

const TAU = Math.PI * 2;
const count = 10;

// Form a circular printing plate. Each glyph is tangent to the rim and
// the four-point registration marks separate successive impressions.
export function printingPlate() {
  const pieces: THREE.BufferGeometry[] = [];
  const mark = new THREE.Shape();
  mark.moveTo(0, 0.5);
  mark.quadraticCurveTo(0.46, 0.46, 0.5, 0);
  mark.quadraticCurveTo(0.54, 0.46, 1, 0.5);
  mark.quadraticCurveTo(0.54, 0.54, 0.5, 1);
  mark.quadraticCurveTo(0.46, 0.54, 0, 0.5);
  const word = [...'HIPPO*'].map(ch => {
    const shape = ch === '*' ? mark : glyph(ch);
    const w = new THREE.Box2().setFromPoints(shape.getPoints(32)).max.x;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.44, curveSegments: 16, bevelEnabled: false });
    const size = ch === '*' ? 0.55 : 1;
    geo.translate(-w / 2, -0.5, -0.44);
    geo.scale(size, size, 1);
    return { width: w * size + (ch === '*' ? 0.35 : 0.14), geo };
  });
  const scale = TAU / (3 * word.reduce((sum, item) => sum + item.width, 0));
  let angle = Math.PI / 3;
  for (let copy = 0; copy < 3; copy++) {
    for (const { width, geo } of word) {
      const piece = geo.clone();
      piece.scale(scale * 0.82, 0.295, scale);
      piece.translate(0, 1, 0);
      piece.rotateZ(angle - width * scale / 2);
      pieces.push(piece);
      angle -= width * scale;
    }
  }
  const merged = mergeGeometries(pieces);
  for (const g of pieces) g.dispose();
  for (const item of word) item.geo.dispose();
  return merged;
}

export class TypeTunnel {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.05, 180);
  private readonly aperture = new THREE.Vector3();
  private readonly pixels = new THREE.Vector3();
  private readonly clock = { value: 0 };
  private readonly size = new THREE.Vector2();
  private readonly cursor = new THREE.Vector2();
  private readonly aim = new THREE.Vector2();
  private readonly button = document.querySelector<HTMLButtonElement>('#hold-o')!;
  private readonly matrix = new THREE.Matrix4();
  private readonly layers: THREE.InstancedMesh[] = [];
  private mirror?: { target: THREE.WebGLRenderTarget; quad: THREE.Mesh };
  private iris = false;
  private progress = 0;
  private phase = 0;
  private held = false;
  private origin = new THREE.Vector2();
  private pointer: number | null = null;

  constructor(private reduced: boolean) {
    const button = this.button;
    const release = () => {
      this.pointer = null;
      this.held = false;
      document.body.classList.remove('inside-o');
    };
    const press = () => {
      this.held = true;
      this.aim.set(0, 0);
      document.body.classList.add('inside-o');
    };
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.held) return;
      this.pointer = e.pointerId;
      this.origin.set(e.clientX, e.clientY);
      button.setPointerCapture(e.pointerId);
      press();
    });
    button.addEventListener('pointermove', e => {
      if (this.pointer !== e.pointerId || this.reduced) return;
      const scale = Math.min(innerWidth, innerHeight);
      this.aim.set((e.clientX - this.origin.x) / scale, (this.origin.y - e.clientY) / scale).clampLength(0, 0.55);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(event, release);
    }
    button.addEventListener('contextmenu', e => e.preventDefault());
    button.addEventListener('keydown', e => {
      if (e.key === 'Escape') release();
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) press();
    });
    button.addEventListener('keyup', e => {
      if (e.key === ' ' || e.key === 'Enter') release();
    });
    button.addEventListener('blur', release);
    window.addEventListener('blur', release);
    window.addEventListener('scroll', release, { passive: true });
  }

  private build() {
    const uniforms = { aperture: { value: this.pixels }, phase: this.clock };
    // Clip every surface to the expanding hole in drawing-buffer pixels.
    const mask = `
      uniform vec3 aperture;
      void clipToO() {
        if (distance(gl_FragCoord.xy, aperture.xy) > aperture.z) discard;
      }
    `;
    // The vanishing point and three bundles of wires share the plates' pitch.
    const threads = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { ...uniforms, cursor: { value: this.cursor } },
      vertexShader: `
        varying vec2 plane;
        void main() {
          plane = (position.xy + projectionMatrix[2].xy) /
            vec2(projectionMatrix[0].x, projectionMatrix[1].y);
          gl_Position = vec4(position.xy, 1., 1.);
        }`,
      fragmentShader: mask + `
        uniform float phase;
        uniform vec2 cursor;
        varying vec2 plane;
        void main() {
          clipToO();
          vec2 p = plane - cursor * .48;
          float r = max(length(p), .0001);
          float a = atan(p.y, p.x);
          float layer = -log(r * .53) / log(1.56);
          float turn = a - .33 * layer - phase * .9;
          float u = fract(turn * 3. / 6.28318 + .5) - .5;
          float strand = abs(fract(u * 36. + .5) - .5);
          float aa = min(.5, fwidth(turn) * 17.);
          float silk = (1. - smoothstep(.02, .09 + aa, strand))
            * (1. - smoothstep(.085, .098, abs(u))) * smoothstep(.09,.36,r);
          float star = r * (1. + 2.8 * abs(sin(2. * (a + phase * .35))));
          float glow = .14 * exp(-r * 110.) + 1. - smoothstep(.010, .012, star);
          float edge = aperture.z - distance(gl_FragCoord.xy, aperture.xy);
          gl_FragColor = vec4(vec3(glow + .36 * silk + 1. - smoothstep(0., 3., edge)), 1.);
        }`,
      depthWrite: false, depthTest: false,
    }));
    threads.frustumCulled = false;
    threads.renderOrder = -1;
    this.scene.add(threads);
    const vertexShader = `
      varying vec3 normalV;
      varying float distanceV;
      varying vec3 local;
      void main() {
        vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        normalV = mat3(instanceMatrix) * normal;
        distanceV = -view.z;
        local = position;
        gl_Position = projectionMatrix * view;
      }
    `;
    const plate = new THREE.ShaderMaterial({
      uniforms, vertexShader,
      fragmentShader: mask + `
        varying vec3 normalV;
        varying float distanceV;
        varying vec3 local;
        void main() {
          clipToO();
          float d = distanceV;
          float fade = smoothstep(.48, .99, d) * (1. - smoothstep(12., 47., d));
          float front = smoothstep(.5,.98,normalV.z);
          float sheen = dot(normalize(normalV), normalize(vec3(-.6,.7,.4)));
          float edge = .15 + .55 * max(sheen, 0.) + .2 * cos(170. * local.z);
          float face = .93 - .22 * smoothstep(.94,1.15,length(local.xy));
          gl_FragColor = vec4(vec3(max(.025, mix(edge,face,front)) * fade),1.);
        }`,
    });
    const track = new THREE.ShaderMaterial({
      uniforms, vertexShader,
      fragmentShader: mask + `
        varying float distanceV;
        void main() {
          clipToO();
          gl_FragColor = vec4(vec3(.42 * (1.-smoothstep(6.,28.,distanceV))),1.);
        }`,
    });
    for (const mesh of [
      new THREE.InstancedMesh(printingPlate(), plate, count),
      new THREE.InstancedMesh(new THREE.TorusGeometry(1.205, 0.003, 5, 256), track, count),
    ]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.layers.push(mesh);
      this.scene.add(mesh);
    }
  }

  private makeMirror() {
    const target = new THREE.WebGLRenderTarget(1, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: {
        source: { value: target.texture }, aperture: { value: this.pixels },
        size: { value: this.size }, phase: this.clock, aim: { value: this.cursor },
      },
      depthTest: false, depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */ `
        uniform sampler2D source;
        uniform vec3 aperture;
        uniform vec2 size, aim;
        uniform float phase;
        void main() {
          vec2 p = gl_FragCoord.xy;
          float edge = aperture.z - distance(p,aperture.xy);
          if (edge < 0.) discard;
          vec2 d = p-size*.5;
          float sector = 1.04719755;
          float a = atan(d.y,d.x) + phase*.32;
          float folded = abs(mod(a+sector*.5,sector)-sector*.5);
          float ray = folded + .45*sin(phase) + aim.x;
          float r = length(d);
          vec2 uv = .5 + r*vec2(cos(ray),sin(ray))/size;
          uv = 1.-abs(mod(uv,2.)-1.);
          vec3 colour = texture2D(source,uv).rgb;
          float seam = min(folded, sector*.5-folded)*r;
          colour += .17*(1.-smoothstep(0.,1.4,seam));
          gl_FragColor = vec4(colour + 1. - smoothstep(0.,3.,edge),1.);
        }
      `,
    }));
    quad.frustumCulled = false;
    return { target, quad };
  }

  update(dt: number, x: number, y: number, available: boolean, iris = false) {
    const b = this.button;
    if (this.iris !== iris && !this.held) {
      this.iris = iris;
      b.setAttribute('aria-label', iris ? 'Hold to enter the kaleidoscope. Release to return.' : 'Hold to enter the HIPPO tunnel. Release to return.');
    }
    b.hidden = !available && !this.held;
    if (available) {
      b.style.left = x + 'px';
      b.style.top = y + 'px';
    }
    this.progress = this.reduced ? Number(this.held)
      : THREE.MathUtils.clamp(this.progress + dt * (this.held ? 1.65 : -2.4), 0, 1);
    if (this.progress === 0) return;
    if (!this.layers.length) this.build();
    if (!this.reduced) this.phase += dt * 0.58;
    this.clock.value = this.phase;
    this.cursor.lerp(this.aim, 1 - Math.exp(-dt * 6));
    const open = THREE.MathUtils.smoothstep(this.progress, 0, 1);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    const offset = this.iris ? 0 : 1 - open;
    this.camera.setViewOffset(innerWidth, innerHeight, (innerWidth / 2 - x) * offset,
      (innerHeight / 2 - y) * offset, innerWidth, innerHeight);
    this.aperture.set(x / innerWidth, 1 - y / innerHeight, open);
    for (let i = 0; i < count; i++) {
      const layer = (i - this.phase % count + count) % count;
      const distance = 0.53 * Math.pow(1.56, layer);
      const twist = 0.33 * layer + this.phase * 0.9;
      const bend = Math.sin(layer * 0.66 + this.phase * 0.72);
      const dx = 0.20 * bend + this.cursor.x * distance * 0.48;
      const dy = 0.14 * Math.cos(layer * 0.77 + this.phase) + this.cursor.y * distance * 0.48;
      this.matrix.makeRotationZ(twist);
      this.matrix.setPosition(dx, dy, -distance);
      for (const mesh of this.layers) mesh.setMatrixAt(i, this.matrix);
    }
    for (const mesh of this.layers) mesh.instanceMatrix.needsUpdate = true;
  }

  render(renderer: THREE.WebGLRenderer, drawPage: () => void) {
    if (this.progress < 1) drawPage();
    if (this.progress <= 0) return;
    renderer.getDrawingBufferSize(this.size);
    const { x, y, z } = this.aperture;
    this.pixels.set(x * this.size.x, y * this.size.y,
      z * Math.hypot(Math.max(x, 1-x) * this.size.x, Math.max(y, 1-y) * this.size.y) + 5);
    const clear = renderer.autoClear;
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    renderer.clearDepth();
    if (this.iris) {
      const { target, quad } = this.mirror ??= this.makeMirror();
      target.setSize(this.size.x, this.size.y);
      renderer.setRenderTarget(target);
      renderer.clear();
      const radius = this.pixels.z;
      this.pixels.z = 2 * Math.max(this.size.x, this.size.y);
      renderer.render(this.scene, this.camera);
      this.pixels.z = radius;
      renderer.setRenderTarget(null);
      renderer.render(quad, this.camera);
    } else renderer.render(this.scene, this.camera);
    renderer.autoClear = clear;
  }
}
