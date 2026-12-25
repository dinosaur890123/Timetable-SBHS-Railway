import { buildDaySlots } from '../../utils/timetable';

// What the ring says. It always has five arcs, like the logo, and between them they hold the student's real school day.

const isFree = (slot) => !slot.isSportOrScripture && (!slot.period.title || slot.period.title === 'Free Period');

/** The day's classes as exactly five stretches: long ones are halved and short neighbours share, until it fits. */
export const fiveStretches = (timetable) => {
    const stretches = buildDaySlots(timetable)
        .filter(slot => !slot.isRealBreak && slot.endMin > slot.startMin)
        .map(slot => ({ start: slot.startMin, end: slot.endMin, free: isFree(slot) }))
        .sort((a, b) => a.start - b.start);
    if (!stretches.length) return null;

    const length = ({ start, end }) => end - start;
    while (stretches.length < 5) {
        const i = stretches.reduce((best, s, n) => (length(s) > length(stretches[best]) ? n : best), 0);
        const { start, end, free } = stretches[i];
        const middle = (start + end) / 2;
        stretches.splice(i, 1, { start, end: middle, free }, { start: middle, end, free });
    }
    while (stretches.length > 5) {
        let i = 0;
        for (let n = 1; n < stretches.length - 1; n++) {
            if (stretches[n + 1].end - stretches[n].start < stretches[i + 1].end - stretches[i].start) i = n;
        }
        const [a, b] = stretches.slice(i, i + 2);
        stretches.splice(i, 2, { start: a.start, end: b.end, free: a.free && b.free });
    }
    return stretches;
};

/** Where the day is up to: `none`, `before`, `live`, `break` or `after`, and which arc that involves. */
export const readDay = (stretches, minutes) => {
    if (!stretches) return { phase: 'none', index: -1 };
    if (minutes < stretches[0].start) return { phase: 'before', index: -1 };
    if (minutes >= stretches[4].end) return { phase: 'after', index: 4 };
    const live = stretches.findIndex(s => minutes >= s.start && minutes < s.end);
    if (live >= 0) return { phase: 'live', index: live };
    return { phase: 'break', index: stretches.findIndex(s => minutes < s.start) - 1 };
};

const NEUTRAL = { lit: 0, elapsed: 1.02, level: 0.8, loose: 0 };

/**
 * How one arc should look. Finished arcs keep some light, so the ring fills up over the day. Breaks and free periods
 * loosen the grains, and with no school the whole ring is loose.
 */
export const lookOf = (stretches, { phase, index }, minutes, i) => {
    if (phase === 'none') return { ...NEUTRAL, loose: 0.42 };
    // The last bell: for a few seconds the whole ring is lit.
    if (phase === 'after' && minutes - stretches[4].end < 0.2) return { lit: 1, elapsed: 1.02, level: 1, loose: 0 };
    const loose = Math.max(stretches[i].free ? 0.5 : 0, phase === 'break' ? 0.3 : 0);
    if (phase === 'before') return { ...NEUTRAL, loose };
    if (phase === 'live' && i === index) {
        const { start, end } = stretches[i];
        return { lit: 1, elapsed: (minutes - start) / (end - start), level: 0.8, loose };
    }
    if (i <= index) return { lit: 0.42, elapsed: 1.02, level: 0.8, loose };
    return { ...NEUTRAL, level: 0.62, loose };
};

// ---------------------------------------------------------------------------------------------------------------
// The light in the room. One colour at a time, always close to white, so it's felt more than seen.
// ---------------------------------------------------------------------------------------------------------------

const LIGHT = [
    [0, [176, 192, 230]],
    [5, [190, 190, 226]],
    [6.5, [246, 206, 190]],
    [8.5, [244, 236, 222]],
    [12, [244, 244, 242]],
    [15, [248, 232, 200]],
    [17.5, [250, 204, 166]],
    [19.5, [222, 194, 206]],
    [21.5, [184, 194, 230]],
    [24, [176, 192, 230]]
];

export const lightAt = (date = new Date()) => {
    const hour = date.getHours() + date.getMinutes() / 60;
    const next = LIGHT.findIndex(([h]) => h > hour);
    const [h0, from] = LIGHT[next - 1];
    const [h1, to] = LIGHT[next];
    const t = (hour - h0) / (h1 - h0);
    return from.map((v, i) => Math.round(v + (to[i] - v) * t));
};

export const festiveThemeAt = (date = new Date()) => {
    const month = date.getMonth();
    const day = date.getDate();
    if (month === 11 && day >= 1 && day <= 26) return 'christmas';
    if ((month === 11 && day >= 27) || (month === 0 && day <= 6)) return 'nye';
    return null;
};

/** Fairy lights threaded through the ring. */
export const FAIRY_LIGHTS = {
    christmas: [[226, 58, 52], [46, 160, 88], [255, 196, 92]],
    nye: [[255, 190, 60], [240, 70, 150], [70, 150, 255]]
};
