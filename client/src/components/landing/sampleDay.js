// The made-up school day the landing page plays with. Nothing here is live, and the page says so.

export const PERIODS = [
    { start: 540, end: 600, name: 'Mathematics', room: '201', teacher: 'A Brown' },
    { start: 605, end: 665, name: 'Physics', room: '501', teacher: 'C Davis', note: 'Room change' },
    { start: 685, end: 745, name: 'English', room: '305', teacher: 'M Cradock', note: 'Substitute' },
    { start: 750, end: 810, name: 'Free period', free: true },
    { start: 855, end: 915, name: 'Economics', room: '402', teacher: 'G Harris' }
];

export const DAY_START = 510;
export const DAY_END = 945;
export const OPENING_TIME = 641.2;
export const FIRST_BELL = PERIODS[0].start;

// Each arc of the ring is one period; the gaps between arcs are the breaks.
const ARC_HALF = 29.2;
const STOPS = [
    [DAY_START, 0],
    ...PERIODS.flatMap((p, i) => [[p.start, 36 + 72 * i - ARC_HALF], [p.end, 36 + 72 * i + ARC_HALF]]),
    [DAY_END, 360]
];

const interpolate = (value, from, to) => {
    const last = STOPS.length - 1;
    if (value <= STOPS[0][from]) return STOPS[0][to];
    if (value >= STOPS[last][from]) return STOPS[last][to];
    const i = STOPS.findIndex(stop => value < stop[from]);
    const [a, b] = [STOPS[i - 1], STOPS[i]];
    return a[to] + (b[to] - a[to]) * (value - a[from]) / (b[from] - a[from]);
};

export const timeToAngle = (minutes) => interpolate(minutes, 0, 1);
export const angleToTime = (degrees) => interpolate(degrees, 1, 0);

export const clampTime = (minutes) => Math.min(DAY_END, Math.max(DAY_START, minutes));

export const formatClock = (minutes) => {
    const whole = Math.floor(minutes);
    return `${(Math.floor(whole / 60) + 11) % 12 + 1}:${String(whole % 60).padStart(2, '0')}`;
};

export const formatCountdown = (minutes) => {
    const seconds = Math.max(0, Math.ceil(minutes * 60 - 1e-6));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

/** Which bell the day is waiting on, and what to call this stretch of it. */
export const describeTime = (minutes) => {
    const live = PERIODS.findIndex(p => minutes >= p.start && minutes < p.end);
    if (live >= 0) {
        const period = PERIODS[live];
        return {
            live,
            label: `Period ${live + 1}`,
            detail: period.free ? period.name : `${period.name}, room ${period.room}`,
            left: period.end - minutes
        };
    }
    const next = PERIODS.findIndex(p => minutes < p.start);
    if (next < 0) return { live: -1, label: 'After school', detail: 'That was the last bell', left: 0 };
    const label = next === 0 ? 'Before school' : next === 2 ? 'Recess' : next === 4 ? 'Lunch' : 'Next up';
    const period = PERIODS[next];
    return { live: -1, label, detail: `${period.name}${period.free ? '' : `, room ${period.room}`}`, left: period.start - minutes };
};

/** How much of each period has gone, 0 to 1. */
export const periodFill = (minutes) => PERIODS.map(p => Math.min(1, Math.max(0, (minutes - p.start) / (p.end - p.start))));

export const SUBJECTS = [
    { id: 'P', name: 'Physics' },
    { id: 'M', name: 'Mathematics' },
    { id: 'E', name: 'English' },
    { id: 'C', name: 'Chemistry' },
    { id: 'O', name: 'Economics' },
    { id: 'S', name: 'Sport' },
    { id: 'F', name: 'Free' }
];

export const WEEKS = ['A', 'B', 'C'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

// One string per day, one letter per period. Fifteen days, weeks A to C.
export const CYCLE = [
    'MPEFO', 'CEMPO', 'EOMSS', 'PMCEF', 'OCPME',
    'EMOCP', 'PFEMC', 'MCOSS', 'EPMOF', 'COPEM',
    'MEFPC', 'OMPCE', 'PECSS', 'COMFE', 'MPEOC'
];

export const subjectAt = (day, period) => CYCLE[day]?.[period];
export const countSubject = (id) => CYCLE.join('').split(id).length - 1;
