// Hold the logo and the day ring winds back; let go and it whips round. The logo and the ring both read their angle from
// here, from nothing but the time, so they always agree.

const TURN = Math.PI * 2;
const WIND = 0.95; // how far it pulls back, in radians
const EASE = 3.4;

const watchers = new Set();
let from = 0;
let heldAt = null;
let freed = null;

const tell = (what) => watchers.forEach(watch => watch(what));
const pull = (now) => 1 - Math.exp(-(now - heldAt) / 900);

/** Where the ring is now: its angle, how fast it's going in radians a second, and whether it's moving at all. */
export const spinAt = (now = performance.now()) => {
    if (heldAt !== null) return { angle: from - WIND * pull(now), speed: 0, active: true };
    if (!freed) return { angle: 0, speed: 0, active: false };
    const x = (now - freed.at) / freed.length;
    if (x >= 1) {
        freed = null;
        return { angle: 0, speed: 0, active: false };
    }
    const distance = freed.end - freed.start;
    return {
        angle: freed.start + distance * (1 - (1 - x) ** EASE),
        speed: distance * EASE * (1 - x) ** (EASE - 1) / (freed.length / 1000),
        active: true
    };
};

export const holdRing = () => {
    const { angle } = spinAt();
    from = angle - TURN * Math.round(angle / TURN);
    heldAt = performance.now();
    freed = null;
    tell('hold');
};

export const releaseRing = () => {
    if (heldAt === null) return;
    const now = performance.now();
    const power = pull(now);
    const { angle } = spinAt(now);
    heldAt = null;
    // Always a whole number of turns, so every arc comes back to its own place.
    freed = { at: now, start: angle, end: TURN * (1 + Math.round(power * 6)), length: 1300 + power * 2700 };
    tell('release');
};

export const watchSpin = (watch) => {
    watchers.add(watch);
    return () => { watchers.delete(watch); };
};
