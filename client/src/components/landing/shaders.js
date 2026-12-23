// Every particle belongs to one of five capsules. A capsule is a tube with a centre, a length, a thickness, a
// rotation and a curvature, which is enough to be an arc of the ring, a timetable bar, a row of beads, a string or a
// bar of Wi-Fi. Morphing is just blending those numbers, so the ring really does unroll.

export const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // along the tube, around it, distance from its axis, stagger
layout(location = 1) in vec4 b; // capsule, then three randoms

uniform vec2 uView;
uniform float uDpr, uTime, uFlow, uT, uIntro, uPaper, uGrain;
uniform vec4 uA0[5], uA1[5], uB0[5], uB1[5]; // [x, y, half length, radius], [rotation, curvature, density, beads]
uniform vec3 uGA, uGB;    // pivot x, y and how much it tilts
uniform vec2 uTilt;
uniform vec4 uState[5];   // lit, elapsed, brightness, scatter
uniform vec2 uVib[5];
uniform float uBead[75];
uniform vec4 uPtr[3];     // x, y, strength, radius
uniform vec4 uWave[4];    // x, y, age, strength

out vec3 vCol;
out float vA;
out float vSoft;

const float PI = 3.14159265;
const vec3 CREAM = vec3(.957, .922, .855);
const vec3 INK = vec3(.094, .094, .106);
const vec3 BLUE = vec3(.118, .561, .882);

vec3 drift(vec3 p, float t) {
  return vec3(
    sin(p.y * .013 + t * .7 + b.y * 6.3) + sin(p.z * .021 - t * .5 + b.z * 4.),
    sin(p.x * .012 - t * .6 + b.z * 6.3) + sin(p.y * .019 + t * .8 + b.w * 4.),
    sin((p.x + p.y) * .009 + t * .9 + b.w * 6.3) * 1.6
  ) * .5;
}

void main() {
  int cap = int(b.x);
  float u = fract(a.x + uFlow * (.35 + .65 * b.y));

  // The arcs go one after another, and each stays a solid tube while it bends.
  float t = clamp(uT * 1.6 - b.x * .12 - a.w * .1, 0., 1.);
  t = t * t * (3. - 2. * t);
  vec4 P = mix(uA0[cap], uB0[cap], t);
  vec4 Q = mix(uA1[cap], uB1[cap], t);
  vec4 st = uState[cap];

  // along the tube, with round ends, or gathered into fifteen beads
  float L = P.z, r = P.w, whole = L + r;
  float s = (u * 2. - 1.) * whole;
  float over = max(abs(s) - L, 0.) / max(r, .001);
  float rr = r * sqrt(max(0., 1. - over * over));
  float slot = min(floor(u * 15.), 14.);
  float g = fract(u * 15.) * 2. - 1.;
  s = mix(s, ((slot + .5) / 7.5 - 1.) * whole + g * r, Q.w);
  rr = mix(rr, r * sqrt(max(0., 1. - g * g)), Q.w);

  float v = a.y * 2. * PI + u * PI * 3. + uTime * .12;
  float w = uVib[cap].x * sin(PI * u) + uVib[cap].y * sin(3. * PI * u);

  // bend it
  float k = Q.y, ks = k * s;
  vec2 mid = abs(k) < 1e-6 ? vec2(s, 0.) : vec2(sin(ks) / k, 2. * sin(ks * .5) * sin(ks * .5) / k);
  vec2 n = vec2(-sin(ks), cos(ks));
  vec2 flat2 = mid + n * (rr * cos(v) * a.z + w);
  float cr = cos(Q.x), sr = sin(Q.x);
  mat2 turn = mat2(cr, sr, -sr, cr);
  vec3 pos = vec3(P.xy + turn * flat2, rr * sin(v) * a.z);
  vec3 normal = vec3(turn * n * cos(v), sin(v));

  // loose while it changes shape
  float loose = sin(PI * t);
  pos += drift(pos, uTime) * loose * (5. + 85. * pow(b.z, 5.));

  // dissolved: Wi-Fi off, or a free period
  float gone = clamp(st.w * 1.5 - b.y * .5, 0., 1.);
  gone = gone * gone * (3. - 2. * gone);
  pos += (vec3(b.z - .5, b.w - .5, b.y - .5) * 340. + drift(pos, uTime * .6) * 50.) * gone;

  vec3 G = mix(uGA, uGB, t);
  vec3 q = pos - vec3(G.xy, 0.);

  // arrive from everywhere, spiralling in
  float in1 = clamp(uIntro * 1.7 - (a.w * .5 + u * .2), 0., 1.);
  in1 = 1. - pow(1. - in1, 4.);
  if (in1 < 1.) {
    float away = 1. - in1;
    float ang = away * (2.2 + b.y * 1.6);
    vec3 far = vec3((b.z - .5) * uView.x * 1.7, (b.w - .5) * uView.y * 1.7, (b.y - .5) * 900.);
    q = mix(far, q, in1);
    q.xy = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * q.xy;
  }

  vec2 tilt = uTilt * G.z;
  float cx = cos(tilt.x), sx = sin(tilt.x), cy = cos(tilt.y), sy = sin(tilt.y);
  q = vec3(q.x, cx * q.y - sx * q.z, sx * q.y + cx * q.z);
  q = vec3(cy * q.x + sy * q.z, q.y, -sy * q.x + cy * q.z);
  pos = q + vec3(G.xy, 0.);

  float hot = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 wv = uWave[i];
    if (wv.w <= 0.) continue;
    vec2 d = pos.xy - wv.xy;
    float dist = length(d) + .001;
    float e = (dist - wv.z * 760.) / 64.;
    e = exp(-e * e) * exp(-wv.z * 1.7) * wv.w;
    pos.xy += d / dist * e * (14. + 26. * b.z);
    pos.z += e * 90. * (b.w - .2);
    hot += e;
  }
  for (int i = 0; i < 3; i++) {
    vec4 pt = uPtr[i];
    if (pt.z <= .001) continue;
    vec2 d = pos.xy - pt.xy;
    float dist = length(d) + .001;
    float f = exp(-dist * dist / (pt.w * pt.w)) * pt.z;
    pos.xy += d / dist * f * pt.w * (.2 + .75 * b.z * b.z);
    pos.z += f * 130. * (b.w - .25);
    hot += f * .22;
  }

  float persp = 1100. / max(200., 1100. - pos.z);
  vec2 view = uView * .5 + (pos.xy - uView * .5) * persp;
  gl_Position = vec4(view.x / uView.x * 2. - 1., 1. - view.y / uView.y * 2., 0., 1.);

  float lit = st.x * mix(.34, 1., 1. - smoothstep(st.y - .004, st.y + .012, u));
  lit = mix(lit, uBead[cap * 15 + int(slot)], Q.w);
  lit = clamp(lit, 0., 1.);

  float shade = .16 + .84 * max(0., dot(normal, normalize(vec3(-.42, -.62, .66))));
  float rim = pow(1. - abs(normal.z), 3.) * smoothstep(-.2, .9, -normal.y);
  float ends = smoothstep(0., .02, u) * smoothstep(1., .98, u);
  float halo = step(1.02, a.z);
  float fade = mix(1., .34, gone) * mix(1., .3, halo) * mix(1., .85, loose);

  bool glow = b.w > .982;
  vSoft = glow ? 1. : 0.;
  float size = (1.05 + 1.35 * b.w * b.w) * uGrain * persp;

  vec3 neutral = mix(CREAM * st.z, mix(INK, INK * 2.1, shade * .6), uPaper);
  vec3 blue = mix(mix(BLUE * .8, vec3(.42, .76, 1.), shade * shade * .75), BLUE * (.86 + .2 * shade), uPaper);
  vCol = mix(neutral, blue, lit);
  vCol += (1. - uPaper) * hot * vec3(.25, .27, .3);

  float dark = (.2 + 1.05 * shade + .7 * rim) * mix(.72, 1.1, lit) * (1. + hot * .8);
  vA = mix(dark, .94, uPaper) * ends * fade * Q.z * mix(.25, 1., smoothstep(0., .5, in1));
  if (glow) {
    size *= 13. + 9. * lit;
    vA *= mix(.018 + .05 * lit, 0., uPaper);
  }
  gl_PointSize = clamp(size * uDpr, 1., 90.);
}`;

export const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vA;
in float vSoft;
uniform float uCover;
out vec4 outCol;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float m = vSoft > .5 ? pow(max(0., 1. - d), 2.) : smoothstep(1., .45, d);
  float al = m * vA;
  // Light adds up on the dark ground; ink covers on paper. One blend function does both.
  outCol = vec4(vCol * al, al * uCover);
}`;
