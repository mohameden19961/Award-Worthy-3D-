import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, FrontSide, ShaderMaterial, Vector3, type Group, type Mesh } from 'three';
import { useAmbient } from '@/hooks/useMediaQuery';
import { mulberry32, TAU } from '@/lib/math';
import { beamFragment, beamVertex, blackHoleFragment, blackHoleVertex, galaxyDiskFragment, galaxyDiskVertex, galaxyFragment, galaxyVertex } from '@/shaders/blackhole';
import { useApp } from '@/store/app';
import { Sun } from './Planet';

/* ---------------------------------------------------------------- Black hole */

const BOUNDS = 13;

/** `radius` is the event horizon. The bent-light region around it is thirteen times wider. */
export function BlackHole({ radius, tilt = 0.16 }: { radius: number; tilt?: number }) {
  const steps = useApp((s) => s.budget.raySteps);
  const mesh = useRef<Mesh>(null);
  const eye = useMemo(() => new Vector3(), []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: blackHoleVertex,
        fragmentShader: blackHoleFragment,
        // Fewer steps means longer ones, so the ray still makes it out the far side.
        defines: { STEPS: steps, STRIDE: (9 / steps).toFixed(4) },
        uniforms: { uEye: { value: eye }, uTime: { value: 0 }, uBounds: { value: BOUNDS } },
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        side: BackSide,
      }),
    [steps, eye],
  );
  useEffect(() => () => material.dispose(), [material]);
  const ambient = useAmbient();
  useFrame(({ camera }, delta) => {
    if (!mesh.current) return;
    material.uniforms.uTime.value += Math.min(delta, 0.05) * ambient;
    mesh.current.worldToLocal(eye.copy(camera.position));
  });
  return (
    <group rotation={[tilt, 0, tilt * 0.8]} scale={radius}>
      <mesh ref={mesh} material={material}>
        <sphereGeometry args={[BOUNDS, 48, 32]} />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------------------- Pulsar */

const BEAM = 9;

/** A neutron star whose beams are fixed to its magnetic axis, which is not its spin axis. */
export function Pulsar({ radius }: { radius: number }) {
  const spin = useRef<Group>(null);
  const beam = useMemo(
    () => new ShaderMaterial({ vertexShader: beamVertex, fragmentShader: beamFragment, uniforms: { uColor: { value: new Color('#7fb4ff').multiplyScalar(1.5) }, uLength: { value: BEAM } }, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    [],
  );
  // Tip at the star, opening outward along +y.
  const cone = useMemo(() => new ConeGeometry(1.35, BEAM, 48, 1, true).rotateX(Math.PI).translate(0, BEAM / 2, 0), []);
  const field = useMemo(() => {
    // Dipole field lines: r = L sin²θ.
    const points: number[] = [];
    for (let shell = 0; shell < 3; shell++) {
      const reach = 2.6 + shell * 1.7;
      for (let k = 0; k < 10; k++) {
        const phi = (k / 10) * TAU + shell * 0.3;
        let last: [number, number, number] | null = null;
        for (let i = 0; i <= 40; i++) {
          const theta = 0.14 + (i / 40) * (Math.PI - 0.28);
          const r = reach * Math.sin(theta) ** 2;
          const at: [number, number, number] = [r * Math.sin(theta) * Math.cos(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi)];
          if (last && r > 1) points.push(...last, ...at);
          last = at;
        }
      }
    }
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  }, []);
  useEffect(
    () => () => {
      beam.dispose();
      cone.dispose();
      field.dispose();
    },
    [beam, cone, field],
  );
  const ambient = useAmbient();
  useFrame((_, delta) => {
    // 11.2 turns a second in reality. Forty times slower here, both to see it and to avoid a strobe.
    if (spin.current) spin.current.rotation.y += Math.min(delta, 0.05) * (11.2 / 40) * TAU * ambient;
  });
  return (
    <group rotation={[0.25, 0, -0.2]}>
      <group ref={spin}>
        <Sun radius={radius} hot="#f3f8ff" cool="#8fb6ff" glow="#6f9dff" gain={1.7} corona={6} />
        <group rotation={[0, 0, 0.62]} scale={radius}>
          {[0, Math.PI].map((flip) => (
            <mesh key={flip} rotation={[flip, 0, 0]} geometry={cone} material={beam} raycast={() => null} />
          ))}
          <lineSegments geometry={field} raycast={() => null}>
            <lineBasicMaterial color="#6f8dff" transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
          </lineSegments>
        </group>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------- Galaxy */

/** Points scattered along two wound arms, around an older, yellower bulge. */
export function Galaxy({ radius, count = 42000 }: { radius: number; count?: number }) {
  const share = useApp((s) => s.budget.particles);
  const dpr = useThree((s) => s.viewport.dpr);
  const height = useThree((s) => s.size.height);
  const group = useRef<Group>(null);
  const n = Math.round(count * share);

  const geometry = useMemo(() => {
    const random = mulberry32(31);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(TAU * random());
    const position = new Float32Array(n * 3);
    const color = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const c = new Color();
    const old = new Color('#ffd9a6');
    const young = new Color('#8fb3ff');
    const nursery = new Color('#ff7f9c');
    for (let i = 0; i < n; i++) {
      const kind = random();
      let r: number;
      let angle: number;
      let y: number;
      let gain: number;
      if (kind < 0.24) {
        // Bulge.
        r = Math.abs(gauss()) * 0.11;
        angle = random() * TAU;
        y = gauss() * 0.045 * Math.exp(-r * 3);
        c.copy(old);
        gain = 0.55;
      } else {
        r = 0.08 + Math.min(1.1, -Math.log(1 - random() * 0.96) * 0.33);
        const inArm = kind < 0.78;
        const arm = random() < 0.5 ? 0 : Math.PI;
        // A logarithmic spiral. Stars scatter further from the arm the further out they are.
        angle = inArm ? arm + Math.log(r / 0.08) * 2.5 + gauss() * (0.2 + 0.1 * r) : random() * TAU;
        y = gauss() * 0.012;
        c.copy(old).lerp(young, Math.min(1, r * 1.5) * (inArm ? 1 : 0.45));
        if (inArm && random() < 0.035) c.copy(nursery);
        gain = inArm ? 0.42 : 0.22;
      }
      position.set([Math.cos(angle) * r, y, Math.sin(angle) * r], i * 3);
      const k = gain * (0.35 + random() * 0.9);
      color.set([c.r * k, c.g * k, c.b * k], i * 3);
      size[i] = 0.5 + random() ** 6 * 2.4;
    }
    return new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)).setAttribute('aColor', new BufferAttribute(color, 3)).setAttribute('aSize', new BufferAttribute(size, 1));
  }, [n]);
  const material = useMemo(
    () => new ShaderMaterial({ vertexShader: galaxyVertex, fragmentShader: galaxyFragment, uniforms: { uPixel: { value: 1 } }, transparent: true, blending: AdditiveBlending, depthWrite: false, side: FrontSide }),
    [],
  );
  useEffect(() => {
    material.uniforms.uPixel.value = dpr * (height / 900);
  }, [material, dpr, height]);
  const glow = useMemo(
    () => new ShaderMaterial({ vertexShader: galaxyDiskVertex, fragmentShader: galaxyDiskFragment, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(
    () => () => {
      material.dispose();
      glow.dispose();
    },
    [material, glow],
  );
  const ambient = useAmbient();
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y -= Math.min(delta, 0.05) * 0.018 * ambient;
  });
  return (
    <group rotation={[1.02, 0, 0.5]} scale={radius}>
      <group ref={group}>
        <mesh material={glow} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <circleGeometry args={[1.15, 64]} />
        </mesh>
        <points geometry={geometry} material={material} raycast={() => null} />
      </group>
    </group>
  );
}
