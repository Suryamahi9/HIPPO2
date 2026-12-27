import * as THREE from 'three';

export function mercury(geometry: THREE.BufferGeometry = new THREE.SphereGeometry(1, 96, 64)) {
  return new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: {
      phase: { value: 0 }, intensity: { value: 1 }, gloss: { value: 1 },
      tint: { value: new THREE.Color() }, amplitude: { value: 0.09 },
    },
    vertexShader: /* glsl */ `
      uniform float phase, amplitude;
      varying vec3 eye;
      varying vec3 polished;
      void main() {
        vec3 a = vec3(4.,5.,4.) * position + vec3(phase,-phase,0.);
        vec3 c = cos(a), s = sin(a);
        float radius = 1. + amplitude*s.x*c.y*s.z;
        vec3 grad = amplitude*vec3(4.*c.x*c.y*s.z,-5.*s.x*s.y*s.z,4.*s.x*c.y*c.z);
        polished = normalMatrix * (normal*radius - grad + normal*dot(normal,grad));
        vec4 p = modelViewMatrix * vec4(position*radius, 1.);
        eye = p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform float intensity, gloss;
      varying vec3 eye;
      varying vec3 polished;
      void main() {
        vec3 n = normalize(polished);
        vec3 v = normalize(eye);
        vec3 r = reflect(v,n);
        float y = r.y + .22*sin(6.*r.x + 2.*r.z);
        float strip = smoothstep(.035,.09,abs(y))*(1.-smoothstep(.15,.4,abs(y)));
        float rim = pow(1.-abs(dot(n,v)), 2.2);
        float c = .009 + .18*max(0.,y) + strip*1.35 + rim;
        float diffuse = .45 + .46*dot(n,normalize(vec3(-.5,.7,.4)));
        gl_FragColor = vec4(tint * intensity * mix(diffuse,c,gloss),1.);
        #include <colorspace_fragment>
      }
    `,
  }));
}
