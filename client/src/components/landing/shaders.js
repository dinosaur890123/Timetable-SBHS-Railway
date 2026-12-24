// Every particle belongs to one of five capsules. A capsule is a tube with a centre, a length, a thickness, a
// rotation and a curvature, which is enough to be an arc of the ring, a timetable bar, a row of beads, a string or a
// bar of Wi-Fi. Morphing is just blending those numbers, so the ring really does unroll.

export const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // along the tube, around it, distance from its axis, stagger
layout(location = 1) in vec4 b; // capsule, then three randoms

uniform vec2 uView;
uniform float uDpr, uTime, uFlow, uT, uIntro, uSeen, uPaper, uGrain;
uniform vec4 uA0[5], uA1[5], uB0[5], uB1[5]; // [x, y, half length, radius], [rotation, curvature, density, beads]
uniform vec3 uGA, uGB;    // pivot x, y and how much it tilts
uniform vec2 uTilt;
uniform vec4 uState[5];   // lit, elapsed, brightness, scatter
uniform vec2 uVib[5];
uniform float uBead[75];
uniform vec4 uPtr[3];     // x, y, strength, radius
uniform vec4 uWave[4];    // x, y, age, strength
uniform float uTree;      // the Christmas tree: how much of it is up
uniform vec4 uTreeBox;    // middle, top, height, half width
uniform vec2 uTreeLight;  // the beat, the star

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

  // Assembling. The dots start spread over the whole screen, near and far, and wind in to their places, clockwise
  // round the day. Each one glows as it lands. They all turn the same way, so it reads as one movement.
  float in1 = 1., seen = 1., land = 0.;
  if (uIntro < 1.) {
    float raw = uIntro * 1.9 - (b.x + u) * .08 - a.w * .15;
    in1 = clamp(raw, 0., 1.);
    in1 = in1 * in1 * in1 * (in1 * (in1 * 6. - 15.) + 10.);
    float away = 1. - in1;
    float r0 = length(uView) * .66 * sqrt(fract(b.y * 7.31 + b.z)), a0 = fract(b.z * 5.17 + a.w) * 2. * PI;
    vec2 start = uView * .5 + r0 * vec2(cos(a0), sin(a0)) - G.xy;
    float turn = atan(start.y, start.x) - atan(q.y, q.x);
    turn -= 2. * PI * floor(turn / (2. * PI) + .5);
    float th = atan(q.y, q.x) + away * turn - away * away * 1.7;
    float rho = mix(length(q.xy), length(start), away);
    float deep = (b.w - .52) * 1250. + sin(start.x * .006 + uTime * 1.3) * 90.;
    q = vec3(cos(th) * rho, sin(th) * rho, mix(q.z, deep, away));
    seen = mix(1. - smoothstep(.3, .36, fract(b.y * 13.7)), 1., smoothstep(.45, .97, in1)) * uSeen;
    land = smoothstep(.62, 1., raw) * exp(-max(raw - 1., 0.) * 9.);
  }

  vec2 tilt = uTilt * G.z;
  float cx = cos(tilt.x), sx = sin(tilt.x), cy = cos(tilt.y), sy = sin(tilt.y);
  q = vec3(q.x, cx * q.y - sx * q.z, sx * q.y + cx * q.z);
  q = vec3(cy * q.x + sy * q.z, q.y, -sy * q.x + cy * q.z);
  pos = q + vec3(G.xy, 0.);

  // The Christmas tree. Each of the five groups is a tier of branches, and a few dots of each are its lights, star, trunk
  // and snow. It goes up from the ground, winding round as it grows.
  float up = 0., glint = 0., shine = 0., orb = 0.;
  vec3 paint = vec3(0.), facing = vec3(0., 0., 1.);
  if (uTree > 0.) {
    float kind = fract(b.y * 23.17 + b.z * 7.7), along = sqrt(a.x), spin = uTime * .3;
    float around = a.y * 2. * PI, y, r, lean = 1.;
    if (kind < .8) { // branches, frosted at the tips
      y = mix(.05 + b.x * .168, .31 + b.x * .168 + step(3.5, b.x) * .02, along);
      r = (.2 + .2 * b.x) * mix(.1, 1., along) * mix(.8, 1., fract(b.z * 9.1)) * (1. + .05 * sin(around * 13. + b.x * 2.));
      y += .022 * abs(sin(around * 6.5 + b.x)) * along;
      paint = mix(vec3(.2, .36, .27), CREAM, smoothstep(.5, 1., along) * .85 + .1);
      // Every tier has as many dots, so the small ones up top would burn out if they shone as hard.
      shine = mix(.42, .95, along) * (.24 + .19 * b.x);
      if (b.w > .982) { // baubles
        orb = step(.6, along) * step(fract(b.y * 91.7), .3);
        paint = mix(vec3(1., .26, .2), vec3(1., .74, .36), step(.5, fract(b.z * 31.)));
      }
    } else if (kind < .885) { // a string of lights, wound round
      float s = a.x;
      y = mix(.1, .96, s);
      r = mix(.05, 1., s) * .97;
      around = s * 2. * PI * 6.5 + b.z * .03;
      paint = vec3(1., .8, .46);
      glint = 1.;
      shine = (.75 + .55 * sin(uTime * 2.6 + floor(s * 90.) * 2.4)) * (1. + 1.6 * uTreeLight.x);
    } else if (kind < .91) { // the star
      float point = abs(fract(a.y * 5.) * 2. - 1.);
      r = mix(.34, 1., pow(point, 1.25)) * along * .13;
      y = .05 - cos(around) * r * uTreeBox.w / uTreeBox.z;
      paint = mix(BLUE, vec3(.75, .92, 1.), .55 * (1. - along));
      shine = 2.4 * uTreeLight.y;
      lean = 0.;
    } else if (kind < .93) { // the trunk
      y = mix(.98, 1.07, a.x);
      r = .07;
      paint = vec3(.42, .3, .2);
      shine = .8;
    } else { // snow lying round it
      r = along * 1.75;
      y = 1.07 - .012 * sin(around * 3. + r * 4.) * (1. - along) - .02 * fract(b.y * 57.) * (1. - along);
      paint = CREAM;
      shine = .5 * (1. - along * along);
    }
    up = clamp(uTree * 1.75 - clamp(1.05 - y, 0., 1.1) * .55 - a.w * .18, 0., 1.);
    up = up * up * up * (up * (up * 6. - 15.) + 10.);
    float wound = around + (spin + (1. - up) * (1. - up) * 4.5) * lean;
    facing = vec3(cos(wound), -.35, sin(wound));
    vec3 stand = vec3(sin(around) * r * uTreeBox.w, 0., 0.);
    if (lean > .5) stand = vec3(cos(wound), 0., sin(wound)) * r * uTreeBox.w * (1. + (1. - up) * .7);
    stand += vec3(uTreeBox.x, uTreeBox.y + y * uTreeBox.z + stand.z * .13, 0.);
    pos = mix(pos, stand, up);
    normal = mix(normal, normalize(facing), up);
  }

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

  // Anything that flies close to the eye goes soft and faint, like a lens.
  float near = clamp((persp - 1.5) * .8, 0., 1.);
  bool glow = b.w > .982;
  vSoft = glow ? 1. : near;
  float size = (1.05 + 1.35 * b.w * b.w) * mix(1.35, uGrain, in1) * persp;

  vec3 neutral = mix(CREAM * st.z, mix(INK, INK * 2.1, shade * .6), uPaper);
  vec3 blue = mix(mix(BLUE * .8, vec3(.42, .76, 1.), shade * shade * .75), BLUE * (.86 + .2 * shade), uPaper);
  vCol = mix(neutral, blue, lit);
  vCol += (1. - uPaper) * hot * vec3(.25, .27, .3);

  float dark = (.2 + 1.05 * shade + .7 * rim) * mix(.72, 1.1, lit) * (1. + hot * .8);
  dark = mix(.7, dark, smoothstep(.4, 1., in1)) * seen * (1. + .75 * land);
  vA = mix(dark, .94, uPaper) * ends * fade * Q.z;
  if (glow) {
    size *= 13. + 9. * lit;
    vA *= mix(.018 + .05 * lit, 0., uPaper);
  }
  if (up > 0.) {
    float bright = shine * mix(.3 + .8 * shade, 1., max(glint, step(1.5, shine))) * (1. + hot);
    if (glow) bright = orb * 1.15 * smoothstep(-.35, .25, facing.z);
    vCol = mix(vCol, paint, up);
    vA = mix(vA, bright, up);
    vSoft = mix(vSoft, orb * .35, up);
    size = mix(size, glow ? 6.5 * persp : (1.1 + 1.2 * b.w * b.w) * mix(1., 1.5, glint) * persp, up);
  }
  vA /= mix(1., persp * persp * .7, near);
  gl_PointSize = clamp(size * uDpr * (1. + near), 1., 90.);
}`;

/** Falling snow. It borrows a few thousand of the same dots' randoms, and needs nothing but the time. */
export const SNOW_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a;
layout(location = 1) in vec4 b;
uniform vec2 uView;
uniform float uDpr, uTime, uSnow;
uniform vec4 uPtr[3];
out vec3 vCol;
out float vA;
out float vSoft;

void main() {
  float deep = b.w * b.w;
  float y = fract(a.x + uTime * mix(26., 92., deep) / uView.y) * 1.1 - .05;
  float x = fract(b.y + sin(uTime * (.35 + .4 * b.z) + b.z * 40.) * .012 + uTime * .006 * (.4 + deep)) * 1.06 - .03;
  vec2 at = vec2(x, y) * uView;
  vec2 d = at - uPtr[0].xy;
  float dist = length(d) + .001;
  at += d / dist * exp(-dist * dist / 9000.) * uPtr[0].z * 46.;
  gl_Position = vec4(at.x / uView.x * 2. - 1., 1. - at.y / uView.y * 2., 0., 1.);
  vCol = vec3(.957, .94, .91);
  vSoft = smoothstep(.55, 1., deep);
  vA = uSnow * mix(.3, .62, deep) * mix(1., .55, vSoft) * smoothstep(0., .04, y + .05);
  gl_PointSize = clamp(mix(1.4, 7.5, deep * deep) * uDpr, 1., 40.);
}`;

/** The same dots, landing as words. Each one glows, holds its place, then goes as the real text hardens over it. */
export const TEXT_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // x, y, how far along the words, size
layout(location = 1) in vec4 b; // randoms
uniform vec2 uView, uSwing;
uniform float uDpr, uTime, uIntro, uSeen, uShift;
out vec3 vCol;
out float vA;
out float vSoft;

void main() {
  vec2 home = a.xy + vec2(0., uShift);
  float raw = uIntro * 2.1 - a.z * .4 - b.x * .12;
  float in1 = clamp(raw, 0., 1.);
  in1 = in1 * in1 * in1 * (in1 * (in1 * 6. - 15.) + 10.);
  float away = 1. - in1;

  float r0 = length(uView) * .66 * sqrt(b.y), a0 = b.z * 6.2832;
  vec2 path = (uView * .5 + r0 * vec2(cos(a0), sin(a0)) - home) * away;
  float turn = away * away * -1.15;
  path = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * path;
  vec3 q = vec3(home + path - uView * .5, ((b.w - .52) * 1250. + sin(home.x * .006 + uTime * 1.3) * 90.) * away);
  vec2 swing = uSwing * away;
  q = vec3(q.x, cos(swing.x) * q.y - sin(swing.x) * q.z, sin(swing.x) * q.y + cos(swing.x) * q.z);
  q = vec3(cos(swing.y) * q.x + sin(swing.y) * q.z, q.y, -sin(swing.y) * q.x + cos(swing.y) * q.z);

  float persp = 1100. / max(200., 1100. - q.z);
  vec2 view = uView * .5 + q.xy * persp;
  gl_Position = vec4(view.x / uView.x * 2. - 1., 1. - view.y / uView.y * 2., 0., 1.);

  float near = clamp((persp - 1.5) * .8, 0., 1.);
  float seen = mix(1. - smoothstep(.3, .36, fract(b.y * 13.7)), 1., smoothstep(.45, .97, in1)) * uSeen;
  float land = smoothstep(.62, 1., raw) * exp(-max(raw - 1., 0.) * 6.);
  vSoft = near;
  vCol = vec3(.957, .922, .855);
  vA = .62 * seen * (1. + 1.1 * land) * (1. - smoothstep(1.16, 1.5, raw)) / mix(1., persp * persp * .7, near);
  gl_PointSize = clamp(mix(1.35 + 1.3 * b.w * b.w, a.w + .5 * b.w, in1) * persp * uDpr * (1. + near), 1., 90.);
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
uniform vec3 uGround;
uniform float uPaper, uTime, uBloom, uTrail;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec4 sharp = texture(uTex0, vUv);
  vec3 light = sharp.rgb;
  if (uTrail > 0.) light += texture(uTex2, vUv).rgb * uTrail;
  if (uBloom > 0.) light += texture(uTex1, vUv).rgb * uBloom;

  // Film rolls off highlights instead of clipping them. The grain hides banding in the dark.
  vec3 developed = 1. - exp(-light * 1.25);
  vec3 colour = uGround * (1. - sharp.a) + mix(developed, sharp.rgb, uPaper);
  colour += (hash(gl_FragCoord.xy + uTime * 61.) - .5) * (1.6 / 255.);
  outCol = vec4(colour, 1.);
}`;
