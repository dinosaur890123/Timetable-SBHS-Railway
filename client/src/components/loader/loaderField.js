import { createDarkroom, link } from '../dots/darkroom';
import { createOrbits } from './orbits';
import { FRAGMENT, VERTEX } from './shaders';

const ARRIVE_SECONDS = 1.1;
const OPEN_SECONDS = 0.95;
const GROUND = [0.039, 0.039, 0.047];

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

const buildDots = (count) => {
    const data = new Float32Array(count * 8);
    for (let i = 0; i < count; i++) {
        const where = Math.random();
        const kind = where < 0.86 ? i % 5 : where < 0.91 ? 5 : 6;
        const skin = Math.random();
        const distance = skin < 0.72 ? 0.86 + Math.random() * 0.14 : skin < 0.96 ? Math.sqrt(Math.random()) * 0.86 : 1.05 + Math.random() ** 3 * 1.5;
        data.set([Math.random(), Math.random(), distance, Math.random(), kind, Math.random(), Math.random(), Math.random()], i * 8);
    }
    return data;
};

/**
 * The full-screen version. `onOpen(radius, x, y)` is told, every frame once loading is over, how wide the ring has opened;
 * the page underneath shows through it. Returns null where WebGL2 isn't available.
 */
export const createLoaderField = ({ host, onOpen, onDone }) => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const small = window.innerWidth < 700;
    const count = small ? 18000 : 48000;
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

    const orbits = createOrbits();
    const pointer = { x: 0, y: 0 };
    const eye = [0.5, -0.4];
    const arcUniform = new Float32Array(20);
    const orbitUniform = new Float32Array(20);
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let born = 0;
    let opening = 0;
    let waveAt = 9;
    let share = 1;
    let slow = 0;

    const draw = (dt) => {
        const { width: w, height: h } = host.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75) * (share < 0.6 ? 0.75 : 1);
        const [cw, ch] = [Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr))];
        if (canvas.width !== cw) canvas.width = cw;
        if (canvas.height !== ch) canvas.height = ch;

        time += dt;
        born = Math.min(1, born + dt / ARRIVE_SECONDS);
        const pulseBefore = orbits.pulse;
        orbits.update(dt);
        if (orbits.pulse > pulseBefore) waveAt = 0;
        waveAt += dt;
        if (orbits.synced && waveAt > 0.12) opening = Math.min(1, opening + dt / OPEN_SECONDS);

        const R = Math.min(w * 0.3, h * 0.225);
        const centre = [w / 2, h * 0.44];
        const arcs = orbits.arcs();
        const together = arcs.reduce((sum, arc) => sum + 1 - arc.comet, 0) / 5;
        const spark = 1 - (1 - born) ** 4; // it all comes out of one point of light
        // The ring opens past the edges of the screen, slowly at first.
        const farthest = Math.hypot(Math.max(centre[0], w - centre[0]), Math.max(centre[1], h - centre[1])) / R + 0.6;
        const grow = 1 + (farthest - 1) * opening ** 2.6;

        arcs.forEach((arc, i) => {
            arcUniform.set([arc.angle, arc.half, arc.size * mix(0.08, 1, spark), arc.thickness * mix(1, 0.55, ease(opening))], i * 4);
            orbitUniform.set([arc.lean, arc.tilt, arc.comet, arc.flash], i * 4);
        });
        // The view circles slowly while they're apart, and faces you squarely as they come together.
        const apart = 1 - ease(together);
        eye[0] = approach(eye[0], (0.34 + Math.sin(time * 0.5) * 0.16) * apart + 0.12 * (1 - opening) + pointer.y * 0.25 * (1 - opening), 4, dt);
        eye[1] = approach(eye[1], Math.sin(time * 0.37) * 0.42 * apart - 0.1 * (1 - opening) + pointer.x * 0.35 * (1 - opening), 4, dt);

        const glowing = Boolean(darkroom) && share > 0.6;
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
        const f2 = (name, value) => gl.uniform2fv(program.at(name), value);
        f2('uView', [w, h]);
        f2('uCentre', centre);
        f2('uEye', eye);
        f1('uDpr', dpr);
        f1('uTime', time);
        f1('uSeen', ease(clamp(born * 3)) * (small ? 1.15 : 1));
        f1('uR', R);
        f1('uGrow', grow);
        f1('uGrain', clamp(R / 190, 0.62, 1.1));
        f1('uCore', mix(0.13, 0.2, ease(together)) * (1 + orbits.pulse * 0.25 + Math.sin(time * 2.4) * 0.03) * mix(1.9, 1, spark) * (1 - ease(clamp(opening * 5))));
        f2('uWave', [0.2 + waveAt * 3.1, Math.exp(-waveAt * 1.7) * (waveAt < 4 ? 1 : 0)]);
        gl.uniform4fv(program.at('uArc'), arcUniform);
        gl.uniform4fv(program.at('uOrbit'), orbitUniform);
        gl.drawArrays(gl.POINTS, 0, Math.floor(count * share));
        darkroom?.develop({
            ground: GROUND, time,
            light: { bloom: glowing ? 0.24 + orbits.pulse * 0.12 : 0, trail: glowing ? 0.24 * mix(0.25, 1, apart) : 0, keep: Math.exp(-dt * 7) }
        });

        if (opening > 0) onOpen(R * grow * clamp(opening * 3.2) * 0.98, centre[0], centre[1]);
    };

    const loop = (now) => {
        const gap = now - last;
        last = now;
        slow = gap > 34 && gap < 400 ? slow + 1 : Math.max(0, slow - 2);
        if (slow > 25 && share > 0.35) {
            share *= 0.7;
            slow = 0;
        }
        draw(clamp(gap / 1000, 0, 0.1));
        if (opening >= 1) onDone();
        else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onPointerMove = (event) => {
        pointer.x = event.clientX / window.innerWidth - 0.5;
        pointer.y = 0.5 - event.clientY / window.innerHeight;
    };
    // If the graphics go away, so does the loading screen. It must never be the thing in the way.
    const onLost = () => { cancelAnimationFrame(raf); onDone(); };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('webglcontextlost', onLost);

    return {
        finish: orbits.finish,
        destroy: () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('pointermove', onPointerMove);
            canvas.removeEventListener('webglcontextlost', onLost);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            canvas.remove();
        }
    };
};
