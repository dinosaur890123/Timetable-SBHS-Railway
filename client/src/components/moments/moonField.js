import { createDarkroom, link } from '../dots/darkroom';

const NIGHT = [0.022, 0.028, 0.05];
const MOON = 0;
const STAR = 1;
const METEOR = 2;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a; // four randoms
layout(location = 1) in vec4 b; // what it is, then three randoms
uniform vec2 uView, uCentre;
uniform float uDpr, uTime, uR, uExit;
out vec3 vCol;
out float vA;
out float vSoft;
const float PI = 3.14159265;

// Middle and size of each crater, on the unit moon.
const vec4 CRATERS[7] = vec4[7](vec4(.62, -.35, .7, .2), vec4(.8, .22, .55, .13), vec4(.42, .55, .72, .24),
  vec4(.88, -.1, .46, .09), vec4(.55, .08, .83, .11), vec4(.7, -.62, .36, .12), vec4(.3, -.12, .95, .16));

void main() {
  vec2 at;
  float size = 1., bright = 0.;
  vCol = vec3(.95, .94, .9);
  vSoft = 0.;

  if (b.x < .5) {
    // the moon: a ball of dots, gathered out of the sky
    float z = a.x * 2. - 1., turn = a.y * 2. * PI, r = sqrt(1. - z * z);
    vec3 n = vec3(r * cos(turn), r * sin(turn), z);
    float raw = uTime / 2.1 * 1.35 - a.w * .2 - (n.y + 1.) * .075;
    float in1 = clamp(raw, 0., 1.);
    in1 = in1 * in1 * in1 * (in1 * (in1 * 6. - 15.) + 10.);
    float away = 1. - in1;

    // the light comes round from behind and stops at a crescent
    float swing = mix(2.95, 1.92, smoothstep(1.1, 3.3, uTime));
    float sun = max(0., dot(n, normalize(vec3(sin(swing), -.28, cos(swing)))));
    float ground = .84 + .16 * sin(n.x * 5. + 2.) * sin(n.y * 6. + 1.);
    for (int i = 0; i < 7; i++) {
      float d = length(n - normalize(CRATERS[i].xyz)) / CRATERS[i].w;
      ground *= 1. - .42 * smoothstep(1., .55, d);
      ground += .4 * smoothstep(.22, 0., abs(d - 1.));
    }
    float face = smoothstep(-.05, .12, n.z);
    vec2 home = uCentre + n.xy * uR * (.99 + .02 * a.z);
    vec2 start = vec2(fract(b.y * 7.3 + a.x), fract(b.z * 5.1 + a.y)) * uView;
    vec2 path = (start - home) * away;
    float bend = away * away * 1.5;
    at = home + mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * path;

    float loose = step(fract(b.y * 13.7), .22) * .4;
    float set = pow(sun, .55) * ground;
    bright = mix(loose, face * (set * 1.05 + .022), smoothstep(.55, 1., in1)) * smoothstep(0., .5, uTime);
    vCol = mix(vec3(.45, .58, .9), vCol, smoothstep(0., .12, sun + away));
    size = mix(1.5, 1.15 + 1.1 * b.w * b.w, in1);

    // The rise gathers points from these seeded positions; the close sends them back into the sky.
    float exit = uExit * uExit * (3. - 2. * uExit);
    at = mix(at, start, exit);
    bright *= 1. - exit;
  } else if (b.x < 1.5) {
    at = a.xy * uView;
    // stars don't show through the moon
    float clear = mix(1., smoothstep(uR * 1.0, uR * 1.12, length(at - uCentre)), smoothstep(1.2, 2., uTime));
    bright = (.14 + .75 * pow(b.w, 7.)) * (.65 + .35 * sin(uTime * (1. + 3. * b.y) + b.z * 40.)) * clear * smoothstep(0., .9, uTime - b.y * .5);
    size = 1. + 2.2 * pow(b.w, 7.);
  } else {
    // one shooting star
    float head = (uTime - 2.75) / .62, lag = a.x * a.x * .42, s = head - lag;
    at = mix(vec2(.97, .06), vec2(.67, .25), s) * uView + (a.yz - .5) * 2.;
    bright = step(0., s) * step(s, 1.) * (1. - lag / .42) * 1.5 * smoothstep(1.35, .8, head);
    size = 1.9 - lag * 2.4;
  }

  vA = bright;
  gl_Position = vec4(at.x / uView.x * 2. - 1., 1. - at.y / uView.y * 2., 0., 1.);
  gl_PointSize = max(1., size * uDpr);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vCol;
in float vA;
out vec4 outCol;
void main() {
  outCol = vec4(vCol * vA * smoothstep(1., .4, length(gl_PointCoord - .5) * 2.), 0.);
}`;

/** A moon made of dots, rising. Returns null where WebGL2 isn't available. */
export const createMoonField = (host) => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) return null;
    const small = window.innerWidth < 700;
    const groups = [[MOON, small ? 20000 : 42000], [STAR, small ? 500 : 1100], [METEOR, 160]];
    const count = groups.reduce((sum, [, n]) => sum + n, 0);
    const data = new Float32Array(count * 8);
    let n = 0;
    groups.forEach(([kind, many]) => {
        for (let i = 0; i < many; i++, n++) {
            data.set([Math.random(), Math.random(), Math.random(), Math.random(), kind, Math.random(), Math.random(), Math.random()], n * 8);
        }
    });
    const program = link(gl, VERTEX, FRAGMENT);
    const dots = gl.createVertexArray();
    gl.bindVertexArray(dots);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [0, 1].forEach(index => {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
    });
    const darkroom = createDarkroom(gl);
    host.replaceChildren(canvas);

    let raf = 0;
    let last = performance.now();
    let time = 0;
    let leaveAt = null;
    const loop = (now) => {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        time += dt;
        const { width: w, height: h } = host.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
        const [cw, ch] = [Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr))];
        if (canvas.width !== cw) canvas.width = cw;
        if (canvas.height !== ch) canvas.height = ch;

        if (darkroom) darkroom.expose(cw, ch);
        else {
            gl.viewport(0, 0, cw, ch);
            gl.clearColor(...NIGHT, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }
        program.use();
        gl.bindVertexArray(dots);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const rise = 1 - (1 - Math.min(1, time / 3)) ** 3;
        gl.uniform2f(program.at('uView'), w, h);
        gl.uniform2f(program.at('uCentre'), w / 2, h * (0.56 - 0.18 * rise));
        gl.uniform1f(program.at('uR'), Math.min(w * 0.26, h * 0.185));
        gl.uniform1f(program.at('uDpr'), dpr);
        gl.uniform1f(program.at('uTime'), time);
        const leaving = leaveAt === null ? 0 : Math.min(1, (now - leaveAt) / 900);
        gl.uniform1f(program.at('uExit'), leaving);
        gl.drawArrays(gl.POINTS, 0, count);
        const flying = 1 - Math.min(1, time / 1.9);
        darkroom?.develop({ ground: NIGHT, paper: 0, time, light: { bloom: 0.3, trail: 0.3 * Math.max(flying, leaving), keep: Math.exp(-dt * 9) } });
        raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return {
        leave: () => { if (leaveAt === null) leaveAt = performance.now(); },
        destroy: () => {
            cancelAnimationFrame(raf);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            canvas.remove();
        }
    };
};
