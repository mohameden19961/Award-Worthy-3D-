import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { MeshPhysicalMaterial, Vector3, Vector4, type Mesh } from 'three';
import { useAmbient } from '@/hooks/useMediaQuery';
import { useApp } from '@/store/app';

export interface TidalSphereHandle {
  /** Pull the surface toward a world-space point. `strength` 0 relaxes it. */
  pull: (point: Vector3, strength: number) => void;
  /** Send a ripple outward from a world-space point on the surface. */
  strike: (point: Vector3) => void;
}

interface Props {
  radius: number;
  ref?: Ref<TidalSphereHandle>;
  onPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
}

const RIPPLES = 4;

const HEAD = /* glsl */ `
uniform vec3 uTide;
uniform vec4 uRipples[${RIPPLES}];
uniform float uRadius;
varying vec3 vRest;
// Height of the surface above the resting sphere, in the direction n.
float swell(vec3 n){
  float s = length(uTide);
  float h = 0.;
  if (s > 1e-4) {
    // Equilibrium tide, the second Legendre polynomial: a bulge on the near side AND the far side.
    float c = dot(n, uTide / s);
    h += s * (1.5 * c * c - .5);
  }
  for (int i = 0; i < ${RIPPLES}; i++) {
    float age = uRipples[i].w;
    if (age < 0. || age > 4.) continue;
    float front = acos(clamp(dot(n, uRipples[i].xyz), -1., 1.)) - age * 1.5;
    h += .07 * exp(-front * front * 9.) * sin(front * 16.) * exp(-age * 1.1);
  }
  return h;
}
vec3 surface(vec3 n){ return n * (uRadius + swell(n)); }
`;

/** A mass of liquid metal. Its shape is computed per vertex, normals included. */
export function TidalSphere({ radius, ref, onPointerDown }: Props) {
  const segments = useApp((s) => s.budget.heroSegments);
  const mesh = useRef<Mesh>(null);

  const sim = useMemo(
    () => ({
      tide: new Vector3(),
      velocity: new Vector3(),
      goal: new Vector3(),
      next: 0,
      uniforms: {
        uTide: { value: new Vector3() },
        uRadius: { value: radius },
        uRipples: { value: Array.from({ length: RIPPLES }, () => new Vector4(0, 1, 0, -1)) },
      },
    }),
    [radius],
  );

  const material = useMemo(() => {
    const m = new MeshPhysicalMaterial({
      color: '#9a9db6',
      metalness: 1,
      roughness: 0.17,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      iridescence: 0.55,
      iridescenceIOR: 1.7,
      iridescenceThicknessMaximum: 380,
    });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, sim.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `
          vec3 n0 = normalize(position);
          vec3 tA = normalize(cross(n0, abs(n0.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)));
          vec3 tB = cross(n0, tA);
          const float EPS = .012;
          vec3 s0 = surface(n0);
          vec3 sA = surface(normalize(n0 + tA * EPS));
          vec3 sB = surface(normalize(n0 + tB * EPS));
          vec3 objectNormal = normalize(cross(sB - s0, sA - s0));
          if (dot(objectNormal, n0) < 0.) objectNormal = -objectNormal;
          vRest = n0;`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = s0;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
        // Turned metal: concentric tool marks that only show in the roughness, and fade
        // out where they would be finer than a pixel.
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `#include <roughnessmap_fragment>
          float lat = asin(clamp(vRest.y, -1., 1.)) * 420.;
          float marks = (.5 + .5 * sin(lat)) * smoothstep(2.2, .6, fwidth(lat));
          roughnessFactor += .09 * marks;`,
        );
    };
    return m;
  }, [sim]);

  useEffect(() => () => material.dispose(), [material]);

  useImperativeHandle(
    ref,
    () => ({
      pull: (point, strength) => {
        const local = sim.goal.copy(point);
        mesh.current?.worldToLocal(local);
        local.normalize().multiplyScalar(strength);
      },
      strike: (point) => {
        const slot = sim.uniforms.uRipples.value[sim.next++ % RIPPLES];
        const local = new Vector3().copy(point);
        mesh.current?.worldToLocal(local).normalize();
        slot.set(local.x, local.y, local.z, 0);
      },
    }),
    [sim],
  );

  const ambient = useAmbient();
  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30);
    // An under-damped spring, so the surface sloshes past its target and settles.
    sim.velocity.addScaledVector(sim.goal, 46 * dt).addScaledVector(sim.tide, -46 * dt).multiplyScalar(Math.exp(-2.6 * dt));
    sim.tide.addScaledVector(sim.velocity, dt);
    sim.uniforms.uTide.value.copy(sim.tide);
    sim.uniforms.uRipples.value.forEach((r) => {
      if (r.w >= 0) r.w += dt;
    });
    if (mesh.current) mesh.current.rotation.y += dt * 0.04 * ambient;
  });

  return (
    <mesh ref={mesh} material={material} castShadow receiveShadow onPointerDown={onPointerDown}>
      <sphereGeometry args={[radius, segments, Math.round(segments * 0.75)]} />
    </mesh>
  );
}
