import { createGrainRenderer, createPlainRenderer } from './renderer';
import { visibleDialSlot, watchDialSlots } from './dialSlot';
import { isCurtainUp } from '../loader/curtain';
import { spinAt, watchSpin } from './ringSpin';

const FIVE = [0, 1, 2, 3, 4];
const ARCS = FIVE.map(i => (36 + 72 * i) * Math.PI / 180);
const HALF_ARC = 21 * Math.PI / 180;
const THICKNESS = 0.144; // of the ring's radius, as in the logo
const FINE = 0.04; // the resting ring is a much finer line

const GATHER_SECONDS = 2.6;
const MOVE_SECONDS = 1.5;
const BREATH_SECONDS = 11; // five and a half breaths a minute, the pace of someone resting
const RESTING_FRAME = 1000 / 30; // plenty for something this slow, and half the battery
const BACKGROUND_FRAME = 1000 / 12;

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

const emptyPose = () => ({ place: new Float32Array(20), bend: new Float32Array(10), pivot: new Float32Array(4), pose: new Float32Array(4) });

/**
 * Draws the day as a ring of grains behind the page. `look(i)` says how arc i should be right now. The ring gathers into
 * a dial slot when the page has one, and otherwise rests large and faint behind everything.
 */
export const createDayField = ({ host, look, reducedMotion, gather: gathering }) => {
    const small = window.innerWidth < 768;
    const count = small ? 14000 : 40000;

    const addCanvas = () => {
        const el = document.createElement('canvas');
        host.replaceChildren(el);
        return el;
    };
    // A canvas only ever hands out one kind of context, so each attempt gets its own.
    let canvas = addCanvas();
    let renderer = null;
    try {
        renderer = createGrainRenderer(canvas, count);
    } catch (error) {
        console.warn('Ambient ring is drawing without WebGL:', error);
    }
    if (!renderer) {
        canvas = addCanvas();
        renderer = createPlainRenderer(canvas);
    }

    let still = reducedMotion || Boolean(renderer.plain); // nothing moves by itself
    const rest = emptyPose();
    const dial = emptyPose();
    const state = new Float32Array(20);
    const waves = new Float32Array(12);
    const words = new Float32Array(4);
    const pointer = { x: 0, y: 0, px: 0, py: 0, power: 0, at: -1e9 };
    const pointerUniform = new Float32Array(4);
    const colours = { neutral: [1, 1, 1], lit: [0, 0, 1], litHigh: [0, 0, 1], fairy: new Float32Array(9) };
    const targets = { neutral: [1, 1, 1], ink: 0, fairy: 0 };

    let view = { x: 0, y: 0, w: 1, h: 1 };
    let dpr = 1;
    let raf = 0;
    let lastTick = 0;
    let lastDraw = 0;
    let started = false;
    let time = Math.random() * 600;
    let flow = 0;
    let t = 0;
    let gather = gathering && !still ? 0 : 1;
    let seen = still ? 1 : 0;
    let ink = 0;
    let fairy = 0;
    let quiet = 0;
    let quietUntil = 0;
    let nextWave = 0;
    let share = 1;
    let slowTicks = 0;
    let alive = true;
    let spin = { angle: 0, speed: 0, active: false }; // someone has wound the ring up by the logo
    const whirl = () => Math.min(1, spin.speed / 16);

    const measure = () => {
        const rect = host.getBoundingClientRect();
        view = { x: rect.left, y: rect.top, w: rect.width || 1, h: rect.height || 1 };
        dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.5);
        const width = Math.round(view.w * dpr);
        const height = Math.round(view.h * dpr);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
    };

    const writeRing = (into, { cx, cy, R, tilt, thickness = THICKNESS, grain, strength, density, distance }) => {
        const r = R * thickness;
        const L = R * (HALF_ARC + THICKNESS) - r;
        ARCS.forEach((home, i) => {
            const angle = home + spin.angle;
            into.place.set([cx + Math.sin(angle) * R, cy - Math.cos(angle) * R, L, r], i * 4);
            into.bend.set([angle, 1 / R], i * 2);
        });
        into.pivot.set([cx, cy, ...tilt]);
        // Use as many grains as it takes to look solid at this size, and no more.
        into.pose.set([grain, clamp(20 * (L + r) * r * density / (count * share), 0.03, 1), strength, distance]);
    };

    /** The column of words on the page right now: the innermost block that holds everything. */
    const findWords = () => {
        let el = document.querySelector('[data-ambient-words]');
        while (el?.childElementCount === 1) el = el.firstElementChild;
        let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const child of el?.childElementCount ? el.children : [el].filter(Boolean)) {
            const r = child.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            left = Math.min(left, r.left);
            top = Math.min(top, r.top);
            right = Math.max(right, r.right);
            bottom = Math.max(bottom, r.bottom);
        }
        words.set(right > left ? [left - view.x, top - view.y, right - view.x, bottom - view.y] : [-1e5, -1e5, -1e5, -1e5]);
    };

    const placeRest = () => {
        const { w, h } = view;
        const sway = still ? [0, 0] : [Math.sin(time * 0.11) * 0.03, Math.sin(time * 0.083) * 0.04];
        const wide = w >= 768;
        writeRing(rest, {
            cx: w * 0.5, cy: h * (wide ? 0.52 : 0.64), R: wide ? Math.min(w * 0.435, h * 0.66) : w * 0.52,
            tilt: [(wide ? 1.02 : 0.75) + sway[0], -0.3 + sway[1]], distance: 2400,
            thickness: wide ? FINE : FINE * 1.3, grain: 0.95, strength: mix(0.8, 0.45, quiet), density: 0.6
        });
    };

    const placeDial = (slot) => {
        const r = slot.getBoundingClientRect();
        const R = r.width / 2 / 1.16;
        const px = pointer.power * (pointer.x / view.w - 0.5);
        const py = pointer.power * (pointer.y / view.h - 0.5);
        writeRing(dial, {
            cx: r.left - view.x + r.width / 2, cy: r.top - view.y + r.height / 2, R,
            tilt: still ? [0, 0] : [0.1 - py * 0.3 + Math.sin(time * 0.29) * 0.03, -0.08 + px * 0.3 + Math.sin(time * 0.21) * 0.04],
            distance: 1100, grain: clamp(r.width / 330, 0.6, 1), strength: 1, density: mix(1.7, 0.62, clamp((r.width - 100) / 200))
        });
    };

    const step = (now) => {
        const dt = clamp((now - lastDraw) / 1000, 0, 0.1);
        lastDraw = now;
        if (!still) time += dt;
        spin = still ? { angle: 0, speed: 0, active: false } : spinAt(now);
        measure();

        const slot = visibleDialSlot();
        if (slot) placeDial(slot);
        placeRest();
        if (t < 1) findWords();
        const goal = slot ? 1 : 0;
        if (!started || still) t = goal;
        else t = goal > t ? Math.min(1, t + dt / MOVE_SECONDS) : Math.max(0, t - dt / MOVE_SECONDS);

        const rate = still || !started ? 1e4 : 1;
        FIVE.forEach(i => {
            const { lit, elapsed, level, loose } = look(i);
            [lit, elapsed, level, Math.max(loose, whirl() * 0.32)].forEach((value, n) => {
                state[i * 4 + n] = approach(state[i * 4 + n], value, [1.4, 8, 1.4, spin.active ? 5 : 0.9][n] * rate, dt || 0.016);
            });
        });
        ink = approach(ink, targets.ink, 9 * rate, dt || 0.016);
        if (Math.abs(ink - targets.ink) < 0.004) ink = targets.ink;
        fairy = approach(fairy, targets.fairy, 1.2 * rate, dt || 0.016);
        targets.neutral.forEach((v, n) => { colours.neutral[n] = approach(colours.neutral[n], v, 3 * rate, dt || 0.016); });

        if (!isCurtainUp()) gather = Math.min(1, gather + dt / GATHER_SECONDS);
        seen = Math.min(1, seen + dt / 0.9);
        quiet = approach(quiet, now < quietUntil && !still ? 1 : 0, now < quietUntil ? 4 : 0.7, dt);
        if (!still) flow += dt * 0.0035;

        const moving = now - pointer.at < 1600 && !still;
        pointer.power = approach(pointer.power, moving ? 1 : 0, moving ? 4 : 1.2, dt);
        pointer.px = approach(pointer.px, pointer.x, 9, dt);
        pointer.py = approach(pointer.py, pointer.y, 9, dt);
        pointerUniform.set([pointer.px, pointer.py, pointer.power, mix(90, 46, t)]);
        for (let i = 0; i < 3; i++) {
            waves[i * 4 + 2] += dt;
            if (waves[i * 4 + 2] > 4) waves[i * 4 + 3] = 0;
        }

        rest.pose[2] *= seen;
        dial.pose[2] *= seen;
        started = true;
        renderer.draw({
            width: view.w, height: view.h, dpr, time, flow, t, gather, ink, fairy, share, state, waves, words, colours, rest, dial,
            pointer: pointerUniform, glow: share > 0.5 ? 0.24 : 0,
            breath: still ? 0 : Math.sin(time * 2 * Math.PI / BREATH_SECONDS)
        });
        return spin.active || seen < 1 || gather < 1 || now < quietUntil || t !== goal || ink !== targets.ink || pointer.power > 0.05 || waves.some((v, n) => n % 4 === 3 && v > 0);
    };

    let busy = true;
    const loop = (now) => {
        raf = 0;
        if (!alive) return;
        const tick = now - lastTick;
        lastTick = now;
        // If the device can't keep up, use fewer grains, then no glow, then hold still. Never at the cost of the app.
        slowTicks = tick > 45 && tick < 500 ? slowTicks + 1 : Math.max(0, slowTicks - 1);
        if (slowTicks > 30) {
            slowTicks = 0;
            share *= 0.6;
            if (share < 0.2) {
                still = true;
                gather = seen = 1;
                waves.fill(0);
            }
        }
        const wait = document.hasFocus() ? RESTING_FRAME : BACKGROUND_FRAME;
        if (still || busy || now - lastDraw >= wait - 4) busy = step(now);
        if (!still) raf = requestAnimationFrame(loop);
    };
    const refresh = () => { if (alive && !raf) raf = requestAnimationFrame(loop); };

    const onPointerMove = (event) => {
        if (event.pointerType === 'touch') return;
        const now = performance.now();
        const [x, y] = [event.clientX - view.x, event.clientY - view.y];
        if (now - pointer.at > 1600) Object.assign(pointer, { px: x, py: y });
        Object.assign(pointer, { x, y, at: now });
    };
    const ripple = (x, y, strength) => {
        if (still) return;
        waves.set([x, y, 0, strength], nextWave * 4);
        nextWave = (nextWave + 1) % 3;
    };
    const onPointerDown = (event) => {
        if (event.target.closest?.('a, button, input, textarea, select, label, [role], li, table')) return;
        ripple(event.clientX - view.x, event.clientY - view.y, 0.6);
    };
    // While you're scrolling or typing it steps back, and it returns once you've settled.
    const hush = () => { quietUntil = performance.now() + 1800; if (still) refresh(); };
    const onLost = (event) => event.preventDefault();
    const onRestored = () => { renderer.restore(); refresh(); };

    const listeners = [
        [window, 'pointermove', onPointerMove, { passive: true }], [window, 'pointerdown', onPointerDown, { passive: true }],
        [window, 'keydown', hush, { passive: true }], [window, 'resize', refresh, { passive: true }],
        [window, 'scroll', hush, { passive: true, capture: true }],
        [canvas, 'webglcontextlost', onLost, false], [canvas, 'webglcontextrestored', onRestored, false]
    ];
    listeners.forEach(([target, type, handler, options]) => target.addEventListener(type, handler, options));

    const unwatch = watchDialSlots(refresh);
    const unwatchSpin = watchSpin((what) => {
        if (what === 'release') ripple(...(t > 0.5 ? dial : rest).pivot.subarray(0, 2), 0.7);
        busy = true;
        refresh();
    });
    lastTick = lastDraw = performance.now();

    return {
        refresh,
        /** The room's light, the accent and whether we're on dark or paper. */
        paint: ({ neutral, lit, litHigh, paper, fairyLights }) => {
            if (!started) colours.neutral = [...neutral];
            Object.assign(targets, { neutral, ink: paper ? 1 : 0, fairy: fairyLights ? 1 : 0 });
            Object.assign(colours, { lit, litHigh });
            if (fairyLights) colours.fairy.set(fairyLights.flat());
            refresh();
        },
        /** One soft ripple out of the arc the day has reached. */
        bell: (i) => {
            const pose = t > 0.5 ? dial : rest;
            const [x, y] = pose.place.subarray(i * 4, i * 4 + 2);
            ripple(x, y, 1);
            refresh();
        },
        destroy: () => {
            alive = false;
            cancelAnimationFrame(raf);
            unwatch();
            unwatchSpin();
            listeners.forEach(([target, type, handler, options]) => target.removeEventListener(type, handler, options));
            renderer.destroy();
            canvas.remove();
        }
    };
};
