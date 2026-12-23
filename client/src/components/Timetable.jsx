import React, { useState, useEffect, useRef } from 'react';
import { CalendarDays, AlertCircle, Coffee, Umbrella, Calendar } from 'lucide-react';
import PeriodCard from './PeriodCard';
import { MotionConfig, motion } from 'framer-motion';
import { format, getDay } from 'date-fns';
import { buildCycleWeeks, buildDaySlots, describeClass, getMinutes, indexSubjects, isV2Complete, subjectInk, formatTime12Hour } from '../utils/timetable';
import { useCanvasLinks } from '../context/CanvasLinksContext';
import { useNoteFlowFonts } from './study/noteflow';
import { SessionLine, SessionSheet, dayKeyOf, endOf, startOf } from './clipboard/sessions';
import { termsPage, closureLabel } from '../services/pageData';
import { fetchDayTimetable, peekDayTimetable } from '../services/api';
import { useCachedLoad } from '../utils/pageCache';

const SessionRow = ({ session, isPast, onOpen }) => {
    const startTime = startOf(session);
    const timeStr = startTime ? format(startTime, 'HH:mm') : '';
    return (
    <li className="px-2.5 sm:px-3 py-1.5">
        <div className={`flex items-center gap-3 transition-opacity duration-700 [&_.nf-cb-line__rule]:bg-zinc-900/[0.06] dark:[&_.nf-cb-line__rule]:bg-white/[0.06] ${isPast ? 'opacity-50 hover:opacity-100' : ''}`}>
            <span className="w-[3.25rem] shrink-0 text-right text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {formatTime12Hour(timeStr)}
            </span>
            <SessionLine session={session} onOpen={onOpen} />
        </div>
    </li>
    );
};

const CycleCell = ({ classInfo, onSelect }) => {
    const { name, title, room, colour, isSelected, isDimmed } = classInfo;
    const removeYearPrefix = (value) => {
        const year = classInfo.year;
        return year == null ? value : (value || '').replace(new RegExp(`^${String(year)}(?=\\D|$)\\s*`), '');
    };
    return (
        <div
            onClick={onSelect}
            title={name}
            {...(colour ? subjectInk(colour) : {})}
            className={`press press-soft relative flex min-h-[3rem] flex-col items-start justify-center rounded-xl border px-1.5 py-1 md:flex-row md:items-center md:py-2 ${colour ? 'subject-bar cycle-cell-subject-bar pl-[18px] md:pl-5 md:pr-2.5' : 'md:px-2.5'} text-left cursor-pointer transition-all duration-200 ${
                isSelected
                    ? 'bg-accent/10 border-accent/40 shadow-sm'
                : `bg-zinc-900/[0.018] dark:bg-white/[0.018] border-zinc-900/[0.06] dark:border-white/[0.06] hover:bg-zinc-900/[0.035] dark:hover:bg-white/[0.035] ${isDimmed ? 'opacity-35 grayscale hover:opacity-90 hover:grayscale-0' : ''}`
            }`}
        >
            <span className="min-w-0 w-full whitespace-normal break-words text-[10px] font-medium leading-tight text-zinc-900 dark:text-white md:w-auto md:flex-1 md:text-[12px]">
                <span className="lg:hidden">{removeYearPrefix(classInfo.shortName || title)}</span>
                <span className="hidden lg:inline">{removeYearPrefix(name || title)}</span>
            </span>
            {room && (
                <span className="max-w-full truncate text-[9px] font-medium leading-tight tabular-nums text-zinc-500 dark:text-zinc-400 md:ml-2 md:shrink-0 md:text-[11px]">{room}</span>
            )}
        </div>
    );
};

const DayLoader = () => (
    <div className="flex min-h-48 items-center justify-center" role="status" aria-label="Loading timetable">
        <span className="h-7 w-7 rounded-full border-[3px] border-accent/25 border-t-accent animate-spin" />
    </div>
);

const Timetable = ({ timetableData, completeTimetable, railTimetable, viewMode = 'daily', showNow = true, clipboardSessions = [], date, calendarEvents = [] }) => {
    const { getLink, linksEnabled } = useCanvasLinks();
    const [currentTime, setCurrentTime] = useState(new Date());
    const [selectedClass, setSelectedClass] = useState(null);
    const [openSession, setOpenSession] = useState(null);
    useNoteFlowFonts(clipboardSessions.length > 0);
    const bellWatch = useRef({ key: undefined, at: 0 });

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const todayKey = format(currentTime, 'yyyy-MM-dd');
    const viewedKey = date ? format(date, 'yyyy-MM-dd') : (timetableData?.date || todayKey);
    const viewedDate = date || new Date(`${viewedKey}T00:00`);
    const termsInfo = termsPage(viewedDate.getFullYear());
    const { data: terms } = useCachedLoad(termsInfo.key, termsInfo.load);
    const knownToday = timetableData?.date === todayKey ? timetableData : peekDayTimetable(todayKey);
    const todayCycleKey = viewMode === 'cycle' && !knownToday ? `cycle-today:${todayKey}` : null;
    const { data: loadedToday } = useCachedLoad(todayCycleKey, () => fetchDayTimetable(todayKey).catch(() => null));
    const todayV2 = knownToday || loadedToday || null;

    const resolvedCompleteTimetable = completeTimetable || (() => {
        try {
            const parsed = JSON.parse(localStorage.getItem('cached_complete_timetable') || 'null');
            return isV2Complete(parsed) ? parsed : null;
        } catch {
            return null;
        }
    })();

    if (viewMode === 'cycle' && !resolvedCompleteTimetable) return <DayLoader />;
    if (viewMode === 'daily' && !timetableData) return <DayLoader />;

    const devDayEvent = calendarEvents.find(e => e.info?.date === viewedKey)?.items?.find(item =>
        item.title && /school development day/i.test(item.title)
    );

    const publicHolidayEvent = calendarEvents.find(e => e.info?.date === viewedKey)?.items?.find(item =>
        item.title && /public holiday/i.test(item.title)
    );

    const dow = getDay(viewedDate);
    const isWeekend = dow === 0 || dow === 6;

    const closure = closureLabel(viewedDate, terms, calendarEvents);
    const isSchoolHoliday = closure === 'School holidays';
    const minutesOf = (d) => d.getHours() * 60 + d.getMinutes();

    const hasPeriods = Array.isArray(timetableData?.periods) && timetableData.periods.length > 0;
    const servedKey = /^\d{4}-\d{2}-\d{2}$/.test(timetableData?.date || '') ? timetableData.date : viewedKey;

    if (viewMode === 'daily' && (!hasPeriods || servedKey !== viewedKey)) {
        const nowKeyed = viewedKey < todayKey ? Infinity : viewedKey > todayKey ? -1 : minutesOf(currentTime);
        const daySessions = clipboardSessions
            .filter(s => dayKeyOf(s) === viewedKey)
            .sort((a, b) => startOf(a) - startOf(b))
            .map(s => ({ session: s, isPast: viewedKey === todayKey && nowKeyed >= minutesOf(endOf(s) || startOf(s)) }));

        let notice = null;
        if (publicHolidayEvent) {
            notice = (
                <div className="flex items-start gap-3 px-3 py-3 bg-blue-500/[0.06] dark:bg-blue-400/[0.08] border border-blue-500/[0.14] dark:border-blue-400/[0.16] rounded-xl">
                    <Calendar size={17} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-blue-900 dark:text-blue-200">{publicHolidayEvent.title}</p>
                    </div>
                </div>
            );
        } else if (devDayEvent) {
            notice = (
                <div className="flex items-start gap-3 px-3 py-3 bg-blue-500/[0.06] dark:bg-blue-400/[0.08] border border-blue-500/[0.14] dark:border-blue-400/[0.16] rounded-xl">
                    <AlertCircle size={17} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-blue-900 dark:text-blue-200">{devDayEvent.title}</p>
                    </div>
                </div>
            );
        } else if (isSchoolHoliday) {
            notice = (
                <div className="flex items-start gap-3 px-3 py-3 bg-zinc-900/[0.015] dark:bg-white/[0.02] border border-zinc-900/[0.07] dark:border-white/[0.08] rounded-xl">
                    <Umbrella size={17} className="text-zinc-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">School holidays</p>
                    </div>
                </div>
            );
        } else if (isWeekend) {
            notice = (
                <div className="flex items-start gap-3 px-3 py-3 bg-zinc-900/[0.015] dark:bg-white/[0.02] border border-zinc-900/[0.07] dark:border-white/[0.08] rounded-xl">
                    <Coffee size={17} className="text-zinc-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Weekend</p>
                    </div>
                </div>
            );
        } else {
            notice = (
                <div className="flex items-start gap-3 px-3 py-3 bg-zinc-900/[0.015] dark:bg-white/[0.02] border border-zinc-900/[0.07] dark:border-white/[0.08] rounded-xl">
                    <Umbrella size={17} className="text-zinc-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">No school today!</p>
                    </div>
                </div>
            );
        }

        return (
            <MotionConfig reducedMotion="user">
                {viewMode === 'daily' && notice && (daySessions.length === 0 || publicHolidayEvent || devDayEvent) && (
                    <div className={daySessions.length > 0 && (publicHolidayEvent || devDayEvent) ? 'pb-4' : 'pb-10'}>
                        {notice}
                    </div>
                )}
                {daySessions.length > 0 && (
                    <ol className="-mx-3 space-y-0.5">
                        {daySessions.map(({ session, isPast }) => (
                            <SessionRow key={`cb-${session.id}`} session={session} isPast={isPast} onOpen={setOpenSession} />
                        ))}
                    </ol>
                )}
                <SessionSheet session={openSession} onClose={() => setOpenSession(null)} />
            </MotionConfig>
        );
    }

    const subjectIndex = indexSubjects(resolvedCompleteTimetable);

    const currentMinutes = !showNow || viewedKey > todayKey
        ? -1
        : viewedKey < todayKey
            ? 24 * 60
            : currentTime.getHours() * 60 + currentTime.getMinutes() + currentTime.getSeconds() / 60;

    let firstMin = 24 * 60;
    let lastMin = 0;
    let routineData = [];
    let startedBell = null;

    if (viewMode === 'daily') {
        const baseSlots = buildDaySlots(timetableData);
        routineData = baseSlots.map((slot, index) => {
            if (slot.startMin < firstMin) firstMin = slot.startMin;
            if (slot.endMin > lastMin) lastMin = slot.endMin;

            const isCurrent = currentMinutes >= slot.startMin && currentMinutes < slot.endMin;
            const prevEnd = index === 0 ? 0 : baseSlots[index - 1].startMin;
            const isNext = !isCurrent && currentMinutes !== -1 && currentMinutes < slot.startMin && (index === 0 || currentMinutes >= prevEnd);
            return { ...slot, isCurrent, isNext };
        });

        const live = routineData.find(r => r.isCurrent);
        const liveKey = `${viewedKey}:${live ? live.bellId : 'none'}`;
        if (bellWatch.current.key !== liveKey) {
            const sameDay = bellWatch.current.key?.startsWith(`${viewedKey}:`);
            bellWatch.current = { key: liveKey, at: sameDay ? Date.now() : 0 };
        }
        startedBell = live && Date.now() - bellWatch.current.at < 2600 ? live.bellId : null;
    }

    const renderCycleView = () => {
        const fullData = resolvedCompleteTimetable;
        if (!fullData) {
            return (
                <div className="rounded-2xl border border-m-line bg-m-card p-12 text-center mt-6">
                    <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-zinc-900/[0.04] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400 grid place-items-center">
                        <CalendarDays size={22} strokeWidth={1.8} />
                    </div>
                    <h3 className="text-[15px] font-semibold text-zinc-900 dark:text-white mb-1">No cycle data</h3>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Complete timetable data not available.</p>
                </div>
            );
        }

        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        const cycleDays = fullData.days || {};

        const weeks = buildCycleWeeks(cycleDays).map(week => ({ label: week.label, dayNums: week.cells }));

        const hasTodayPeriods = Array.isArray(todayV2?.periods) && todayV2.periods.length > 0;
        const currentCycleDayNumber = !hasTodayPeriods ? null : (() => {
            const byNumber = todayV2.dayNumber != null && cycleDays[todayV2.dayNumber] ? String(todayV2.dayNumber) : null;
            if (byNumber) return byNumber;
            const name = String(todayV2.dayName || '').trim().toLowerCase();
            return name ? Object.keys(cycleDays).find(k => String(cycleDays[k]?.dayName || '').trim().toLowerCase() === name) ?? null : null;
        })();

        const allDayNums = weeks.flatMap(w => w.dayNums).filter(k => k != null);

        const classPeriod = (dayNum, bellId) => {
            if (dayNum == null) return null;
            const periods = cycleDays[dayNum]?.periods;
            if (!Array.isArray(periods)) return null;
            const periodInfo = periods.find(p => String(p.bell) === String(bellId));
            if (!periodInfo || periodInfo.isBreak || periodInfo.isRollCall) return null;
            if (!periodInfo.title || periodInfo.title === 'Free Period') return null;
            return periodInfo;
        };

        const slotTime = new Map();
        allDayNums.forEach(dayNum => {
            const periods = cycleDays[dayNum]?.periods;
            if (!Array.isArray(periods)) return;
            periods.forEach(p => {
                if (p.isRollCall || p.isBreak) return;
                if (!slotTime.get(p.bell)) slotTime.set(p.bell, p.time || '');
            });
        });

        const periodSlots = Array.from(slotTime.keys())
            .sort((a, b) => {
                const ta = slotTime.get(a);
                const tb = slotTime.get(b);
                if (ta && tb && ta !== tb) return getMinutes(ta) - getMinutes(tb);
                return String(a).localeCompare(String(b), undefined, { numeric: true });
            })
            .filter(bellId => allDayNums.some(dayNum => classPeriod(dayNum, bellId)));

        const getClassInfo = (dayNum, bellId) => {
            const periodInfo = classPeriod(dayNum, bellId);
            if (!periodInfo) return null;

            const isSelected = !!selectedClass && periodInfo.title === selectedClass;
            const isDimmed = !!selectedClass && !isSelected;

            return {
                ...describeClass(periodInfo, null, subjectIndex),
                title: periodInfo.title,
                year: periodInfo.year,
                room: periodInfo.room,
                teacher: periodInfo.fullTeacher || periodInfo.teacherCode,
                bell: periodInfo.bellDisplay || `Period ${bellId}`,
                isSelected,
                isDimmed
            };
        };

        if (periodSlots.length === 0) {
            return (
                <div className="rounded-2xl border border-m-line bg-m-card p-12 text-center mt-6">
                    <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-zinc-900/[0.04] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400 grid place-items-center">
                        <CalendarDays size={22} strokeWidth={1.8} />
                    </div>
                    <h3 className="text-[15px] font-semibold text-zinc-900 dark:text-white mb-1">No cycle data</h3>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">No periods found in the complete timetable.</p>
                </div>
            );
        }

        return (
            <div className="flex flex-col gap-6">
                {weeks.map(week => {
                    return (
                        <section key={week.label} aria-label={`Week ${week.label}`}>
                            {weeks.length > 1 && (
                                <div className="flex items-center gap-2 mb-2 px-1">
                                    <h3 className="text-[13px] font-semibold text-zinc-900 dark:text-white">Week {week.label}</h3>
                                </div>
                            )}
                            <div className="rounded-2xl border border-m-line bg-m-card overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full table-fixed">
                                        <thead>
                                            <tr className="bg-m-panel border-b border-m-line">
                                                {days.map((day, dayIndex) => (
                                                    <th key={day} className="px-0.5 py-2 sm:px-4 sm:py-3 text-center sm:text-left text-[10px] sm:text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                                        {currentCycleDayNumber != null && currentCycleDayNumber === week.dayNums[dayIndex]
                                                            ? <span className="text-accent rounded px-1">{day.slice(0, 3)}</span>
                                                            : day.slice(0, 3)}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {periodSlots.map(bellId => (
                                                <tr key={bellId} className="border-b border-zinc-900/[0.05] dark:border-white/[0.05] last:border-0">
                                                    {week.dayNums.map((dayNum, dayIndex) => {
                                                        const classInfo = getClassInfo(dayNum, bellId);

                                                        if (!classInfo) {
                                                            return (
                                                                <td key={dayIndex} className="px-0.5 py-1 sm:px-2 sm:py-2">
                                                                    <div className={`min-h-[3rem] h-full rounded-xl border border-dashed border-zinc-900/[0.05] dark:border-white/[0.05] bg-zinc-900/[0.012] dark:bg-white/[0.012] transition-all duration-200 ${selectedClass ? 'opacity-40' : ''}`}></div>
                                                                </td>
                                                            );
                                                        }

                                                        return (
                                                            <td key={dayIndex} className="px-0.5 py-1 sm:px-2 sm:py-2">
                                                                <CycleCell classInfo={classInfo} onSelect={() => setSelectedClass(prev => prev === classInfo.title ? null : classInfo.title)} />
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </section>
                    );
                })}
            </div>
        );
    };

    const daySessions = viewMode === 'daily'
        ? clipboardSessions.filter(s => dayKeyOf(s) === viewedKey).map(s => {
            const at = minutesOf(startOf(s));
            const until = endOf(s) ? minutesOf(endOf(s)) : at + 60;
            return { session: s, at, isPast: viewedKey === todayKey && currentMinutes !== -1 && currentMinutes >= until };
        })
        : [];
    const dayRows = [
        ...routineData.map(row => ({ kind: 'period', at: row.startMin, row })),
        ...daySessions.filter(s => s.at < lastMin).map(s => ({ kind: 'session', ...s }))
    ].sort((a, b) => a.at - b.at || (a.kind === b.kind ? 0 : a.kind === 'period' ? -1 : 1));
    const afterSchool = daySessions.filter(s => s.at >= lastMin);

    return (
        <MotionConfig reducedMotion="user">
        <div className="flex flex-col gap-3 w-full">
            {viewMode === 'daily' && (
                <>
                    {publicHolidayEvent && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-start gap-3 px-3 py-3 bg-blue-500/[0.06] dark:bg-blue-400/[0.08] border border-blue-500/[0.14] dark:border-blue-400/[0.16] rounded-xl"
                        >
                            <Calendar size={17} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-blue-900 dark:text-blue-200">{publicHolidayEvent.title}</p>
                            </div>
                        </motion.div>
                    )}
                    {devDayEvent && !publicHolidayEvent && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-start gap-3 px-3 py-3 bg-blue-500/[0.06] dark:bg-blue-400/[0.08] border border-blue-500/[0.14] dark:border-blue-400/[0.16] rounded-xl"
                        >
                            <AlertCircle size={17} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-blue-900 dark:text-blue-200">{devDayEvent.title}</p>
                            </div>
                        </motion.div>
                    )}
                    {isSchoolHoliday && !publicHolidayEvent && !devDayEvent && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-start gap-3 px-3 py-3 bg-zinc-900/[0.015] dark:bg-white/[0.02] border border-zinc-900/[0.07] dark:border-white/[0.08] rounded-xl"
                        >
                            <Umbrella size={17} className="text-zinc-400 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">School holidays</p>
                            </div>
                        </motion.div>
                    )}
                    {isWeekend && !publicHolidayEvent && !devDayEvent && !isSchoolHoliday && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-start gap-3 px-3 py-3 bg-zinc-900/[0.015] dark:bg-white/[0.02] border border-zinc-900/[0.07] dark:border-white/[0.08] rounded-xl"
                        >
                            <Coffee size={17} className="text-zinc-400 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">Weekend</p>
                            </div>
                        </motion.div>
                    )}
                </>
            )}
            {viewMode === 'daily' ? (
                <>
                <ol className="-mx-3 space-y-1">
                    {dayRows.map(({ kind, row: data, session, isPast }) => kind === 'session' ? (
                        <SessionRow key={`cb-${session.id}`} session={session} isPast={isPast} onOpen={setOpenSession} />
                    ) : (
                        <PeriodCard
                            key={`${viewedKey}-${data.bellId}-${data.index}`}
                            period={data.periodInfo}
                            bell={data.bell}
                            label={data.label}
                            isBreak={data.isBreak}
                            isRealBreak={data.isRealBreak}
                            isCurrent={data.isCurrent}
                            justStarted={data.bellId === startedBell}
                            isNext={data.isNext}
                            routineIndex={data.index}
                            currentMinutes={viewedKey === todayKey ? currentMinutes : -1}
                            startMinutes={data.startMin}
                            endMinutes={data.endMin}
                            canvasLink={getLink(data.periodInfo.title, data.periodInfo.year)}
                            linksEnabled={linksEnabled}
                        />
                    ))}
                    {routineData.length > 0 && (
                        <li className="flex items-center gap-3 px-2.5 sm:px-3 py-1.5">
                            <span className="w-[3.25rem] shrink-0 text-right text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                {formatTime12Hour(routineData[routineData.length - 1].bell.endTime)}
                            </span>
                            <span className="text-[12px] text-zinc-500 dark:text-zinc-400">End of day</span>
                        </li>
                    )}
                    {routineData.length > 0 && afterSchool.map(({ session, isPast }) => (
                        <SessionRow key={`cb-${session.id}`} session={session} isPast={isPast} onOpen={setOpenSession} />
                    ))}
                </ol>
                <SessionSheet session={openSession} onClose={() => setOpenSession(null)} />
                </>
            ) : (
                renderCycleView()
            )}
        </div>
        </MotionConfig>
    );
};

export default Timetable;
