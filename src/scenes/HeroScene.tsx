import { useFrame, useThree } from '@react-three/fiber';
import { BallCollider, RigidBody } from '@react-three/rapier';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, DoubleSide, Group, Plane, Raycaster, Vector2, Vector3, type Mesh, type PointLight } from 'three';
import { Effects } from '@/components/three/Effects';
import { FloatingObjects, type Probe } from '@/components/three/FloatingObjects';
import { PhysicsWorld } from '@/components/three/PhysicsWorld';
import { Stars } from '@/components/three/Stars';
import { Studio } from '@/components/three/Studio';
import { TidalSphere, type TidalSphereHandle } from '@/components/three/TidalSphere';
import { useReducedMotion, useAmbient } from '@/hooks/useMediaQuery';
import { clamp, damp } from '@/lib/math';
import { useApp } from '@/store/app';

const RADIUS = 2.15;
const MU = 24;
/** Where the pointer lives in depth: just in front of the sphere. */
const PROBE_PLANE = new Plane(new Vector3(0, 0, 1), -2.3);

/** Thin graduated rings, each tilted, marking orbits the way an armillary sphere does. */
function OrbitRings() {
  const rings = useRef<Group>(null);
  useFrame((_, delta) => {
    rings.current?.children.forEach((ring, i) => {
      ring.rotation.z += delta * (0.05 - i * 0.022);
    });
  });
  return (
    <group ref={rings}>
      {[
        { r: 3.55, tilt: [1.24, 0.22, 0], width: 0.012, color: '#8b7cff', arc: Math.PI * 1.62 },
        { r: 4.5, tilt: [1.42, -0.34, 0], width: 0.007, color: '#c9cdf0', arc: Math.PI * 2 },
        { r: 5.7, tilt: [1.12, 0.1, 0], width: 0.009, color: '#49d9ff', arc: Math.PI * 1.2 },
      ].map(({ r, tilt, width, color, arc }) => (
        <mesh key={r} rotation={tilt as [number, number, number]} raycast={() => null}>
          <ringGeometry args={[r - width, r + width, 220, 1, 0, arc]} />
          <meshBasicMaterial color={color} transparent opacity={0.75} side={DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function HeroScene() {
  const { camera, gl } = useThree();
  const viewport = useThree((s) => s.viewport);
  const reduced = useReducedMotion();
  const particles = useApp((s) => s.budget.particles);
  const shadowMap = useApp((s) => Math.min(1024, s.budget.shadowMap));
  const sphere = useRef<TidalSphereHandle>(null);
  const world = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const spark = useRef<Mesh>(null);
  const probe = useRef<Probe>({ position: new Vector3(0, 0, 3), mu: 0 });
  const shocks = useRef<Vector3[]>([]);

  const portrait = viewport.aspect < 0.9;
  const count = portrait ? 18 : Math.round(20 + 26 * particles);

  const input = useMemo(
    () => ({ ndc: new Vector2(), present: false, ray: new Raycaster(), hit: new Vector3(), look: new Vector2(), scroll: 0, idle: 0 }),
    [],
  );

  useEffect(() => {
    // The headline sits above the canvas, so listen on the window, not the canvas.
    const el = gl.domElement;
    const track = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      input.ndc.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
      input.present = event.clientY < box.bottom && event.clientY > box.top;
      input.idle = 0;
    };
    const cast = () => {
      input.ray.setFromCamera(input.ndc, camera);
      return input.ray.ray.intersectPlane(PROBE_PLANE, input.hit);
    };
    const down = (event: PointerEvent) => {
      track(event);
      if (!input.present || (event.target as HTMLElement).closest('a, button, input, [data-ui]')) return;
      if (cast()) {
        shocks.current.push(input.hit.clone());
        sphere.current?.strike(input.hit);
      }
    };
    const gone = (event: PointerEvent) => {
      if (event.type === 'pointerleave' || event.pointerType === 'touch') input.present = false;
    };
    window.addEventListener('pointermove', track, { passive: true });
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', gone);
    window.addEventListener('pointercancel', gone);
    document.documentElement.addEventListener('pointerleave', gone);
    return () => {
      window.removeEventListener('pointermove', track);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', gone);
      window.removeEventListener('pointercancel', gone);
      document.documentElement.removeEventListener('pointerleave', gone);
    };
  }, [camera, gl, input]);

  const ambient = useAmbient();
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime * ambient;
    const p = probe.current;

    if (input.present) {
      input.ray.setFromCamera(input.ndc, camera);
      input.ray.ray.intersectPlane(PROBE_PLANE, input.hit);
    } else {
      // With nobody pointing, a slow companion body keeps the tide moving.
      input.hit.set(Math.cos(t * 0.35) * 3.2, Math.sin(t * 0.5) * 1.6, 2.3);
    }
    p.position.lerp(input.hit, 1 - Math.exp(-9 * dt));
    p.mu = damp(p.mu, input.present ? 9 : 0, 5, dt);

    const distance = Math.max(p.position.length(), RADIUS + 0.5);
    // Tides weaken with the cube of distance.
    sphere.current?.pull(p.position, clamp(9 / distance ** 3, 0, 0.3) * (input.present ? 1 : 0.7));

    if (light.current) {
      light.current.position.copy(p.position);
      light.current.intensity = damp(light.current.intensity, input.present ? 26 : 9, 4, dt);
    }
    if (spark.current) {
      spark.current.position.copy(p.position);
      spark.current.scale.setScalar(damp(spark.current.scale.x, input.present ? 1 : 0.001, 8, dt));
    }

    // Camera: a little parallax from the pointer, a push-in from the scroll.
    const progress = clamp(window.scrollY / window.innerHeight, 0, 1);
    input.scroll = damp(input.scroll, progress, 6, dt);
    const sway = reduced ? 0 : 1;
    input.look.x = damp(input.look.x, input.present ? input.ndc.x : 0, 2.2, dt);
    input.look.y = damp(input.look.y, input.present ? input.ndc.y : 0, 2.2, dt);
    const back = portrait ? 15 : 10.6;
    camera.position.set(
      input.look.x * 0.9 * sway + Math.sin(t * 0.11) * 0.35 * sway,
      input.look.y * 0.5 * sway + 0.5 - input.scroll * 2.2 * sway,
      back - input.scroll * 2.4 * sway,
    );
    camera.lookAt(0, 0, 0);

    if (world.current) {
      // Compose the sphere against the headline: high and right on wide screens, high and centred on phones.
      const x = portrait ? 0.2 : Math.min(2.3, viewport.aspect * 1.25);
      const y = portrait ? 2.5 : 1.15;
      camera.position.x -= x;
      camera.position.y -= y;
    }
  });

  return (
    <>
      <fog attach="fog" args={['#08090d', 11, 24]} />
      <ambientLight intensity={0.15} color="#9fa6ff" />
      <directionalLight
        key={shadowMap}
        position={[-5, 7, 5]}
        intensity={2.4}
        color="#e6e8ff"
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 24]} />
      </directionalLight>
      <pointLight ref={light} color="#a79bff" intensity={0} distance={9} decay={1.8} />
      <Studio intensity={0.85} />

      <group ref={world}>
        <PhysicsWorld gravity={[0, 0, 0]} hz={60} paused={ambient === 0}>
          <RigidBody type="fixed" colliders={false}>
            <BallCollider args={[RADIUS]} restitution={0.8} />
          </RigidBody>
          <TidalSphere ref={sphere} radius={RADIUS} />
          <FloatingObjects key={count} count={count} mu={MU} probe={probe} shocks={shocks} />
        </PhysicsWorld>
        <OrbitRings />
        <mesh ref={spark} scale={0.001} raycast={() => null}>
          <sphereGeometry args={[0.05, 16, 12]} />
          <meshBasicMaterial color={[3.4, 3, 6]} toneMapped={false} blending={AdditiveBlending} />
        </mesh>
      </group>

      {/* Light from stars behind the sphere bends around it. */}
      <Stars count={7000} inner={9} outer={44} size={1.1} cap={0.95} lens={{ position: [0, 0, 0], einstein: 0.25 }} />
      <Effects bloom={0.55} threshold={1.05} vignette={0.5} />
    </>
  );
}
