// How long something saved on this device can be used before asking the server again.

const MINUTE = 60 * 1000;

/** Things that don't change during a school day: good until midnight in Sydney. */
export const TODAY = Infinity;
/** Things that can change while the day goes on, like notices and sport. */
export const FEW_HOURS = 2 * 60 * MINUTE;
/** Announcements, replies and maintenance, when the app is opened or come back to. */
export const UPDATES = 10 * MINUTE;
/** Room changes and substitutes, while there's still school to get to. */
export const SCHOOL_HOURS = 30 * MINUTE;
/** Anything that only half loaded, so one dropped request isn't kept all day. */
const INCOMPLETE = 2 * MINUTE;
/** What refreshing the page yourself means: newer than this, please. */
const JUST_NOW = MINUTE;

const sydney = new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit',
    weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const sydneyParts = (ms) => Object.fromEntries(sydney.formatToParts(ms).map(({ type, value }) => [type, value]));
const sydneyDay = (ms) => { const p = sydneyParts(ms); return `${p.year}-${p.month}-${p.day}`; };

/** The timetable is checked more often while it's likely to change. */
export const timetableAge = (now = Date.now()) => {
    const p = sydneyParts(now);
    const minutes = Number(p.hour) * 60 + Number(p.minute);
    const weekend = p.weekday === 'Sat' || p.weekday === 'Sun';
    return !weekend && minutes >= 7 * 60 && minutes < 15 * 60 + 15 ? SCHOOL_HOURS : FEW_HOURS;
};

// Pressing refresh is asking for something newer, so for the first moments after one, only
// today's fast-changing things are looked at again.
const openedAt = Date.now();
const wasRefreshed = typeof performance !== 'undefined'
    && performance.getEntriesByType?.('navigation')[0]?.type === 'reload';
const justRefreshed = (now) => wasRefreshed && now - openedAt < 20 * 1000;

const OUTDATED = 'saved_outdated_before';
let outdatedBefore = 0;
try { outdatedBefore = Number(localStorage.getItem(OUTDATED)) || 0; } catch {}
/** Everything saved up to now counts as old, though it stays on screen until something newer arrives. */
export const outdateEverything = () => {
    outdatedBefore = Date.now();
    try { localStorage.setItem(OUTDATED, String(outdatedBefore)); } catch {}
};

export const isFresh = (entry, maxAge = TODAY, now = Date.now()) => {
    if (!entry || !(entry.at > outdatedBefore) || entry.at > now + MINUTE) return false;
    let limit = entry.partial ? Math.min(maxAge, INCOMPLETE) : maxAge;
    if (limit <= FEW_HOURS && justRefreshed(now)) limit = Math.min(limit, JUST_NOW);
    if (now - entry.at >= limit) return false;
    return maxAge !== TODAY || sydneyDay(entry.at) === sydneyDay(now);
};
