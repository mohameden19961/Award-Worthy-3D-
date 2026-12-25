import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { BufferGeometry, CatmullRomCurve3, Line, LineDashedMaterial, Vector3, type Group } from 'three';
import { turnBy, zoomBy, type CameraHandle } from '@/components/three/camera';
import { CameraController } from '@/components/three/CameraController';
import { BlackHole, Galaxy, Pulsar } from '@/components/three/DeepSky';
import { Effects } from '@/components/three/Effects';
import { Planet, Sun } from '@/components/three/Planet';
import { Stars } from '@/components/three/Stars';
import { Tag } from '@/components/three/Tag';
import { UNIVERSE, type CelestialObject, type ObjectId } from '@/data/universe';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { damp } from '@/lib/math';
import { useCursor } from '@/store/cursor';
import styles from './UniverseScene.module.css';

export type UniverseHandle = CameraHandle;

interface Props {
  selected: ObjectId | null;
  /** Panels cover part of the canvas. 'side' leaves the left, 'below' leaves the bottom. */
  panel: 'side' | 'below';
  onSelect: (id: ObjectId) => void;
  ref?: Ref<UniverseHandle>;
}

const at = Object.fromEntries(UNIVERSE.map((o) => [o.id, new Vector3(...o.position)])) as Record<ObjectId, Vector3>;

function Body({ object }: { object: CelestialObject }) {
  const { size, look, id } = object;
  if (look) return <Planet look={look} radius={size} sun={at.sun} segments={128} sunIntensity={2.7} ambient={0.02} />;
  if (id === 'sun') return <Sun radius={size} hot="#fff2cf" cool="#ff9336" glow="#ff9f4a" corona={5} />;
  if (id === 'sirius-b') return <Sun radius={size} hot="#ffffff" cool="#a9c8ff" glow="#7fa9ff" gain={1.8} corona={5.5} />;
  if (id === 'vela') return <Pulsar radius={size} />;
  if (id === 'sagittarius') return <BlackHole radius={size} />;
  return <Galaxy radius={size} />;
}

function Station({ object, selected, overview, onSelect }: { object: CelestialObject; selected: boolean; overview: boolean; onSelect: (id: ObjectId) => void }) {
  const setCursor = useCursor((s) => s.set);
  const group = useRef<Group>(null);
  const wait = useRef(0);
  // During a visit the other eight shrink out of the way once the camera has left them behind.
  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const wanted = overview || selected;
    wait.current = wanted ? 1.1 : Math.max(0, wait.current - delta);
    const scale = damp(g.scale.x, wanted || wait.current > 0 ? 1 : 0, wanted ? 7 : 4, Math.min(delta, 0.05));
    g.scale.setScalar(Math.max(scale, 1e-4));
    g.visible = scale > 0.01;
  });
  const reach = object.id === 'sagittarius' ? object.size * 7 : object.id === 'andromeda' ? object.size * 0.8 : object.size * (object.look?.ring ? 1.8 : 1.25);
  return (
    <group position={object.position}>
      <group ref={group}>
        <Body object={object} />
      </group>
      <mesh
        visible={false}
        onClick={(e) => {
          if (e.delta > 8 || selected) return;
          e.stopPropagation();
          setCursor('look');
          onSelect(object.id);
        }}
        onPointerOver={(e) => {
          if (selected) return;
          e.stopPropagation();
          setCursor('select', `Go to ${object.name}`);
        }}
        onPointerOut={() => useCursor.getState().mode === 'select' && setCursor('look')}
      >
        <sphereGeometry args={[Math.max(reach, 1.4), 16, 12]} />
      </mesh>
      {overview && (
        <Tag position={[0, -reach - 0.9, 0]}>
          <span className={styles.label} aria-hidden="true">
            {object.name}
          </span>
        </Tag>
      )}
    </group>
  );
}

/** The route through the nine objects, in order of surface gravity. */
function Route({ visible }: { visible: boolean }) {
  const line = useMemo(() => {
    const points = new CatmullRomCurve3(UNIVERSE.map((o) => at[o.id])).getPoints(260);
    const geometry = new BufferGeometry().setFromPoints(points);
    const l = new Line(geometry, new LineDashedMaterial({ color: '#5c64a8', transparent: true, opacity: 0.55, dashSize: 0.35, gapSize: 0.45, depthWrite: false }));
    l.computeLineDistances();
    l.raycast = () => {};
    l.renderOrder = -1;
    return l;
  }, []);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as LineDashedMaterial).dispose();
    },
    [line],
  );
  return <primitive object={line} visible={visible} />;
}

export function UniverseScene({ selected, panel, onSelect, ref }: Props) {
  const controls = useRef<CameraControls>(null);
  const reduced = useReducedMotion();
  const aspect = useThree((s) => s.size.width / s.size.height);
  const first = useRef(true);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const smooth = !reduced && !first.current;
    first.current = false;
    const object = UNIVERSE.find((o) => o.id === selected);
    c.smoothTime = 1.15;
    const settle = window.setTimeout(() => (c.smoothTime = 0.4), 3200);
    if (!object) {
      const across = aspect > 1;
      const step = Math.max(1, 1.5 / aspect);
      if (across) void c.setLookAt(-6 * step, 9 * step + 3.4, 62 * step, 0.5, 3.4, -5, smooth);
      // A tall screen looks along the path instead of across it, so all nine still fit.
      else {
        const back = aspect < 0.62 ? 1.14 : 1;
        void c.setLookAt(88 * back, 52 * back, 26 * back, 4, -1, -6, smooth);
      }
      void c.setFocalOffset(across ? 0 : 4, across ? 1.5 : -7, 0, smooth);
      return () => clearTimeout(settle);
    }
    const target = at[object.id];
    // Stand where the Sun lights the near side at an angle, so planets show a terminator.
    const toSun = at.sun.clone().sub(target).setY(0).normalize();
    const direction = object.look ? toSun.applyAxisAngle(new Vector3(0, 1, 0), -0.95).setY(0.22) : new Vector3(-0.25, object.id === 'andromeda' ? 0.35 : 0.16, 1);
    const stand = object.stand * (panel === 'below' ? 1.6 : 1);
    direction.normalize().multiplyScalar(stand);
    void c.setLookAt(target.x + direction.x, target.y + direction.y, target.z + direction.z, target.x, target.y, target.z, smooth);
    // Move the object clear of whatever panel is open.
    void c.setFocalOffset(panel === 'side' ? -stand * (object.id === 'sagittarius' ? 0.13 : 0.17) : 0, panel === 'below' ? stand * 0.17 : 0, 0, smooth);
    return () => clearTimeout(settle);
  }, [selected, panel, aspect, reduced]);

  useImperativeHandle(ref, () => ({
    zoom: (factor) => zoomBy(controls, factor),
    turn: (angle) => turnBy(controls, angle),
  }));

  const current = UNIVERSE.find((o) => o.id === selected);
  return (
    <>
      <CameraController controls={controls} minDistance={current ? current.size * (current.id === 'sagittarius' ? 5 : current.id === 'andromeda' ? 0.7 : 1.35) : 14} maxDistance={current ? current.stand * 3.2 : 130} minPolarAngle={0.1} wheel="zoom" />
      <Stars count={9000} inner={210} outer={420} size={2.1} />
      <Route visible={!selected} />
      {UNIVERSE.map((object) => (
        <Station key={object.id} object={object} selected={object.id === selected} overview={!selected} onSelect={onSelect} />
      ))}
      <Effects bloom={0.75} threshold={0.95} vignette={0.45} />
    </>
  );
}
