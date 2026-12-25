import { NOISE } from './noise';

/** Surface recipes. Each one is compiled into its own program with a #define. */
export const PLANET_KINDS = ['rock', 'terra', 'gas', 'ice', 'lava', 'moon', 'dwarf'] as const;
export type PlanetKind = (typeof PLANET_KINDS)[number];

export const planetVertex = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorld;
varying mat3 vRot;
void main(){
  vObj = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  vRot = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const planetFragment = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform vec3 uAir;
uniform float uTime;
uniform float uSeed;
uniform float uAmbient;
uniform vec4 uRing; // inner, outer (in planet radii), opacity, unused
varying vec3 vObj;
varying vec3 vWorld;
varying mat3 vRot;
${NOISE}

vec3 hash3(vec3 p){
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}

// Impact craters: a bowl, a raised rim, and a fading apron, scattered on a jittered grid.
float craters(vec3 p){
  vec3 cell = floor(p); vec3 f = p - cell; float h = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(float(x), float(y), float(z));
    vec3 r = hash3(cell + o);
    float size = .16 + .3 * r.x * r.x;
    float d = length(o + .2 + .6 * r - f) / size;
    h += (smoothstep(1., .35, d) * -.9 + smoothstep(.45, 0., abs(d - 1.)) * .45) * size;
  }
  return h;
}

float ridged(vec3 p, int oct){
  float s = 0., a = .5;
  for (int i = 0; i < 6; i++) { if (i >= oct) break; float n = 1. - abs(snoise(p)); s += a * n * n; p = p * 2.1 + 3.7; a *= .5; }
  return s;
}

#ifdef HAS_MAP
uniform sampler2D uMap; // R land, G aridity, B ice, equirectangular
vec3 mapAt(vec3 p, float lod){
  vec2 uv = vec2(atan(p.x, p.z) / 6.2831853 + .5, asin(clamp(p.y, -1., 1.)) / 3.1415927 + .5);
  return textureLod(uMap, uv, lod).rgb;
}
#endif

float relief(vec3 p){
  vec3 q = p + uSeed;
#ifdef HAS_MAP
  float ground = smoothstep(.35, .65, mapAt(p, 0.).r);
  return mix(-.3, .06 + .5 * pow(ridged(q * 3.2, OCTAVES), 2.), ground);
#endif
#if KIND == 0
  return fbm(q * 1.9 + .35 * fbm(q * 3.1, 3), OCTAVES) * .75 + craters(q * 3.4) * .5;
#elif KIND == 1
  return fbm(q * 1.55 + .3 * vec3(fbm(q * 2.3, 3)), OCTAVES);
#elif KIND == 3
  return -pow(ridged(q * 1.7, OCTAVES), 3.) * .5 + .15 * fbm(q * 6., 3);
#elif KIND == 4
  return -pow(ridged(q * 1.5 + .2 * fbm(q * 3., 3), OCTAVES), 4.);
#elif KIND == 5
  return craters(q * 2.6) * .9 + craters(q * 6.3 + 4.) * .4 + .22 * fbm(q * 5., OCTAVES);
#else
  return 0.;
#endif
}

void main(){
  vec3 p = normalize(vObj);
  vec3 N = normalize(vRot * p);
  vec3 geo = N;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSun - vWorld);
  vec3 albedo; vec3 emissive = vec3(0.); float gloss = 0.; float cover = 0.;
  float h = relief(p);

#if KIND != 2 && KIND != 6
  // Bump: slope of the relief along two tangents.
  vec3 t1 = normalize(cross(p, abs(p.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)));
  vec3 t2 = cross(p, t1);
  const float E = .006;
  vec2 slope = vec2(relief(normalize(p + t1 * E)) - h, relief(normalize(p + t2 * E)) - h) / E;
#endif

#if KIND == 0
  albedo = mix(uA, uB, smoothstep(-.4, .35, h));
  albedo = mix(albedo, uC, smoothstep(.2, .7, h + .25 * snoise(p * 9.)));
  slope *= .1;
#elif KIND == 1
  float land = smoothstep(.02, .07, h);
  vec3 sea = mix(uA * .35, uA, smoothstep(-.5, .03, h));
  vec3 soil = mix(uB, uC, smoothstep(.08, .5, h + .15 * snoise(p * 6.)));
  float cap = smoothstep(.8, .9, abs(p.y) + .08 * snoise(p * 5.));
#ifdef HAS_MAP
  // Real coastlines and rough climate zones. The hills are noise.
  vec3 map = mapAt(p, max(0., log2(326. * length(fwidth(p)))));
  float mottle = .5 + .5 * fbm(p * 7., 4);
  land = smoothstep(.4, .6, map.r);
  float north = abs(p.y);
  vec3 green = mix(vec3(.028, .085, .022), vec3(.085, .12, .04), smoothstep(.08, .6, north) + .4 * (mottle - .5));
  green = mix(green, vec3(.12, .115, .075), smoothstep(.84, .95, north));
  vec3 sand = mix(vec3(.42, .27, .13), vec3(.6, .44, .25), mottle);
  soil = mix(green, sand, smoothstep(.2, .75, map.g + .25 * (mottle - .5)));
  float shelf = smoothstep(.0, .35, mapAt(p, 4.5).r);
  sea = mix(vec3(.004, .018, .06), vec3(.012, .06, .12), shelf * .8 + .12 * mottle);
  cap = smoothstep(.45, .75, map.b * mix(.62, 1., land) + .16 * (mottle - .5));
#endif
  albedo = mix(mix(sea, soil, land), vec3(.86, .91, .97), cap);
  gloss = (1. - land) * (1. - cap);
  slope *= .055 * land * land;
  vec3 w = p * 2.1 + vec3(uTime * .012, 0., uTime * .008);
  cover = smoothstep(.02, .55, fbm(w + .7 * vec3(fbm(w * 1.7 + 3., 3)), OCTAVES));
#elif KIND == 2
  // Zonal jets: latitude bands dragged sideways at different speeds.
  float jet = sin(p.y * 13.) * .5 + sin(p.y * 29.) * .2;
  float ang = uTime * .02 * jet;
  vec3 s = vec3(p.x * cos(ang) - p.z * sin(ang), p.y, p.x * sin(ang) + p.z * cos(ang));
  float swirl = fbm(vec3(s.x * 2.2, s.y * 9., s.z * 2.2) + uSeed, OCTAVES);
  float lat = p.y + .035 * swirl;
  float band = .5 + .5 * sin(lat * 24. + 2.2 * sin(lat * 7.) + uSeed);
  float fine = .5 + .5 * sin(lat * 71. + swirl * 3.);
  albedo = mix(uA, uB, smoothstep(.2, .8, band));
  albedo = mix(albedo, uC, smoothstep(.55, 1., fine) * .45 + smoothstep(.3, .8, swirl) * .35);
  vec3 spot = normalize(vec3(.55, -.36, .75));
  vec3 rel = p - spot; float storm = length(rel * vec3(1., 2.1, 1.));
  albedo = mix(albedo, uC * vec3(1.1, .72, .62), smoothstep(.26, .1, storm + .03 * snoise(p * 14.)));
  albedo *= 1. - .35 * pow(abs(p.y), 4.);
  vec2 slope = vec2(0.); vec3 t1 = vec3(0.); vec3 t2 = vec3(0.);
#elif KIND == 3
  albedo = mix(uB, uA, smoothstep(-.32, -.02, h));
  albedo = mix(albedo, uC, .5 * smoothstep(.1, .6, fbm(p * 2.6 + uSeed, 4)));
  gloss = .45; slope *= .1;
#elif KIND == 4
  float crack = smoothstep(-.16, -.42, h);
  albedo = mix(uA, uB, .5 + .5 * snoise(p * 7.));
  float pulse = .8 + .2 * sin(uTime * .7 + snoise(p * 2.) * 6.);
  emissive = uC * crack * 3.2 * pulse;
  slope *= .08;
#elif KIND == 5
  float maria = smoothstep(-.05, .35, fbm(p * 1.3 + uSeed, 4));
  albedo = mix(uA, uB, maria) * (1. + .35 * h);
  slope *= .14;
#elif KIND == 6
  // White dwarf: a hot, nearly featureless carbon ember. It lights itself.
  float grain = .5 + .5 * fbm(p * 6. + uTime * .05, 4);
  float mu = max(dot(geo, V), 0.);
  gl_FragColor = vec4(mix(uB, uA, mu) * (1.3 + .5 * grain) * (.35 + 1.4 * mu), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return;
  vec2 slope = vec2(0.); vec3 t1 = vec3(0.); vec3 t2 = vec3(0.);
#endif

  vec3 bump = normalize(p - t1 * slope.x - t2 * slope.y);
  N = normalize(vRot * bump);

  float facing = dot(geo, L);
  float day = smoothstep(-.12, .25, facing);
  float lambert = max(dot(N, L), 0.) * day;

  // The ring throws a shadow: walk from here toward the sun and see where it meets the ring plane.
  if (uRing.z > 0.) {
    vec3 Lo = L * vRot; // world to object, rotation only
    float t = -p.y / Lo.y;
    if (t > 0.) {
      float r = length(p + Lo * t);
      float hit = smoothstep(uRing.x, uRing.x + .08, r) * smoothstep(uRing.y, uRing.y - .08, r);
      lambert *= 1. - hit * uRing.z * (.65 + .35 * sin(r * 40.));
    }
  }

  vec3 H = normalize(L + V);
  float spec = gloss * (pow(max(dot(N, H), 0.), 260.) * .55 + pow(max(dot(N, H), 0.), 24.) * .035) * day;
  albedo = mix(albedo, vec3(.93, .95, 1.), cover * .92);
  spec *= 1. - cover;
  vec3 color = albedo * (uSunColor * lambert + uAmbient) + uSunColor * spec + emissive;

  // Thin air scatters most where we look through the most of it.
  float rim = pow(1. - max(dot(geo, V), 0.), 3.2);
  color += uAir * rim * (.15 + 1.3 * day);

  gl_FragColor = vec4(color, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const airVertex = /* glsl */ `
varying vec3 vN; varying vec3 vW;
void main(){
  vec4 world = modelMatrix * vec4(position, 1.);
  vW = world.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const airFragment = /* glsl */ `
uniform vec3 uSun; uniform vec3 uAir;
varying vec3 vN; varying vec3 vW;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  float edge = max(dot(-vN, V), 0.);
  float glow = pow(edge, 2.4) * 1.5;
  float day = smoothstep(-.5, .5, dot(vN, normalize(uSun - vW)));
  gl_FragColor = vec4(uAir * glow * (.08 + day), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const ringVertex = /* glsl */ `
varying vec3 vLocal; varying vec3 vCentre; varying vec3 vW; varying float vScale;
void main(){
  vLocal = position;
  vec4 world = modelMatrix * vec4(position, 1.);
  vW = world.xyz; vCentre = modelMatrix[3].xyz; vScale = length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const ringFragment = /* glsl */ `
uniform vec3 uSun; uniform vec3 uA; uniform vec3 uB; uniform vec4 uRing;
varying vec3 vLocal; varying vec3 vCentre; varying vec3 vW; varying float vScale;
${NOISE}
void main(){
  float r = length(vLocal.xy);
  float t = (r - uRing.x) / (uRing.y - uRing.x);
  if (t < 0. || t > 1.) discard;
  float grooves = .55 + .45 * snoise(vec3(r * 26., 1.3, 4.)) * snoise(vec3(r * 9., 8., 2.));
  float gap = smoothstep(.0, .018, abs(t - .66)); // a Cassini-like division
  float alpha = smoothstep(0., .06, t) * smoothstep(1., .94, t) * mix(.12, 1., gap) * (.35 + .65 * grooves);
  // The planet's shadow falls across the far side.
  vec3 L = normalize(uSun - vW);
  vec3 toCentre = vCentre - vW;
  float along = dot(toCentre, L);
  float miss = length(toCentre - L * along) / vScale;
  float lit = along > 0. ? smoothstep(.96, 1.04, miss) : 1.;
  vec3 color = mix(uA, uB, grooves) * (.06 + 1.15 * lit);
  gl_FragColor = vec4(color, alpha * uRing.z);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const starVertex = /* glsl */ `
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
void main(){
  vObj = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.);
  vW = world.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const starFragment = /* glsl */ `
uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform float uGain;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main(){
  vec3 p = vObj;
  float mu = max(dot(vN, normalize(cameraPosition - vW)), 0.);
  // Convection: large slow cells carrying small quick ones.
  float big = fbm(p * 2.4 + vec3(0., uTime * .03, 0.), OCTAVES);
  float cells = fbm(p * 9. + big * 1.6 + uTime * .06, OCTAVES);
  float heat = .55 + .6 * big + .5 * cells;
  float spots = smoothstep(-.42, -.62, big);
  vec3 c = mix(uB, uA, clamp(heat, 0., 1.));
  // Limb darkening: at the edge we see shallower, cooler gas.
  c *= .45 + .75 * pow(mu, .55);
  c *= 1. - .7 * spots;
  gl_FragColor = vec4(c * uGain, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const coronaFragment = /* glsl */ `
uniform float uTime; uniform vec3 uA; uniform float uInner; uniform float uGain;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 q = vUv * 2. - 1.;
  float r = length(q);
  float edge = max(r - uInner, 0.) / (1. - uInner);
  vec2 dir = q / max(r, 1e-4);
  float rays = .75 + .35 * fbm(vec3(dir * 2.2, uTime * .04), 4);
  float glow = exp(-edge * 7.) * .9 + exp(-edge * 2.6) * .22;
  glow *= smoothstep(1., .55, r) * rays * smoothstep(uInner * .9, uInner, r);
  gl_FragColor = vec4(uA * glow * uGain, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const coronaVertex = /* glsl */ `
varying vec2 vUv;
uniform float uSize;
void main(){
  vUv = uv;
  // Always faces the camera.
  vec4 centre = modelViewMatrix * vec4(0., 0., 0., 1.);
  float s = length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * (centre + vec4(position.xy * uSize * s, 0., 0.));
}`;
