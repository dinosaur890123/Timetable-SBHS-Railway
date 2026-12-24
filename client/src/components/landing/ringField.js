import { VERTEX, FRAGMENT } from './shaders';

const ARCS = [36, 108, 180, 252, 324].map(deg => deg * Math.PI / 180);
const UNROLLED = [0, 0, 0, Math.PI * 2, Math.PI * 2]; // the shorter way round for each arc
const FIVE = [0, 1, 2, 3, 4];
const ARRIVE_SECONDS = 2.4;

// The full opening, in seconds. One dot ticks and bursts. The dust condenses into five rings tumbling out of step,
// they fall into line as one, and the bell folds each into its own arc of the logo.
const ACT = { ticks: [0.25, 0.7], burst: 1.15, condense: 1.27, word: 2.5, bell: 3.35, leave: 3.75, reveal: 4.05, end: 5 };
const GYRO = [ // radius, tumble, axis, spin
    [1.0, 3.9, 0.3, 4], [0.58, -4.6, 1.5, -5], [0.79, 5.3, 2.5, 3], [1.2, -3.3, 0.9, -3], [1.4, 4.2, 2.0, 2.5]
];

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const between = (v, from, to) => clamp((v - from) / (to - from));
const easeOut = (t, power = 3) => 1 - (1 - t) ** power;
const easeInOut = (t) => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

// ---------------------------------------------------------------------------------------------------------------
// Shapes. Each reads the slot it has to fill straight from the page, so layout stays in the markup and the CSS.
// ---------------------------------------------------------------------------------------------------------------

const ringShape = (box, options) => {
    const R = box.w / 2 / 1.144;
    const r = R * 0.144;
    return {
        caps: ARCS.map(angle => ({
            x: box.cx + Math.sin(angle) * R, y: box.cy - Math.cos(angle) * R,
            L: R * 21 * Math.PI / 180, r, phi: angle, k: 1 / R, density: 1, beads: 0
        })),
        pivot: [box.cx, box.cy], grain: clamp(box.w / 520, 0.72, 1.15), ...options
    };
};

const SHAPES = {
    ring: ([box]) => ringShape(box, { tilt: 1 }),
    mark: ([box]) => ringShape(box, { tilt: 0.3, grain: clamp(box.w / 340, 1.25, 2) }),
    rows: (boxes) => ({
        caps: boxes.map((box, i) => ({
            x: box.cx, y: box.cy, L: box.w / 2 - box.h / 2, r: box.h / 2, phi: UNROLLED[i], k: 0, density: 1, beads: 0
        })),
        pivot: [boxes[2].cx, boxes[2].cy], tilt: 0.05, grain: 0.95
    }),
    beads: ([box]) => {
        const r = Math.min(box.w / 15, box.h / 5) * 0.36;
        return {
            caps: FIVE.map(i => ({
                x: box.cx, y: box.y + (i + 0.5) * box.h / 5, L: box.w / 2 - r, r, phi: UNROLLED[i], k: 0, density: 1, beads: 1
            })),
            pivot: [box.cx, box.cy], tilt: 0.12, grain: clamp(r / 20, 0.7, 1)
        };
    },
    strings: (boxes) => ({
        caps: boxes.map((box, i) => ({
            x: box.cx, y: box.cy, L: box.w / 2, r: 1.1, phi: UNROLLED[i], k: 0, density: 0.3, beads: 0
        })),
        pivot: [boxes[2].cx, boxes[2].cy], tilt: 0, grain: 0.75
    }),
    signal: ([box]) => {
        const r = box.w * 0.043;
        const foot = box.y + box.h - r * 2;
        return {
            caps: FIVE.map(i => {
                const R = box.w * 0.158 * i;
                return i === 0
                    ? { x: box.cx, y: foot, L: 0.01, r: r * 1.7, phi: 0, k: 0, density: 0.5, beads: 0 }
                    : { x: box.cx, y: foot - R, L: R * 0.76, r, phi: UNROLLED[i], k: 1 / R, density: 1, beads: 0 };
            }),
            pivot: [box.cx, box.cy], tilt: 0.7, grain: 1
        };
    }
};

// ---------------------------------------------------------------------------------------------------------------

const compile = (gl, type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed to compile');
    }
    return shader;
};

const buildParticles = (count) => {
    const data = new Float32Array(count * 8);
    for (let i = 0; i < count; i++) {
        const kind = Math.random();
        const distance = kind < 0.72 ? 0.86 + Math.random() * 0.14 : kind < 0.95 ? Math.sqrt(Math.random()) * 0.86 : 1.05 + Math.random() ** 3 * 1.5;
        const strand = kind < 0.6 ? Math.floor(Math.random() * 26) / 26 + Math.random() * 0.012 : Math.random();
        data.set([Math.random(), strand, distance, Math.random(), i % 5, Math.random(), Math.random(), Math.random()], i * 8);
    }
    return data;
};

const createGlRenderer = (canvas, count) => {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;

    let uniforms;
    const init = () => {
        const program = gl.createProgram();
        gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
        gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
            throw new Error(gl.getProgramInfoLog(program) || 'Program failed to link');
        }
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, buildParticles(count), gl.STATIC_DRAW);
        [0, 1].forEach(index => {
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, 4, gl.FLOAT, false, 32, index * 16);
        });
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const cache = new Map();
        uniforms = (name) => {
            if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
            return cache.get(name);
        };
    };
    init();

    return {
        restore: init,
        destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
        draw(frame) {
            if (gl.isContextLost()) return;
            const { width, height, dpr, ground, share } = frame;
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clearColor(ground[0], ground[1], ground[2], 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            const f1 = (name, value) => gl.uniform1f(uniforms(name), value);
            const v4 = (name, value) => gl.uniform4fv(uniforms(name), value);
            gl.uniform2f(uniforms('uView'), width, height);
            f1('uDpr', dpr);
            f1('uTime', frame.time);
            f1('uFlow', frame.flow);
            f1('uT', frame.t);
            f1('uIntro', frame.intro);
            f1('uActOn', frame.act ? 1 : 0);
            f1('uFlash', frame.act?.flash ?? 0);
            f1('uFold', frame.act?.fold ?? 1);
            if (frame.act) {
                gl.uniform3fv(uniforms('uAct'), frame.act.motion);
                v4('uGyro', frame.act.gyro);
            }
            f1('uPaper', frame.paper);
            f1('uCover', frame.paper);
            f1('uGrain', frame.grain);
            v4('uA0', frame.from.place); v4('uA1', frame.from.bend);
            v4('uB0', frame.to.place); v4('uB1', frame.to.bend);
            gl.uniform3fv(uniforms('uGA'), frame.from.pivot);
            gl.uniform3fv(uniforms('uGB'), frame.to.pivot);
            gl.uniform2fv(uniforms('uTilt'), frame.tilt);
            v4('uState', frame.state);
            gl.uniform2fv(uniforms('uVib'), frame.vibration);
            gl.uniform1fv(uniforms('uBead'), frame.beads);
            v4('uPtr', frame.pointers);
            v4('uWave', frame.waves);
            gl.drawArrays(gl.POINTS, 0, Math.floor(count * share));
        }
    };
};

/** Without WebGL2 the same five shapes are drawn as plain strokes. */
const createFlatRenderer = (canvas) => {
    const ctx = canvas.getContext('2d');
    const colour = (rgb, alpha) => `rgb(${rgb.map(v => Math.round(v * 255)).join(' ')} / ${alpha})`;
    return {
        restore: () => {},
        destroy: () => {},
        draw({ width, height, dpr, ground, t, from, to, state, beads, paper }) {
            const e = ease(t);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = colour(ground, 1);
            ctx.fillRect(0, 0, width, height);
            ctx.lineCap = 'round';
            const neutral = paper > 0.5 ? [0.094, 0.094, 0.106] : [0.957, 0.922, 0.855];
            FIVE.forEach(i => {
                const [x, y, L, r] = [0, 1, 2, 3].map(n => mix(from.place[i * 4 + n], to.place[i * 4 + n], e));
                const [phi, k, , bead] = [0, 1, 2, 3].map(n => mix(from.bend[i * 4 + n], to.bend[i * 4 + n], e));
                const [lit, elapsed, level, gone] = [0, 1, 2, 3].map(n => state[i * 4 + n]);
                const at = (s) => {
                    const px = Math.abs(k) < 1e-6 ? s : Math.sin(k * s) / k;
                    const py = Math.abs(k) < 1e-6 ? 0 : (1 - Math.cos(k * s)) / k;
                    return [x + px * Math.cos(phi) - py * Math.sin(phi), y + px * Math.sin(phi) + py * Math.cos(phi)];
                };
                const stroke = (a, b, rgb, alpha) => {
                    ctx.strokeStyle = colour(rgb, alpha * (1 - gone * 0.85));
                    ctx.lineWidth = Math.max(1, r * 2);
                    ctx.beginPath();
                    for (let n = 0; n <= 24; n++) ctx.lineTo(...at(mix(a, b, n / 24)));
                    ctx.stroke();
                };
                const blue = [0.118, 0.561, 0.882];
                if (bead > 0.5) {
                    for (let n = 0; n < 15; n++) {
                        const s = ((n + 0.5) / 7.5 - 1) * (L + r);
                        stroke(s, s + 0.01, beads[i * 15 + n] > 0.5 ? blue : neutral, beads[i * 15 + n] > 0.5 ? 1 : 0.4 * level);
                    }
                    return;
                }
                stroke(-L, L, neutral, mix(0.55 * level, 0.96, paper));
                if (lit > 0.05) stroke(-L, mix(-L, L, elapsed), blue, lit);
            });
        }
    };
};

// ---------------------------------------------------------------------------------------------------------------

/**
 * Drives the particles. `scenes` are the page's sections in order, each `{ shape, el, slots, look }`, where `look(i)`
 * says how capsule i should be lit: `{ lit, elapsed, level, gone }`.
 *
 * `opening` plays the full opening before handing over to the page; `onBeat` hears about its 'word', 'bell', 'reveal'
 * and 'done'. Otherwise the ring just drifts together. Any press, key or scroll hurries the opening along.
 */
export const createRingField = ({ host, scenes, reducedMotion, opening = false, onFrame, onBeat }) => {
    const small = window.innerWidth < 700;
    const count = small ? 22000 : 60000;

    // A canvas only ever hands out one kind of context, so each attempt gets its own.
    const addCanvas = () => {
        const el = document.createElement('canvas');
        host.replaceChildren(el);
        return el;
    };
    let canvas = addCanvas();
    let renderer = null;
    try {
        renderer = createGlRenderer(canvas, count);
    } catch (error) {
        console.warn('Landing page is drawing without WebGL:', error);
    }
    const flat = !renderer;
    if (flat) {
        canvas = addCanvas();
        renderer = createFlatRenderer(canvas);
    }

    const state = new Float32Array(20);
    const beads = new Float32Array(75);
    const beadTargets = new Float32Array(75);
    const pluck = FIVE.map(() => ({ amp: 0, phase: 0 }));
    const vibration = new Float32Array(10);
    const pointers = new Float32Array(12);
    const waves = new Float32Array(16);
    const pointer = { x: 0, y: 0, inside: false, held: false, power: 0, trail: [0, 1, 2].map(() => ({ x: 0, y: 0 })) };
    const tilt = [0, 0];
    const fromShape = { place: new Float32Array(20), bend: new Float32Array(20) };
    const toShape = { place: new Float32Array(20), bend: new Float32Array(20) };

    let raf = 0;
    let last = 0;
    let time = 0;
    let flow = 0;
    let act = opening && !reducedMotion && !flat ? { at: 0, rate: 1, motion: new Float32Array(3), gyro: new Float32Array(20), fold: 0, beats: new Set() } : null;
    let intro = reducedMotion || act ? 1 : 0;
    let charge = 0;
    let chargeTarget = 0;
    let paper = 0;
    let share = 1;
    let slowFrames = 0;
    let dpr = 1;
    let view = { x: 0, y: 0, w: 1, h: 1 };
    let position = 0;
    let nextWave = 0;
    let alive = true;

    const measureView = () => {
        const rect = canvas.getBoundingClientRect();
        view = { x: rect.left, y: rect.top, w: rect.width || 1, h: rect.height || 1 };
        dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75) * (share < 0.6 ? 0.75 : 1);
        const width = Math.round(view.w * dpr);
        const height = Math.round(view.h * dpr);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
    };

    const boxOf = (el) => {
        const r = el.getBoundingClientRect();
        const x = r.left - view.x;
        const y = r.top - view.y;
        return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2 };
    };

    const writeShape = (shape, into) => {
        shape.caps.forEach((c, i) => {
            into.place.set([c.x, c.y, c.L, c.r], i * 4);
            into.bend.set([c.phi, c.k, c.density, c.beads], i * 4);
        });
        into.pivot = [shape.pivot[0], shape.pivot[1], shape.tilt];
        into.grain = shape.grain;
        return into;
    };

    const readShape = (scene, into) => writeShape(SHAPES[scene.shape](scene.slots.map(boxOf)), into);

    // How far down the page we are, in scenes. Each scene takes over while its top edge climbs the screen.
    const readPosition = () => scenes.slice(1).reduce((sum, scene) => {
        const top = scene.el.getBoundingClientRect().top - view.y;
        return sum + clamp((view.h * 0.86 - top) / (view.h * 0.66));
    }, 0);

    /** Where a point on the ring ends up on screen, with the same tilt and perspective as the shader. */
    const project = (x, y, pivot, amount) => {
        const [tx, ty] = [tilt[0] * amount, tilt[1] * amount];
        const [qx, qy] = [x - pivot[0], y - pivot[1]];
        const z1 = Math.sin(tx) * qy;
        const sx = Math.cos(ty) * qx + Math.sin(ty) * z1 + pivot[0];
        const sy = Math.cos(tx) * qy + pivot[1];
        const z = -Math.sin(ty) * qx + Math.cos(ty) * z1;
        const p = 1100 / (1100 - z);
        return [view.w / 2 + (sx - view.w / 2) * p, view.h / 2 + (sy - view.h / 2) * p];
    };

    const ringPoint = (degrees) => {
        const box = boxOf(scenes[0].slots[0]);
        const R = box.w / 2 / 1.144;
        const angle = degrees * Math.PI / 180;
        const [x, y] = project(box.cx + Math.sin(angle) * R, box.cy - Math.cos(angle) * R, [box.cx, box.cy], 1);
        return { x, y, localX: x - box.x, localY: y - box.y, width: box.w };
    };

    const wave = (x, y, strength = 1) => {
        if (reducedMotion) return;
        waves.set([x, y, 0, strength], nextWave * 4);
        nextWave = (nextWave + 1) % 4;
    };

    const strum = (i, amp) => {
        if (reducedMotion) return;
        pluck[i].amp = Math.min(24, Math.max(pluck[i].amp, amp));
        pluck[i].phase = 0;
    };

    const crossStrings = (fromY, toY, x) => {
        const near = Math.round(position);
        if (!['strings', 'rows'].includes(scenes[near].shape) || Math.abs(position - near) > 0.3) return;
        const place = position >= near ? fromShape.place : toShape.place;
        FIVE.forEach(i => {
            const [cx, cy, L] = place.subarray(i * 4, i * 4 + 3);
            if (Math.abs(x - cx) > L || (fromY - cy) * (toY - cy) > 0 || fromY === toY) return;
            strum(i, clamp(Math.abs(toY - fromY) * 0.7, 6, 20) * (scenes[near].shape === 'strings' ? 1 : 0.5));
        });
    };

    const beat = (name) => {
        if (act.at < (ACT[name] ?? ACT.end) || act.beats.has(name)) return false;
        act.beats.add(name);
        onBeat?.(name);
        return true;
    };

    const playOpening = (dt) => {
        act.at += dt * act.rate;
        const s = act.at;
        const box = boxOf(scenes[0].slots[0]);
        const together = easeInOut(between(s, ACT.condense, ACT.bell));
        const big = Math.min(view.w, view.h) * mix(1.12, 0.84, together);
        const leaving = easeInOut(between(s, ACT.leave, ACT.end));
        const w = mix(big, box.w, leaving);
        const cx = mix(view.w / 2, box.cx, leaving);
        const cy = mix(view.h / 2, box.cy, leaving);
        writeShape(ringShape({ w, h: w, cx, cy }, { tilt: 1 }), fromShape);

        const since = s - ACT.bell;
        act.fold = since < 0 ? 0 : 1 - Math.exp(-since * 10) * Math.cos(since * 7.5);
        const adrift = (1 - between(s, ACT.condense, ACT.bell)) ** 1.7;
        GYRO.forEach(([radius, tumble, axis, spin], i) => {
            act.gyro.set([mix(radius, 1, together), tumble * adrift, axis + adrift * 0.8, spin * adrift], i * 4);
        });

        const tick = ACT.ticks.reduce((sum, at) => sum + (s > at ? Math.exp(-(s - at) * 6) : 0), 0);
        const breath = easeOut(between(s, 0, 0.35)) * (1 - 0.75 * ease(between(s, ACT.burst - 0.3, ACT.burst)));
        const flung = easeOut(between(s, ACT.burst, ACT.burst + 1.1), 4);
        act.motion.set([
            between(s, ACT.condense, ACT.condense + 1.05),
            mix((0.014 + tick * 0.012) * breath, 1, flung),
            s * 1.5
        ]);
        act.flash = s > ACT.burst ? Math.exp(-(s - ACT.burst) * 5) * 0.5 : 0;
        act.glow = since > 0 ? Math.exp(-since * 5) : 0;

        // Seen almost edge-on to begin with, square-on for the bell, then turned to how the page wears it.
        const level = ease(between(s, ACT.burst, ACT.bell - 0.1));
        tilt[0] = mix(mix(0.95, 0, level), 0.3, leaving);
        tilt[1] = mix(mix(0.42, 0, level), -0.24, leaving);
        chargeTarget = s < ACT.burst + 0.45 ? 1 : 0;

        beat('word');
        if (beat('bell')) {
            wave(view.w / 2, view.h / 2, 1.5);
            FIVE.forEach(i => strum(i, 13));
        }
        beat('reveal');
        const hands = { time: s, word: between(s, ACT.word, ACT.bell), leaving, wind: between(s, ACT.leave + 0.1, ACT.end) };
        if (beat('done')) act = null;
        return hands;
    };

    const hurry = () => { if (act) act.rate = 6; };

    const step = (now) => {
        const dt = clamp((now - last) / 1000, 0, 0.05);
        const slow = now - last > 30 && now - last < 400;
        // The opening keeps to real time even when frames are slow, so nobody waits longer than they should.
        const openingDt = clamp((now - last) / 1000, 0, 0.2);
        last = now;
        time += dt;
        slowFrames = slow ? slowFrames + 1 : Math.max(0, slowFrames - 2);
        if (slowFrames > 45 && share > 0.35) {
            share *= 0.72;
            slowFrames = 0;
        }

        measureView();
        position = readPosition();
        if (reducedMotion) position = Math.round(position);
        const index = Math.min(scenes.length - 2, Math.floor(position));
        const t = position - index;
        readShape(scenes[index], fromShape);
        readShape(scenes[index + 1], toShape);

        intro = Math.min(1, intro + dt / ARRIVE_SECONDS);
        if (act && position > 0.02) act.rate = 6;
        const hands = act ? playOpening(openingDt) : null;
        onFrame?.({ dt, position, wind: hands ? hands.wind : intro, opening: hands });

        const settle = reducedMotion ? 1e3 : 1;
        charge = act && act.at < ACT.burst ? 1 : approach(charge, chargeTarget, 7 * settle, dt || 0.016);
        const paperTarget = position > scenes.length - 1 - 0.42 ? 1 : 0;
        paper = approach(paper, paperTarget, 9 * settle, dt || 0.016);
        if (Math.abs(paper - paperTarget) < 0.002) paper = paperTarget;
        flow += dt * (0.006 + charge * 0.12);

        FIVE.forEach(i => {
            const a = scenes[index].look(i);
            const b = scenes[index + 1].look(i);
            const e = ease(t);
            const lit = Math.max(mix(a.lit ?? 0, b.lit ?? 0, e), charge);
            const target = [
                lit,
                mix(mix(a.elapsed ?? 1, b.elapsed ?? 1, e), 1.02, charge),
                mix(a.level ?? 1, b.level ?? 1, e),
                mix(a.gone ?? 0, b.gone ?? 0, e)
            ];
            const rates = [9, 26, 9, 3.2];
            for (let n = 0; n < 4; n++) state[i * 4 + n] = approach(state[i * 4 + n], target[n], rates[n] * settle, dt || 0.016);

            const string = pluck[i];
            string.phase += dt;
            string.amp *= Math.exp(-dt * 2.6);
            vibration[i * 2] = string.amp * Math.cos(string.phase * (30 + i * 3.5));
            vibration[i * 2 + 1] = string.amp * 0.35 * Math.cos(string.phase * (83 + i * 7));
        });
        for (let i = 0; i < 75; i++) beads[i] = approach(beads[i], beadTargets[i], (5 + (i % 15) * 0.6) * settle, dt || 0.016);

        // Held down, it eases off, so dragging the ring doesn't scatter the arc being read.
        const push = pointer.held ? 0.22 : 1;
        pointer.power = approach(pointer.power, pointer.inside && !reducedMotion && !act ? push : 0, pointer.held ? 14 : 5, dt);
        pointer.trail.forEach((p, i) => {
            const lead = i === 0 ? pointer : pointer.trail[i - 1];
            p.x = approach(p.x, lead.x, 20 - i * 6, dt);
            p.y = approach(p.y, lead.y, 20 - i * 6, dt);
            const speed = i === 0 ? 0 : Math.hypot(p.x - lead.x, p.y - lead.y);
            pointers.set([p.x, p.y, pointer.power * (i === 0 ? 0.62 : clamp(speed / 60)), small ? 52 : 96], i * 4);
        });
        for (let i = 0; i < 4; i++) {
            waves[i * 4 + 2] += dt;
            if (waves[i * 4 + 2] > 3) waves[i * 4 + 3] = 0;
        }

        if (!reducedMotion && !flat && !act) {
            const nx = pointer.inside ? pointer.x / view.w - 0.5 : 0;
            const ny = pointer.inside ? pointer.y / view.h - 0.5 : 0;
            tilt[0] = approach(tilt[0], 0.3 - ny * 0.75 + Math.sin(time * 0.43) * 0.05, 3.5, dt);
            tilt[1] = approach(tilt[1], -0.24 + nx * 0.8 + Math.sin(time * 0.31) * 0.07, 3.5, dt);
        }

        renderer.draw({
            width: view.w, height: view.h, dpr, time, flow, t, intro, act, paper, tilt, state, vibration, beads, pointers, waves, share,
            from: fromShape, to: toShape, grain: mix(fromShape.grain, toShape.grain, ease(t)) * (share < 0.6 ? 1.25 : 1),
            ground: [mix(0.039, 0.957, paper), mix(0.039, 0.922, paper), mix(0.047, 0.855, paper)].map(v => v + (act?.glow ?? 0) * 0.07)
        });
        return paper !== paperTarget;
    };

    const loop = (now) => {
        if (!alive) return;
        const moving = step(now);
        raf = !reducedMotion || moving ? requestAnimationFrame(loop) : 0;
    };

    /** With reduced motion nothing runs on its own, so every change asks for a frame. */
    const refresh = () => {
        if (alive && !raf) raf = requestAnimationFrame(loop);
    };

    const onPointerMove = (event) => {
        const x = event.clientX - view.x;
        const y = event.clientY - view.y;
        if (!pointer.inside) pointer.trail.forEach(p => Object.assign(p, { x, y }));
        else crossStrings(pointer.y, y, x);
        Object.assign(pointer, { x, y, inside: true, held: event.buttons > 0 });
    };
    const onPointerGone = (event) => {
        pointer.held = false;
        if (event.type === 'pointerup' && event.pointerType === 'mouse') return;
        pointer.inside = false;
    };
    const onPointerDown = (event) => {
        onPointerMove(event);
        if (act) return hurry();
        if (!event.target.closest?.('a, button, [role="slider"], [role="alertdialog"]')) wave(pointer.x, pointer.y, 0.7);
    };
    const onLost = (event) => event.preventDefault();
    const onRestored = () => { renderer.restore(); refresh(); };

    const listeners = [
        [window, 'pointermove', onPointerMove], [window, 'pointerdown', onPointerDown],
        [window, 'pointerup', onPointerGone], [window, 'pointercancel', onPointerGone],
        [document.documentElement, 'pointerleave', onPointerGone],
        [window, 'keydown', hurry], [window, 'wheel', hurry], [window, 'touchmove', hurry],
        [window, 'scroll', refresh], [window, 'resize', refresh],
        [canvas, 'webglcontextlost', onLost], [canvas, 'webglcontextrestored', onRestored]
    ];
    listeners.forEach(([target, type, handler]) => target.addEventListener(type, handler, { passive: type !== 'webglcontextlost' }));

    last = performance.now();
    refresh();

    return {
        opening: !!act,
        endOpening: () => { act = null; chargeTarget = 0; },
        refresh,
        ringPoint,
        strum,
        setCharge: (on) => { chargeTarget = on ? 1 : 0; refresh(); },
        setBeads: (isLit) => { beadTargets.forEach((_, i) => { beadTargets[i] = isLit(i % 15, Math.floor(i / 15)) ? 1 : 0; }); refresh(); },
        /** The bell: a ripple out of one point on the ring, and every arc hums. */
        ring: (degrees) => {
            const { x, y } = ringPoint(degrees);
            wave(x, y, 1);
            FIVE.forEach(i => strum(i, 7));
        },
        burst: wave,
        boxOf,
        destroy: () => {
            alive = false;
            cancelAnimationFrame(raf);
            listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
            renderer.destroy();
            canvas.remove();
        }
    };
};
