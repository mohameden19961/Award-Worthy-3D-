import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { AdditiveBlending, BackSide, Color, DoubleSide, RepeatWrapping, ShaderMaterial, TextureLoader, Vector3, Vector4, type Group, type Mesh } from 'three';
import { useAmbient } from '@/hooks/useMediaQuery';
import {
  airFragment,
  airVertex,
  coronaFragment,
  coronaVertex,
  PLANET_KINDS,
  planetFragment,
  planetVertex,
  ringFragment,
  ringVertex,
  starFragment,
  starVertex,
  type PlanetKind,
} from '@/shaders/planet';
import { useApp } from '@/store/app';

export interface PlanetLook {
  kind: PlanetKind;
  /** Three surface colours. What they mean depends on the kind. */
  colors: [string, string, string];
  air?: string;
  seed?: number;
  /** Equirectangular map for real geography: land, aridity and ice in red, green and blue. */
  map?: string;
  /** Ring radii in planet radii. */
  ring?: { inner: number; outer: number; opacity: number; colors: [string, string] };
  /** Axial tilt in radians. */
  tilt?: number;
  /** Spin in radians per second. */
  spin?: number;
}

interface PlanetProps {
  look: PlanetLook;
  radius: number;
  /** World position of the light source. */
  sun?: Vector3;
  sunColor?: string;
  sunIntensity?: number;
  ambient?: number;
  segments?: number;
  /** Noise octaves. Planets that stay small on screen want fewer, or their detail aliases. */
  octaves?: number;
  children?: ReactNode;
}

const ORIGIN = new Vector3();

export function Planet({ look, radius, sun = ORIGIN, sunColor = '#fff3e2', sunIntensity = 1.9, ambient = 0.012, segments = 64, octaves = 6, children }: PlanetProps) {
  const tier = useApp((s) => s.tier);
  const spin = useRef<Mesh>(null);

  const map = useMemo(() => {
    if (!look.map) return null;
    const texture = new TextureLoader().load(look.map);
    texture.wrapS = RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }, [look.map]);
  useEffect(() => () => map?.dispose(), [map]);

  const { surface, air, ring } = useMemo(() => {
    const shared = { uSun: { value: sun } };
    const ringVec = look.ring ? new Vector4(look.ring.inner, look.ring.outer, look.ring.opacity, 0) : new Vector4();
    return {
      surface: new ShaderMaterial({
        vertexShader: planetVertex,
        fragmentShader: planetFragment,
        defines: { KIND: PLANET_KINDS.indexOf(look.kind), OCTAVES: Math.min(octaves, tier === 'low' ? 3 : tier === 'medium' ? 5 : 6), ...(look.map ? { HAS_MAP: 1 } : {}) },
        uniforms: {
          ...shared,
          uSunColor: { value: new Color(sunColor).multiplyScalar(sunIntensity) },
          uA: { value: new Color(look.colors[0]) },
          uB: { value: new Color(look.colors[1]) },
          uC: { value: new Color(look.colors[2]) },
          uAir: { value: new Color(look.air ?? '#000000') },
          uTime: { value: 0 },
          uSeed: { value: look.seed ?? 0 },
          uAmbient: { value: ambient },
          uRing: { value: ringVec },
          uMap: { value: map },
        },
      }),
      air: look.air
        ? new ShaderMaterial({
            vertexShader: airVertex,
            fragmentShader: airFragment,
            uniforms: { ...shared, uAir: { value: new Color(look.air) } },
            side: BackSide,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
          })
        : null,
      ring: look.ring
        ? new ShaderMaterial({
            vertexShader: ringVertex,
            fragmentShader: ringFragment,
            uniforms: { ...shared, uA: { value: new Color(look.ring.colors[0]) }, uB: { value: new Color(look.ring.colors[1]) }, uRing: { value: ringVec } },
            side: DoubleSide,
            transparent: true,
            depthWrite: false,
          })
        : null,
    };
  }, [look, map, sun, sunColor, sunIntensity, ambient, octaves, tier]);

  useEffect(
    () => () => {
      surface.dispose();
      air?.dispose();
      ring?.dispose();
    },
    [surface, air, ring],
  );

  const flow = useAmbient();
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * flow;
    surface.uniforms.uTime.value += dt;
    if (spin.current) spin.current.rotation.y += dt * (look.spin ?? 0.12);
  });

  return (
    <group rotation={[look.tilt ?? 0, 0, (look.tilt ?? 0) * 0.6]} scale={radius}>
      <mesh ref={spin} material={surface}>
        <sphereGeometry args={[1, segments, Math.round(segments * 0.75)]} />
      </mesh>
      {air && (
        <mesh material={air} scale={1.09} raycast={() => null}>
          <sphereGeometry args={[1, 48, 32]} />
        </mesh>
      )}
      {ring && look.ring && (
        <mesh material={ring} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[look.ring.inner, look.ring.outer, 160, 1]} />
        </mesh>
      )}
      {children}
    </group>
  );
}

interface SunProps {
  radius: number;
  hot?: string;
  cool?: string;
  glow?: string;
  gain?: number;
  /** Corona width in star radii. */
  corona?: number;
}

/** A self-luminous star: convection cells, limb darkening, and a camera-facing corona. */
export function Sun({ radius, hot = '#fff1cf', cool = '#ff9a3d', glow = '#ffb066', gain = 1.9, corona = 6 }: SunProps) {
  const tier = useApp((s) => s.tier);
  const group = useRef<Group>(null);
  const { surface, halo } = useMemo(
    () => ({
      surface: new ShaderMaterial({
        vertexShader: starVertex,
        fragmentShader: starFragment,
        defines: { OCTAVES: tier === 'low' ? 3 : 5 },
        uniforms: { uTime: { value: 0 }, uA: { value: new Color(hot) }, uB: { value: new Color(cool) }, uGain: { value: gain } },
      }),
      halo: new ShaderMaterial({
        vertexShader: coronaVertex,
        fragmentShader: coronaFragment,
        uniforms: { uTime: { value: 0 }, uA: { value: new Color(glow) }, uInner: { value: 1 / corona }, uGain: { value: gain * 0.75 }, uSize: { value: corona * 2 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    }),
    [hot, cool, glow, gain, corona, tier],
  );
  useEffect(
    () => () => {
      surface.dispose();
      halo.dispose();
    },
    [surface, halo],
  );
  const flow = useAmbient();
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * flow;
    surface.uniforms.uTime.value += dt;
    halo.uniforms.uTime.value += dt;
  });
  return (
    <group ref={group} scale={radius}>
      <mesh material={surface}>
        <sphereGeometry args={[1, 64, 48]} />
      </mesh>
      <mesh material={halo} frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </group>
  );
}
