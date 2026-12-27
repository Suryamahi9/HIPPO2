import * as THREE from 'three';
import { mercury } from './Mercury';
import { glyph } from './Wordmark';
import { printingPlate } from './TypeTunnel';
import { clamp, damp, smoothstep } from '../core/math';

const TAU = Math.PI * 2;
type Band = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

// Use the same outlines as the entrance. The texture wraps without a seam
// and the GPU filters the lettering as the ribbon turns away.
function typeset() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.setTransform(358, 0, 0, -408, 28, 460);
  for (const ch of 'HIPPO') {
    const { shape, holes } = glyph(ch).extractPoints(48);
    ctx.beginPath();
    for (const path of [shape, ...holes]) {
      ctx.moveTo(path[0].x, path[0].y);
      for (const v of path) ctx.lineTo(v.x, v.y);
      ctx.closePath();
    }
    ctx.fill('evenodd');
    ctx.translate(Math.max(...shape.map(p => p.x)) + 0.075, 0);
  }
  ctx.translate(0.41, 0.5);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8, r = i % 2 ? 0.115 : 0.365;
    ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function band(map: THREE.Texture, knot = false): Band {
  const geometry = new THREE.PlaneGeometry(1, 1, knot ? 480 : 192, 10);
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      lettering: { value: map }, shift: { value: 0 }, invert: { value: 0 },
      wave: { value: 0 }, repeats: { value: knot ? 8 : 4 },
    },
    defines: knot ? { KNOT: 1 } : {},
    vertexShader: /* glsl */ `
      uniform float wave;
      varying vec2 st;
      varying vec3 eye;
      vec3 thread(float a) {
        return vec3(sin(a)+2.*sin(2.*a), cos(a)-2.*cos(2.*a), -1.1*sin(3.*a))*.32;
      }
      void main() {
        float a = uv.x * 6.2831853;
        float h = uv.y - .5;
        #ifdef KNOT
          vec3 center = thread(a);
          vec3 tangent = normalize(thread(a+.001)-thread(a-.001));
          vec3 side = normalize(cross(vec3(0.,0.,1.),tangent));
          vec3 across = side*cos(.68*sin(3.*a+wave)) + cross(tangent,side)*sin(.68*sin(3.*a+wave));
          vec3 p = center + across*h*.29;
        #else
          vec3 p = vec3(sin(a), h*.36 + wave*sin(3.*a), cos(a));
        #endif
        st = uv;
        vec4 view = modelViewMatrix * vec4(p, 1.);
        eye = view.xyz;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 st;
      varying vec3 eye;
      uniform sampler2D lettering;
      uniform float shift, invert, repeats;
      void main() {
        vec2 uv = vec2(st.x * repeats + shift, st.y);
        vec3 normal = normalize(cross(dFdx(eye), dFdy(eye)));
        float facing = abs(dot(normal, normalize(-eye)));
        float ink = texture2D(lettering, uv).a;
        float edge = min(st.y,1.-st.y);
        float trim = 1.-smoothstep(.009,.024,edge);
        float mark = mix(ink, 1.-ink, invert);
        float highlight = pow(abs(dot(normal,normalize(vec3(.5,.28,.82)))), 22.);
        float c = .009 + .13*highlight + mix(.09,1.35,facing*facing)*mark;
        c = mix(c,.55,trim);
        if (!gl_FrontFacing) c *= .21;
        gl_FragColor = vec4(vec3(c),1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

export class TypeOrbits extends THREE.Group {
  private readonly texture = typeset();
  private readonly belts = Array.from({ length: 5 }, () => band(this.texture));
  private readonly knot = band(this.texture, true);
  private readonly core = mercury();
  private readonly plates: THREE.Mesh[] = [];
  private phase = 0;
  private spin = 0;
  private speed = 0;
  private cursor = new THREE.Vector2();
  readonly center = new THREE.Vector2();
  strength = 0;

  constructor() {
    super();
    this.name = 'Type orbits';
    const geo = printingPlate();
    const face = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    // ExtrudeGeometry groups are merged into one surface. Shade the depth
    // of each plate from its normal to keep the rotating rim legible.
    const colors = [];
    const normal = geo.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) {
      const c = normal.getZ(i) > 0.9 ? 1 : .095;
      colors.push(c, c, c);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    for (let i = 0; i < 5; i++) this.plates.push(new THREE.Mesh(geo, face));
    this.add(...this.belts, this.knot, this.core, ...this.plates);
  }

  drag(dx: number) {
    if (this.visible) {
      this.spin += dx * .009;
      this.speed = clamp(dx * .08, -3, 3);
    }
  }

  update(dt: number, section: number, camera: THREE.PerspectiveCamera, pointer: THREE.Vector2, reduced: boolean, localScroll: number) {
    const index = Math.round(section);
    this.strength = [1, 7, 9, 10].includes(index)
      ? 1 - smoothstep(.28, .5, Math.abs(index - section)) : 0;
    this.visible = this.strength > .005;
    if (!this.visible) return;
    if (!reduced) {
      this.phase += dt;
      this.spin += this.speed * dt;
    }
    this.speed = damp(this.speed, 0, 2.8, dt);
    if (Math.abs(pointer.x) <= 1 && !reduced) this.cursor.lerp(pointer, 1 - Math.exp(-4 * dt));
    const t = this.phase * .34 + this.spin + (section - index) * 1.9;
    const aspect = camera.aspect;
    const mobile = innerWidth <= 900;
    const right = index === 7 || index === 9;
    const x = mobile ? .5 : right ? .745 : .255;
    const y = mobile ? .30 - clamp(localScroll / innerHeight, -.55, .55) : .51;
    this.center.set(x * innerWidth, y * innerHeight);
    const z = 3.6;
    const h = 2 * z * Math.tan(camera.fov * Math.PI / 360);
    const r = mobile ? Math.min(.36 * aspect, .158) : Math.min(.19 * aspect, .335);
    this.position.set((x - .5) * h * aspect, (.5 - y) * h, -z);
    this.scale.setScalar(h * r * this.strength);
    this.rotation.set((.5-y)*h/z + this.cursor.y*.15, (.5-x)*h*aspect/z + this.cursor.x*.18, 0, 'YXZ');
    this.core.visible = index === 1 || index === 7;
    this.core.scale.setScalar(index === 1 ? .52 : .20);
    this.core.material.uniforms.phase.value = this.phase * .68;
    this.core.rotation.y = t;
    this.knot.visible = index === 10;
    this.knot.rotation.set(.24 * Math.cos(t), .5 * Math.sin(t), t * .38);
    this.knot.material.uniforms.shift.value = -t * 1.35;
    this.knot.material.uniforms.wave.value = t;
    this.belts.forEach((b, i) => {
      b.visible = index === 1 ? i < 3 : index === 9;
      if (!b.visible) return;
      const sign = i % 2 ? -1 : 1;
      b.material.uniforms.shift.value = t * sign * .82 + i * .25;
      b.material.uniforms.invert.value = i % 2;
      b.material.uniforms.wave.value = index === 9 ? .065 : 0;
      if (index === 1) {
        b.rotation.set(.23 + i * .32 + .24 * Math.sin(t + i), 0, i * 1.04 + .17 * t, 'ZXY');
        b.scale.setScalar(1 - i * .135);
        b.position.y = 0;
      } else {
        b.rotation.set(.18, .4 * Math.sin(t), -.12, 'ZXY');
        b.scale.setScalar(.7 + .14 * Math.sin(t * 2 + i));
        b.position.y = (i - 2) * .33;
      }
    });
    this.plates.forEach((p, i) => {
      p.visible = index === 7;
      if (!p.visible) return;
      p.rotation.set(.23 * Math.sin(t + i), .26 * Math.cos(t + i), (i%2 ? 1 : -1) * t * (i+1) * .42);
      p.scale.setScalar(.91 * Math.pow(.72, i));
      p.position.z = (i - 2) * .042;
    });
  }
}

