import { createDarkroom, link } from '../dots/darkroom';
import { FRAGMENT, VERTEX } from './shaders';

const SETTLE_SECONDS = 0.9;
const LAP_SECONDS = 1.8;
const FILL_SECONDS = 0.35;
const OPEN_SECONDS = 0.8;
const THICKNESS = 0.144; // of the ring's radius, as in the logo
const GROUND = [0.090, 0.078, 0.067]; // the same as .curtain

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (t) => t * t * (3 - 2 * t);

const buildDots = (count) => {
    const data = new Float32Array(count * 8);
    for (let i = 0; i < count; i++) {
        const skin = Math.random();
        const distance = skin < 0.72 ? 0.86 + Math.random() * 0.14 : skin < 0.97 ? Math.sqrt(Math.random()) * 0.86 : 1.05 + Math.random() ** 3 * 1.2;
        data.set([Math.random(), Math.random(), distance, Math.random(), i % 5, Math.random(), Math.random(), Math.random()], i * 8);
    }
    return data;
};

/**
 * The logo in dots, with a light going round. After `finish()` the whole ring lights and opens: `onOpen(radius, x, y)` is
 * told every frame how wide, and the page underneath shows through it. Returns null where WebGL2 isn't available.
 */
export const createLoaderField = ({ host, onOpen, onDone }) => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) return null;
    const small = window.innerWidth < 700;
    const count = small ? 12000 : 26000;
    const program = link(gl, VERTEX, FRAGMENT);
    const dots = gl.createVertexArray();
    gl.bindVertexArray(dots);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, buildDots(count), gl.STATIC_DRAW);
    [0, 1].forEach(index => {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
    });
    const darkroom = createDarkroom(gl);
    host.replaceChildren(canvas);

    let raf = 0;
    let last = performance.now();
    let time = 0;
    let finishing = false;
    let full = 0;
    let opening = 0;

    const draw = (dt) => {
        const { width: w, height: h } = host.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
        const [cw, ch] = [Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr))];
        if (canvas.width !== cw) canvas.width = cw;
        if (canvas.height !== ch) canvas.height = ch;

        time += dt;
        if (finishing) full = Math.min(1, full + dt / FILL_SECONDS);
        if (full === 1) opening = Math.min(1, opening + dt / OPEN_SECONDS);

        const centre = [w / 2, h * 0.44];
        const rest = Math.min(w * 0.24, h * 0.17, 170);
        // The ring opens past the edges of the screen, slowly at first.
        const farthest = Math.hypot(Math.max(centre[0], w - centre[0]), Math.max(centre[1], h - centre[1])) * 1.2;
        const R = rest + (farthest - rest) * opening ** 2.4;

        if (darkroom) darkroom.expose(cw, ch);
        else {
            gl.viewport(0, 0, cw, ch);
            gl.clearColor(...GROUND, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }
        program.use();
        gl.bindVertexArray(dots);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const f1 = (name, value) => gl.uniform1f(program.at(name), value);
        gl.uniform2f(program.at('uView'), w, h);
        gl.uniform2fv(program.at('uCentre'), centre);
        f1('uDpr', dpr);
        f1('uTime', time);
        f1('uGrain', clamp(rest / 170, 0.7, 1) * (1 + opening));
        f1('uR', R);
        f1('uThick', THICKNESS * (1 - 0.45 * ease(opening)));
        f1('uSettled', clamp(time / SETTLE_SECONDS));
        f1('uHead', time / LAP_SECONDS);
        f1('uFull', ease(full));
        gl.drawArrays(gl.POINTS, 0, count);
        darkroom?.develop({ ground: GROUND, time, light: { bloom: 0.2, trail: 0, keep: 0 } });

        if (opening > 0) onOpen(R * clamp(opening * 3), ...centre);
    };

    const loop = (now) => {
        draw(clamp((now - last) / 1000, 0, 0.1));
        last = now;
        if (opening === 1) onDone();
        else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // If the graphics go away, so does the loading screen. It must never be the thing in the way.
    const onLost = () => { cancelAnimationFrame(raf); onDone(); };
    canvas.addEventListener('webglcontextlost', onLost);

    return {
        finish: () => { finishing = true; },
        destroy: () => {
            cancelAnimationFrame(raf);
            canvas.removeEventListener('webglcontextlost', onLost);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            canvas.remove();
        }
    };
};
