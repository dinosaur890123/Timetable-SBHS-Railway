import { createFlatRenderer, createGlRenderer } from './renderer';
import { dotsForWords } from './dotType';
import { approach, clamp, ease, FIVE, glide, mix } from './maths';

const ARCS = [36, 108, 180, 252, 324].map(deg => deg * Math.PI / 180);
// The dots assemble as the page arrives. A replay scatters them again first.
const ASSEMBLE_SECONDS = 2.2;
const SCATTER_SECONDS = 0.75;
const GLOW = 0.2;
const GROUND = [0.039, 0.039, 0.047];

/**
 * Drives the particles. The ring fills `slot`, and `look(i)` says how arc i should be lit: `{ lit, elapsed, level, gone }`.
 * `words` are elements that dots spell out as the page arrives; `onFrame` hears how far along that is, so the real text
 * can take over. Nothing arrives while `waiting()` is true, so the loading screen can get out of the way first.
 */
export const createRingField = ({ host, slot, look, words, reducedMotion, waiting, onFrame }) => {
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
    const pluck = FIVE.map(() => ({ amp: 0, phase: 0 }));
    const vibration = new Float32Array(10);
    const pointers = new Float32Array(12);
    const waves = new Float32Array(16);
    const pointer = { x: 0, y: 0, inside: false, held: false, power: 0, trail: [0, 1, 2].map(() => ({ x: 0, y: 0 })) };
    const tilt = [0, 0];
    const place = new Float32Array(20);
    const bend = new Float32Array(10);

    let raf = 0;
    let last = 0;
    let time = 0;
    let flow = 0;
    let pace = 0.0167; // seconds a frame has been taking lately
    let intro = reducedMotion ? 1 : 0;
    let scattering = false;
    let spelledAt = 0; // where the words were when their dots were placed
    let seen = reducedMotion ? 1 : 0; // the dots fade up once, on arrival
    let charge = 0;
    let chargeTarget = 0;
    let share = 1;
    let slowFrames = 0;
    let dpr = 1;
    let view = { x: 0, y: 0, w: 1, h: 1 };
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

    const spell = () => {
        measureView();
        spelledAt = words[0].getBoundingClientRect().top;
        renderer.setWords(dotsForWords(words, view, small ? 14000 : 26000));
    };

    const boxOf = (el) => {
        const r = el.getBoundingClientRect();
        const x = r.left - view.x;
        const y = r.top - view.y;
        return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2 };
    };

    const radiusOf = (box) => box.w / 2 / 1.144;
    const placeRing = (box) => {
        const R = radiusOf(box);
        ARCS.forEach((angle, i) => {
            place.set([box.cx + Math.sin(angle) * R, box.cy - Math.cos(angle) * R, R * 21 * Math.PI / 180, R * 0.144], i * 4);
            bend.set([angle, 1 / R], i * 2);
        });
    };

    /** Where a point on the ring ends up on screen, with the same tilt and perspective as the shader. */
    const project = (x, y, pivot) => {
        const [tx, ty] = tilt;
        const [qx, qy] = [x - pivot[0], y - pivot[1]];
        const z1 = Math.sin(tx) * qy;
        const sx = Math.cos(ty) * qx + Math.sin(ty) * z1 + pivot[0];
        const sy = Math.cos(tx) * qy + pivot[1];
        const z = -Math.sin(ty) * qx + Math.cos(ty) * z1;
        const p = 1100 / (1100 - z);
        return [view.w / 2 + (sx - view.w / 2) * p, view.h / 2 + (sy - view.h / 2) * p];
    };

    const ringPoint = (degrees) => {
        const box = boxOf(slot);
        const R = radiusOf(box);
        const angle = degrees * Math.PI / 180;
        const [x, y] = project(box.cx + Math.sin(angle) * R, box.cy - Math.cos(angle) * R, [box.cx, box.cy]);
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

    const step = (now) => {
        const dt = clamp((now - last) / 1000, 0, 0.05);
        const slow = now - last > 30 && now - last < 400;
        // Assembling keeps to real time even when frames are slow, so nobody waits longer than they should.
        const realDt = clamp((now - last) / 1000, 0, 0.2);
        pace = approach(pace, realDt || pace, 4, dt);
        last = now;
        time += dt;
        slowFrames = slow ? slowFrames + 1 : Math.max(0, slowFrames - 2);
        if (slowFrames > 45 && share > 0.35) {
            share *= 0.72;
            slowFrames = 0;
        }

        measureView();
        const box = boxOf(slot);
        placeRing(box);

        if (!waiting?.()) intro = clamp(intro + (scattering ? -realDt / SCATTER_SECONDS : realDt / ASSEMBLE_SECONDS));
        if (intro === 0) scattering = false;
        seen = Math.min(1, seen + realDt / 0.25);
        const glowing = share > 0.6;
        // While the dots fly they leave soft streaks. A faster screen lays down more of them, so weigh them to match.
        const flying = 1 - ease(clamp((intro - 0.55) / 0.4));
        const light = {
            bloom: glowing ? GLOW * (1 + 0.6 * flying) : 0,
            trail: glowing ? 0.42 * flying * clamp(pace / 0.028, 0.25, 1) ** 0.8 : 0,
            keep: flying > 0 ? Math.exp(-realDt * 11) : 0
        };
        onFrame?.({ dt, intro });

        const settle = reducedMotion ? 1e3 : 1;
        charge = approach(charge, chargeTarget, 7 * settle, dt || 0.016);
        flow += dt * (0.006 + charge * 0.12);

        FIVE.forEach(i => {
            const { lit, elapsed, level, gone } = look(i);
            const target = [Math.max(lit, charge), mix(elapsed, 1.02, charge), level, gone];
            const rates = [9, 26, 9, 3.2];
            for (let n = 0; n < 4; n++) state[i * 4 + n] = approach(state[i * 4 + n], target[n], rates[n] * settle, dt || 0.016);

            const string = pluck[i];
            string.phase += dt;
            string.amp *= Math.exp(-dt * 2.6);
            vibration[i * 2] = string.amp * Math.cos(string.phase * (30 + i * 3.5));
            vibration[i * 2 + 1] = string.amp * 0.35 * Math.cos(string.phase * (83 + i * 7));
        });

        // Held down, it eases off, so dragging the ring doesn't scatter the arc being read.
        const push = pointer.held ? 0.22 : 1;
        pointer.power = approach(pointer.power, pointer.inside && !reducedMotion ? push : 0, pointer.held ? 14 : 5, dt);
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

        if (!reducedMotion && !flat) {
            const nx = pointer.inside ? pointer.x / view.w - 0.5 : 0;
            const ny = pointer.inside ? pointer.y / view.h - 0.5 : 0;
            tilt[0] = approach(tilt[0], 0.3 - ny * 0.75 + Math.sin(time * 0.43) * 0.05, 3.5, dt);
            tilt[1] = approach(tilt[1], -0.24 + nx * 0.8 + Math.sin(time * 0.31) * 0.07, 3.5, dt);
        }

        // The whole field swings round to face you as it comes together.
        const swing = 1 - glide(clamp(intro / 0.85));
        const swung = [tilt[0] + 0.62 * swing, tilt[1] - 0.5 * swing];

        renderer.draw({
            width: view.w, height: view.h, dpr, time, flow, intro, seen: ease(seen), light, tilt: swung, state, vibration, pointers, waves, share, place, bend,
            swing: [0.62 * swing, -0.5 * swing], shift: intro < 1 ? words[0].getBoundingClientRect().top - spelledAt : 0,
            pivot: [box.cx, box.cy], grain: clamp(box.w / 520, 0.72, 1.15) * (share < 0.6 ? 1.25 : 1), ground: GROUND
        });
    };

    const loop = (now) => {
        if (!alive) return;
        step(now);
        raf = reducedMotion ? 0 : requestAnimationFrame(loop);
    };

    /** With reduced motion nothing runs on its own, so every change asks for a frame. */
    const refresh = () => {
        if (alive && !raf) raf = requestAnimationFrame(loop);
    };

    const onPointerMove = (event) => {
        const x = event.clientX - view.x;
        const y = event.clientY - view.y;
        if (!pointer.inside) pointer.trail.forEach(p => Object.assign(p, { x, y }));
        Object.assign(pointer, { x, y, inside: true, held: event.buttons > 0 });
    };
    const onPointerGone = (event) => {
        pointer.held = false;
        if (event.type === 'pointerup' && event.pointerType === 'mouse') return;
        pointer.inside = false;
    };
    const onPointerDown = (event) => {
        onPointerMove(event);
        if (!event.target.closest?.('a, button, [role="slider"], [role="alertdialog"]')) wave(pointer.x, pointer.y, 0.7);
    };
    const onLost = (event) => event.preventDefault();
    const onRestored = () => { renderer.restore(); refresh(); };

    const listeners = [
        [window, 'pointermove', onPointerMove], [window, 'pointerdown', onPointerDown],
        [window, 'pointerup', onPointerGone], [window, 'pointercancel', onPointerGone],
        [document.documentElement, 'pointerleave', onPointerGone],
        [window, 'scroll', refresh], [window, 'resize', refresh],
        [canvas, 'webglcontextlost', onLost], [canvas, 'webglcontextrestored', onRestored]
    ];
    listeners.forEach(([target, type, handler]) => target.addEventListener(type, handler, { passive: type !== 'webglcontextlost' }));

    if (flat) intro = 1;
    if (intro < 1) {
        spell();
        // If the page's font turns up just after, place them again while they're still far away.
        document.fonts?.ready.then(() => { if (alive && intro < 0.3) spell(); });
    }
    last = performance.now();
    refresh();

    return {
        /** Scatter and assemble again. Says no if it's already at it. */
        replay: () => {
            if (intro < 1) return false;
            spell();
            scattering = true;
            return true;
        },
        animated: !reducedMotion && !flat,
        refresh,
        ringPoint,
        setCharge: (on) => { chargeTarget = on ? 1 : 0; refresh(); },
        /** The bell: a ripple out of one point on the ring, and every arc hums. */
        ring: (degrees) => {
            const { x, y } = ringPoint(degrees);
            wave(x, y, 1);
            FIVE.forEach(i => strum(i, 7));
        },
        destroy: () => {
            alive = false;
            cancelAnimationFrame(raf);
            listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
            renderer.destroy();
            canvas.remove();
        }
    };
};
