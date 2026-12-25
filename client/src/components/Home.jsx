import { createPortal } from 'react-dom';
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ArrowRight, PictureInPicture2 } from 'lucide-react';
import { format, addDays, parseISO } from 'date-fns';
import { buildDaySlots, subjectInk, formatTime12Hour, weekLetter } from '../utils/timetable';
import { openPipWindow, renderPipTimer } from '../utils/pipTimer';
import { useCanvasLinks } from '../context/CanvasLinksContext';
import { fetchDayTimetable, fetchStudentAttendanceScanIn, fetchStudentEnrolments, peekDayTimetable } from '../services/api';
import { termsPage, monthEventsPage, isNearTermEnd, isLastSchoolDayBeforeHolidays } from '../services/pageData';
import { haptic } from '../utils/haptics';
import HapticOverlay from './HapticOverlay';
import { loadSaved, onCheckAgain, useCachedLoad } from '../utils/pageCache';
import { useDialSlot } from './ambient/dialSlot';
import MidnightMoon from './moments/MidnightMoon';
import StillSame from './moments/StillSame';
import { dropDigits, measureCountdown } from './moments/dropDigits';
import { hasNoteFlowHighlightAnimationPlayed, markNoteFlowHighlightAnimationPlayed } from './study/noteflow';

const getMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
};

const sydneyDateKey = (date) => {
    const parts = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};

const sydneyClock = (date) => {
    const parts = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).formatToParts(date);
    return Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
};

/** Least time between asking whether you've scanned in, in the hour before school. */
const SCAN_GAP = 5 * 60 * 1000;

const addDaysToKey = (dateKey, amount) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + amount));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

const getGreeting = (hour) => {
    if (hour < 5) return 'Good night';
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    if (hour < 22) return 'Good evening';
    return 'Good night';
};

const isBirthdayOn = (birthDate, dateKey) => {
    if (typeof birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(birthDate)) return false;
    return birthDate.slice(5, 10) === dateKey.slice(5, 10);
};

const formatDuration = (mins) => {
    const total = Math.max(0, Math.ceil(mins));
    const hrs = Math.floor(total / 60);
    return hrs > 0 ? `${hrs}h ${total % 60}m` : `${total}m`;
};

const getScanTime = (record) => {
    const value = record && typeof record === 'object'
        ? record.timestamp || record.scanInDateTime || record.scannedAt || record.scanInAt || record.dateTime || record.time
        : null;
    if (!value) return null;
    const raw = String(value);
    const date = /^\d{1,2}:\d{2}(:\d{2})?$/.test(raw)
        ? new Date(`1970-01-01T${raw}`)
        : new Date(raw);
    return Number.isNaN(date.getTime()) ? null : format(date, 'h:mm a');
};

const SCAN_STATUS_CACHE_KEY = 'attendance_scan_status';
const readScanStatusCache = (studentId, date) => {
    try {
        const cached = JSON.parse(localStorage.getItem(SCAN_STATUS_CACHE_KEY) || 'null');
        return cached?.studentId === studentId && cached?.date === date
            && ['scanned', 'not-scanned'].includes(cached?.state) ? cached : null;
    } catch {
        return null;
    }
};

const saveScanStatusCache = (studentId, status) => {
    if (!['scanned', 'not-scanned'].includes(status.state)) return;
    try {
        localStorage.setItem(SCAN_STATUS_CACHE_KEY, JSON.stringify({ studentId, ...status }));
    } catch {}
};

const formatCountdown = (mins) => {
    const totalSeconds = Math.max(0, Math.round(mins * 60));
    const hrs = Math.floor(totalSeconds / 3600);
    const mm = Math.floor((totalSeconds % 3600) / 60);
    const ss = String(totalSeconds % 60).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};

const buildSlots = (timetableData) => buildDaySlots(timetableData);

const isClass = (slot) => !slot.isBreak && slot.period.title && slot.period.title !== 'Free Period';

const buildClipboardSlots = (sessions, dayKey) => {
    if (!sessions || !dayKey) return [];
    return sessions
        .filter(session => {
            if (!session.start || !session.end || session.cancelled) return false;
            const sessionDate = format(parseISO(session.start), 'yyyy-MM-dd');
            return sessionDate === dayKey;
        })
        .map(session => {
            const startDate = parseISO(session.start);
            const endDate = parseISO(session.end);
            const startMin = startDate.getHours() * 60 + startDate.getMinutes();
            const endMin = endDate.getHours() * 60 + endDate.getMinutes();
            return {
                bellId: 'EC',
                bell: { time: session.start.split('T')[1]?.substring(0, 5), endTime: session.end.split('T')[1]?.substring(0, 5) },
                period: {
                    title: session.title || session.activity,
                    fullTitle: session.title || session.activity,
                    room: session.location?.name || null,
                    isExtracurricular: true
                },
                isBreak: false,
                startMin,
                endMin,
                isExtracurricular: true
            };
        })
        .sort((a, b) => a.startMin - b.startMin);
};

const ViewModeToggle = ({ viewMode, onViewModeChange }) => {
    const tabsRef = useRef({});
    const [pill, setPill] = useState(null);

    useLayoutEffect(() => {
        const updatePill = () => {
            const el = tabsRef.current[viewMode];
            if (el) {
                setPill({
                    left: el.offsetLeft,
                    width: el.offsetWidth,
                    top: el.offsetTop,
                    height: el.offsetHeight,
                });
            }
        };
        updatePill();
        window.addEventListener('resize', updatePill);
        return () => window.removeEventListener('resize', updatePill);
    }, [viewMode]);

    return (
        <div className="paper-toggle-track relative flex items-center p-0.5 rounded-lg bg-zinc-900/[0.05] dark:bg-white/[0.06] md:shrink-0 w-fit md:w-auto">
            {pill && (
                <span
                    aria-hidden="true"
                    className="paper-toggle-active absolute rounded-md bg-white dark:bg-white/[0.12] border border-zinc-900/[0.07] dark:border-white/[0.12] shadow-sm transition-all duration-200 ease-out pointer-events-none"
                    style={{ left: pill.left, width: pill.width, top: pill.top, height: pill.height }}
                />
            )}
            {['daily', 'cycle'].map(mode => (
                <div
                    key={mode}
                    ref={el => { if (el) tabsRef.current[mode] = el; }}
                    className="relative inline-flex"
                >
                    <button
                        onPointerDown={() => haptic.selectionTick()}
                        onClick={() => onViewModeChange?.(mode)}
                        className={`relative z-10 px-2.5 py-1 text-xs font-medium capitalize rounded-md transition-colors ${viewMode === mode ? 'text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'}`}
                    >
                        {mode}
                    </button>
                    <HapticOverlay onChange={() => onViewModeChange?.(mode)} className="rounded-md" />
                </div>
            ))}
        </div>
    );
};

const RailLabel = ({ children, aside, inPip = false }) => (
    <div className={`flex items-center justify-between gap-2 ${inPip ? 'mb-3' : 'mb-2 sm:mb-3'}`}>
        <span className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">{children}</span>
        {aside}
    </div>
);

const RailCard = ({ children, colour, phase, inPip = false }) => {
    return (
        <section
            {...(colour ? subjectInk(colour) : {})}
            className={`now-card-surface relative rounded-xl border border-zinc-900/[0.07] dark:border-white/[0.08] ${inPip ? 'p-4' : 'p-3 sm:p-4'}`}
        >
            <AnimatePresence mode="wait" initial={false}>
                <motion.div
                    key={phase}
                    className="relative"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                >
                    {children}
                </motion.div>
            </AnimatePresence>
        </section>
    );
};

const SubjectDot = ({ colour }) => colour
    ? <span aria-hidden className="inline-block w-2 h-2 shrink-0 rounded-full subject-fill" {...subjectInk(colour)} />
    : null;

const ClassTitle = ({ period, className, inPip = false, dot = true }) => {
    const { getLink, linksEnabled } = useCanvasLinks();
    const link = linksEnabled ? getLink(period.title, period.year) : null;
    const name = period.fullTitle || period.title;
    const shortName = period.title;
    const label = inPip ? name : (
        <>
            <span className="lg:hidden">{shortName}</span>
            <span className="hidden lg:inline">{name}</span>
        </>
    );
    return (
        <div className="flex items-center gap-2 min-w-0">
            {dot && <SubjectDot colour={period.colour} />}
            {link ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className={`${className} block hover:underline decoration-zinc-400/50 underline-offset-4`}>
                    {label}
                </a>
            ) : (
                <div className={className}>
                    {label}
                </div>
            )}
        </div>
    );
};

const ThenLine = ({ slot, prefix = 'Then', inPip = false }) => slot && (
    <div className={`${inPip ? 'mt-4 pt-3' : 'mt-2.5 sm:mt-4 pt-2.5 sm:pt-3'} border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2 text-[13px] text-zinc-500 dark:text-zinc-400 min-w-0`}>
        <ArrowRight size={12} className="shrink-0" />
        <span className="shrink-0">{prefix}</span>
        {!slot.isEndOfDay && <SubjectDot colour={slot.period.colour} />}
        <span className="min-w-0 flex-1 whitespace-normal break-words font-medium text-zinc-800 dark:text-zinc-200">
            {slot.isEndOfDay ? 'End of day' : inPip ? (slot.period.fullTitle || slot.period.title) : (
                <>
                    <span className="lg:hidden">{slot.period.title}</span>
                    <span className="hidden lg:inline">{slot.period.fullTitle || slot.period.title}</span>
                </>
            )}
        </span>
        <span className="ml-auto shrink-0 tabular-nums">{formatTime12Hour(slot.bell.time)}</span>
    </div>
);

const RollingText = ({ text }) => (
    <span className="inline-flex">
        {text.split('').map((ch, i, all) => {
            const slot = all.length - i;
            if (!/\d/.test(ch)) return <span key={slot}>{ch}</span>;
            return (
                <span key={slot} className="relative inline-block overflow-hidden">
                    <span className="invisible">{ch}</span>
                    <AnimatePresence initial={false}>
                        <motion.span
                            key={ch}
                            className="absolute inset-0"
                            initial={{ y: '-80%', opacity: 0 }}
                            animate={{ y: '0%', opacity: 1 }}
                            exit={{ y: '80%', opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 380, damping: 30, opacity: { duration: 0.2 } }}
                        >
                            {ch}
                        </motion.span>
                    </AnimatePresence>
                </span>
            );
        })}
    </span>
);

const Countdown = ({ mins, caption, inPip = false }) => (
    <div className={`flex items-baseline ${inPip ? 'gap-2' : 'gap-1.5 sm:gap-2'}`}>
        <span data-countdown={inPip ? undefined : ''} className={`${inPip ? 'text-[30px]' : 'text-[24px] sm:text-[30px]'} leading-none font-medium tracking-tight tabular-nums text-zinc-900 dark:text-white`}>
            <span className="sr-only">{formatCountdown(mins)}</span>
            <span aria-hidden><RollingText text={formatCountdown(mins)} /></span>
        </span>
        {caption && <span className={`${inPip ? 'text-[13px]' : 'text-xs sm:text-[13px]'} text-zinc-500`}>{caption}</span>}
    </div>
);

const Progress = ({ value, colour, inPip = false }) => (
    <div className={`${inPip ? 'mt-4 h-1' : 'mt-2 sm:mt-4 h-0.5 sm:h-1'} rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.07] overflow-hidden`}>
        <div
            {...(colour ? subjectInk(colour) : {})}
            className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${colour ? 'subject-fill' : 'bg-accent'}`}
            style={{ ...(colour ? subjectInk(colour).style : {}), width: `${Math.min(100, Math.max(0, value))}%` }}
        />
    </div>
);

const PipPopoutButton = ({ onClick }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label="Pop out Now card"
        title="Pop out Now card"
        className="shrink-0 w-6 h-6 -mr-1 -mt-0.5 grid place-items-center rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-900/[0.06] dark:hover:bg-white/[0.08] transition-colors"
    >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4" />
            <rect width="10" height="7" x="12" y="13" rx="2" />
        </svg>
    </button>
);

const slotTitle = (p) => {
    const raw = p?.fullTitle || p?.title || '';
    return /^sp[\s-]?\d*$/i.test(raw.trim()) ? 'Sport' : raw.replace(/\s*\d+$/, '');
};
/** Just the subject, for when the app is talking: "Mathematics", not "12 Mathematics". */
const subjectName = (p) => slotTitle(p).replace(/^\d{1,2}\s+/, '');
const countdownCaption = (slot, inTransition = false) => {
    if (!slot) return null;
    if (slot.isEndOfDay) return 'until end of day';
    return isClass(slot) && !inTransition ? 'until transition' : `until ${slotTitle(slot.period)}`;
};

/** What's on right now, how long it has left and what follows. Null when there's nothing to count down to. */
const describeNow = ({ slots, nowMin, isLive, clipboardSessions, dayKey }) => {
    const allSlots = [...slots, ...buildClipboardSlots(clipboardSessions, dayKey)].sort((a, b) => a.startMin - b.startMin);
    if (allSlots.length === 0) return null;

    const dayStart = allSlots[0].startMin;
    const dayEnd = allSlots[allSlots.length - 1].endMin;
    if (!isLive || nowMin >= dayEnd) return null;

    if (nowMin < dayStart) {
        const first = allSlots[0];
        return {
            phase: 'before-school',
            label: 'Before school',
            left: first.startMin - nowMin,
            caption: first.isBreak
                ? `until ${slotTitle(first.period)}`
                : first.isExtracurricular ? 'until first session' : 'until first class',
            next: first,
            prefix: 'First'
        };
    }

    const current = allSlots.find(s => nowMin >= s.startMin && nowMin < s.endMin);
    const lastSlot = allSlots[allSlots.length - 1];
    const endOfDayTime = lastSlot.bell.endTime || `${String(Math.floor(dayEnd / 60)).padStart(2, '0')}:${String(dayEnd % 60).padStart(2, '0')}`;
    const next = allSlots.find(s => s.startMin >= (current ? current.endMin : nowMin)) || {
        isEndOfDay: true,
        startMin: dayEnd,
        endMin: dayEnd,
        bell: { time: endOfDayTime },
        period: { title: 'End of day', fullTitle: 'End of day' }
    };

    if (!current || (!isClass(current) && !current.isExtracurricular)) {
        const end = current ? current.endMin : (next?.startMin ?? dayEnd);
        const start = current ? current.startMin : nowMin;
        return {
            phase: current ? `break-${current.bellId}` : 'between',
            label: current ? slotTitle(current.period) : 'Between classes',
            left: end - nowMin,
            caption: countdownCaption(next, !current),
            progress: ((nowMin - start) / Math.max(1, end - start)) * 100,
            dayLeft: dayEnd - nowMin,
            next,
            prefix: 'Next'
        };
    }

    return {
        phase: current.isExtracurricular ? `extracurricular-${current.bellId}` : `class-${current.bellId}`,
        period: current.period,
        left: current.endMin - nowMin,
        caption: countdownCaption(next),
        progress: ((nowMin - current.startMin) / (current.endMin - current.startMin)) * 100,
        next,
        prefix: 'Next'
    };
};

const NowCard = ({ canPopout = false, onOpenPip, inPip = false, ...day }) => {
    const now = describeNow(day);
    if (!now) return null;

    const popoutButton = canPopout && !inPip && onOpenPip ? <PipPopoutButton onClick={onOpenPip} /> : null;
    const thenLine = <ThenLine slot={now.next} prefix={now.prefix} inPip={inPip} />;

    if (now.period) {
        return (
            <RailCard phase={now.phase} colour={now.period.colour} inPip={inPip}>
                <div className="flex items-start justify-between gap-2">
                    <ClassTitle
                        period={now.period}
                        inPip={inPip}
                        className={`min-w-0 whitespace-normal break-words ${inPip ? 'text-lg' : 'text-base sm:text-lg'} font-semibold tracking-tight text-zinc-900 dark:text-white`}
                    />
                    {popoutButton}
                </div>
                <div className="mt-2"><Countdown mins={now.left} caption={now.caption} inPip={inPip} /></div>
                <Progress value={now.progress} colour={now.period.colour} inPip={inPip} />
                {thenLine}
            </RailCard>
        );
    }

    const schoolLeft = now.dayLeft != null && (
        <span className="text-[12px] text-zinc-400 tabular-nums">{formatDuration(now.dayLeft)} left today</span>
    );
    const aside = schoolLeft && popoutButton ? (
        <div className="flex items-center gap-1.5">
            {schoolLeft}
            {popoutButton}
        </div>
    ) : schoolLeft || popoutButton;

    return (
        <RailCard phase={now.phase} inPip={inPip}>
            <RailLabel aside={aside} inPip={inPip}>{now.label}</RailLabel>
            <Countdown mins={now.left} caption={now.caption} inPip={inPip} />
            {now.progress != null && <Progress value={now.progress} inPip={inPip} />}
            {thenLine}
        </RailCard>
    );
};

/**
 * The Now card in ambient mode: the same words, with the ring of grains (AmbientDay) in place of the card and its
 * progress bar. The ring only decorates the slot, so this reads the same if it never loads.
 */
const NowDial = ({ canPopout = false, onOpenPip, ...day }) => {
    const slotRef = useDialSlot();
    const now = describeNow(day);
    // The seconds are there if you want them, but they're quiet, and nothing here rolls. Only the ring moves.
    const [, minutes, seconds] = now ? formatCountdown(now.left).match(/^(.*)(:\d\d)$/) : [];

    return (
        <section className="now-dial">
            <div className="now-dial__face">
                <div ref={slotRef} className="now-dial__ring" />
                {now && (
                    <div className="now-dial__words">
                        {now.period ? (
                            <ClassTitle
                                period={now.period}
                                dot={false}
                                className="now-dial__title min-w-0 break-words text-[15px] font-medium leading-snug text-zinc-900 dark:text-white"
                            />
                        ) : (
                            <div className="now-dial__title text-[15px] font-medium leading-snug text-zinc-900 dark:text-white">{now.label}</div>
                        )}
                        <div data-countdown className="now-dial__count font-semibold leading-none tabular-nums text-zinc-900 dark:text-white">
                            <span className="sr-only">{formatCountdown(now.left)}</span>
                            <span aria-hidden>{minutes}<span className="now-dial__seconds">{seconds}</span></span>
                        </div>
                        {now.caption && <div className="text-[13px] leading-snug text-zinc-500 dark:text-zinc-400">{now.caption}</div>}
                    </div>
                )}
                {canPopout && onOpenPip && <div className="now-dial__popout"><PipPopoutButton onClick={onOpenPip} /></div>}
            </div>
            {now && <ThenLine slot={now.next} prefix={now.prefix} />}
        </section>
    );
};

export const NowCardPipHost = ({ pipWindow, railTimetable, timetableData, clipboardSessions = [], onClose }) => {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const day = railTimetable || timetableData;
    const slots = buildSlots(day);
    const todayKey = sydneyDateKey(now);
    const dayKey = day?.date || todayKey;
    const isLive = dayKey === todayKey;
    const clock = sydneyClock(now);
    const nowMin = clock.hour * 60 + clock.minute + clock.second / 60;

    const clipboardSlots = buildClipboardSlots(clipboardSessions, dayKey);
    const allSlots = [...slots, ...clipboardSlots].sort((a, b) => a.startMin - b.startMin);
    const dayEnd = allSlots.length ? allSlots[allSlots.length - 1].endMin : -Infinity;
    const shouldShow = isLive && allSlots.length > 0 && nowMin < dayEnd;

    useEffect(() => {
        if (pipWindow && !shouldShow) {
            onClose?.();
        }
    }, [pipWindow, shouldShow, onClose]);

    if (!pipWindow || pipWindow.closed || !shouldShow) return null;

    return createPortal(
        <div className="w-full">
            <NowCard
                slots={slots}
                nowMin={nowMin}
                isLive={isLive}
                clipboardSessions={clipboardSessions}
                dayKey={dayKey}
                inPip
            />
        </div>,
        pipWindow.document.body
    );
};

const Home = ({ user, timetableData, railTimetable, viewDate, isCycle, viewMode = 'daily', onViewModeChange, clipboardSessions = [], currentWeek, dayNav, isPipOpen = false, canPopout = false, onOpenPip, dial = false, healthy = true, children }) => {
    const [animateGreeting] = useState(() => !hasNoteFlowHighlightAnimationPlayed());
    useEffect(() => { if (animateGreeting) markNoteFlowHighlightAnimationPlayed(); }, [animateGreeting]);
    const [now, setNow] = useState(new Date());
    const [birthDate, setBirthDate] = useState(null);
    const [scanIn, setScanIn] = useState(() => {
        const date = sydneyDateKey(new Date());
        return readScanStatusCache(user?.studentId, date) || { date: null, state: 'loading' };
    });
    const [nextDayScanIn, setNextDayScanIn] = useState({ date: null, state: 'loading' });
    const [todayTimetable, setTodayTimetable] = useState(() => peekDayTimetable(sydneyDateKey(new Date())));

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const day = railTimetable || timetableData;
    const slots = buildSlots(day);
    const todayKey = sydneyDateKey(now);
    const termsInfo = termsPage(Number(todayKey.slice(0, 4)));
    const { data: terms } = useCachedLoad(termsInfo.key, termsInfo.load);
    const todayDate = useMemo(() => parseISO(todayKey), [todayKey]);
    const nearTermEnd = useMemo(() => isNearTermEnd(todayDate, terms), [todayDate, terms]);
    const eventsInfo = nearTermEnd && user?.studentId ? monthEventsPage(todayDate) : null;
    const { data: todayEvents } = useCachedLoad(eventsInfo?.key ?? null, eventsInfo?.load);
    useEffect(() => {
        if (!user?.studentId) {
            setBirthDate(null);
            return;
        }
        let active = true;
        setBirthDate(null);
        const year = Number(todayKey.slice(0, 4));
        // A birthday doesn't move, so once a month is plenty.
        loadSaved(`birth-date:v1:${user.studentId}:${year}`, () => fetchStudentEnrolments(user.studentId, year)
            .then(enrolments => {
                const members = Array.isArray(enrolments?.member) ? enrolments.member : [];
                const birthDate = (
                    members.find(enrolment => Number(enrolment?.schoolYear) === Number(todayKey.slice(0, 4)))
                    || members.find(enrolment => enrolment?.student?.personal?.birthDate)
                )?.student?.personal?.birthDate;
                return birthDate ?? null;
            }), 30 * 864e5)
            .then(birthDate => { if (active) setBirthDate(birthDate); })
            .catch(() => { if (active) setBirthDate(null); });
        return () => { active = false; };
    }, [user?.studentId, todayKey.slice(0, 4)]);
    useEffect(() => {
        if (!user?.studentId) return;
        let active = true;
        setTodayTimetable(peekDayTimetable(todayKey) || null);
        const load = () => fetchDayTimetable(todayKey)
            .then(data => { if (active) setTodayTimetable(data); })
            .catch(() => {});
        load();
        const stop = onCheckAgain(load);
        return () => { active = false; stop(); };
    }, [user?.studentId, todayKey]);

    const todayMatches = todayTimetable?.date === todayKey;
    const todaySlots = todayMatches ? buildSlots(todayTimetable) : [];
    const hasTodaySchedule = todaySlots.length > 0;
    const schoolStartMin = todaySlots[0]?.startMin ?? 9 * 60;
    const schoolEndMin = todaySlots.at(-1)?.endMin ?? 15 * 60 + 30;
    const clock = sydneyClock(now);
    const nowMin = clock.hour * 60 + clock.minute + clock.second / 60;
    const afterSchool = hasTodaySchedule && nowMin >= schoolEndMin;
    const weekday = new Date(`${todayKey}T00:00:00Z`).getUTCDay();
    const isSchoolDay = weekday !== 0 && weekday !== 6 && hasTodaySchedule;
    useEffect(() => {
        if (!user?.studentId || !isSchoolDay || !hasTodaySchedule) {
            setScanIn({ date: todayKey, state: 'unknown' });
            return;
        }
        const cachedStatus = readScanStatusCache(user.studentId, todayKey);
        if (cachedStatus?.state === 'scanned') {
            setScanIn(cachedStatus);
            return;
        }
        let active = true;
        let scanned = false;
        let timer;
        let askedAt = 0;
        const scheduleInitialCheck = () => {
            clearTimeout(timer);
            const current = sydneyClock(new Date());
            const currentMin = current.hour * 60 + current.minute;
            if (currentMin < 6 * 60) {
                timer = setTimeout(poll, (6 * 60 - currentMin) * 60000);
            } else {
                poll();
            }
        };
        const poll = async () => {
            const current = sydneyClock(new Date());
            const currentMin = current.hour * 60 + current.minute;
            if (!active || scanned || document.visibilityState === 'hidden' || currentMin >= schoolEndMin) return;
            const wait = askedAt + SCAN_GAP - Date.now();
            if (wait > 0) {
                timer = setTimeout(poll, wait);
                return;
            }
            askedAt = Date.now();
            try {
                const record = await fetchStudentAttendanceScanIn(user.studentId, todayKey);
                if (!active) return;
                if (record) {
                    scanned = true;
                    const nextStatus = { date: todayKey, state: 'scanned', time: getScanTime(record) };
                    setScanIn(nextStatus);
                    saveScanStatusCache(user.studentId, nextStatus);
                    return;
                }
                const nextStatus = { date: todayKey, state: 'not-scanned' };
                setScanIn(nextStatus);
                saveScanStatusCache(user.studentId, nextStatus);
            } catch {
                if (!active) return;
                setScanIn({ date: todayKey, state: 'unknown' });
            }
            if (!active || scanned || document.visibilityState === 'hidden') return;
            const minutesUntilStart = schoolStartMin - currentMin;
            const delay = currentMin >= 8 * 60 && minutesUntilStart > 0 ? SCAN_GAP : 1800000;
            const untilEnd = Math.max(0, (schoolEndMin - currentMin) * 60000);
            if (untilEnd > 0) timer = setTimeout(poll, Math.min(delay, untilEnd));
        };
        if (!cachedStatus) setScanIn({ date: todayKey, state: 'loading' });
        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') clearTimeout(timer);
            else scheduleInitialCheck();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        scheduleInitialCheck();
        return () => {
            active = false;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [user?.studentId, todayKey, isSchoolDay, hasTodaySchedule, schoolStartMin, schoolEndMin]);

    useEffect(() => {
        if (!user?.studentId || !afterSchool) return;
        const nextDateKey = addDaysToKey(todayKey, 1);
        const cached = readScanStatusCache(user.studentId, nextDateKey);
        setNextDayScanIn(cached || { date: nextDateKey, state: 'loading' });
        let active = true;
        (async () => {
            try {
                const timetable = await fetchDayTimetable(nextDateKey);
                if (timetable?.date !== nextDateKey || buildSlots(timetable).length === 0) {
                    if (active) setNextDayScanIn({ date: nextDateKey, state: 'unknown' });
                    return;
                }
                if (active && !cached) setNextDayScanIn({ date: nextDateKey, state: 'not-scanned' });
                const record = await fetchStudentAttendanceScanIn(user.studentId, nextDateKey);
                if (!active) return;
                const status = record
                    ? { date: nextDateKey, state: 'scanned', time: getScanTime(record) }
                    : { date: nextDateKey, state: 'not-scanned' };
                setNextDayScanIn(status);
                saveScanStatusCache(user.studentId, status);
            } catch {
                if (active) setNextDayScanIn({ date: nextDateKey, state: 'unknown' });
            }
        })();
        return () => { active = false; };
    }, [user?.studentId, todayKey, afterSchool]);

    const dayKey = day?.date || (viewDate ? format(viewDate, 'yyyy-MM-dd') : todayKey);
    const isLive = dayKey === todayKey;
    const classCount = slots.filter(isClass).length;

    const firstClass = slots.find(isClass);
    const clipboardSlots = buildClipboardSlots(clipboardSessions, dayKey);
    const hasExtracurriculars = clipboardSlots.length > 0;
    const dayStart = [slots[0]?.startMin, clipboardSlots[0]?.startMin].filter(n => n != null).reduce((a, b) => Math.min(a, b), Infinity);
    const dayEnd = slots.length ? slots[slots.length - 1].endMin : -Infinity;
    const extendedDayEnd = hasExtracurriculars ? Math.max(dayEnd, clipboardSlots[clipboardSlots.length - 1].endMin) : dayEnd;
    const railHours = isLive && (classCount > 0 || hasExtracurriculars) && nowMin >= dayStart - 120 && nowMin < extendedDayEnd;
    const showRail = !isCycle && railHours && !isPipOpen;

    const resolvedCurrentWeek = currentWeek
        || weekLetter(railTimetable?.dayName)
        || weekLetter(day?.dayName)
        || (() => {
            try {
                const cached = JSON.parse(localStorage.getItem('cached_timetable') || '{}');
                return weekLetter(cached?.dayName);
            } catch {
                return null;
            }
        })();

    const NowPanel = dial ? NowDial : NowCard;
    const rail = showRail && (
        <NowPanel
            slots={slots}
            nowMin={nowMin}
            isLive={isLive}
            clipboardSessions={clipboardSessions}
            dayKey={dayKey}
            canPopout={canPopout}
            onOpenPip={onOpenPip}
        />
    );
    const nextDayKey = addDaysToKey(todayKey, 1);
    const shownScanIn = afterSchool ? nextDayScanIn : scanIn;
    const shownScanDate = afterSchool ? nextDayKey : todayKey;
    const showScanPill = !afterSchool && isSchoolDay
        && shownScanIn.date === shownScanDate
        && ['scanned', 'not-scanned'].includes(shownScanIn.state);
    const scanUrgent = !afterSchool && shownScanIn.state === 'not-scanned'
        && nowMin >= schoolStartMin - 10;
    const scanPillTone = shownScanIn.state === 'scanned'
        ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300'
        : scanUrgent
            ? 'bg-red-500/10 text-red-700 dark:bg-red-400/10 dark:text-red-300'
            : 'bg-amber-500/10 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300';
    const scanDotTone = shownScanIn.state === 'scanned'
        ? 'bg-emerald-500'
        : scanUrgent ? 'bg-red-500' : 'bg-amber-500';
    const isBirthday = isBirthdayOn(birthDate, todayKey);
    const isLastDayOfTerm = useMemo(() => (
        nearTermEnd && isLastSchoolDayBeforeHolidays(todayDate, terms, todayEvents)
    ), [nearTermEnd, todayDate, terms, todayEvents]);

    // The Friday bell: the last bell of the week, or of the term, if you're here to see it go.
    const isWeekEnding = isLive && classCount > 0 && (weekday === 5 || isLastDayOfTerm);
    const bellWatch = useRef({ minute: null, at: null });
    useEffect(() => {
        const watch = bellWatch.current;
        const rung = watch.minute !== null && watch.minute < dayEnd && nowMin >= dayEnd && nowMin - watch.minute < 0.1;
        watch.minute = nowMin;
        if (!isWeekEnding) return;
        // The countdown leaves the page as the bell goes, so keep note of where it was.
        if (!rung) watch.at = dayEnd - nowMin < 0.2 && nowMin < dayEnd ? measureCountdown() || watch.at : null;
        else if (watch.at && !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) dropDigits(watch.at);
    }, [nowMin, dayEnd, isWeekEnding]);

    // Past midnight the greeting has a word with you.
    const isNight = clock.hour < 5 && todayMatches;
    const firstToday = todaySlots.find(isClass);
    const night = isNight && {
        word: firstToday ? 'Go to bed' : 'Still up',
        mark: firstToday ? '' : '?',
        detail: firstToday ? `${subjectName(firstToday.period)} starts in ${formatDuration(firstToday.startMin - nowMin)}.` : 'No school today, so carry on.'
    };
    const greeting = night ? night.word : weekday === 5 && afterSchool ? 'Enjoy the weekend' : getGreeting(now.getHours());

    const onNow = describeNow({ slots, nowMin, isLive, clipboardSessions, dayKey });
    const dayAsSeen = todayMatches ? JSON.stringify(todaySlots.map(({ period, startMin }) => [startMin, period.title, period.room, period.fullTeacher])) : null;

    const headerWidth = showRail ? 'max-w-5xl' : 'max-w-3xl';
    const contentWidth = isCycle ? 'max-w-6xl' : headerWidth;

    return (
        <div>
            <MidnightMoon
                night={night ? todayKey : null}
                headline={night && `${isBirthday ? 'Happy birthday' : night.word}, ${user?.givenName || 'there'}${isBirthday ? '!' : night.mark || '.'}`}
                detail={night && !isBirthday ? night.detail : null}
            />
            <StillSame day={dayAsSeen} on={onNow ? subjectName(onNow.period) || onNow.label.toLowerCase() : 'nothing on'} healthy={healthy} />
            <div className={`mx-auto ${headerWidth}`}>
            <header className={showScanPill ? 'mb-1 md:mb-3' : 'mb-3 md:mb-8'}>
                <div className="md:flex md:items-center md:justify-between md:gap-4">
                    <div className="min-w-0">
                        <h1 className="look-greeting text-[28px] md:text-[34px] font-semibold tracking-tight leading-tight text-zinc-900 dark:text-white">
                            {isBirthday
                                ? <>Happy birthday <span className={`look-swipe text-accent${animateGreeting ? ' look-swipe--animate' : ''}`}>{user?.givenName || 'there'}</span><span className="relative z-[1]">!</span></>
                                : isLastDayOfTerm
                                    ? <>Have a great break, <span className={`look-swipe text-accent${animateGreeting ? ' look-swipe--animate' : ''}`}>{user?.givenName || 'there'}</span><span className="relative z-[1]">!</span></>
                                    : <>{greeting}, <span className={`look-swipe text-accent${animateGreeting ? ' look-swipe--animate' : ''}`}>{user?.givenName || 'there'}</span>{night?.mark && <span className="relative z-[1]">{night.mark}</span>}</>}
                        </h1>
                        {night && !isBirthday && <p className="mt-1.5 text-[15px] text-zinc-500 dark:text-zinc-400 tabular-nums">{night.detail}</p>}
                        {showScanPill && (
                            <p className={`mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-semibold leading-tight md:px-2.5 md:py-1 ${scanPillTone}`}>
                                <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${scanDotTone}`} />
                                <span>{afterSchool
                                    ? `${format(addDays(now, 1), 'EEE d MMM')} · ${shownScanIn.state === 'scanned' ? `Scanned on at ${shownScanIn.time || 'time unavailable'}` : 'Not scanned yet'}`
                                    : shownScanIn.state === 'scanned' ? `Scanned on today at ${shownScanIn.time || 'time unavailable'}` : 'Not scanned in yet today'}</span>
                            </p>
                        )}
                    </div>
                    <div className="hidden md:block">
                        <ViewModeToggle viewMode={viewMode} onViewModeChange={onViewModeChange} />
                    </div>
                </div>
            </header>
            </div>

            <div className={`mx-auto ${contentWidth}`}>
            <div className={showRail ? 'grid md:gap-6 lg:gap-10 lg:grid-cols-[minmax(0,1fr)_280px]' : ''}>
                {rail && <div className="lg:hidden">{rail}</div>}
                <div className="mb-3 flex items-center justify-between pt-2.5 md:hidden">
                    <ViewModeToggle viewMode={viewMode} onViewModeChange={onViewModeChange} />
                    {viewMode === 'daily' && viewDate && viewDate.getFullYear() < now.getFullYear() && (
                        <span className="inline-flex items-center self-center rounded-full border border-zinc-900/[0.08] px-2 py-1 text-[11px] font-medium leading-none text-zinc-500 dark:border-white/[0.1] dark:text-zinc-400">
                            {format(viewDate, 'yyyy')}
                        </span>
                    )}
                </div>
                <section className="min-w-0">
                    {dayNav}
                    {children}
                </section>
                {rail && (
                    <div className="hidden lg:block">
                        <div className="lg:sticky lg:top-20">{rail}</div>
                    </div>
                )}
            </div>
            </div>
        </div>
    );
};

export default Home;
