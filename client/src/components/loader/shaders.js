// Three kinds of dot: the five arcs, the small core they go round (the logo's centre dot), and dust hanging in the dark.

export const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // along the arc, around it, distance from its axis, stagger
layout(location = 1) in vec4 b; // which arc, or 5 for the core and 6 for dust, then three randoms

uniform vec2 uView, uCentre, uEye;
uniform float uDpr, uTime, uSeen, uR, uGrow, uCore, uGrain;
uniform vec4 uArc[5];    // angle, half length, orbit radius, thickness
uniform vec4 uOrbit[5];  // lean, tilt, how much of a comet it is, flash
uniform vec2 uWave;      // how far the pulse has gone, strength

out vec3 vCol;
out float vA;
out float vSoft;

const float PI = 3.14159265;
const vec3 CREAM = vec3(.957, .922, .855);
const vec3 BLUE = vec3(.118, .561, .882);

/** Leans an orbit over about a line through its middle. */
vec3 lean(vec3 p, float about, float by) {
  vec3 k = vec3(cos(about), sin(about), 0.);
  return p * cos(by) + cross(k, p) * sin(by) + k * dot(k, p) * (1. - cos(by));
}

void main() {
  int kind = int(b.x + .5);
  vec3 pos, normal = vec3(0., 0., 1.), col = CREAM;
  float light = 1., size = 1.05 + 1.35 * b.w * b.w, ends = 1.;

  if (kind < 5) {
    vec4 arc = uArc[kind], orbit = uOrbit[kind];
    float R = arc.z * uR, r = arc.w * uR, L = arc.y * R, whole = L + r;
    float u = fract(a.x + uTime * .012 * (.3 + b.y));
    float s = (u * 2. - 1.) * whole;
    float over = max(abs(s) - L, 0.) / max(r, .001);
    float rr = r * sqrt(max(0., 1. - over * over));
    // Out of step, an arc is a comet: bright at the front, thinning and shedding dots behind.
    float tail = orbit.z * (1. - u);
    rr *= mix(1., (.25 + pow(max(u, .001), 2.)) * smoothstep(1.02, .93, u), orbit.z);
    float th = arc.x + s / R, v = a.y * 2. * PI + u * PI * 3. + uTime * .2;
    vec3 out1 = vec3(sin(th), -cos(th), 0.);
    pos = out1 * (R + rr * cos(v) * a.z) + vec3(0., 0., rr * sin(v) * a.z);
    normal = out1 * cos(v) + vec3(0., 0., sin(v));
    pos += (vec3(b.y, b.z, b.w) - .5) * uR * .34 * tail * (.12 + 2. * b.z * b.z * b.z);
    pos = lean(pos, orbit.x, orbit.y);
    normal = lean(normal, orbit.x, orbit.y);

    float shade = .16 + .84 * max(0., dot(normal, normalize(vec3(-.42, -.62, .66))));
    float rim = pow(1. - abs(normal.z), 3.) * smoothstep(-.2, .9, -normal.y);
    float solid = .2 + 1.05 * shade + .7 * rim;
    light = mix(solid, .85 * pow(max(u, .001), 2.4) + .13, orbit.z) * (1. + 1.3 * orbit.w);
    if (kind == 0) col = mix(BLUE * .8, vec3(.42, .76, 1.), max(shade * shade * .75, orbit.w)) * 1.15;
    ends = smoothstep(0., .02, u) * smoothstep(1., .98, u) * mix(1., .3, step(1.02, a.z));
  } else if (kind == 5) {
    float z = b.y * 2. - 1., th = b.z * 2. * PI + uTime * .7, w = sqrt(1. - z * z);
    normal = vec3(cos(th) * w, z, sin(th) * w);
    pos = normal * uR * uCore * mix(1., 1.6 * a.y, step(.94, a.w)) * (.86 + .14 * a.z);
    float shade = .16 + .84 * max(0., dot(normal, normalize(vec3(-.42, -.62, .66))));
    light = (.25 + 1.1 * shade) * (1. + 1.6 * uWave.y);
  } else {
    float z = b.y * 2. - 1., th = b.z * 2. * PI + uTime * .05 * (.4 + b.w), w = sqrt(1. - z * z);
    pos = vec3(cos(th) * w, z, sin(th) * w) * uR * (1.3 + 4.6 * a.x);
    light = .32 + .3 * sin(uTime * (.4 + a.y) + a.w * 40.);
    size *= .9;
  }

  pos *= uGrow;

  // The pulse: a ring of light going out through everything as they come together.
  float reach = length(pos.xy);
  float e = (reach - uWave.x * uR) / (uR * .16);
  e = exp(-e * e) * uWave.y;
  pos.xy += pos.xy / max(reach, 1.) * e * uR * .07;
  light *= 1. + 2.4 * e;

  float cx = cos(uEye.x), sx = sin(uEye.x), cy = cos(uEye.y), sy = sin(uEye.y);
  pos = vec3(pos.x, cx * pos.y - sx * pos.z, sx * pos.y + cx * pos.z);
  pos = vec3(cy * pos.x + sy * pos.z, pos.y, -sy * pos.x + cy * pos.z);

  float persp = 1100. / max(160., 1100. - pos.z);
  vec2 view = uCentre + pos.xy * persp;
  gl_Position = vec4(view.x / uView.x * 2. - 1., 1. - view.y / uView.y * 2., 0., 1.);

  // Anything close to the eye goes soft and faint, like a lens.
  float near = clamp((persp - 1.35) * .9, 0., 1.);
  bool glow = kind < 5 && b.w > .985;
  vSoft = glow ? 1. : near;
  vCol = col;
  vA = light * ends * uSeen * step(persp, 6.);
  size *= persp * uGrain;
  if (glow) { size *= 13.; vA *= .045; }
  vA /= mix(1., persp * persp * .8, near);
  gl_PointSize = clamp(size * uDpr * (1. + near), 1., 90.);
}`;

export const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vA;
in float vSoft;
out vec4 outCol;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float m = mix(smoothstep(1., .45, d), pow(max(0., 1. - d), 2.), vSoft);
  outCol = vec4(vCol * m * vA, 0.);
}`;
