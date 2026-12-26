import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
    addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, isToday,
    startOfMonth, startOfWeek
} from 'date-fns';
import { useCachedLoad } from '../utils/pageCache';
import { attendancePage } from '../services/pageData';
import { useNoteFlowFonts } from './study/noteflow';
import './study/noteflow.css';
import './clipboard/clipboard.css';
import SynchronLoader from './SynchronLoader';

const WEEK = { weekStartsOn: 1 };
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const isUnexplained = (absence, reasonsById) => {
    const reason = absence.reason || reasonsById.get(absence.reasonId);
    if (!reason) return true;
    return !!reason.unexplained;
};

const reasonLabel = (absence, reasonsById) => {
    const reason = absence.reason || reasonsById.get(absence.reasonId);
    return reason?.description || reason?.code || 'No reason given';
};

const isCountedAbsence = (absence, reasonsById) => {
    const reason = absence.reason || reasonsById.get(absence.reasonId);
    const label = `${absence.type || ''} ${reason?.description || ''} ${reason?.code || ''}`.toLowerCase();
    if (/\bschool\s+business\b|\bflexible\b/.test(label)) return false;
    return reason ? reason.counted !== false : true;
};

const AttendanceSkeleton = () => (
    <div className="nf nf-cb animate-pulse-subtle" aria-busy="true" aria-label="Loading attendance">
        <div className="nf-cb-body">
            <div className="nf-cb-skel-head">
                <span className="nf-cb-skel-month" />
                <span className="nf-cb-skel-nav"><i /><i /></span>
            </div>
            <div className="nf-sheet nf-cal__sheet">
                <div className="nf-cb-skel-grid">
                    {Array.from({ length: 5 }, (_, w) => (
                        <div key={w} className="nf-cb-skel-week">
                            {Array.from({ length: 7 }, (_, d) => (
                                <div key={d} className="nf-cb-skel-day"><span className="nf-cb-skel-num" /></div>
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    </div>
);

const AttendanceView = ({ user }) => {
    useNoteFlowFonts();
    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedKey, setSelectedKey] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    const year = month.getFullYear();
    const page = user?.studentId ? attendancePage(user.studentId, year) : null;
    const { data, loading, error, refresh: loadAgain } = useCachedLoad(page?.key ?? null, page?.load, page?.maxAge);

    const refresh = async () => {
        if (!page || refreshing) return;
        setRefreshing(true);
        try {
            await loadAgain();
        } catch {
            // Keep showing the data we already have.
        } finally {
            setRefreshing(false);
        }
    };

    const { absences = [], scanIns = [], reasons = [] } = data || {};
    const reasonsById = useMemo(() => new Map(reasons.map(reason => [reason.id, reason])), [reasons]);

    const days = useMemo(() => {
        const map = {};
        const entry = (key) => (map[key] ||= { absences: [], scanIns: [] });
        absences.forEach(absence => entry(absence.dateKey).absences.push(absence));
        scanIns.forEach(scan => entry(scan.dateKey).scanIns.push(scan));
        Object.values(map).forEach(day => {
            const countedAbsences = day.absences.filter(a => isCountedAbsence(a, reasonsById));
            const fullDay = countedAbsences.filter(a => !a.partial);
            const partial = countedAbsences.filter(a => a.partial);
            day.fullDay = fullDay.length > 0;
            day.unexplained = countedAbsences.some(a => isUnexplained(a, reasonsById));
            if (fullDay.length) day.tone = fullDay.some(a => isUnexplained(a, reasonsById)) ? 'absent' : 'explained';
            else if (partial.length) day.tone = 'mixed';
            else day.tone = 'present';
        });
        return map;
    }, [absences, scanIns, reasonsById]);

    const stats = useMemo(() => {
        const list = Object.values(days);
        const fullDays = list.filter(d => d.fullDay);
        const attendedDays = list.filter(d => !d.fullDay && d.scanIns.length > 0);
        const countedFull = fullDays;
        const denominator = attendedDays.length + countedFull.length;
        return {
            rate: denominator ? Math.round((attendedDays.length / denominator) * 100) : null,
            fullDays: fullDays.length,
            partialDays: list.filter(d => !d.fullDay && d.absences.some(a => a.partial && isCountedAbsence(a, reasonsById))).length,
            unexplained: absences.filter(a => isCountedAbsence(a, reasonsById) && isUnexplained(a, reasonsById)).length
        };
    }, [days, absences, reasonsById]);

    const byReason = useMemo(() => {
        const map = new Map();
        absences.filter(absence => isCountedAbsence(absence, reasonsById)).forEach(absence => {
            const label = reasonLabel(absence, reasonsById);
            const entry = map.get(label) || { label, count: 0, unexplained: isUnexplained(absence, reasonsById) };
            entry.count += 1;
            map.set(label, entry);
        });
        return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    }, [absences, reasonsById]);
    const maxReason = byReason[0]?.count || 1;

    const weeks = useMemo(() => {
        const rows = [];
        let day = startOfWeek(startOfMonth(month), WEEK);
        const last = endOfWeek(endOfMonth(month), WEEK);
        while (day <= last) {
            rows.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
            day = addDays(day, 7);
        }
        return rows;
    }, [month]);

    const selected = selectedKey ? days[selectedKey] : null;
    const selectedDate = selectedKey ? new Date(`${selectedKey}T00:00`) : null;

    if (loading) {
        return (
            <div className="nf nf-cb nf-cb-state" aria-busy="true" aria-label="Loading attendance">
                <SynchronLoader size={32} className="mx-auto" decorative />
            </div>
        );
    }

    if (error) {
        return (
            <div className="nf nf-cb nf-cb-state">
                <p style={{ fontWeight: 600 }}>Attendance didn't load</p>
                <p className="nf-meta">Your attendance couldn't be reached. Check your connection and try again.</p>
            </div>
        );
    }

    const empty = absences.length === 0 && scanIns.length === 0;

    return (
        <div className="nf nf-cb">
            <div className="nf-cb-body">
                <section className="nf-att">
                    <header className="nf-att__head">
                        <div>
                            <h2 className="nf-att__title">Attendance</h2>
                        </div>
                        <button type="button" className="nf-cb-btn" onClick={refresh} disabled={refreshing} data-no-press>
                            <RefreshCw size={14} strokeWidth={1.75} className={refreshing ? 'nf-att__spin' : undefined} />
                            <span>Refresh</span>
                        </button>
                    </header>

                    {empty ? (
                        <p className="nf-cb-empty">No attendance records for {year} yet.</p>
                    ) : (
                        <>
                            <dl className="nf-att__stats">
                                <div><dt>Attendance</dt><dd className="tnum">{stats.rate == null ? '—' : `${stats.rate}%`}</dd></div>
                                <div><dt>Full days absent</dt><dd className="tnum">{stats.fullDays}</dd></div>
                                <div><dt>Late / partial</dt><dd className="tnum">{stats.partialDays}</dd></div>
                                <div><dt>Unexplained</dt><dd className="tnum">{stats.unexplained}</dd></div>
                            </dl>

                            {byReason.length > 0 && (
                                <ul className="nf-att__summary" aria-label="Absences by reason">
                                    {byReason.map(reason => (
                                        <li key={reason.label} className="nf-att__rate nf-att__rate--count">
                                            <span className="nf-att__rate-name">{reason.label}</span>
                                            <span className="nf-att__bar" data-tone={reason.unexplained ? 'bad' : 'warn'} aria-hidden="true">
                                                <i style={{ width: `${(reason.count / maxReason) * 100}%` }} />
                                            </span>
                                            <b className="nf-att__rate-pct tnum">{reason.count}</b>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </>
                    )}

                    <div className="nf-sheet nf-att__calendar p-3 sm:p-4">
                    <div className="nf-cal__head nf-att__cal-head">
                        <button type="button" className="nf-cb-btn nf-cb-btn--bare" onClick={() => setMonth(m => addMonths(m, -1))} aria-label="Previous month">
                            <ChevronLeft size={16} strokeWidth={1.75} />
                        </button>
                        <h3 className="nf-cal__month nf-att__month">
                            <button type="button" className="cursor-pointer" title="Return to current month" onClick={() => {
                                setMonth(startOfMonth(new Date()));
                                setSelectedKey(null);
                            }}>
                                {format(month, 'MMMM')} <span>{format(month, 'yyyy')}</span>
                            </button>
                        </h3>
                        <button type="button" className="nf-cb-btn nf-cb-btn--bare" onClick={() => setMonth(m => addMonths(m, 1))} aria-label="Next month">
                            <ChevronRight size={16} strokeWidth={1.75} />
                        </button>
                    </div>

                    <div className="nf-att__grid" role="grid" aria-label={format(month, 'MMMM yyyy')}>
                        {DOW.map(d => <div key={d} className="nf-att__dow" aria-hidden="true">{d}</div>)}
                        {weeks.flat().map(day => {
                            const key = format(day, 'yyyy-MM-dd');
                            const info = days[key];
                            const tone = info?.tone || 'none';
                            const firstScan = info?.scanIns[0]?.time;
                            const sub = !info ? '—'
                                : tone === 'absent' ? 'Absent'
                                    : tone === 'explained' ? 'Explained'
                                        : tone === 'mixed' ? (info.absences[0].timeStart ? `From ${info.absences[0].timeStart}` : 'Partial')
                                            : firstScan || 'Present';
                            const classes = [
                                'nf-att__day',
                                !isSameMonth(day, month) && 'is-out',
                                isToday(day) && 'is-today',
                                selectedKey === key && 'is-selected'
                            ].filter(Boolean).join(' ');
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    role="gridcell"
                                    data-no-press
                                    data-tone={tone}
                                    className={classes}
                                    disabled={!info}
                                    aria-label={info ? `${format(day, 'EEEE d MMMM')}: ${sub}` : format(day, 'EEEE d MMMM')}
                                    aria-pressed={selectedKey === key}
                                    onClick={() => setSelectedKey(current => (current === key ? null : key))}
                                >
                                    <span className="nf-att__num tnum">{format(day, 'd')}</span>
                                    <span className="nf-att__count">{sub}</span>
                                </button>
                            );
                        })}
                    </div>

                    <ul className="nf-att__legend" aria-label="Legend">
                        <li><i data-tone="present" /> Present</li>
                        <li><i data-tone="mixed" /> Late / partial</li>
                        <li><i data-tone="absent" /> Absent</li>
                        <li><i data-tone="explained" /> Explained</li>
                    </ul>

                    {selected && selectedDate && (
                        <div className="nf-att__detail">
                            <h4>{format(selectedDate, 'EEEE d MMMM')}</h4>
                            <ul className="nf-cb-rows">
                                {selected.scanIns.map(scan => (
                                    <li key={`scan-${scan.id}`}>
                                        <div className="nf-cb-rows__main">
                                            <b>Scanned in{scan.time ? ` at ${scan.time}` : ''}</b>
                                            {scan.kiosk && <div className="nf-meta">{scan.kiosk}</div>}
                                        </div>
                                        <span className="nf-cb-status nf-cb-status--ok">Present</span>
                                    </li>
                                ))}
                                {selected.absences.map(absence => (
                                    <li key={`abs-${absence.id}`}>
                                        <div className="nf-cb-rows__main">
                                            <b>{absence.type}</b>
                                            <div className="nf-meta">
                                                {[reasonLabel(absence, reasonsById), absence.partial && [absence.timeStart, absence.timeEnd].filter(Boolean).join(' – ')]
                                                    .filter(Boolean).join(' · ')}
                                            </div>
                                        </div>
                                        <span className="nf-cb-status">
                                            {isUnexplained(absence, reasonsById) ? 'Unexplained' : 'Explained'}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    </div>
                </section>
            </div>
        </div>
    );
};

export default AttendanceView;
