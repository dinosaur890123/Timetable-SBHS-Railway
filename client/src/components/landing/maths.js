export const FIVE = [0, 1, 2, 3, 4];

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const between = (v, from, to) => clamp((v - from) / (to - from));

export const ease = (t) => t * t * (3 - 2 * t);
/** Starts and stops with no jolt at all, for anything the eye follows. */
export const glide = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export const easeOut = (t, power = 3) => 1 - (1 - t) ** power;
export const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
