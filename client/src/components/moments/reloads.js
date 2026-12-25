// Notices when someone keeps reloading the page to see whether anything has changed.

const TIMES = 'reload_times';
const DAY = 'day_last_seen';
const PATIENCE = 12 * 1000; // longer than this between reloads and it isn't impatience

const read = (key) => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* then it just doesn't notice */ } };

const now = Date.now();
const isReload = performance.getEntriesByType?.('navigation')[0]?.type === 'reload';
const before = isReload ? read(TIMES) || [] : [];
const previous = before.at(-1) ?? null;
const streak = previous && now - previous < PATIENCE ? [...before, now].slice(-20) : [now];
write(TIMES, streak);
const dayBefore = isReload ? read(DAY) : null;

/** How many times in a row, and when the one before this was. */
export const reloads = { count: streak.length - 1, previous };

/** Remembers today's timetable for the next load, and says whether it's the same as on the last one. */
export const isSameDayAsBefore = (day) => {
    write(DAY, day);
    return dayBefore !== null && dayBefore === day;
};

export const reloadRemark = ({ count, secondsAgo, on }) => {
    if (count < 3) return null;
    if (count === 3) return `Still ${on}. Same as ${secondsAgo} ${secondsAgo === 1 ? 'second' : 'seconds'} ago.`;
    if (count === 4) return `Yep. Still ${on}.`;
    if (count === 5) return on === 'nothing on' ? 'Nothing’s changed. You’re free.' : 'Refreshing doesn’t make the bell come faster.';
    return `That’s ${count} refreshes in a row.`;
};
