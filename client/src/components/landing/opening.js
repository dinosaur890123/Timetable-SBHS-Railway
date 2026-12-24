import { between, clamp, ease, easeOut, FIVE, glide, mix } from './maths';

/**
 * The opening, in seconds. One light waits in the dark. Five comets leave it and draw five orbits, all out of step,
 * while the camera pulls back. They fall into line as a single ring and everything holds still. Then the bell: the ring
 * splits into the logo, a wave of light goes out, the name appears and the one blue arc comes on. Nothing on screen is
 * blue before that. Last, the logo takes its place on the page.
 *
 * Replaying starts at -gather, with the page's ring falling back into the light it came from.
 */
export const OPENING = { gather: 1.1, launch: 1.25, together: 3.8, bell: 4.25, leave: 5.3, reveal: 5.6, end: 6.6 };

const ORBITS = [ // radius, tumble, axis, turns of the comet
    { radius: 1.0, tumble: 3.5, axis: 0.35, spin: 9.5 },
    { radius: 0.56, tumble: -4.3, axis: 1.55, spin: 13 },
    { radius: 0.78, tumble: 4.7, axis: 2.6, spin: 11 },
    { radius: 1.22, tumble: -3.0, axis: 0.95, spin: 8 },
    { radius: 1.46, tumble: 3.9, axis: 2.05, spin: 7 }
];
/** How much the ring glows once it's just part of the page. */
export const PAGE_BLOOM = 0.2;

const BEATS = [0.42, 0.96];
const PAGE_TILT = [0.3, -0.24];
const FAR_TILT = [1.02, 0.46];

const beatAt = (s, at) => (s < at ? 0 : ((s - at) / 0.11) * Math.exp(1 - (s - at) / 0.11));

/** Everything about the opening at one moment. Pure, so any frame can be drawn on its own. */
export const openingAt = (s, view, slot) => {
    const o = OPENING;
    const centre = [view.w / 2, view.h / 2];
    const least = Math.min(view.w, view.h);
    const reach = Math.hypot(view.w, view.h);

    if (s < 0) {
        const c = glide(1 + Math.max(s, -o.gather) / o.gather);
        const w = mix(slot.w, 9, c);
        return {
            box: { w, h: w, cx: mix(slot.cx, centre[0], c), cy: mix(slot.cy, centre[1], c) },
            tilt: [0, 1].map(i => mix(PAGE_TILT[i], FAR_TILT[i], c)),
            orbits: FIVE.flatMap(() => [1, 0, 0, c * c * 3.4]),
            comet: [0, 1, 1, 0],
            dot: [3, mix(1, 0.02, c ** 0.6), mix(1, 0.8, c)],
            fold: 1,
            light: { bloom: mix(PAGE_BLOOM, 0.9, c), trail: 0.5 * c, fade: 7, glow: [...centre, 0], shock: new Array(12).fill(0) },
            word: 0, leaving: 0, wind: 0
        };
    }

    const flight = between(s, o.launch, o.together);
    const joined = glide(flight);
    const leaving = glide(between(s, o.leave, o.end));
    const since = s - o.bell;
    const rung = since > 0;

    // The camera starts among the orbits and backs away. The ring draws breath before the bell, and gives on it.
    const breath = rung ? Math.exp(-since * 7) : glide(between(s, o.together - 0.25, o.bell));
    const give = rung ? beatAt(since, 0.02) * 0.035 : 0;
    const across = least * mix(2.15, 0.8, joined) * (1 - 0.05 * breath + give);
    const w = mix(across, slot.w, leaving);

    const still = 1 - flight;
    const beats = BEATS.map(at => beatAt(s, at));
    const waiting = 1 - between(s, o.launch - 0.28, o.launch);
    const thrown = rung ? easeOut(clamp(since / 0.9), 3) * Math.exp(-since * 1.5) * (1 - leaving) : 0;

    return {
        box: { w, h: w, cx: mix(centre[0], slot.cx, leaving), cy: mix(centre[1], slot.cy, leaving) },
        tilt: [0, 1].map(i => mix(mix(FAR_TILT[i], 0, joined), PAGE_TILT[i], leaving)),
        orbits: ORBITS.flatMap(({ radius, tumble, axis, spin }) => [
            mix(radius, 1, joined), tumble * still ** 2.3, axis + still * 0.9, -spin * still ** 2.5
        ]),
        comet: [
            between(s, o.launch, o.launch + 1.5),
            mix(0.05, 1, ease(between(s, o.launch, o.together - 0.35))),
            mix(0.06, 0.045, joined),
            thrown
        ],
        dot: [
            easeOut(between(s, 0, 0.5)) * (2.6 + beats[0] * 1.7 + beats[1] * 2.3) * mix(0.35, 1, waiting),
            mix(0.02, 1, ease(between(s, o.launch, o.launch + 0.8))),
            rung
                ? 1 + 0.9 * Math.exp(-since * 5) * (1 - leaving)
                : easeOut(between(s, 0, 0.7), 2) * mix(mix(1, 0.5, ease(between(s, o.launch, o.launch + 0.6))), 0.2 * (1 - 0.4 * breath), joined)
        ],
        // Whole ring, then five arcs, with a little spring as they part.
        fold: rung ? 1 - Math.exp(-since * 9) * Math.cos(since * 6.5) : 0,
        light: {
            bloom: mix(rung ? 0.34 + 0.5 * Math.exp(-since * 3.5) : mix(0.8, 0.6, joined), PAGE_BLOOM, leaving),
            trail: rung ? 0.3 * Math.exp(-since * 6) : 0.38,
            fade: rung ? 20 : 7,
            glow: [...centre, rung ? 0.16 * Math.exp(-since * 3.2) : 0.03 * joined * (1 - breath)],
            shock: [
                ...[0, 1].flatMap(i => {
                    const p = clamp((s - BEATS[i]) / 1.5);
                    return [...centre, easeOut(p, 2) * least * (0.2 + i * 0.12), p > 0 && p < 1 ? 0.09 * (1 - p) ** 2 : 0];
                }),
                ...centre, across / 2 + easeOut(clamp(since / 1.5), 2.2) * reach * 0.62, rung ? 0.85 * (1 - clamp(since / 1.5)) ** 2.2 : 0
            ]
        },
        word: between(s, o.bell, o.bell + 1.05),
        leaving,
        wind: between(s, o.leave + 0.25, o.end)
    };
};
