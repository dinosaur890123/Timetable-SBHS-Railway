import { format, getDay, addDays, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import {
    fetchCalendarEvents,
    fetchDateInfo,
    fetchTerms,
    fetchAssignments,
    fetchStudentAwards,
    fetchStudentBadges,
    fetchStudentDecorations,
    fetchStudentPrizes,
    fetchStudentRollover,
    fetchGlobalAwards,
    fetchGlobalHousePoints,
    fetchGlobalNominations,
    fetchGlobalPrizes,
    fetchStudentClipboardAttendance,
    fetchStudentAbsences,
    fetchStudentScanIns,
    fetchAbsenceReasons,
    fetchStudentPreExplainedAbsences,
    fetchStudentClipboardSessions,
    fetchStudentClipboardTeams
} from './api';
import { loadCached, loadSaved, peekCached } from '../utils/pageCache';
import { FEW_HOURS } from '../utils/freshness';

export const termsPage = (year = new Date().getFullYear()) => ({
    key: `terms:v1:${year}`,
    load: () => fetchTerms(year)
});

const ymd = (v) => {
    const s = typeof v === 'string' ? v : v?.date;
    const m = typeof s === 'string' && s.match(/\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : null;
};

const termSpans = (termsData) =>
    Object.values(termsData?.terms || {})
        .map(t => ({ start: ymd(t?.start) ?? ymd(t?.startDate), end: ymd(t?.end) ?? ymd(t?.endDate) }))
        .filter(t => t.start && t.end)
        .sort((a, b) => a.start.localeCompare(b.start));

const LAST_DAY_OF_TERM = /last\s+day\s+of\s+term/i;

const lastDayOfTermDates = (eventsData) => {
    if (!Array.isArray(eventsData)) return [];
    return [...new Set(eventsData.flatMap(group => {
        const date = ymd(group?.info?.date);
        if (!date || !(group?.items || []).some(item => item?.title && LAST_DAY_OF_TERM.test(item.title))) return [];
        return [date];
    }))].sort();
};

const afterCalendarTermEnd = (key, spans, eventsData) =>
    lastDayOfTermDates(eventsData).some(end => {
        if (key <= end) return false;
        const nextStart = spans.find(span => span.start > end)?.start;
        return !nextStart || key < nextStart;
    });

export const closureLabel = (date, termsData, eventsData = null) => {
    const dow = getDay(date);
    const isWeekend = dow === 0 || dow === 6;
    const key = format(date, 'yyyy-MM-dd');
    const spans = termSpans(termsData);
    const apiInTerm = spans.length > 0 && spans.some(t => key >= t.start && key <= t.end);
    const insideTerm = apiInTerm && !afterCalendarTermEnd(key, spans, eventsData);
    if (isWeekend && insideTerm) return null;
    if (!isWeekend) {
        const named = termsData?.publicHolidays?.[key] || termsData?.developmentDays?.[key];
        if (named) return named;
        if (eventsData) {
            const dayGroup = eventsData.find(e => e.info?.date === key);
            if (dayGroup?.items) {
                const devDayEvent = dayGroup.items.find(item =>
                    item.title && /school development day/i.test(item.title)
                );
                if (devDayEvent) return devDayEvent.title;
                const publicHolidayEvent = dayGroup.items.find(item =>
                    item.title && /public holiday/i.test(item.title)
                );
                if (publicHolidayEvent) return publicHolidayEvent.title;
            }
        }
    }
    if (spans.length === 0) return null;
    return insideTerm ? null : 'School holidays';
};

const TERM_END_WINDOW_DAYS = 21;

export const isNearTermEnd = (date, termsData) => {
    if (!termsData) return false;
    const dow = getDay(date);
    if (dow === 0 || dow === 6) return false;
    const key = format(date, 'yyyy-MM-dd');
    const span = termSpans(termsData).find(t => key >= t.start && key <= t.end);
    if (!span) return false;
    return key >= format(addDays(parseISO(span.end), -TERM_END_WINDOW_DAYS), 'yyyy-MM-dd');
};

export const monthEventsPage = (monthDate) => ({
    key: `month-events:v1:${format(startOfMonth(monthDate), 'yyyy-MM')}`,
    load: () => fetchCalendarEvents(startOfMonth(monthDate), endOfMonth(monthDate))
});

export const isLastSchoolDayBeforeHolidays = (date, termsData, eventsData = null) => {
    if (!isNearTermEnd(date, termsData)) return false;
    if (closureLabel(date, termsData, eventsData) !== null) return false;
    for (let offset = 1; offset <= 21; offset++) {
        const label = closureLabel(addDays(date, offset), termsData, eventsData);
        if (label === 'School holidays') return true;
        if (label === null) return false;
    }
    return false;
};

export const loadMonthEvents = (monthDate) => {
    const page = monthEventsPage(monthDate);
    return loadSaved(page.key, page.load);
};

const loadMonth = async (studentId, monthDate) => {
  const start = startOfMonth(monthDate);
  const end = endOfMonth(monthDate);

  const [eventsData, assignmentsData] = await Promise.all([
    loadMonthEvents(monthDate),
    loadSaved(`assignments:v1:${studentId}`, fetchAssignments).catch(() => null)
  ]);

  const mergedEvents = eventsData ? JSON.parse(JSON.stringify(eventsData)) : [];
  const userAssignments = assignmentsData?.assignments || [];
  // Only a month with assignments but no events has to ask which school week it is.
  const needsWeek = userAssignments.length > 0 && !mergedEvents.some(group => group.info?.term);
  const daysData = needsWeek ? await fetchDateInfo(monthDate).catch(() => null) : null;

  if (userAssignments.length > 0) {
    userAssignments.forEach(assignment => {
      const dueDate = new Date(assignment.dueDate);
      if (dueDate >= start && dueDate <= end) {
        const assignmentDateStr = format(dueDate, 'yyyy-MM-dd');

        let dayGroup = mergedEvents.find(group => group.info?.date === assignmentDateStr);
        if (!dayGroup) {
          let term = 1;
          let week = 1;
          let weekType = 'A';

          const siblingGroup = mergedEvents.find(g => g.info?.term);
          if (siblingGroup) {
            term = siblingGroup.info.term;
            week = siblingGroup.info.week;
            weekType = siblingGroup.info.weekType;
          } else if (daysData) {
            for (const val of Object.values(daysData)) {
              if (val && typeof val === 'object' && val.term && val.week) {
                term = val.term;
                week = val.week;
                break;
              }
            }
          }

          dayGroup = { info: { date: assignmentDateStr, term, week, weekType }, items: [] };
          mergedEvents.push(dayGroup);
        }

        dayGroup.items.push({
          title: assignment.title,
          type: 'assignment',
          subject: assignment.subject,
          time: assignment.dueDate ? format(new Date(assignment.dueDate), 'h:mm a') : '',
          status: assignment.status,
          priority: assignment.priority,
          notes: assignment.notes
        });
      }
    });

    mergedEvents.sort((a, b) => new Date(a.info.date) - new Date(b.info.date));
  }

  return mergedEvents;
};

export const calendarPage = (studentId, monthDate) => ({
    key: `calendar:${studentId}:${format(monthDate, 'yyyy-MM')}`,
    load: () => loadMonth(studentId, monthDate)
});

const settle = (promise, fallback) => promise.then(value => ({ ok: true, value }), () => ({ ok: false, value: fallback }));

export const awardsPage = (studentId, yearGroup) => ({
    key: `awards:${studentId}`,
    load: async (previous) => {
        const results = await Promise.all([
            settle(fetchStudentAwards(studentId), previous?.awards ?? []),
            settle(fetchStudentBadges(studentId), previous?.badges ?? []),
            settle(fetchStudentDecorations(studentId, yearGroup), previous?.decorations ?? []),
            settle(fetchStudentPrizes(studentId), previous?.prizes ?? []),
            settle(fetchStudentRollover(studentId), previous?.rollover ?? null),
            settle(fetchGlobalAwards(), previous?.catalog ?? []),
            settle(fetchGlobalNominations(), previous?.nominations ?? []),
            settle(fetchGlobalPrizes(), previous?.prizeLadder ?? []),
            settle(fetchGlobalHousePoints(), previous?.houses ?? [])
        ]);
        const [awards, badges, decorations, prizes, rollover, catalog, nominations, prizeLadder, houses] = results.map(r => r.value);
        if (!results[0].ok && !results[5].ok) throw new Error('Award scheme unavailable');
        return {
            awards, badges, decorations, prizes, rollover, catalog, nominations, prizeLadder, houses,
            incomplete: results.some(r => !r.ok)
        };
    }
});

export const clipboardSessionsKey = (studentId) => `clipboard-sessions:v2:${studentId}`;

export const peekClipboardSessions = (studentId) =>
    studentId
        ? peekCached(clipboardSessionsKey(studentId)) ?? peekCached(`clipboard:${studentId}`)?.sessions
        : undefined;

export const loadClipboardSessions = (studentId, { force = false } = {}) => {
    if (!studentId) return Promise.resolve([]);
    const key = clipboardSessionsKey(studentId);
    const ask = force ? loadCached : (k, load) => loadSaved(k, load, FEW_HOURS);
    return ask(key, async (previous) => {
        try {
            return await fetchStudentClipboardSessions(studentId);
        } catch (error) {
            const cached = previous ?? peekClipboardSessions(studentId);
            if (cached !== undefined) return cached;
            throw error;
        }
    });
};

export const clipboardPage = (studentId) => ({
    key: `clipboard:v3:${studentId}`,
    maxAge: FEW_HOURS,
    load: async (previous, force) => {
        const sessionsLoading = loadClipboardSessions(studentId, { force });
        const results = await Promise.all([
            settle(fetchStudentClipboardAttendance(studentId, () => sessionsLoading), previous?.attendance ?? []),
            settle(fetchStudentPreExplainedAbsences(studentId), previous?.preExplained ?? []),
            settle(sessionsLoading, previous?.sessions ?? peekClipboardSessions(studentId) ?? []),
            settle(fetchStudentClipboardTeams(studentId), previous?.teams ?? [])
        ]);
        if (!results.some(r => r.ok)) throw new Error('Clipboard unavailable');
        const [attendance, preExplained, sessions, teams] = results.map(r => r.value);
        return { attendance, preExplained, sessions, teams };
    }
});

export const attendancePage = (studentId, year = new Date().getFullYear()) => ({
    key: `attendance:v1:${studentId}:${year}`,
    maxAge: FEW_HOURS,
    load: async (previous) => {
        const range = { from: `${year}-01-01`, to: `${year}-12-31` };
        const results = await Promise.all([
            settle(fetchStudentAbsences(studentId, range), previous?.absences ?? []),
            settle(fetchStudentScanIns(studentId, range), previous?.scanIns ?? []),
            settle(fetchAbsenceReasons(), previous?.reasons ?? [])
        ]);
        if (!results.slice(0, 2).some(r => r.ok)) throw new Error('Attendance unavailable');
        const [absences, scanIns, reasons] = results.map(r => r.value);
        return { absences, scanIns, reasons };
    }
});
