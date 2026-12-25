import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ShaderMaterial, Vector4 } from 'three';
import { useApp } from '@/store/app';

export const MAX_WELLS = 32;

/** x, z, mass, softening radius. Mutated in place every frame by whoever owns the bodies. */
export type Wells = Vector4[];
export const createWells = (): Wells => Array.from({ length: MAX_WELLS }, () => new Vector4());

/** Same surface as the shader, for placing objects on the sheet. */
export function latticeHeight(wells: Wells, count: number, x: number, z: number, strength: number, depth: number) {
  let raw = 0;
  for (let i = 0; i < count; i++) {
    const w = wells[i];
    raw += w.z / Math.sqrt((x - w.x) ** 2 + (z - w.y) ** 2 + w.w * w.w);
  }
  return -depth * (1 - Math.exp((-raw * strength) / depth));
}

interface Props {
  wells: RefObject<{ list: Wells; count: number }>;
  size?: number;
  lines?: number;
  strength?: number;
  /** Deepest the sheet can sink. */
  depth?: number;
  color?: string;
  deepColor?: string;
  opacity?: number;
  position?: [number, number, number];
}

const vertex = /* glsl */ `
uniform vec4 uWells[${MAX_WELLS}];
uniform int uCount;
uniform float uStrength;
uniform float uDepth;
uniform float uSize;
varying float vSink;
varying float vFade;
void main(){
  float raw = 0.;
  for (int i = 0; i < ${MAX_WELLS}; i++) {
    if (i >= uCount) break;
    vec4 w = uWells[i];
    vec2 d = position.xz - w.xy;
    raw += w.z / sqrt(dot(d, d) + w.w * w.w);
  }
  vSink = 1. - exp(-raw * uStrength / uDepth);
  vec3 p = vec3(position.x, -uDepth * vSink, position.z);
  vFade = smoothstep(1., .25, length(position.xz) / (uSize * .5));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;

const fragment = /* glsl */ `
uniform vec3 uColor; uniform vec3 uDeep; uniform float uOpacity;
varying float vSink; varying float vFade;
void main(){
  vec3 c = mix(uColor, uDeep, smoothstep(.12, .85, vSink)) * (1. + 1.6 * vSink);
  gl_FragColor = vec4(c, uOpacity * vFade * (.4 + .6 * smoothstep(0., .5, vSink)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * A slice through the gravitational potential. Each mass pushes the sheet down by
 * m / √(d² + s²), evaluated on the GPU for every vertex, so the shape is the field.
 */
export function Lattice({
  wells,
  size = 40,
  lines = 64,
  strength = 1,
  depth = 5,
  color = '#6a5fd6',
  deepColor = '#49d9ff',
  opacity = 0.8,
  position,
}: Props) {
  const tier = useApp((s) => s.tier);
  const geometry = useMemo(() => {
    const n = tier === 'low' ? Math.round(lines * 0.7) : lines;
    const segments = tier === 'low' ? 110 : 200;
    const points = new Float32Array((n + 1) * segments * 2 * 2 * 3);
    let o = 0;
    const put = (x: number, z: number) => {
      points[o++] = x;
      points[o++] = 0;
      points[o++] = z;
    };
    for (let i = 0; i <= n; i++) {
      const c = (i / n - 0.5) * size;
      for (let s = 0; s < segments; s++) {
        const a = (s / segments - 0.5) * size;
        const b = ((s + 1) / segments - 0.5) * size;
        put(a, c);
        put(b, c);
        put(c, a);
        put(c, b);
      }
    }
    return new BufferGeometry().setAttribute('position', new BufferAttribute(points, 3));
  }, [size, lines, tier]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uWells: { value: createWells() },
          uCount: { value: 0 },
          uStrength: { value: 1 },
          uDepth: { value: 5 },
          uSize: { value: 40 },
          uOpacity: { value: 1 },
          uColor: { value: new Color() },
          uDeep: { value: new Color() },
        },
      }),
    [],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const u = material.uniforms;
    u.uWells.value = wells.current.list;
    u.uCount.value = wells.current.count;
    u.uStrength.value = strength;
    u.uDepth.value = depth;
    u.uSize.value = size;
    u.uOpacity.value = opacity;
    u.uColor.value.set(color);
    u.uDeep.value.set(deepColor);
  });

  return <lineSegments geometry={geometry} material={material} position={position} frustumCulled={false} raycast={() => null} />;
}
