export const DEFAULT_CANVAS_HOST = 'sydneyboyshigh.instructure.com';
export const WELLIO_HOST = 'app.wellioeducation.com';
const CANVAS_HOSTS = new Set([DEFAULT_CANVAS_HOST, 'canvas.sbhs.net.au']);

export const classKey = (_year, title) => String(title ?? '').trim();

export const parseLinkInput = (raw, canvasHost = DEFAULT_CANVAS_HOST) => {
    let value = String(raw ?? '').trim();
    if (!value) return { error: 'Paste the course’s link from Canvas or Wellio.' };
    if (/\s/.test(value) || value.length > 500) return { error: 'That doesn’t look like a link.' };

    if (/^\d{1,12}$/.test(value)) {
        value = `https://${canvasHost}/courses/${value}`;
    } else if (/^\/?courses\/\d{1,12}(?:[/?#]|$)/i.test(value)) {
        value = `https://${canvasHost}/${value.replace(/^\/+/, '')}`;
    } else if (/^\/?schools\/[A-Za-z0-9/_-]+(?:[/?#]|$)/i.test(value)) {
        value = `https://${WELLIO_HOST}/${value.replace(/^\/+/, '')}`;
    } else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
        value = `https://${value.replace(/^\/+/, '')}`;
    }

    let url;
    try {
        url = new URL(value);
    } catch {
        return { error: 'That doesn’t look like a link.' };
    }
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname.includes('.') || url.username || url.password) {
        return { error: 'That doesn’t look like a link.' };
    }
    const host = url.hostname.toLowerCase();
    const isCanvasCourse = (CANVAS_HOSTS.has(host) || host === canvasHost.toLowerCase())
        && /^\/courses\/\d{1,12}(?:\/|$)/.test(url.pathname);
    const isWellio = host === WELLIO_HOST && /^\/schools\/[A-Za-z0-9/_-]+\/?$/.test(url.pathname);
    return { url: url.toString(), isCourseLink: isCanvasCourse || isWellio };
};

export const isWellioUrl = (raw) => {
    try {
        return new URL(String(raw ?? '')).hostname.toLowerCase() === WELLIO_HOST;
    } catch {
        return false;
    }
};

export const isLinklessTitle = (title) => {
    if (!title) return false;
    const t = String(title).toLowerCase();
    return t.includes('sport') || /^(?:\d+\s*)?sp[\s-]?\d/.test(t) || t.includes('scripture') || /^\d+ya\b/.test(t.trim());
};

const isClassPeriod = (period) => period?.title
    && !period.isBreak
    && !period.isRollCall
    && !period.isSportOrScripture
    && period.title !== 'Free Period'
    && !period.title.toLowerCase().includes('roll call')
    && !isLinklessTitle(period.title)
    && !isLinklessTitle(period.fullTitle);

export const collectClasses = (completeTimetable, timetableData, currentYear = completeTimetable?.yearGroup) => {
    const classes = new Map();
    const year = Number(currentYear);
    const matchesYear = (key) => !Number.isInteger(year) || year <= 0
        || new RegExp(`^${year}(?=\\D|$)`).test(String(key || '').trim());

    const add = (period) => {
        if (!isClassPeriod(period)) return;
        const key = classKey(period.year, period.title);
        if (key && matchesYear(key) && !classes.has(key)) classes.set(key, period);
    };

    Object.entries(completeTimetable?.subjects || {}).forEach(([key, subject]) => {
        add({
            title: subject?.shortTitle || key,
            fullTitle: subject?.title || key,
            year: subject?.year ?? null,
            faculty: subject?.faculty || '',
            colour: subject?.colour || null,
        });
    });

    Object.values(completeTimetable?.days || {}).forEach(day => {
        (Array.isArray(day?.periods) ? day.periods : []).forEach(add);
    });

    if (classes.size === 0) {
        (Array.isArray(timetableData?.periods) ? timetableData.periods : []).forEach(add);
    }
    return classes;
};
