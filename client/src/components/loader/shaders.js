// The logo's five arcs, made of dots, with a light going round them.

export const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // along the arc, around it, distance from its axis, stagger
layout(location = 1) in vec4 b; // which arc, then three randoms

uniform vec2 uView, uCentre;
uniform float uDpr, uTime, uGrain;
uniform float uR, uThick;       // the ring's radius, and the arcs' thickness in ring radii
uniform float uSettled, uHead, uFull; // how far the dots have settled, where the light is (in turns), how lit the whole ring is

out vec3 vCol;
out float vA;

const float PI = 3.14159265;
const float HALF_ARC = .3665;
const vec3 CREAM = vec3(.957, .922, .855);
const vec3 BLUE = vec3(.118, .561, .882);

void main() {
  float r = uThick * uR, L = HALF_ARC * uR, whole = L + r;
  float s = (fract(a.x + uTime * .01 * (.3 + b.y)) * 2. - 1.) * whole;
  float over = max(abs(s) - L, 0.) / r;
  float rr = r * sqrt(max(0., 1. - over * over)) * a.z;
  float angle = (36. + 72. * b.x) * PI / 180. + s / uR;
  float v = a.y * 2. * PI + s / whole * PI + uTime * .15;
  vec2 way = vec2(sin(angle), -cos(angle));
  vec2 pos = way * (uR + rr * cos(v));
  vec3 normal = vec3(way * cos(v), sin(v));

  // They drift in from close by and settle.
  float away = 1. - clamp(uSettled * 1.4 - a.w * .4, 0., 1.);
  away *= away * away;
  pos += (vec2(b.y, b.z) - .5) * uR * 1.1 * away;

  // The light: soft at the front, with a long fade behind it.
  float behind = fract(uHead - angle / (2. * PI));
  float lit = max(exp(-behind * 4.2), smoothstep(.9, 1., behind));
  lit = mix(lit, 1., uFull);

  float shade = .16 + .84 * max(0., dot(normal, normalize(vec3(-.42, -.62, .66))));
  float solid = .2 + 1.05 * shade;
  vCol = mix(CREAM * .5, mix(BLUE * .85, vec3(.42, .76, 1.), shade * shade * .75), smoothstep(0., .45, lit));
  vA = solid * mix(.6, 1.7, lit) * (1. - away) * mix(1., .3, step(1.02, a.z));

  vec2 view = uCentre + pos;
  gl_Position = vec4(view.x / uView.x * 2. - 1., 1. - view.y / uView.y * 2., 0., 1.);
  gl_PointSize = max(1., (1.05 + 1.35 * b.w * b.w) * uGrain * uDpr);
}`;

export const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vA;
out vec4 outCol;
void main() {
  outCol = vec4(vCol * vA * smoothstep(1., .45, length(gl_PointCoord - .5) * 2.), 0.);
}`;
