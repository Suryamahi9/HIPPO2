// Studio lighting and a full-resolution procedural sky.
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { QualityTier } from '../types';
import { makeBlobTexture } from './textures';

// Infinite Brutalism architectural background.
function makeSky() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      phase: { value: 0 }, travel: { value: 0 }, width: { value: 1 }, intro: { value: 1 },
      aspect: { value: 1 }, pointer: { value: new THREE.Vector2() }, hover: { value: 0 },
    },
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 screen;
      void main() {
        screen = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float phase, travel, width, aspect, hover, intro;
      uniform vec2 pointer;

      varying vec2 screen;

      float hash(vec2 p) {
        vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973));
        q += dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }

      // Formwork seams, recessed tie holes and aggregate on each concrete face.
      float concrete(vec2 uv) {
        vec2 panel = uv/vec2(1.6,2.4);
        vec2 edge = abs(fract(panel+.5)-.5);
        float seam = smoothstep(.001,.007,min(edge.x,edge.y));
        vec2 hole = (fract(panel*2.)-.5)*vec2(.8,1.2);
        float tie = smoothstep(.012,.023,length(hole));
        float grain = hash(floor(uv*165.));
        float slab = hash(floor(panel));
        return (.65+.23*grain+.12*slab)*(.52+.48*seam)*(.16+.84*tie);
      }

      void main() {
        bool mobile = width <= 900.;
        float t = phase*.14+travel*.36;
        vec2 look = (pointer-.5)*hover;
        vec2 focus = mobile ? vec2(.46,.615) : vec2(.708,.235);
        focus = mix(vec2(.5+.16*sin(travel),.43),focus,intro);
        vec2 ray = (screen-focus-.07*look)*vec2(aspect,1.)*(mobile ? 3.65 : 1.68);
        vec3 eye = vec3(-.78+.33*sin(t)+look.x,1.48+.34*look.y,phase*.22+travel*2.8);
        // Find the inner wall, lintel or floor. In an open bay the ray
        // continues to the next pier, avoiding a loop over the entire hall.
        vec2 dir = mix(vec2(-1.),vec2(1.),step(vec2(0.),ray));
        vec2 hit = (vec2(2.45*dir.x,dir.y>0.?5.8:0.)-eye.xy)
                 / (dir*max(abs(ray),vec2(.00001)));
        float z = min(hit.x,hit.y);
        bool wall = hit.x<hit.y;
        bool floorHit = !wall && ray.y<0.;
        float bay = mod(eye.z+z,4.8);
        bool front = !floorHit && bay>1.55;
        if (front) {
          float next = z+4.8-bay;
          floorHit = ray.y<0. && hit.y<next;
          z = floorHit ? hit.y : next;
        }
        vec3 p = eye+vec3(ray,1.)*z;
        vec2 uv = floorHit ? p.xz : front ? p.xy : wall ? p.zy : p.xz;
        float sun = .74+.29*sin(t*1.2)+.2*look.x;
        float span = min(2.45-p.x,(5.8-p.y)*1.06);
        float shadow = mod(p.z+span*sun,4.8);
        float beam = smoothstep(1.54,1.67,shadow)*(1.-smoothstep(4.68,4.8,shadow));
        float light = floorHit ? .024+.77*beam : front ? .015 :
                      wall && p.x<0. ? .045+.44*beam : .009;
        float corner = min(abs(abs(p.x)-2.45),abs(5.8-p.y));
        if (front) light += .095*exp(-8.*corner);
        if (floorHit) light *= .42+.58*smoothstep(0.,.45,corner);
        light *= concrete(uv);
        light = mix(light,.085,smoothstep(7.,90.,z));
        float mask = mobile ? smoothstep(.46,.60,screen.y)*(1.-smoothstep(.68,.80,screen.y))
                            : smoothstep(.41,.62,screen.x)*(1.-smoothstep(.48,.78,screen.y));
        light *= mix(.065,.004+mask,intro);
        gl_FragColor = vec4(vec3(light), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  sky.frustumCulled = false;
  sky.renderOrder = 2;
  return sky;
}

function buildStudioScene(): THREE.Scene {
  const s = new THREE.Scene();
  // Dark grey (not black) walls so metal reflections never fall to pure black.
  s.add(new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.07, 0.07, 0.075), side: THREE.BackSide })));
  const panel = (w: number, h: number, color: THREE.Color, pos: THREE.Vector3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.copy(pos);
    m.lookAt(0, 1.5, 0);
    s.add(m);
  };
  panel(12, 7, new THREE.Color(3.4, 3.4, 3.5), new THREE.Vector3(0, 7.9, 0)); // top key softbox
  panel(2.2, 10, new THREE.Color(2.8, 2.9, 3.1), new THREE.Vector3(-14.9, 4, 2)); // left rim strip
  panel(8, 5, new THREE.Color(1.7, 1.7, 1.85), new THREE.Vector3(14.9, 4, 3)); // right fill
  panel(12, 0.35, new THREE.Color(6, 1.9, 0.45), new THREE.Vector3(0, 2.2, -14.9)); // electric orange strip
  panel(10, 4, new THREE.Color(0.8, 0.8, 0.9), new THREE.Vector3(0, 4, -14.9)); // back rim panel
  panel(12, 5, new THREE.Color(1.5, 1.5, 1.6), new THREE.Vector3(0, 3, 14.9)); // front fill (behind camera)
  return s;
}

export class Environment {
  readonly group = new THREE.Group();
  readonly key: THREE.DirectionalLight;
  readonly rim: THREE.DirectionalLight;
  readonly fill: THREE.DirectionalLight;
  readonly cursorLight: THREE.PointLight;
  readonly strip: THREE.RectAreaLight;
  readonly galleryLight: THREE.SpotLight;
  private readonly sky = makeSky();

  readonly blob: THREE.Texture;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(buildStudioScene(), 0.035, 0.1, 100).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 1.4;
    pmrem.dispose();

    scene.fog = new THREE.FogExp2(0x070708, 0.026);
    scene.background = new THREE.Color(0x070708);

    this.key = new THREE.DirectionalLight(0xfff1e0, 2.6);
    this.key.position.set(5.5, 9, 6.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    const sc = this.key.shadow.camera;
    sc.left = -7;
    sc.right = 7;
    sc.top = 7;
    sc.bottom = -7;
    sc.near = 1;
    sc.far = 32;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.025;
    this.key.shadow.radius = 3;
    this.group.add(this.key);
    this.group.add(this.key.target);

    this.rim = new THREE.DirectionalLight(0xeeeeee, 2.8);
    this.rim.position.set(-7, 5, -8);
    this.group.add(this.rim);

    // Soft frontal fill: gives the brushed shell readable speculars from the camera side.
    this.fill = new THREE.DirectionalLight(0xfafafa, 0.82);
    this.fill.position.set(-4, 5, 9);
    this.group.add(this.fill);

    this.cursorLight = new THREE.PointLight(0xffd2a6, 4, 16, 2);
    this.cursorLight.position.set(0, 2.5, 3);
    this.group.add(this.cursorLight);

    RectAreaLightUniformsLib.init();
    this.strip = new THREE.RectAreaLight(0xff5a1a, 3.2, 7, 0.5);
    this.strip.position.set(-4.5, 2.6, -3);
    this.strip.lookAt(0, 1.6, 0);
    this.group.add(this.strip);

    this.galleryLight = new THREE.SpotLight(0xfff1e0, 0, 40, Math.PI / 3, 0.6, 1.6);
    this.galleryLight.position.set(30, 9, 0);
    this.galleryLight.target.position.set(30, 0, 0);
    this.group.add(this.galleryLight, this.galleryLight.target);

    this.group.add(this.sky);
    this.blob = makeBlobTexture(256);
    scene.add(this.group);
  }

  /** Soft contact shadow plane (add as child of the scene, not of moving objects). */
  makeBlobShadow(sx: number, sz: number, opacity = 0.75): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, opacity, depthWrite: false, color: 0x000000 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(sx, sz, 1);
    m.renderOrder = 1;
    return m;
  }

  setTier(tier: QualityTier) {
    const size = tier === 'high' ? 2048 : 1024;
    if (this.key.shadow.mapSize.x !== size) {
      this.key.shadow.mapSize.set(size, size);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.key.castShadow = tier !== 'low' || true;
  }

  update(t: number, camAzimuth: number, travel: number, pointer: THREE.Vector2 | null, dt: number, reduced: boolean) {
    const u = this.sky.material.uniforms;
    u.phase.value = t;
    u.travel.value = reduced ? 0 : travel;
    u.intro.value = 1 - THREE.MathUtils.smoothstep(travel, .08, .8);
    u.width.value = innerWidth;
    u.aspect.value = innerWidth / innerHeight;
    const active = !reduced && pointer !== null && Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
    const ease = 1 - Math.exp(-6*dt);
    u.hover.value += (Number(active) - u.hover.value)*ease;
    if (active) {
      const p = u.pointer.value;
      p.x += (.5 + .5*pointer.x - p.x)*ease;
      p.y += (.5 + .5*pointer.y - p.y)*ease;
    }
    // Dynamic studio reflections: the environment slowly counter-rotates with the camera.
    const parent = this.group.parent as THREE.Scene | null;
    if (parent) parent.environmentRotation.y = camAzimuth * 0.12;
  }
}
