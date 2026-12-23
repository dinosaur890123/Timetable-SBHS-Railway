import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from 'lucide-react';
import {
    addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, isToday,
    startOfMonth, startOfWeek
} from 'date-fns';
import { Tick } from '../study/noteflow';
import './clipboard.css';

const WEEK = { weekStartsOn: 1 };
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const recordState = (record) => {
    if (!record.absent) return 'present';
    return record.explained ? 'explained' : 'absent';
};

const STATE_LABEL = { present: 'Present', explained: 'Explained', absent: 'Absent' };

const pluralise = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const isCadets = (name) => String(name || '').trim().toLowerCase() === 'cadets';

const percent = (present, absent, explained = 0, explainedWeight = 1) => {
    const counted = present + absent + explained * explainedWeight;
    return counted ? Math.round((present / counted) * 100) : null;
};

const rateTone = (pct) => (pct == null ? 'none' : pct >= 90 ? 'good' : pct >= 75 ? 'warn' : 'bad');

const dayTone = ({ present, absent, explained }) => {
    if (absent > 0 && present === 0) return 'absent';
    if (absent > 0) return 'mixed';
    if (explained > 0 && present === 0) return 'explained';
    return 'present';
};

const tally = (records) => records.reduce((acc, record) => {
    acc[recordState(record)] += 1;
    return acc;
}, { present: 0, absent: 0, explained: 0 });

const AttendanceTab = ({ attendance, preExplained, refreshing, onRefresh }) => {
    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedKey, setSelectedKey] = useState(null);

    const records = useMemo(
        () => attendance.filter(record => record.dateKey && !record.cancelled),
        [attendance]
    );

    const byDay = useMemo(() => {
        const map = {};
        records.forEach(record => (map[record.dateKey] ||= []).push(record));
        return map;
    }, [records]);

    const activities = useMemo(() => {
        const map = new Map();
        records.forEach(record => {
            const entry = map.get(record.activity) || { name: record.activity, colour: record.colour, records: [] };
            entry.records.push(record);
            map.set(record.activity, entry);
        });
        return [...map.values()]
            .map(entry => ({ ...entry, ...tally(entry.records) }))
            .map(entry => ({
                ...entry,
                pct: percent(entry.present, entry.absent, entry.explained, isCadets(entry.name) ? 0.5 : 1)
            }))
            .sort((a, b) => b.records.length - a.records.length || a.name.localeCompare(b.name));
    }, [records]);

    const preExplainedDays = useMemo(() => {
        const days = new Set();
        preExplained.forEach(pea => {
            if (!pea.startKey) return;
            const end = new Date(`${pea.endKey || pea.startKey}T00:00`);
            for (let day = new Date(`${pea.startKey}T00:00`), i = 0; day <= end && i < 120; day = addDays(day, 1), i++) {
                days.add(format(day, 'yyyy-MM-dd'));
            }
        });
        return days;
    }, [preExplained]);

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

    const selectedRecords = selectedKey ? byDay[selectedKey] || [] : [];
    const selectedDate = selectedKey ? new Date(`${selectedKey}T00:00`) : null;

    const overall = useMemo(() => {
        const totals = tally(records);
        const weightedExplained = records.reduce(
            (sum, r) => sum + (recordState(r) === 'explained' ? (isCadets(r.activity) ? 0.5 : 1) : 0),
            0
        );
        return { ...totals, pct: percent(totals.present, totals.absent, weightedExplained, 1) };
    }, [records]);

    return (
        <section className="nf-att">
            <header className="nf-att__head">
                <div>
                    <h2 className="nf-att__title">Sport &amp; Extracurricular Attendance</h2>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                    <a
                        href="https://sbhs.co/absport"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nf-cb-btn"
                        style={{ textDecoration: 'none' }}
                    >
                        <span>Explain absence</span>
                        <ExternalLink size={13} strokeWidth={1.75} />
                    </a>
                    <button type="button" className="nf-cb-btn" onClick={onRefresh} disabled={refreshing} data-no-press>
                        <RefreshCw size={14} strokeWidth={1.75} className={refreshing ? 'nf-att__spin' : undefined} />
                        <span>Refresh</span>
                    </button>
                </div>
            </header>

            {records.length === 0 ? (
                <p className="nf-cb-empty">No attendance marked on Clipboard yet.</p>
            ) : (
                <>
                    <ul className="nf-att__summary" aria-label="Attendance by activity">
                        {activities.map(activity => (
                            <li key={activity.name} className="nf-att__rate" style={activity.colour ? { '--cb-colour': activity.colour } : undefined}>
                                <span className="nf-cb-dot" />
                                <span className="nf-att__rate-name">{activity.name}</span>
                                <span
                                    className="nf-att__bar"
                                    data-tone={rateTone(activity.pct)}
                                    role="img"
                                    aria-label={activity.pct == null ? 'No counted sessions' : `${activity.pct}% attended`}
                                    title={`${activity.present} present · ${activity.absent} absent · ${activity.explained} explained`}
                                >
                                    <i style={{ width: `${activity.pct ?? 0}%` }} />
                                </span>
                                <b className="nf-att__rate-pct tnum">{activity.pct == null ? '—' : `${activity.pct}%`}</b>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            <div className="nf-sheet nf-att__calendar p-3 sm:p-4 pt-2 sm:pt-2">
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
                    const dayRecords = byDay[key] || [];
                    const counts = tally(dayRecords);
                    const tone = dayRecords.length ? dayTone(counts) : 'none';
                    const classes = [
                        'nf-att__day',
                        !isSameMonth(day, month) && 'is-out',
                        isToday(day) && 'is-today',
                        selectedKey === key && 'is-selected',
                        preExplainedDays.has(key) && 'is-pre-explained'
                    ].filter(Boolean).join(' ');
                    const label = dayRecords.length
                        ? `${format(day, 'EEEE d MMMM')}: ${pluralise(dayRecords.length, 'session')}, ${counts.present} present, ${counts.absent + counts.explained} absent`
                        : format(day, 'EEEE d MMMM');
                    return (
                        <button
                            key={key}
                            type="button"
                            role="gridcell"
                            data-no-press
                            data-tone={tone}
                            className={classes}
                            disabled={!dayRecords.length}
                            aria-label={label}
                            aria-pressed={selectedKey === key}
                            onClick={() => setSelectedKey(current => (current === key ? null : key))}
                        >
                            <span className="nf-att__num tnum">{format(day, 'd')}</span>
                            <span className="nf-att__count">{dayRecords.length ? pluralise(dayRecords.length, 'session') : '—'}</span>
                        </button>
                    );
                })}
            </div>

            <ul className="nf-att__legend" aria-label="Legend">
                <li><i data-tone="present" /> Present</li>
                <li><i data-tone="mixed" /> Some missed</li>
                <li><i data-tone="absent" /> Absent</li>
                <li><i data-tone="explained" /> Explained</li>
                <li><i className="nf-att__legend-pea" /> Pre-explained</li>
            </ul>

            {selectedDate && (
                <div className="nf-att__detail">
                    <h4>{format(selectedDate, 'EEEE d MMMM')}</h4>
                    <ul className="nf-cb-rows">
                        {selectedRecords.map(record => {
                            const state = recordState(record);
                            return (
                                <li key={record.id} style={record.colour ? { '--cb-colour': record.colour } : undefined}>
                                    <div className="nf-cb-rows__main">
                                        <b>{record.activity}</b>
                                        <div className="nf-meta">
                                            {[record.start && format(new Date(record.start), 'h:mm a'), record.arrivalTime && `Arrived ${record.arrivalTime}`, record.markedBy && `Marked by ${record.markedBy}`]
                                                .filter(Boolean).join(' · ')}
                                        </div>
                                    </div>
                                    <span className={`nf-cb-status ${state === 'present' ? 'nf-cb-status--ok' : ''}`}>
                                        {state === 'present' && <Tick size={15} />}
                                        {STATE_LABEL[state]}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
            </div>
        </section>
    );
};

export default AttendanceTab;
