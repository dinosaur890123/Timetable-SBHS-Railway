// The loading animation, as numbers. Five arcs are each on an orbit of their own, all out of step. Then they fall into
// place, one after another round the ring with the blue one last, and for a moment the logo is in sync. Both the big
// loading screen and the small mark draw from this.

const TURN = Math.PI * 2;
export const HALF_ARC = 21 * Math.PI / 180;
export const ARC_ANGLES = [36, 108, 180, 252, 324].map(deg => deg * Math.PI / 180); // the first is the blue one
export const THICKNESS = 0.144; // of the ring's radius, as in the logo

const ORBITS = [
    { size: 1.0, tilt: 1.12, lean: 0.35, speed: 3.5, reach: 1.9, turn: 0.21 },
    { size: 0.6, tilt: 1.24, lean: 2.15, speed: 4.7, reach: 2.1, turn: -0.17 },
    { size: 1.2, tilt: 0.98, lean: 4.05, speed: 2.7, reach: 1.7, turn: 0.13 },
    { size: 0.8, tilt: -1.3, lean: 5.2, speed: 4.1, reach: 2.0, turn: 0.26 },
    { size: 1.36, tilt: -1.05, lean: 1.2, speed: 2.3, reach: 1.6, turn: -0.11 }
];
const LANDING_ORDER = [4, 0, 1, 2, 3];

const SECONDS = { orbit: 1.35, gather: 1.6, hold: 0.75, release: 0.95 };
const NEXT = { orbit: 'gather', gather: 'hold', hold: 'release', release: 'orbit' };
const STAGGER = 0.07;

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const glide = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export const createOrbits = () => {
    const arcs = ORBITS.map((orbit, i) => ({ orbit, angle: ARC_ANGLES[i] + i * 2.4, speed: orbit.speed, sync: 0, flash: 0 }));
    let phase = 'orbit';
    let clock = 0;
    let length = SECONDS.orbit;
    let time = 0;
    let pulse = 0;
    let finishing = false;

    const enter = (next, seconds = SECONDS[next]) => {
        phase = next;
        clock = 0;
        length = seconds;
        if (next !== 'gather') return;
        const travel = length * (1 - STAGGER * 4);
        arcs.forEach((arc, i) => {
            // Each keeps going the way it was going until its turn, then arrives at its place without a jolt.
            const wait = LANDING_ORDER[i] * STAGGER * length;
            const begin = arc.angle + arc.speed * wait;
            const target = ARC_ANGLES[i] + TURN * Math.ceil((begin + arc.speed * travel * 0.4 - ARC_ANGLES[i]) / TURN - 0.02);
            arc.trip = { wait, travel, begin, target, speed: arc.speed, sync: arc.sync, landed: arc.sync === 1 };
        });
    };

    const gather = (arc) => {
        const { wait, travel, begin, target, speed, sync } = arc.trip;
        const x = clamp((clock - wait) / travel);
        // A cubic, from the speed it had to a standstill.
        const [x2, x3] = [x * x, x * x * x];
        const next = clock < wait
            ? begin - speed * (wait - clock)
            : (2 * x3 - 3 * x2 + 1) * begin + (x3 - 2 * x2 + x) * speed * travel + (3 * x2 - 2 * x3) * target;
        if (x > 0.92 && !arc.trip.landed) {
            arc.trip.landed = true;
            arc.flash = 1;
        }
        return { angle: next, sync: mix(sync, 1, glide(x)) };
    };

    return {
        update: (dt) => {
            if (dt <= 0) return;
            time += dt;
            clock += dt;
            pulse *= Math.exp(-dt * 3.2);
            const p = clamp(clock / length);
            arcs.forEach((arc, i) => {
                arc.flash *= Math.exp(-dt * 5);
                const before = arc.angle;
                if (phase === 'gather') Object.assign(arc, gather(arc));
                else if (phase === 'hold') Object.assign(arc, { angle: ARC_ANGLES[i], sync: 1 });
                else {
                    arc.angle += arc.orbit.speed * (phase === 'release' ? glide(p) : 1) * dt;
                    arc.sync = phase === 'release' ? 1 - glide(clamp(p * 1.12 - i * 0.03)) : 0;
                }
                arc.speed = phase === 'hold' ? 0 : (arc.angle - before) / dt;
            });
            if (clock < length) return;
            if (phase === 'gather') pulse = 1;
            enter(NEXT[phase], phase === 'gather' && finishing ? Infinity : undefined);
        },
        /** Come together now, wherever everyone is, and stay together. */
        finish: () => {
            if (finishing) return;
            finishing = true;
            if (phase === 'hold') length = Infinity;
            else if (phase !== 'gather' || length - clock > 0.7) enter('gather', 0.85);
        },
        /** Together for good: loading is over. */
        get synced() { return finishing && phase === 'hold'; },
        /** 1 just as they come together, then fading. */
        get pulse() { return pulse; },
        /** Each arc: where it is on its orbit, how long and thick it is, and how the orbit leans. Lengths are in ring radii. */
        arcs: () => arcs.map(({ orbit, angle, sync, flash }, i) => ({
            angle,
            half: mix(orbit.reach, HALF_ARC, sync),
            size: mix(orbit.size, 1, sync),
            thickness: mix(0.05, THICKNESS, sync ** 3),
            tilt: (orbit.tilt + Math.sin(time * 0.9 + i) * 0.16) * (1 - sync),
            lean: orbit.lean + time * orbit.turn,
            comet: 1 - sync,
            flash
        }))
    };
};
