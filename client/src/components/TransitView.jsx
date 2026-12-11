import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Bus, ChevronDown, ChevronRight, Clock, MapPin, Star, Train, X } from 'lucide-react';
import { planTransitTrip, fetchTransitStops } from '../services/api';

const localDateTime = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const WalkIcon = ({ size = 14, className = '' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <circle cx="13" cy="4.5" r="1.5" />
        <path d="M13 8l-2 4.5 3 2.5v5" />
        <path d="M11 12.5L8.5 20" />
        <path d="M9.5 10.5L13 8l3 2.5" />
    </svg>
);

const SwapIcon = ({ size = 15, className = '' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M7 16l-4-4 4-4" />
        <path d="M3 12h14" />
        <path d="M17 8l4 4-4 4" />
        <path d="M21 12H7" />
    </svg>
);

const ModeIcon = ({ mode, size = 15, className = '' }) => {
    if (/footpath|walk/i.test(mode)) return <WalkIcon size={size} className={className} />;
    const type = /bus|coach/i.test(mode) ? 'B'
        : /ferry/i.test(mode) ? 'F'
            : /light.?rail|tram/i.test(mode) ? 'L'
                : /metro|subway/i.test(mode) ? 'M'
                    : /train|rail/i.test(mode) ? 'T'
                        : null;
    if (!type) return <Train size={size} className={className} />;
    return <img src={`/250px-TfNSW_${type}.svg.png`} width={size} height={size} alt="" aria-hidden="true" className={`shrink-0 object-contain ${className}`} />;
};

const StopTypeIcon = ({ type }) => {
    if (type === 'station') return <Train size={14} className="shrink-0 text-zinc-400" />;
    if (type === 'stop' || type === 'platform') return <Bus size={14} className="shrink-0 text-zinc-400" />;
    return <MapPin size={14} className="shrink-0 text-zinc-400" />;
};

const StopSearch = ({ label, value, onChange, placeholder }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [searchedQuery, setSearchedQuery] = useState('');
    const [open, setOpen] = useState(false);
    const [useShortName, setUseShortName] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
    const rootRef = useRef(null);

    useEffect(() => {
        const media = window.matchMedia('(max-width: 1023px)');
        const update = () => setUseShortName(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        const handleOutsideClick = event => {
            if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setResults([]);
            setError(false);
            setLoading(false);
            setSearchedQuery('');
            return;
        }
        let active = true;
        setLoading(true);
        setError(false);
        const timer = setTimeout(async () => {
            try {
                const matches = await fetchTransitStops(trimmed);
                if (active) {
                    setResults(Array.isArray(matches) ? matches.slice(0, 5) : []);
                    setSearchedQuery(trimmed);
                }
            } catch {
                if (active) {
                    setError(true);
                    setSearchedQuery(trimmed);
                }
            } finally {
                if (active) setLoading(false);
            }
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    const trimmed = query.trim();
    const hasSearchedCurrent = searchedQuery === trimmed && !loading;
    const showDropdown = open && !value && trimmed.length >= 2 && (error || results.length > 0 || hasSearchedCurrent);

    return <div ref={rootRef} className="relative min-w-0">
        <label className="mb-1.5 block text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-400">{label}</label>
        <div className={`flex h-11 items-center gap-2 rounded-xl border px-3 transition-colors focus-within:border-accent/60 ${value ? 'border-accent/40 bg-accent/[0.04]' : 'border-m-line bg-m-panel'}`}>
            <StopTypeIcon type={value?.type} />
            <input
                data-bare
                value={value ? (useShortName ? value.disassembledName || value.name : value.name) : query}
                onFocus={() => setOpen(true)}
                onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
                onChange={event => { onChange(null); setQuery(event.target.value); setOpen(true); }}
                placeholder={placeholder}
                className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white"
            />
            {loading && <span className="shrink-0 text-[11px] text-zinc-400">Searching…</span>}
            {(value || query) && (
                <button
                    type="button"
                    aria-label={`Clear ${label.toLowerCase()} stop`}
                    onClick={() => { onChange(null); setQuery(''); setResults([]); setOpen(false); }}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-zinc-900/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
                >
                    <X size={13} />
                </button>
            )}
        </div>
        {showDropdown && <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-m-line bg-m-card shadow-lg">
            {error ? <p className="px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">Stop search unavailable. Check the TfNSW server key and try again.</p>
                : results.length ? results.map(stop => <button key={stop.id} type="button" onClick={() => { onChange(stop); setQuery(''); setResults([]); setOpen(false); }} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] text-zinc-700 hover:bg-zinc-900/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.05]">
                    <StopTypeIcon type={stop.type} /><span className="min-w-0 flex-1 truncate">{stop.name}</span><span className="text-[10px] capitalize text-zinc-400">{{ station: 'Station', stop: 'Stop', poi: 'Place', point: 'Point' }[stop.type] || stop.type}</span>
                </button>) : <p className="px-3 py-2.5 text-xs text-zinc-500">No matching stops.</p>}
        </div>}
    </div>;
};

const timeAtStop = value => value ? new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '—';
const totalMinutes = seconds => Math.max(1, Math.round((Number(seconds) || 0) / 60));
const formatDuration = seconds => {
    const mins = totalMinutes(seconds);
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs > 0 ? (rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`) : `${mins} min`;
};

const isWalkLeg = leg => {
    if (!leg?.transportation) return true;
    const mode = `${leg.transportation.product?.name || ''} ${leg.transportation.name || ''}`.toLowerCase();
    return /footpath|walk/.test(mode) && !leg.transportation.number;
};

const routeColor = leg => {
    if (isWalkLeg(leg)) return '#64748B';
    const mode = `${leg.transportation?.product?.name || ''} ${leg.transportation?.name || ''}`.toLowerCase();
    const route = `${leg.transportation?.number || ''} ${leg.transportation?.disassembledName || ''} ${leg.transportation?.name || ''}`.toUpperCase();
    const lineColors = {
        T1: '#F99D1C', T2: '#0098CD', T3: '#F37021', T4: '#005AA3', T5: '#C4258F',
        T6: '#7C3E21', T7: '#6F818E', T8: '#00954C', T9: '#D11F2F',
        M1: '#168388', L1: '#BE1622', L2: '#DD1E25', L3: '#781140', L4: '#BB2043', NLR: '#EE343F',
        'SOUTH COAST': '#005AA3', 'BLUE MOUNTAINS': '#F99D1C', 'CENTRAL COAST & NEWCASTLE': '#D11F2F',
        'HUNTER': '#833134', 'SOUTHERN HIGHLANDS': '#00954C',
        F1: '#00774B', F2: '#144734', F3: '#648C3C', F4: '#BFD730', F5: '#286142',
        F6: '#00AB51', F7: '#00B189', F8: '#55622B', F9: '#65B32E', F10: '#5AB031',
        STKN: '#5AB031'
    };
    const lineMatch = route.match(/\b(T[1-9]|M1|L[1-4]|NLR|F(?:10|[1-9])|STKN)\b/);
    if (lineMatch && lineColors[lineMatch[1]]) return lineColors[lineMatch[1]];
    const namedLine = Object.keys(lineColors).sort((a, b) => b.length - a.length).find(name => route.includes(name));
    if (namedLine) return lineColors[namedLine];
    // Use a line colour only for a line with a published exact match above;
    // otherwise fall back to the broader mode colour.
    if (/metro/i.test(mode)) return '#168388';
    if (/light.?rail/i.test(mode)) return '#BE1622';
    if (/bus|coach/i.test(mode)) return '#00B5EF';
    if (/ferry/i.test(mode)) return '#5AB031';
    if (/train|rail/i.test(mode)) return '#F6891F';
    return '#64748B';
};

const timeUntil = value => {
    if (!value) return '';
    const n = Math.round((new Date(value).getTime() - Date.now()) / 60000);
    if (n === 0) return 'Now';
    return n > 0 ? `in ${n} min` : `${Math.abs(n)} min ago`;
};

const departureStatus = leg => {
    const planned = leg?.origin?.departureTimePlanned;
    const estimated = leg?.origin?.departureTimeEstimated;
    if (!planned || !estimated) return null;
    const diffMin = Math.round((new Date(estimated).getTime() - new Date(planned).getTime()) / 60000);
    const status = diffMin >= 1 ? `${diffMin} min late` : diffMin <= -1 ? 'Early' : 'On time';
    const station = cleanStopName(leg.origin?.disassembledName || leg.origin?.name);
    const tone = diffMin >= 1 ? 'late' : diffMin <= -1 ? 'early' : 'ontime';
    return { label: station ? `${status} at ${station}` : status, tone };
};

const statusToneClass = tone => (
    tone === 'late'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'early'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-emerald-600 dark:text-emerald-400'
);

const SAVED_TRIPS_KEY = 'sbhs_transit_saved_v1';

const loadSavedTrips = () => {
    try {
        const raw = localStorage.getItem(SAVED_TRIPS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
        return [];
    }
};

const persistSavedTrips = trips => {
    try {
        localStorage.setItem(SAVED_TRIPS_KEY, JSON.stringify(trips.slice(0, 6)));
    } catch {
        // Ignore storage quota / private mode errors
    }
};

const dottedTrackStyle = color => ({
    color,
    backgroundImage: 'radial-gradient(circle, currentColor 1.25px, transparent 1.4px)',
    backgroundSize: '4px 6px',
    backgroundPosition: 'center top',
    backgroundRepeat: 'repeat-y'
});

const JourneyRow = ({ journey, onClick }) => {
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const departure = first?.origin?.departureTimeEstimated || first?.origin?.departureTimePlanned;
    const arrival = last?.destination?.arrivalTimeEstimated || last?.destination?.arrivalTimePlanned;
    const originShort = cleanStopName(first?.origin?.disassembledName || first?.origin?.name);
    const destinationShort = cleanStopName(last?.destination?.disassembledName || last?.destination?.name);
    const originFull = cleanStopName(first?.origin?.name || first?.origin?.disassembledName);
    const destinationFull = cleanStopName(last?.destination?.name || last?.destination?.disassembledName);
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    const transitLegs = legs.filter(leg => !isWalkLeg(leg));
    const realtime = departureStatus(transitLegs[0] || first);
    const countdown = departure ? timeUntil(departure) : '';

    return <button type="button" onClick={onClick} className="group w-full rounded-2xl border border-m-line bg-m-card px-4 py-3.5 text-left transition-colors hover:border-accent/40 hover:bg-m-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:px-5">
        <div className="flex items-center gap-3 md:gap-4">
            {countdown && (
                <div className="flex h-12 min-w-12 max-w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-m-line bg-m-panel px-1.5 text-center">
                    <span className="text-[11px] font-semibold leading-tight text-accent">{countdown}</span>
                </div>
            )}
            <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-x-4">
                    <span className="text-[15px] font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {timeAtStop(departure)} <span className="font-normal text-zinc-400">→</span> {timeAtStop(arrival)}
                    </span>
                    <span className="text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300">{formatDuration(duration)}</span>
                </div>
                {(originShort || destinationShort) && <div className="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="lg:hidden">{originShort} <span className="text-zinc-400">→</span> {destinationShort}</span>
                    <span className="hidden lg:inline">{originFull} <span className="text-zinc-400">→</span> {destinationFull}</span>
                </div>}
                {realtime && <div className={`mt-1 text-xs font-medium ${statusToneClass(realtime.tone)}`}>{realtime.label}</div>}
                <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5">
                    {legs.map((leg, legIndex) => {
                        const walk = isWalkLeg(leg);
                        const mode = leg.transportation?.product?.name || leg.transportation?.name || 'Walk';
                        const routeShort = leg.transportation?.disassembledName || leg.transportation?.number || mode;
                        const routeFull = leg.transportation?.number || leg.transportation?.name || mode;
                        const color = routeColor(leg);
                        return <React.Fragment key={`${legIndex}-${leg.origin?.id}`}>
                            {legIndex > 0 && <ChevronRight size={12} className="shrink-0 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />}
                            {walk ? (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-m-line bg-m-panel px-2 py-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                    <WalkIcon size={12} className="shrink-0" />
                                    <span>{totalMinutes(leg.duration)}m</span>
                                </span>
                            ) : (
                                <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-white" style={{ backgroundColor: color }}>
                                    <ModeIcon mode={mode} size={17} className="shrink-0" />
                                    <span className="truncate font-semibold lg:hidden">{routeShort}</span>
                                    <span className="hidden truncate font-semibold lg:inline">{routeFull}</span>
                                </span>
                            )}
                        </React.Fragment>;
                    })}
                </div>
            </div>
            <ChevronRight size={16} className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
    </button>;
};

const cleanStopName = name => String(name || '').replace(/,\s*Platform\s*\S+/i, '').trim();

const JourneySheet = ({ journey, onClose }) => {
    useEffect(() => {
        const closeOnEscape = event => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);
    if (!journey) return null;
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);

    return createPortal(<div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <style>{`@keyframes sheetSnap{from{transform:translateY(10px) scale(.985)}to{transform:translateY(0) scale(1)}}`}</style>
        <section role="dialog" aria-modal="true" aria-label="Trip details" className="flex max-h-[88dvh] w-full max-w-2xl animate-[sheetSnap_130ms_cubic-bezier(0.2,0.8,0.2,1)] flex-col overflow-hidden rounded-t-2xl border border-m-line bg-m-card shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-m-line px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-white sm:text-lg">
                        {cleanStopName(first?.origin?.disassembledName || first?.origin?.name) || 'Departure'} <span className="font-normal text-zinc-400">→</span> {cleanStopName(last?.destination?.disassembledName || last?.destination?.name) || 'Arrival'}
                    </h2>
                    <div className="mt-0.5 text-xs tabular-nums text-zinc-500">
                        {timeAtStop(first?.origin?.departureTimeEstimated || first?.origin?.departureTimePlanned)} – {timeAtStop(last?.destination?.arrivalTimeEstimated || last?.destination?.arrivalTimePlanned)} · {formatDuration(duration)}
                    </div>
                </div>
                <button type="button" aria-label="Close trip details" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-m-line text-zinc-500 hover:bg-m-panel sm:h-9 sm:w-9"><X size={16} /></button>
            </div>
            <div className="overflow-y-auto px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-3.5 sm:px-6 sm:pb-5 sm:pt-4">
                <div className="space-y-2.5 sm:space-y-3">
                    {legs.map((leg, legIndex) => {
                        const walk = isWalkLeg(leg);
                        const originName = cleanStopName(leg.origin?.disassembledName || leg.origin?.name) || 'Origin';
                        const destName = cleanStopName(leg.destination?.disassembledName || leg.destination?.name) || 'Destination';
                        const originFullName = cleanStopName(leg.origin?.name || leg.origin?.disassembledName) || originName;
                        const destFullName = cleanStopName(leg.destination?.name || leg.destination?.disassembledName) || destName;
                        const depTime = timeAtStop(leg.origin?.departureTimeEstimated || leg.origin?.departureTimePlanned);
                        const arrTime = timeAtStop(leg.destination?.arrivalTimeEstimated || leg.destination?.arrivalTimePlanned);
                        const legStatus = departureStatus(leg);

                        if (walk) {
                            const walkLabel = destName && destName !== originName ? `Walk to ${destName}` : 'Walk';
                            return <div key={`${legIndex}-${leg.origin?.id}`} className="flex items-center gap-3 px-2 py-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                <div className="flex w-8 shrink-0 flex-col items-center">
                                    <span aria-hidden="true" className="h-2.5 w-1 opacity-45" style={dottedTrackStyle('rgb(var(--zinc-400))')} />
                                    <span className="my-1 grid h-6 w-6 place-items-center rounded-full border border-m-line bg-m-panel text-zinc-500 dark:text-zinc-400">
                                        <WalkIcon size={12} />
                                    </span>
                                    <span aria-hidden="true" className="h-2.5 w-1 opacity-45" style={dottedTrackStyle('rgb(var(--zinc-400))')} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium text-zinc-700 dark:text-zinc-200">{walkLabel}</div>
                                    <div className="mt-0.5 text-[11px] tabular-nums text-zinc-400">{formatDuration(leg.duration)} · {depTime} – {arrTime}</div>
                                </div>
                            </div>;
                        }

                        const mode = leg.transportation?.product?.name || leg.transportation?.name || 'Transit';
                        const routeShort = leg.transportation?.disassembledName || leg.transportation?.number || mode;
                        const routeFull = leg.transportation?.number || leg.transportation?.name || mode;
                        const color = routeColor(leg);
                        const stops = (leg.stopSequence || []).filter(stop => stop.arrivalTimePlanned || stop.departureTimePlanned);
                        const incidentAlerts = leg.incidentAlerts || [];

                        return <article key={`${legIndex}-${leg.origin?.id}`} className="overflow-hidden rounded-2xl border border-m-line bg-m-panel">
                            <div className="flex items-start gap-3 px-4 py-3.5">
                                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white" style={{ backgroundColor: color }}>
                                    <ModeIcon mode={mode} size={20} />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="font-semibold text-zinc-900 dark:text-white lg:hidden">{routeShort}</span>
                                        <span className="hidden font-semibold text-zinc-900 dark:text-white lg:inline">{routeFull}</span>
                                        {leg.platform && <span className="rounded-md border border-m-line bg-m-card px-1.5 py-0.5 text-[11px] font-medium text-accent">{leg.platform}</span>}
                                    </div>
                                    <div className="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">
                                        <span className="lg:hidden">{originName} <span className="text-zinc-400">→</span> {destName}</span>
                                        <span className="hidden lg:inline">{originFullName} <span className="text-zinc-400">→</span> {destFullName}</span>
                                    </div>
                                    {legStatus && <div className={`mt-1 text-xs font-medium ${statusToneClass(legStatus.tone)}`}>{legStatus.label}</div>}
                                </div>
                                <div className="shrink-0 text-right text-xs tabular-nums">
                                    <div className="font-medium text-zinc-800 dark:text-zinc-200">{depTime}</div>
                                    <div className="mt-0.5 text-zinc-400">{formatDuration(leg.duration)}</div>
                                </div>
                            </div>
                            {incidentAlerts.length > 0 && <div className="space-y-2 border-t border-amber-500/20 bg-amber-500/[0.045] px-4 py-3">
                                {incidentAlerts.map((alert, alertIndex) => <div key={`${alert.title}-${alertIndex}`} className="flex items-start gap-2.5 text-xs">
                                    <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                    <div className="min-w-0"><div className="font-medium text-amber-900 dark:text-amber-200">{alert.title}</div>{alert.detail && <p className="mt-1 whitespace-pre-line text-amber-800/90 dark:text-amber-200/80">{alert.detail}</p>}</div>
                                </div>)}
                            </div>}
                            {stops.length > 0 && <details className="group/stops border-t border-m-line">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-zinc-600 marker:hidden hover:bg-zinc-900/[0.02] dark:text-zinc-300 dark:hover:bg-white/[0.02]">
                                    <span>Stopping at <span className="ml-1 font-normal text-zinc-400">{stops.length} {stops.length === 1 ? 'stop' : 'stops'}</span></span>
                                    <ChevronDown size={14} className="text-zinc-400 transition-transform duration-200 group-open/stops:rotate-180" aria-hidden="true" />
                                </summary>
                                <div className="px-4 pb-3.5 pt-1">
                                    <ol className="relative">
                                        {stops.length > 1 && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[6px] w-1 opacity-55" style={dottedTrackStyle(color)} />}
                                        {stops.map((stop, stopIndex) => {
                                            const name = stop.disassembledName || stop.name || '';
                                            const platform = stop.platform || '';
                                            const platformSuffix = platform && !name.toLowerCase().includes(platform.toLowerCase()) ? ` · ${platform}` : '';
                                            const isFirst = stopIndex === 0;
                                            const isLast = stopIndex === stops.length - 1;
                                            const isEndpoint = isFirst || isLast;
                                            return <li key={`${stop.id}-${stopIndex}`} className="relative grid min-h-8 grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-3 text-xs">
                                                <span className="relative flex w-4 items-center justify-center self-stretch">
                                                    {isFirst && <span aria-hidden="true" className="absolute inset-x-0 top-0 bottom-1/2 bg-m-panel" />}
                                                    {isLast && <span aria-hidden="true" className="absolute inset-x-0 top-1/2 bottom-0 bg-m-panel" />}
                                                    <span className="relative z-10 flex items-center justify-center rounded-full bg-m-panel p-[3px]">
                                                        {isEndpoint ? (
                                                            <span className="block h-2.5 w-2.5 rounded-full border-[2.5px] bg-m-panel" style={{ borderColor: color }} />
                                                        ) : (
                                                            <span className="block h-1.5 w-1.5 rounded-full opacity-80" style={{ backgroundColor: color }} />
                                                        )}
                                                    </span>
                                                </span>
                                                <span className={`min-w-0 truncate py-1 ${isEndpoint ? 'font-medium text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-300'}`}>
                                                    {name}
                                                    {platformSuffix && <span className="text-zinc-400">{platformSuffix}</span>}
                                                </span>
                                                <span className="shrink-0 tabular-nums text-zinc-400">{timeAtStop(stop.departureTimePlanned || stop.arrivalTimePlanned)}</span>
                                            </li>;
                                        })}
                                    </ol>
                                </div>
                            </details>}
                        </article>;
                    })}
                </div>
            </div>
        </section>
    </div>, document.body);
};

const TransitView = () => {
    const [origin, setOrigin] = useState(null);
    const [destination, setDestination] = useState(null);
    const [journeys, setJourneys] = useState([]);
    const [selectedJourney, setSelectedJourney] = useState(null);
    const [loading, setLoading] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [error, setError] = useState('');
    const [loadingDirection, setLoadingDirection] = useState(null);
    const [hasPrevious, setHasPrevious] = useState(false);
    const [when, setWhen] = useState(() => localDateTime(new Date()));
    const [timeMode, setTimeMode] = useState('depart');
    const [savedTrips, setSavedTrips] = useState(loadSavedTrips);

    const recordTrip = (orig, dest) => {
        if (!orig?.id || !dest?.id) return;
        const id = `${orig.id}__${dest.id}`;
        setSavedTrips(prev => {
            const existing = prev.find(t => t.id === id);
            const entry = {
                id,
                origin: { id: orig.id, name: orig.name, type: orig.type },
                destination: { id: dest.id, name: dest.name, type: dest.type },
                pinned: Boolean(existing?.pinned)
            };
            const rest = prev.filter(t => t.id !== id);
            const pinned = entry.pinned ? [entry, ...rest.filter(t => t.pinned)] : rest.filter(t => t.pinned);
            const recent = entry.pinned ? rest.filter(t => !t.pinned) : [entry, ...rest.filter(t => !t.pinned)];
            const next = [...pinned, ...recent].slice(0, 6);
            persistSavedTrips(next);
            return next;
        });
    };

    const togglePinTrip = id => {
        setSavedTrips(prev => {
            const updated = prev.map(t => (t.id === id ? { ...t, pinned: !t.pinned } : t));
            const next = [...updated.filter(t => t.pinned), ...updated.filter(t => !t.pinned)].slice(0, 6);
            persistSavedTrips(next);
            return next;
        });
    };

    const removeSavedTrip = id => {
        setSavedTrips(prev => {
            const next = prev.filter(t => t.id !== id);
            persistSavedTrips(next);
            return next;
        });
    };

    const plan = async (time = when, direction = 'next', nextOrigin = origin, nextDestination = destination, append = false) => {
        if (!nextOrigin || !nextDestination) return;
        if (!append) recordTrip(nextOrigin, nextDestination);
        setLoading(true); setLoadingDirection(direction); setError(''); if (!append) setJourneys([]); setSelectedJourney(null); setHasSearched(true);
        try {
            const result = await planTransitTrip(nextOrigin.id, nextDestination.id, new Date(time).toISOString(), timeMode === 'arrive');
            const nextJourneys = Array.isArray(result.journeys) ? result.journeys.slice(0, 6) : [];
            const timeOf = journey => {
                const legs = journey.legs || [];
                const timestamp = timeMode === 'arrive'
                    ? legs[legs.length - 1]?.destination?.arrivalTimePlanned
                    : legs[0]?.origin?.departureTimePlanned;
                return timestamp ? new Date(timestamp).getTime() : 0;
            };
            nextJourneys.sort((a, b) => timeOf(a) - timeOf(b));
            setJourneys(current => {
                if (!append) return nextJourneys;
                const combined = direction === 'previous' ? [...nextJourneys, ...current] : [...current, ...nextJourneys];
                const seen = new Set();
                return combined.filter(journey => {
                    const key = `${journey.legs?.[0]?.origin?.departureTimePlanned || ''}-${journey.legs?.[journey.legs.length - 1]?.destination?.arrivalTimePlanned || ''}`;
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
            });
            if (direction === 'next' && nextJourneys.length) setHasPrevious(true);
            if (direction === 'previous' && nextJourneys.length) setHasPrevious(true);
        } catch { setError('Could not plan this trip. Check the TfNSW server key and try again.'); }
        finally { setLoading(false); setLoadingDirection(null); }
    };

    const swapStops = () => {
        const nextOrigin = destination;
        const nextDestination = origin;
        setOrigin(nextOrigin);
        setDestination(nextDestination);
        setError('');
        setHasPrevious(false);
        if (nextOrigin && nextDestination && hasSearched) {
            plan(when, 'next', nextOrigin, nextDestination);
        } else {
            setJourneys([]);
            setHasSearched(false);
        }
    };

    const pageLater = () => {
        const lastJourney = journeys[journeys.length - 1];
        const pageTime = timeMode === 'arrive'
            ? lastJourney?.legs?.[lastJourney.legs.length - 1]?.destination?.arrivalTimePlanned
            : lastJourney?.legs?.[0]?.origin?.departureTimePlanned;
        const next = pageTime ? new Date(new Date(pageTime).getTime() + 60000) : new Date(new Date(when).getTime() + 30 * 60000);
        const value = localDateTime(next);
        setWhen(value); plan(value, 'next', origin, destination, true);
    };
    const pageEarlier = () => {
        const firstJourney = journeys[0];
        const pageTime = timeMode === 'arrive'
            ? firstJourney?.legs?.[firstJourney.legs.length - 1]?.destination?.arrivalTimePlanned
            : firstJourney?.legs?.[0]?.origin?.departureTimePlanned;
        const previous = pageTime ? new Date(new Date(pageTime).getTime() - 30 * 60000) : new Date(new Date(when).getTime() - 30 * 60000);
        const value = localDateTime(previous);
        setWhen(value); plan(value, 'previous', origin, destination, true);
    };
    const canPlan = Boolean(origin && destination);

    return <div className="mx-auto max-w-5xl space-y-5 p-4 pb-28 md:p-8">
        <header><h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1><p className="mt-1 text-sm text-zinc-500">Plan a journey across NSW public transport.</p></header>
        <section className="rounded-2xl border border-m-line bg-m-card p-4 md:p-6">
            <div className="grid items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <StopSearch label="From" value={origin} onChange={value => { setOrigin(value); setJourneys([]); setHasSearched(false); setHasPrevious(false); }} placeholder="Search a station or stop" />
                <div className="flex justify-center lg:pb-1">
                    <button
                        type="button"
                        onClick={swapStops}
                        disabled={!origin && !destination}
                        aria-label="Swap origin and destination"
                        title="Swap origin and destination"
                        className="grid h-9 w-9 place-items-center rounded-full border border-m-line bg-m-panel text-zinc-500 transition-colors hover:border-accent/40 hover:text-zinc-900 disabled:opacity-40 dark:hover:text-white"
                    >
                        <SwapIcon size={15} className="rotate-90 lg:rotate-0" />
                    </button>
                </div>
                <StopSearch label="To" value={destination} onChange={value => { setDestination(value); setJourneys([]); setHasSearched(false); setHasPrevious(false); }} placeholder="Search a destination" />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-m-line pt-4">
                <div className="flex flex-wrap items-center gap-2.5">
                    <div role="group" aria-label="Time preference" className="inline-flex rounded-xl border border-m-line bg-m-panel p-0.5">
                        <button type="button" aria-pressed={timeMode === 'depart'} onClick={() => setTimeMode('depart')} className={`rounded-[10px] px-3 py-1.5 text-xs transition-colors ${timeMode === 'depart' ? 'bg-m-card font-medium text-zinc-900 shadow-sm dark:text-white' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}>Leave at</button>
                        <button type="button" aria-pressed={timeMode === 'arrive'} onClick={() => setTimeMode('arrive')} className={`rounded-[10px] px-3 py-1.5 text-xs transition-colors ${timeMode === 'arrive' ? 'bg-m-card font-medium text-zinc-900 shadow-sm dark:text-white' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}>Arrive by</button>
                    </div>
                    <label className="flex h-9 items-center gap-2 rounded-xl border border-m-line bg-m-panel px-3 text-xs text-zinc-600 focus-within:border-accent/60 dark:text-zinc-300">
                        <Clock size={13} className="shrink-0 text-zinc-400" />
                        <input data-bare aria-label={timeMode === 'arrive' ? 'Trip arrival time' : 'Trip departure time'} type="datetime-local" value={when} onChange={event => setWhen(event.target.value)} className="bg-transparent text-zinc-800 outline-none dark:text-zinc-200" />
                    </label>
                </div>
                <button type="button" onClick={() => plan()} disabled={!canPlan || loading} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast disabled:opacity-40">{loading && !journeys.length && <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-current/30 border-t-current animate-spin" />}{loading && !journeys.length ? 'Finding trips…' : 'Find trips'}</button>
            </div>
        </section>

        {savedTrips.length > 0 && <div className="flex flex-wrap items-center gap-2" aria-label="Saved and recent journeys">
            {savedTrips.map(trip => <div key={trip.id} className="inline-flex max-w-full items-center gap-1 rounded-full border border-m-line bg-m-card py-1 pl-2.5 pr-1.5 text-xs text-zinc-700 dark:text-zinc-200">
                <button
                    type="button"
                    onClick={() => togglePinTrip(trip.id)}
                    aria-label={trip.pinned ? 'Unpin journey' : 'Pin journey'}
                    title={trip.pinned ? 'Unpin' : 'Pin'}
                    className={`shrink-0 transition-colors ${trip.pinned ? 'text-amber-500' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}
                >
                    <Star size={12} fill={trip.pinned ? 'currentColor' : 'none'} />
                </button>
                <button
                    type="button"
                    onClick={() => { setOrigin(trip.origin); setDestination(trip.destination); plan(when, 'next', trip.origin, trip.destination); }}
                    className="truncate font-medium hover:text-accent"
                >
                    {trip.origin.name} → {trip.destination.name}
                </button>
                <button
                    type="button"
                    onClick={() => removeSavedTrip(trip.id)}
                    aria-label="Remove saved journey"
                    className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-zinc-900/[0.06] hover:text-zinc-700 dark:hover:bg-white/[0.08] dark:hover:text-zinc-200"
                >
                    <X size={11} />
                </button>
            </div>)}
        </div>}

        {error && <p role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
        {journeys.length > 0 && <section aria-label="Trip results" className="space-y-3">
            <div className="flex items-center justify-between gap-3 px-1">
                <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                    {timeMode === 'arrive' ? 'Recommended arrivals' : 'Next departures'} <span className="ml-1 font-normal text-zinc-400">({journeys.length})</span>
                </h2>
                <button type="button" onClick={pageEarlier} disabled={!hasPrevious || loading} className="inline-flex items-center gap-2 rounded-full border border-m-line px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-m-panel disabled:opacity-40 dark:text-zinc-300">{loadingDirection === 'previous' && <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" />}← Earlier</button>
            </div>
            <div className="space-y-2">{journeys.map((journey, index) => <JourneyRow key={`${index}-${journey.legs?.[0]?.origin?.departureTimePlanned}`} journey={journey} onClick={() => setSelectedJourney(journey)} />)}</div>
            <div className="flex justify-center pt-1"><button type="button" onClick={pageLater} disabled={loading || journeys.length < 1} className="inline-flex items-center gap-2 rounded-full border border-m-line px-5 py-2 text-xs font-medium text-zinc-600 hover:bg-m-panel disabled:opacity-40 dark:text-zinc-300">{loadingDirection === 'next' && journeys.length > 0 && <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" />}{loading && loadingDirection === 'next' ? 'Loading…' : 'Later →'}</button></div>
        </section>}
        {loading && journeys.length === 0 && <div className="flex min-h-32 items-center justify-center" role="status" aria-label="Finding trips"><span className="h-7 w-7 rounded-full border-[3px] border-accent/25 border-t-accent animate-spin" /></div>}
        {!loading && !error && hasSearched && journeys.length === 0 && canPlan && <p className="text-sm text-zinc-500">No journey options found. Try different stops or departure time.</p>}
        <JourneySheet journey={selectedJourney} onClose={() => setSelectedJourney(null)} />
    </div>;
};

export default TransitView;
