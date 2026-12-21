import { isLinklessTitle } from './canvasLinks';

export const formatTime12Hour = (timeStr) => {
    if (!timeStr) return '';
    const [hours, minutes] = timeStr.split(':').map(Number);
    if (isNaN(hours) || isNaN(minutes)) return timeStr;
    const period = hours >= 12 ? 'pm' : 'am';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${String(minutes).padStart(2, '0')}\u00A0${period}`;
};

export const getMinutes = (timeStr) => {
    const [h, m] = String(timeStr || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
};

export const weekLetter = (dayName) => {
    const name = String(dayName || '').trim();
    return name.match(/week\s*([A-Z])\b/i)?.[1]?.toUpperCase()
        || name.match(/([A-Z])$/)?.[1]
        || null;
};

const WEEKDAY_PREFIXES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const weekdayIndex = (dayName) => {
    const prefix = String(dayName || '').trim().slice(0, 3).toLowerCase();
    const index = WEEKDAY_PREFIXES.indexOf(prefix);
    return index === -1 ? null : index;
};

const COLOUR_STORE = 'subject_colours:v2';
const CUSTOM_COLOUR_STORE = 'custom_subject_colours';
let colourCache = null;
let customColourCache = null;

export const matchesStudentYear = (classCode, yearGroup) => {
    const year = Number(yearGroup);
    if (!Number.isInteger(year) || year <= 0) return true;
    return new RegExp(`^${year}(?=\\D|$)`).test(String(classCode || '').trim());
};

const normaliseColour = (value) => {
    const hex = String(value ?? '').trim().replace(/^#/, '');
    return /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex) ? `#${hex}` : null;
};

const readColours = () => {
    if (colourCache) return colourCache;
    try {
        colourCache = JSON.parse(localStorage.getItem(COLOUR_STORE)) || {};
    } catch {
        colourCache = {};
    }
    return colourCache;
};

const readCustomColours = () => {
    if (customColourCache) return customColourCache;
    try {
        customColourCache = JSON.parse(localStorage.getItem(CUSTOM_COLOUR_STORE)) || {};
    } catch {
        customColourCache = {};
    }
    return customColourCache;
};

const writeCustomColours = (next) => {
    customColourCache = next;
    try {
        localStorage.setItem(CUSTOM_COLOUR_STORE, JSON.stringify(next));
    } catch {}
};

export const getCustomSubjectColours = () => ({ ...readCustomColours() });

export const setCustomSubjectColoursMap = (map) => {
    const next = {};
    if (map && typeof map === 'object') {
        Object.entries(map).forEach(([k, v]) => {
            const norm = normaliseColour(v);
            if (norm) next[k] = norm;
        });
    }
    writeCustomColours(next);
    return next;
};

export const getKnownSubjectColours = () => ({ ...readColours() });

export const setCustomSubjectColour = (key, colour) => {
    if (!key) return getCustomSubjectColours();
    const next = { ...readCustomColours() };
    const normalised = normaliseColour(colour);
    if (normalised) {
        next[key] = normalised;
    } else {
        delete next[key];
    }
    writeCustomColours(next);
    return next;
};

export const resetAllCustomSubjectColours = () => {
    writeCustomColours({});
    return {};
};

export const SUBJECT_COLOUR_PRESETS = [
    {
        id: 'default',
        name: 'Default',
        colours: [],
    },
    {
        id: 'pastel',
        name: 'Pastel',
        colours: ['#93c5fd', '#a5b4fc', '#c4b5fd', '#f9a8d4', '#fda4af', '#fdba74', '#fde047', '#86efac', '#5eead4', '#67e8f9'],
    },
    {
        id: 'vivid',
        name: 'Vivid',
        colours: ['#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4'],
    },
    {
        id: 'nordic',
        name: 'Nordic',
        colours: ['#5e81ac', '#81a1c1', '#88c0d0', '#8fbcbb', '#a3be8c', '#ebcb8b', '#d08770', '#bf616a', '#b48ead', '#4c566a'],
    },
    {
        id: 'earth',
        name: 'Earth',
        colours: ['#b45309', '#c2410c', '#a16207', '#4d7c0f', '#0f766e', '#0369a1', '#6d28d9', '#be185d', '#9f1239', '#78716c'],
    },
];

const transformApiColour = (hex, presetId) => {
    const norm = normaliseColour(hex);
    if (!norm) return '#3b82f6';
    let raw = norm.slice(1);
    if (raw.length === 3) raw = raw.split('').map(c => c + c).join('');
    const r = parseInt(raw.slice(0, 2), 16) / 255;
    const g = parseInt(raw.slice(2, 4), 16) / 255;
    const b = parseInt(raw.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        else if (max === g) h = ((b - r) / d + 2) / 6;
        else h = ((r - g) / d + 4) / 6;
    }

    let ps = s;
    let pl = l;
    if (presetId === 'pastel') {
        ps = Math.min(s, 0.72);
        pl = 0.68;
    } else if (presetId === 'vivid') {
        ps = Math.max(s, 0.82);
        pl = 0.52;
    } else if (presetId === 'nordic') {
        ps = Math.min(s, 0.42);
        pl = 0.58;
    } else if (presetId === 'earth') {
        ps = Math.min(s, 0.50);
        pl = 0.42;
    }

    const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    const q = pl < 0.5 ? pl * (1 + ps) : pl + ps - pl * ps;
    const p = 2 * pl - q;
    const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
    return `#${toHex(hue2rgb(p, q, h + 1 / 3))}${toHex(hue2rgb(p, q, h))}${toHex(hue2rgb(p, q, h - 1 / 3))}`;
};

export const applySubjectColourPreset = (presetId, subjectKeys = []) => {
    if (presetId === 'default') {
        return resetAllCustomSubjectColours();
    }
    const apiColours = readColours();
    const keys = subjectKeys.length > 0 ? [...subjectKeys] : Object.keys(apiColours);
    const next = { ...readCustomColours() };
    keys.forEach((key) => {
        next[key] = transformApiColour(apiColours[key], presetId);
    });
    writeCustomColours(next);
    return next;
};

export const rememberSubjectColours = (data, currentYear = data?.yearGroup) => {
    const subjects = data?.subjects;
    if (!subjects) return;
    const colours = { ...readColours() };
    let changed = false;
    Object.entries(subjects).forEach(([key, subject]) => {
        if (!matchesStudentYear(key, currentYear)) return;
        const colour = normaliseColour(subject?.colour);
        if (colour && colours[key] !== colour) {
            colours[key] = colour;
            changed = true;
        }
    });
    if (!changed) return;
    colourCache = colours;
    try {
        localStorage.setItem(COLOUR_STORE, JSON.stringify(colours));
    } catch {}
};

const luminance = (colour) => {
    let hex = colour.slice(1);
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const [r, g, b] = [0, 2, 4].map(i => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const subjectInk = (colour) => {
    const l = luminance(colour);
    return { style: { '--subject': colour }, 'data-tone': l > 0.65 ? 'pale' : l < 0.06 ? 'deep' : 'mid' };
};

export const formatCourseDisplayName = (classCode, courseName, yearGroup) => {
    const code = String(classCode || '').trim();
    const rawCourse = String(courseName || '').trim();
    if (!rawCourse) return code;

    const base = rawCourse.replace(/\s+(?:Yr|Year)\s*\d+$/i, '').trim();
    const year = yearGroup != null && Number(yearGroup) > 0 ? String(yearGroup) : '';
    const parts = code ? code.split(/\s+/) : [];
    const suffix = parts.length > 1 ? parts[parts.length - 1] : '';

    if (/^sport$/i.test(base) && year) {
        return `${year} Sport ${suffix || year}`;
    }

    let name = base;
    if (year && !new RegExp(`^${year}(?=\\D|$)`).test(name)) {
        name = `${year} ${name}`;
    }
    if (suffix && !new RegExp(`(?:^|\\s)${suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i').test(name)) {
        name = `${name} ${suffix}`;
    }
    return name;
};

const formatTeacherName = (teacher) => {
    if (!teacher) return '';
    const first = String(teacher.firstName || '').trim();
    const last = String(teacher.lastName || '').trim();
    if (first && last) return `${first[0]} ${last}`;
    return last || first || teacher.teacherCode || '';
};

const lastIriSegment = (value) => {
    const tail = String(value || '').split('?')[0].replace(/\/+$/, '').split('/').pop() || '';
    try {
        return decodeURIComponent(tail);
    } catch {
        return tail;
    }
};

const buildClassIndex = (classes) => {
    const index = new Map();
    (Array.isArray(classes) ? classes : []).forEach(cls => {
        if (!cls || typeof cls !== 'object') return;
        const code = String(cls.classCode || '').trim();
        if (code) index.set(code, cls);
        const iri = cls['@id'] || cls._links?.self?.href;
        if (iri) {
            index.set(String(iri), cls);
            index.set(lastIriSegment(iri), cls);
        }
    });
    return index;
};

// The V2 API may embed the class object, link it by IRI, or only give its code.
const resolveEntry = (entry, classIndex) => {
    if (!entry || typeof entry !== 'object') return null;
    let cls = entry.class;
    if (typeof cls === 'string') {
        cls = classIndex?.get(cls) || classIndex?.get(lastIriSegment(cls)) || { classCode: lastIriSegment(cls) };
    } else if (!cls && entry.classCode) {
        cls = classIndex?.get(String(entry.classCode).trim()) || { classCode: String(entry.classCode).trim() };
    }
    const teacher = entry.teacher && typeof entry.teacher === 'object'
        ? entry.teacher
        : (cls?.defaultTeacher && typeof cls.defaultTeacher === 'object' ? cls.defaultTeacher : null);
    return { ...entry, class: cls || null, teacher };
};

const pickBestClass = (rawClasses, classIndex) => {
    const classes = (Array.isArray(rawClasses) ? rawClasses : [])
        .map(entry => resolveEntry(entry, classIndex))
        .filter(entry => entry?.class);
    if (classes.length === 0) return null;
    if (classes.length === 1) return classes[0];
    return [...classes].sort((a, b) => {
        const pa = Number(a?.class?.priority ?? 0);
        const pb = Number(b?.class?.priority ?? 0);
        if (pa !== pb) return pb - pa;
        const ya = Number(a?.class?.yearGroup ?? 0);
        const yb = Number(b?.class?.yearGroup ?? 0);
        return yb - ya;
    })[0];
};

const classifyBell = (periodId, hasClass, classObj) => {
    const id = String(periodId ?? '').toUpperCase().trim();
    if (id === 'RC' || String(classObj?.type || '').toLowerCase() === 'rollclass') {
        return { bellDisplay: 'Roll Call', isBreak: true, isRealBreak: false, isRollCall: true };
    }
    if (id === 'R') {
        return { bellDisplay: 'Recess', isBreak: true, isRealBreak: true, isRollCall: false };
    }
    const lunchMatch = id.match(/^(?:MTL|WFL|L)(\d*)$/);
    if (lunchMatch) {
        const num = lunchMatch[1];
        return { bellDisplay: num ? `Lunch ${num}` : 'Lunch', isBreak: true, isRealBreak: true, isRollCall: false };
    }
    if (id === '0' && !hasClass) {
        return { bellDisplay: 'Period 0', isBreak: true, isRealBreak: true, isRollCall: false };
    }
    return { bellDisplay: `Period ${periodId}`, isBreak: false, isRealBreak: false, isRollCall: false };
};

export const isBreakBell = (bellId, periodInfo = null) => {
    if (periodInfo?.isRealBreak != null) return Boolean(periodInfo.isRealBreak);
    return classifyBell(bellId, Boolean(periodInfo?.title && periodInfo.title !== 'Free Period'), null).isRealBreak;
};

export const isSportOrScripturePeriod = (periodInfo) => {
    if (!periodInfo) return false;
    if (periodInfo.isSportOrScripture != null) return Boolean(periodInfo.isSportOrScripture);
    const title = typeof periodInfo === 'string' ? periodInfo : periodInfo.title;
    const fullTitle = typeof periodInfo === 'object' ? periodInfo.fullTitle : null;
    const faculty = typeof periodInfo === 'object' ? periodInfo.faculty : null;
    return String(faculty || '').toLowerCase() === 'sport'
        || isLinklessTitle(title)
        || isLinklessTitle(fullTitle);
};

export const isBreakStylePeriod = (bellId, periodInfo = null) => {
    if (isBreakBell(bellId, periodInfo)) return true;
    return isSportOrScripturePeriod(periodInfo);
};

// Accepts "09:00", "09:00:00" or an ISO date-time and returns "HH:MM".
const clockTime = (value) => {
    const match = String(value || '').match(/(?:T|^)(\d{1,2}):(\d{2})/);
    return match ? `${match[1].padStart(2, '0')}:${match[2]}` : '';
};

const addSubject = (subjects, cls) => {
    const code = String(cls?.classCode || '').trim();
    if (!code || String(cls?.type || '').toLowerCase() === 'rollclass') return;
    subjects[code] = {
        title: formatCourseDisplayName(code, cls.courseName, cls.yearGroup),
        shortTitle: code,
        year: cls.yearGroup ?? null,
        colour: normaliseColour(cls.colour),
        faculty: cls.faculty || '',
    };
};

export const normalizeV2Day = (raw, classIndex = null) => {
    if (!raw || typeof raw !== 'object') return null;
    const subjects = {};
    const rawPeriods = Array.isArray(raw.periods) ? raw.periods : [];
    const periods = rawPeriods
        .map((slot) => {
            const bellId = String(slot?.period ?? '').trim();
            const entry = pickBestClass(slot?.classes, classIndex);
            const cls = entry?.class || null;
            const meta = classifyBell(bellId, Boolean(cls), cls);

            if (cls && !meta.isRollCall) addSubject(subjects, cls);

            const code = String(cls?.classCode || '').trim();
            const fullTitle = cls
                ? formatCourseDisplayName(code, cls.courseName, cls.yearGroup)
                : meta.isBreak ? meta.bellDisplay : 'Free Period';
            const title = cls ? code : (meta.isBreak ? meta.bellDisplay : 'Free Period');
            const isSportOrScripture = !meta.isBreak && Boolean(cls) && (
                String(cls.faculty || '').toLowerCase() === 'sport'
                || isLinklessTitle(code)
                || isLinklessTitle(cls.courseName)
            );

            let fullTeacher = cls ? formatTeacherName(entry?.teacher) : '';
            let isSubstituted = false;
            let isCancelled = false;
            let hasRoomChange = false;

            const teacherVar = String(entry?.teacherVariationType || '').toUpperCase();
            if (teacherVar === 'SUBSTITUTE') {
                isSubstituted = true;
            } else if (teacherVar === 'NOCOVER' || teacherVar === 'NO_COVER') {
                fullTeacher = 'No teacher';
                isSubstituted = true;
            } else if (teacherVar === 'CANCELLED' || teacherVar === 'NOCLASS' || teacherVar === 'CANCEL') {
                fullTeacher = 'No teacher';
                isSubstituted = true;
                isCancelled = true;
            }

            if (String(entry?.roomVariationType || '').toUpperCase() === 'ROOM') {
                hasRoomChange = true;
            }

            return {
                bell: bellId,
                time: clockTime(slot?.startTime),
                endTime: clockTime(slot?.endTime),
                type: slot?.type || '',
                status: slot?.status || '',
                bellDisplay: meta.bellDisplay,
                isBreak: meta.isBreak,
                isRealBreak: meta.isRealBreak,
                isRollCall: meta.isRollCall,
                isSportOrScripture,
                title,
                shortName: cls ? code : title,
                fullTitle,
                year: cls?.yearGroup ?? null,
                faculty: cls?.faculty || '',
                colour: cls ? normaliseColour(cls.colour) : null,
                room: entry?.roomCode || '',
                fullTeacher,
                teacherCode: entry?.teacher?.teacherCode || '',
                isSubstituted,
                isCancelled,
                hasRoomChange,
            };
        })
        .sort((a, b) => getMinutes(a.time) - getMinutes(b.time));

    return {
        date: typeof raw.date === 'string' ? raw.date.slice(0, 10) : undefined,
        dayNumber: raw.dayNumber ?? null,
        dayName: raw.dayName || '',
        bellPlanName: raw.bellPlanName || '',
        periods,
        subjects,
    };
};

const classPeriodCount = (day) => (day?.periods || [])
    .filter(p => !p.isBreak && !p.isRollCall && p.title && p.title !== 'Free Period').length;

export const hasCycleClasses = (days) => Object.values(days || {}).some(day => classPeriodCount(day) > 0);

export const normalizeV2Complete = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const subjects = {};
    const rawClasses = Array.isArray(raw.classes) ? raw.classes : [];
    rawClasses.forEach(cls => addSubject(subjects, cls));
    const classIndex = buildClassIndex(rawClasses);
    const days = {};
    (Array.isArray(raw.timetable) ? raw.timetable : []).forEach((day, index) => {
        const normalized = normalizeV2Day(day, classIndex);
        if (!normalized) return;
        const key = normalized.dayNumber ?? index + 1;
        // Several timetable structures can share a day number: keep the one with the most classes.
        if (days[key] && classPeriodCount(days[key]) >= classPeriodCount(normalized)) return;
        days[key] = normalized;
        Object.assign(subjects, normalized.subjects);
    });
    return {
        schemaVersion: 2,
        studentId: raw.studentId ?? null,
        yearGroup: raw.yearGroup ?? null,
        rollClass: raw.rollClass ?? null,
        days,
        subjects,
    };
};

// Lays the cycle days out as Monday-to-Friday weeks. Uses the weekday and week letter
// in each day's name when every day has them, so the grid does not depend on how the
// API numbers the days (0- or 1-based, with or without weekends).
export const buildCycleWeeks = (days) => {
    const entries = Object.entries(days || {})
        .map(([key, day]) => ({ key, day, num: Number(day?.dayNumber ?? key) }))
        .filter(({ day }) => Array.isArray(day?.periods))
        .sort((a, b) => (Number.isFinite(a.num) && Number.isFinite(b.num) ? a.num - b.num : a.key.localeCompare(b.key, undefined, { numeric: true })));
    if (entries.length === 0) return [];

    const parsed = entries.map(e => ({ ...e, weekday: weekdayIndex(e.day.dayName), week: weekLetter(e.day.dayName) }));
    const schoolDays = parsed.filter(e => e.weekday == null || e.weekday < 5);
    const byName = schoolDays.length > 0 && schoolDays.every(e => e.weekday != null && e.week);

    if (byName) {
        const weeks = [];
        schoolDays.forEach(e => {
            let week = weeks.find(w => w.label === e.week);
            if (!week) {
                week = { label: e.week, cells: Array(5).fill(null) };
                weeks.push(week);
            }
            if (week.cells[e.weekday] == null) week.cells[e.weekday] = e.key;
        });
        return weeks;
    }

    const weeks = [];
    for (let i = 0; i < schoolDays.length; i += 5) {
        const chunk = schoolDays.slice(i, i + 5);
        const cells = Array.from({ length: 5 }, (_, d) => chunk[d]?.key ?? null);
        const label = chunk.map(e => e.week).find(Boolean) || String.fromCharCode(65 + weeks.length);
        weeks.push({ label, cells });
    }
    return weeks;
};

export const isV2Day = (data) => Boolean(data && Array.isArray(data.periods));
export const isV2Complete = (data) => Boolean(
    data
    && data.schemaVersion === 2
    && data.days
    && typeof data.days === 'object'
    && Object.values(data.days).every(isV2Day)
);

export const indexSubjects = (completeTimetable) => completeTimetable?.subjects || {};

export const describeClass = (periodInfo, daySubjects, subjectIndex) => {
    const key = periodInfo?.title || '';
    if (!key) return { name: '', shortName: '', colour: null };
    const subject = daySubjects?.[key] || subjectIndex?.[key];
    return {
        name: periodInfo.fullTitle || subject?.title || key,
        shortName: periodInfo.shortName || subject?.shortTitle || key,
        colour: readCustomColours()[key] || normaliseColour(periodInfo.colour) || normaliseColour(subject?.colour) || readColours()[key] || null,
    };
};

export const buildDaySlots = (dayData) => {
    if (!Array.isArray(dayData?.periods) || dayData.periods.length === 0) return [];

    const rows = dayData.periods
        .map((period, index) => {
            if (period.isRollCall) return null;
            if (period.isRealBreak && String(period.bell) === '0') return null;

            const isRealBreak = Boolean(period.isRealBreak);
            const isSportOrScripture = !isRealBreak && isSportOrScripturePeriod(period);
            const isBreak = isRealBreak || isSportOrScripture;
            const startMin = getMinutes(period.time);
            const endMin = period.endTime ? getMinutes(period.endTime) : startMin + 60;

            let label = null;
            if (isBreak) {
                if (isRealBreak) {
                    label = (period.title || period.bellDisplay || '').replace(/\s*\d+$/, '');
                } else {
                    const rawLabel = period.fullTitle || period.title || '';
                    const isSportCode = /^\d*sp[\s-]?\d*$/i.test((period.title || '').trim());
                    label = isSportCode && rawLabel === period.title ? 'Sport' : rawLabel;
                }
            }

            const { name, shortName, colour } = isRealBreak
                ? { name: period.title, shortName: period.title, colour: null }
                : describeClass(period, dayData.subjects);

            const enriched = isRealBreak
                ? period
                : { ...period, fullTitle: name, shortName, colour };

            return {
                bellId: period.bell,
                index,
                bell: { ...period },
                period: enriched,
                periodInfo: enriched,
                startMin,
                endMin,
                isBreak,
                isRealBreak,
                isSportOrScripture,
                label,
            };
        })
        .filter(Boolean)
        .reduce((acc, row) => {
            const prev = acc[acc.length - 1];
            if (prev?.isRealBreak && row.isRealBreak && prev.label === row.label) {
                prev.endMin = row.endMin;
                prev.bell = { ...prev.bell, endTime: row.bell.endTime };
                return acc;
            }
            acc.push(row);
            return acc;
        }, []);

    const lunchRows = rows
        .map((candidate, rowIndex) => ({ candidate, rowIndex }))
        .filter(({ candidate }) => candidate.isRealBreak && /lunch/i.test(candidate.period.title || candidate.bell.bellDisplay || ''));
    const splitByClass = lunchRows.length > 1 && rows
        .slice(lunchRows[0].rowIndex + 1, lunchRows[lunchRows.length - 1].rowIndex)
        .some(middle => !middle.isBreak && middle.period.title && middle.period.title !== 'Free Period');

    if (!splitByClass) return rows;
    return rows.map((row, index) => {
        if (!row.isRealBreak || !/lunch/i.test(row.period.title || row.bell.bellDisplay || '')) return row;
        const lunchNumber = lunchRows.findIndex(({ rowIndex }) => rowIndex === index) + 1;
        return { ...row, label: `Lunch ${lunchNumber}` };
    });
};
