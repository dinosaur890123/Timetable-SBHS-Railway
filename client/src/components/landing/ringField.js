import { createFlatRenderer, createGlRenderer } from './renderer';
import { dotsForWords } from './dotType';
import { approach, clamp, ease, FIVE, glide, mix } from './maths';

const ARCS = [36, 108, 180, 252, 324].map(deg => deg * Math.PI / 180);
const UNROLLED = [0, 0, 0, Math.PI * 2, Math.PI * 2]; // the shorter way round for each arc
// The dots assemble as the page arrives. A replay scatters them again first.
const ASSEMBLE_SECONDS = 2.2;
const SCATTER_SECONDS = 0.75;
const GLOW = 0.2;
const TREE_SECONDS = { up: 3.4, down: 1.3 };
const CAROL_SECONDS = 1.9;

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

// ---------------------------------------------------------------------------------------------------------------

/**
 * Drives the particles. `scenes` are the page's sections in order, each `{ shape, el, slots, look }`, where `look(i)`
 * says how capsule i should be lit: `{ lit, elapsed, level, gone }`. `words` are elements that dots spell out as the page
 * arrives; `onFrame` hears how far along that is, so the real text can take over. `onStrum` hears strings crossed with the
 * button held down.
 */
export const createRingField = ({ host, scenes, words, reducedMotion, onFrame, onStrum }) => {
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
    let pace = 0.0167; // seconds a frame has been taking lately
    let intro = reducedMotion ? 1 : 0;
    let scattering = false;
    let spelledAt = 0; // where the words were when their dots were placed
    let seen = reducedMotion ? 1 : 0; // the dots fade up once, on arrival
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
    const tree = { standing: false, up: 0, beat: 0, star: 0, lit: false, snow: 0, box: [0, 0, 1, 1] };
    const carol = { el: null, singing: false, t: 0 };

    const measureView = () => {
        const rect = canvas.getBoundingClientRect();
        view = { x: rect.left, y: rect.top, w: rect.width || 1, h: rect.height || 1 };
        dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75) * (share < 0.6 ? 0.75 : 1);
        const width = Math.round(view.w * dpr);
        const height = Math.round(view.h * dpr);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
    };

    const spell = (elements = words) => {
        measureView();
        spelledAt = elements[0].getBoundingClientRect().top;
        renderer.setWords(dotsForWords(elements, view, small ? 14000 : 26000));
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
            if (pointer.held && scenes[near].shape === 'strings') onStrum?.(i);
        });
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
        position = readPosition();
        if (reducedMotion) position = Math.round(position);
        const index = Math.min(scenes.length - 2, Math.floor(position));
        const t = position - index;
        readShape(scenes[index], fromShape);
        readShape(scenes[index + 1], toShape);

        intro = clamp(intro + (scattering ? -realDt / SCATTER_SECONDS : realDt / ASSEMBLE_SECONDS));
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

        const speed = reducedMotion ? 1e3 : 1;
        tree.up = clamp(tree.up + realDt * speed / (tree.standing ? TREE_SECONDS.up : -TREE_SECONDS.down));
        tree.snow = approach(tree.snow, tree.standing ? 1 : 0, 1.4 * speed, realDt);
        if (!tree.standing && tree.snow < 0.01) tree.snow = 0;
        tree.star = approach(tree.star, tree.standing && tree.lit ? 1 : 0, 5 * speed, realDt);
        tree.beat *= Math.exp(-realDt * 5);
        carol.t = clamp(carol.t + realDt * speed / (carol.singing ? CAROL_SECONDS : -0.7));
        if (tree.up > 0) {
            const tall = Math.min(view.h * 0.55, view.w * 1.15);
            tree.box = [view.w / 2, view.h * 0.405 - tall / 2, tall, tall * 0.4];
            light.bloom = glowing ? mix(light.bloom, 0.42 + 0.25 * tree.beat + 0.12 * tree.star, tree.up) : 0;
            const winding = Math.sin(Math.PI * tree.up);
            if (glowing && winding > 0.01) Object.assign(light, { trail: 0.24 * winding * clamp(pace / 0.028, 0.25, 1) ** 0.8, keep: Math.exp(-realDt * 9) });
        }
        onFrame?.({ dt, position, intro, carol: carol.t });

        const settle = reducedMotion ? 1e3 : 1;
        charge = approach(charge, chargeTarget, 7 * settle, dt || 0.016);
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

        // One set of dots does all the lettering: the headline as the page arrives, and the carol's words.
        let type = null;
        if (intro < 1) {
            type = { t: intro, seen: ease(seen), swing: [0.62 * swing, -0.5 * swing], shift: words[0].getBoundingClientRect().top - spelledAt };
        } else if (carol.el?.isConnected && carol.t > 0 && carol.t < 1) {
            type = { t: carol.t, seen: ease(clamp(carol.t * 6)), swing: [0, 0], shift: 0 };
        }

        renderer.draw({
            width: view.w, height: view.h, dpr, time, flow, t, intro, seen: ease(seen), light, paper, tilt: swung, state, vibration, beads, pointers, waves, share,
            tree, type,
            from: fromShape, to: toShape, grain: mix(fromShape.grain, toShape.grain, ease(t)) * (share < 0.6 ? 1.25 : 1),
            ground: [mix(0.039, 0.957, paper), mix(0.039, 0.922, paper), mix(0.047, 0.855, paper)]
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
            if (intro < 1 || tree.up > 0) return false;
            spell();
            scattering = true;
            return true;
        },
        animated: !reducedMotion && !flat,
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
        growTree: () => { Object.assign(tree, { standing: true, lit: false }); refresh(); },
        /** The words under the tree, spelled out in dots. */
        singWords: (el) => {
            carol.el = el;
            carol.singing = true;
            spell([el]);
            refresh();
        },
        lightStar: () => {
            tree.lit = true;
            wave(tree.box[0], tree.box[1], 0.9);
            refresh();
        },
        beat: (strength) => { if (!reducedMotion) tree.beat = Math.max(tree.beat, strength); },
        fellTree: () => { tree.standing = tree.lit = carol.singing = false; refresh(); },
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
