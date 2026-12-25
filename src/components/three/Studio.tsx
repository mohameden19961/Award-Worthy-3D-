import { Environment, Lightformer } from '@react-three/drei';
import { memo } from 'react';
import { BackSide } from 'three';

const DOME_VERTEX = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const DOME_FRAGMENT = /* glsl */ `
varying vec3 vDir;
uniform vec3 uRim;
void main(){
  vec3 d = normalize(vDir);
  float behind = pow(clamp(-d.z, 0., 1.), 2.2);
  float front = pow(clamp(d.z, 0., 1.), 3.);
  vec3 c = vec3(.004, .005, .012);
  c += uRim * behind * (.75 + .5 * d.y);
  c += vec3(.012, .02, .05) * front;
  gl_FragColor = vec4(c, 1.);
}`;

interface Props {
  intensity?: number;
  violet?: string;
  cyan?: string;
  /** Linear colour of the glow behind the subject. It draws the rim on curved metal. */
  rim?: [number, number, number];
}

const VIOLET_RIM: [number, number, number] = [0.16, 0.15, 0.62];

/**
 * A photographic studio built from light panels and baked once into a reflection map.
 * Long, narrow sources give metal its drawn-out highlights. No HDR file to download.
 */
export const Studio = memo(function Studio({ intensity = 1, violet = '#8b7cff', cyan = '#49d9ff', rim = VIOLET_RIM }: Props) {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={intensity}>
      <color attach="background" args={['#06070f']} />
      {/* A soft dome, brightest behind the subject. Curved metal mirrors it at grazing angles, which draws the rim. */}
      <mesh scale={20}>
        <sphereGeometry args={[1, 32, 24]} />
        <shaderMaterial uniforms={{ uRim: { value: rim } }} side={BackSide} depthWrite={false} vertexShader={DOME_VERTEX} fragmentShader={DOME_FRAGMENT} />
      </mesh>
      <Lightformer form="rect" color="#ffffff" intensity={5} position={[-4, 6, 2]} rotation={[Math.PI / 2.4, 0, 0.5]} scale={[7, 1.1, 1]} />
      <Lightformer form="rect" color={violet} intensity={7} position={[-7, 0.5, -2]} rotation={[0, Math.PI / 2, 0]} scale={[9, 2.2, 1]} />
      <Lightformer form="rect" color={cyan} intensity={5} position={[7, -1, 1]} rotation={[0, -Math.PI / 2, 0.35]} scale={[10, 0.7, 1]} />
      <Lightformer form="rect" color="#dfe3ff" intensity={2} position={[3, 1.5, 7]} rotation={[0, Math.PI, 0.2]} scale={[0.5, 7, 1]} />
      <Lightformer form="ring" color={violet} intensity={2.4} position={[2, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={4} />
    </Environment>
  );
});
