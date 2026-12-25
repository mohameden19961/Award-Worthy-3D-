import { NOISE } from './noise';

/**
 * A Schwarzschild black hole, one photon path per pixel.
 *
 * Working in units of the horizon radius, light obeys r'' = -(3/2) h² r / |r|⁵ where h is
 * its angular momentum. Each ray is stepped through that field, picks up light where it
 * crosses the disk, and is swallowed inside r = 1. The shadow, the photon ring and the
 * far side of the disk arching overhead all come out of the integration. None is drawn.
 */
export const blackHoleVertex = /* glsl */ `
varying vec3 vLocal;
uniform vec3 uEye;
void main(){
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

export const blackHoleFragment = /* glsl */ `
${NOISE}
varying vec3 vLocal;
uniform vec3 uEye;
uniform float uTime;
uniform float uBounds;

const float INNER = 2.6;
const float OUTER = 8.4;

float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

/** A sky to bend: sparse points on a cell grid around the sphere of directions. */
vec3 sky(vec3 d){
  vec3 q = d * 85.; vec3 cell = floor(q); vec3 c = vec3(0.);
  float h = hash(cell);
  if (h > .965) {
    vec3 at = cell + .3 + .4 * vec3(hash(cell + 3.1), hash(cell + 7.7), hash(cell + 11.3));
    float s = smoothstep(.24, 0., length(q - at));
    c = mix(vec3(.75, .82, 1.), vec3(1., .85, .7), hash(cell + 5.)) * s * s * (.35 + 1.6 * hash(cell + 9.));
  }
  return c;
}

vec4 disk(vec3 p, vec3 ray){
  float r = length(p.xz);
  if (r < INNER || r > OUTER) return vec4(0.);
  float speed = sqrt(.5 / r);
  float angle = atan(p.z, p.x) + uTime * speed * 1.1;
  // Two layers of noise wound into streaks by the difference in orbital speed.
  vec3 q = vec3(cos(angle) * r, r * 2.4, sin(angle) * r);
  float streak = .55 + .5 * snoise(q * .62) + .28 * snoise(q * 1.9 + 7.);
  float edge = smoothstep(INNER, INNER + .5, r) * smoothstep(OUTER, OUTER - 4.2, r);
  float density = clamp(edge * streak * 1.25, 0., 1.);
  // Gas heading our way looks brighter and bluer. Gas heading away fades and reddens.
  vec3 flow = normalize(vec3(p.z, 0., -p.x));
  float beta = speed * 1.05;
  float doppler = sqrt(1. - beta * beta) / (1. + beta * dot(flow, ray));
  float redshift = sqrt(max(0., 1. - 1. / r));
  float heat = pow(INNER / r, .85);
  vec3 cool = vec3(1., .34, .1); vec3 warm = vec3(1., .72, .4); vec3 white = vec3(.92, .95, 1.);
  float tone = heat * doppler * redshift;
  vec3 c = mix(cool, warm, smoothstep(.18, .7, tone));
  c = mix(c, white, smoothstep(.8, 1.5, tone));
  return vec4(c * pow(doppler * redshift, 3.) * heat * 2.5, density);
}

void main(){
  vec3 ray = normalize(vLocal - uEye);
  // Start where the ray enters the sphere of influence.
  float b = dot(uEye, ray);
  float c = dot(uEye, uEye) - uBounds * uBounds;
  float disc = b * b - c;
  if (disc < 0.) discard;
  float t = max(0., -b - sqrt(disc));
  vec3 p = uEye + ray * t;
  vec3 v = ray;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  vec3 light = vec3(0.);
  float clear = 1.;
  bool eaten = false;

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p);
    float r = sqrt(r2);
    if (r < 1.) { eaten = true; break; }
    if (r > uBounds * 1.02 && dot(p, v) > 0.) break;
    float dt = clamp(r * STRIDE, .04, 1.1);
    vec3 a = -1.5 * h2 * p / (r2 * r2 * r);
    vec3 next = p + v * dt + .5 * a * dt * dt;
    float n2 = dot(next, next);
    vec3 a2 = -1.5 * h2 * next / (n2 * n2 * sqrt(n2));
    v += .5 * (a + a2) * dt;
    if (p.y * next.y < 0.) {
      vec3 hit = mix(p, next, p.y / (p.y - next.y));
      vec4 d = disk(hit, normalize(v));
      light += clear * d.rgb * d.a;
      clear *= 1. - d.a * .92;
      if (clear < .02) break;
    }
    p = next;
  }

  // Impact parameter: how far the straight line would have missed by. Far misses fade to the real sky.
  float miss = sqrt(h2);
  float cover = 1. - smoothstep(uBounds * .55, uBounds * .96, miss);
  if (!eaten) light += clear * sky(normalize(v)) * cover;
  float alpha = max(cover, 1. - clear);
  gl_FragColor = vec4(light * smoothstep(uBounds, uBounds * .9, miss), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const beamVertex = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
  vP = position;
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vN = normalize(normalMatrix * normal); vV = normalize(-view.xyz);
  gl_Position = projectionMatrix * view;
}`;

/** A hollow cone that reads as a soft shaft of light: bright where you look through its middle. */
export const beamFragment = /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec3 vV;
uniform vec3 uColor; uniform float uLength;
void main(){
  float along = clamp(vP.y / uLength, 0., 1.);
  float body = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
  float fade = pow(1. - along, 2.2) * smoothstep(0., .04, along);
  gl_FragColor = vec4(uColor * body * fade, 1.);
}`;

export const galaxyVertex = /* glsl */ `
attribute vec3 aColor; attribute float aSize;
uniform float uPixel;
varying vec3 vColor;
void main(){
  vec4 view = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * view;
  float size = aSize * uPixel * 26. / -view.z;
  // Points below a pixel dim instead of vanishing, so the arms hold together from afar.
  vColor = aColor * min(1., max(.16, size * size));
  gl_PointSize = clamp(size, 1., 30.);
}`;

/** Unresolved starlight: a bulge, two arms on the same spiral as the points, and dust along their inner edge. */
export const galaxyDiskFragment = /* glsl */ `
${NOISE}
varying vec2 vPlane;
void main(){
  float r = length(vPlane);
  float turn = atan(vPlane.y, vPlane.x) - 2.5 * log(max(r, .01) / .08);
  float grain = fbm(vec3(vPlane * 7., 1.7), 5);
  float arm = pow(.5 + .5 * cos(2. * turn + grain * .9), 2.2);
  float lane = pow(.5 + .5 * cos(2. * turn + 1.25 + grain * 1.1), 4.) * smoothstep(.08, .24, r);
  float disk = exp(-r * 4.2) * smoothstep(1.1, .6, r);
  float bulge = exp(-r * r * 130.) * 1.5 + exp(-r * 13.) * .8;
  vec3 c = vec3(1., .8, .55) * bulge;
  c += mix(vec3(1., .76, .55), vec3(.42, .56, 1.), smoothstep(.08, .55, r)) * disk * (.16 + 1.25 * arm * (.7 + .8 * grain));
  c *= 1. - .6 * lane;
  gl_FragColor = vec4(c * .62, 1.);
}`;
export const galaxyDiskVertex = /* glsl */ `
varying vec2 vPlane;
void main(){ vPlane = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const galaxyFragment = /* glsl */ `
varying vec3 vColor;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  float a = exp(-d * d * 4.) * step(d, 1.);
  gl_FragColor = vec4(vColor * a, 1.);
}`;
