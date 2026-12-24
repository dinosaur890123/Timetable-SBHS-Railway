// Every particle belongs to one of five capsules. A capsule is a tube with a centre, a length, a thickness, a
// rotation and a curvature, which is enough to be an arc of the ring, a timetable bar, a row of beads, a string or a
// bar of Wi-Fi. Morphing is just blending those numbers, so the ring really does unroll.

export const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // along the tube, around it, distance from its axis, stagger
layout(location = 1) in vec4 b; // capsule, then three randoms

uniform vec2 uView;
uniform float uDpr, uTime, uFlow, uT, uIntro, uPaper, uGrain;
uniform float uActOn, uFold;   // the opening: is it on, and has the ring split into arcs yet
uniform vec4 uAct;             // launched, trail length, thickness, dust thrown
uniform vec4 uGyro[5];         // radius, tumble, axis, spin
uniform vec3 uDot;             // size of the first light, share of particles showing, brightness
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

  // The opening, told backwards from where it ends: an arc of the logo was a whole ring, which was the trail of a comet,
  // which came out of one small light. See opening.js for the timing.
  float comet = 1.;
  if (uActOn > .5) {
    vec4 orbit = uGyro[cap];
    float R = 1. / k, open = 1. - uFold;
    float th = atan(q.y, q.x) + (u - .5) * 2. * (PI * uAct.y - whole * k) * open + orbit.w;
    float born = clamp(uAct.x * 1.8 - (1. - u) * .8, 0., 1.);
    born = 1. - pow(1. - born, 3.);
    vec2 tube = vec2(length(q.xy) - R, q.z) * mix(uAct.z, 1., uFold);
    vec3 spoke = vec3(cos(th), sin(th), 0.), axis = vec3(cos(orbit.z), sin(orbit.z), 0.);
    float thrown = step(.94, b.y) * uAct.w * (.05 + 1.5 * b.z * b.z * b.z) * R;
    q = spoke * (R * orbit.x * mix(1., born, open) + tube.x + thrown) + vec3(0., 0., tube.y + thrown * (b.w - .5) * 1.6);
    normal = (spoke * tube.x + vec3(0., 0., tube.y)) / max(length(tube), .001);
    float cg = cos(orbit.y), sg = sin(orbit.y);
    q = q * cg + cross(axis, q) * sg + axis * dot(axis, q) * (1. - cg);
    normal = normal * cg + cross(axis, normal) * sg + axis * dot(axis, normal) * (1. - cg);

    float z0 = b.z * 2. - 1., a0 = b.w * 6.2832;
    vec3 seed = vec3(cos(a0) * sqrt(1. - z0 * z0), sin(a0) * sqrt(1. - z0 * z0), z0) * uDot.x * pow(a.w, .4);
    q = mix(seed, q, max(uFold, smoothstep(0., .1, born)));

    // Bright at the head, fading down the tail, until the trail closes into a ring.
    float tail = .1 + 1.5 * pow(u, 2.4) + 3.5 * smoothstep(.975, 1., u);
    comet = mix(mix(tail, 1., smoothstep(.72, 1., uAct.y)), 1., max(uFold, 1. - smoothstep(0., .1, uAct.x)));
    comet *= uDot.z * step(b.y, uDot.y + .0001) * (1. - .7 * clamp(thrown / R * 3., 0., 1.));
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
  float ends = max(smoothstep(0., .02, u) * smoothstep(1., .98, u), uActOn * (1. - uFold));
  float halo = step(1.02, a.z);
  float fade = mix(1., .34, gone) * mix(1., .3, halo) * mix(1., .85, loose);

  // Anything that flies close to the eye goes soft and faint, like a lens.
  float near = clamp((persp - 1.5) * .8, 0., 1.);
  bool glow = b.w > .982;
  vSoft = glow ? 1. : near;
  float size = (1.05 + 1.35 * b.w * b.w) * uGrain * persp;

  vec3 neutral = mix(CREAM * st.z, mix(INK, INK * 2.1, shade * .6), uPaper);
  vec3 blue = mix(mix(BLUE * .8, vec3(.42, .76, 1.), shade * shade * .75), BLUE * (.86 + .2 * shade), uPaper);
  vCol = mix(neutral, blue, lit);
  vCol += (1. - uPaper) * hot * vec3(.25, .27, .3);

  float dark = (.2 + 1.05 * shade + .7 * rim) * mix(.72, 1.1, lit) * (1. + hot * .8);
  dark = mix(dark, .62, uActOn * (1. - uFold)) * comet;
  vA = mix(dark, .94, uPaper) * ends * fade * Q.z * mix(.25, 1., smoothstep(0., .5, in1));
  if (glow) {
    size *= 13. + 9. * lit;
    vA *= mix(.018 + .05 * lit, 0., uPaper);
  }
  vA /= mix(1., persp * persp * .7, near);
  gl_PointSize = clamp(size * uDpr * (1. + near), 1., 90.);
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
  float m = mix(smoothstep(1., .45, d), pow(max(0., 1. - d), 2.), vSoft);
  float al = m * vA;
  // Light adds up on the dark ground; ink covers on paper. One blend function does both.
  outCol = vec4(vCol * al, al * uCover);
}`;

// ---------------------------------------------------------------------------------------------------------------
// The finish. The particles are light in a high-range buffer; these spread it into a glow and develop the picture.
// ---------------------------------------------------------------------------------------------------------------

export const FULLSCREEN = `#version 300 es
out vec2 vUv;
void main() {
  vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uTexel;
out vec4 outCol;
`;

/** A long exposure: whatever was bright lingers and fades. */
export const HISTORY = `${HEAD}
uniform sampler2D uTex0, uTex1;
uniform float uKeep;
void main() {
  vec3 now = (texture(uTex0, vUv + uTexel * vec2(-.5, -.5)).rgb + texture(uTex0, vUv + uTexel * vec2(.5, -.5)).rgb
    + texture(uTex0, vUv + uTexel * vec2(-.5, .5)).rgb + texture(uTex0, vUv + uTexel * vec2(.5, .5)).rgb) * .25;
  outCol = vec4(max(min(now, vec3(24.)), texture(uTex1, vUv).rgb * uKeep), 1.);
}`;

export const BLOOM_DOWN = `${HEAD}
uniform sampler2D uTex0;
void main() {
  vec3 c = texture(uTex0, vUv).rgb * 4.;
  c += texture(uTex0, vUv + uTexel * vec2(-1., -1.)).rgb + texture(uTex0, vUv + uTexel * vec2(1., -1.)).rgb;
  c += texture(uTex0, vUv + uTexel * vec2(-1., 1.)).rgb + texture(uTex0, vUv + uTexel * vec2(1., 1.)).rgb;
  outCol = vec4(c * .125, 1.);
}`;

export const BLOOM_UP = `${HEAD}
uniform sampler2D uTex0;
void main() {
  vec3 c = texture(uTex0, vUv).rgb * 4.;
  for (int i = -1; i <= 1; i += 2) {
    c += texture(uTex0, vUv + uTexel * vec2(i, 0)).rgb * 2. + texture(uTex0, vUv + uTexel * vec2(0, i)).rgb * 2.;
    c += texture(uTex0, vUv + uTexel * vec2(i, i)).rgb + texture(uTex0, vUv + uTexel * vec2(i, -i)).rgb;
  }
  outCol = vec4(c * .0625, 1.);
}`;

export const COMPOSITE = `${HEAD}
uniform sampler2D uTex0, uTex1, uTex2;
uniform vec2 uView;
uniform vec3 uGround, uGlow;
uniform vec4 uShock[3];
uniform float uPaper, uTime, uBloom, uTrail;
const vec3 WARM = vec3(1., .955, .88);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec4 sharp = texture(uTex0, vUv);
  vec2 at = vec2(vUv.x, 1. - vUv.y) * uView;
  vec3 light = sharp.rgb;
  if (uTrail > 0.) light += texture(uTex2, vUv).rgb * uTrail;
  if (uBloom > 0.) light += texture(uTex1, vUv).rgb * uBloom;

  // Rings of light on their way out: a crisp edge with a soft wake behind it.
  for (int i = 0; i < 3; i++) {
    if (uShock[i].w <= 0.) continue;
    float d = length(at - uShock[i].xy) - uShock[i].z;
    float spread = 5. + uShock[i].z * .11;
    float edge = exp(-d * d / 5.) * .5 + exp(-abs(d) / (d > 0. ? 6. : spread)) * .3;
    light += WARM * edge * uShock[i].w;
  }
  vec2 off = (at - uGlow.xy) / uView.y;
  light += WARM * uGlow.z * exp(-dot(off, off) * 5.);

  // Film rolls off highlights instead of clipping them. The grain hides banding in the dark.
  vec3 developed = 1. - exp(-light * 1.25);
  vec3 colour = uGround * (1. - sharp.a) + mix(developed, sharp.rgb, uPaper);
  colour += (hash(gl_FragCoord.xy + uTime * 61.) - .5) * (1.6 / 255.);
  outCol = vec4(colour, 1.);
}`;
