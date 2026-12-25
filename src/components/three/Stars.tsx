import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ShaderMaterial, Vector3 } from 'three';
import { useAmbient } from '@/hooks/useMediaQuery';
import { mulberry32 } from '@/lib/math';
import { useApp } from '@/store/app';

interface Props {
  count: number;
  /** Radii of the shell the stars fill. */
  inner?: number;
  outer?: number;
  size?: number;
  seed?: number;
  /**
   * A mass that bends light passing it. Stars behind it are displaced outward by the
   * point-lens equation θ = ½(β + √(β² + 4θE²)), which gathers them into an Einstein ring.
   */
  lens?: { position: [number, number, number]; einstein: number };
  opacity?: number;
  /** Only fill the cap facing -z, out to this polar angle. Spends the budget where a fixed camera looks. */
  cap?: number;
}

const vertex = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uPixel;
uniform float uTime;
uniform vec3 uLens;
uniform float uEinstein;
varying vec3 vColor;
varying float vGain;
void main(){
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vGain = 1.;
  if (uEinstein > 0.) {
    vec3 lens = (viewMatrix * vec4(uLens, 1.)).xyz;
    float dl = length(lens);
    float ds = length(view.xyz);
    vec3 axis = lens / dl;
    vec3 dir = view.xyz / ds;
    float along = dot(dir, axis);
    if (along > 0. && ds > dl) {
      float beta = acos(clamp(along, -1., 1.));
      float thetaE = uEinstein * sqrt((ds - dl) / ds);
      float theta = .5 * (beta + sqrt(beta * beta + 4. * thetaE * thetaE));
      vec3 side = normalize(dir - axis * along + 1e-6);
      view.xyz = (axis * cos(theta) + side * sin(theta)) * ds;
      float u = max(beta / thetaE, .12);
      vGain = min((u * u + 2.) / (u * sqrt(u * u + 4.)), 5.);
    }
  }
  float twinkle = .82 + .18 * sin(uTime * (1. + aSize) + position.x * 7.);
  vColor = aColor * twinkle;
  gl_PointSize = clamp(aSize * uPixel * 60. / -view.z, 1., 9. * uPixel) * min(vGain, 1.8);
  gl_Position = projectionMatrix * view;
}`;

const fragment = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vGain;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  float a = smoothstep(1., 0., d);
  gl_FragColor = vec4(vColor * vGain, a * a * uOpacity);
  #include <colorspace_fragment>
}`;

const TINTS = ['#ffffff', '#cfd6ff', '#a89dff', '#8fe6ff', '#ffe2c4'].map((c) => new Color(c));

export function Stars({ count, inner = 14, outer = 60, size = 1, seed = 7, lens, opacity = 1, cap = Math.PI }: Props) {
  const particles = useApp((s) => s.budget.particles);
  const dpr = useThree((s) => s.viewport.dpr);
  const total = Math.round(count * particles);

  const geometry = useMemo(() => {
    const random = mulberry32(seed);
    const position = new Float32Array(total * 3);
    const color = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const p = new Vector3();
    for (let i = 0; i < total; i++) {
      const z = -(1 - random() * (1 - Math.cos(cap)));
      const a = random() * Math.PI * 2;
      const r = Math.cbrt(inner ** 3 + (outer ** 3 - inner ** 3) * random());
      const s = Math.sqrt(1 - z * z);
      p.set(s * Math.cos(a), s * Math.sin(a), z).multiplyScalar(r).toArray(position, i * 3);
      TINTS[random() < 0.55 ? 0 : 1 + Math.floor(random() * 4)].toArray(color, i * 3);
      // Few bright stars, many faint ones.
      sizes[i] = (0.35 + Math.pow(random(), 7) * 2.4) * size;
    }
    return new BufferGeometry()
      .setAttribute('position', new BufferAttribute(position, 3))
      .setAttribute('aColor', new BufferAttribute(color, 3))
      .setAttribute('aSize', new BufferAttribute(sizes, 1));
  }, [total, inner, outer, size, seed, cap]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uPixel: { value: 1 },
          uTime: { value: 0 },
          uLens: { value: new Vector3() },
          uEinstein: { value: 0 },
          uOpacity: { value: 1 },
        },
      }),
    [],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const ambient = useAmbient();
  useFrame((_, delta) => {
    const u = material.uniforms;
    u.uPixel.value = dpr;
    u.uTime.value += delta * ambient;
    u.uOpacity.value = opacity;
    if (lens) {
      u.uLens.value.fromArray(lens.position);
      u.uEinstein.value = lens.einstein;
    }
  });

  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />;
}
