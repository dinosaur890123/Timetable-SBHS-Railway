import React, { useEffect, useState } from 'react';
import { ArrowDown, Bus, MapPin, Train, X } from 'lucide-react';
import { planTransitTrip, fetchTransitStops } from '../services/api';

const localDateTime = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const StopSearch = ({ label, value, onChange, placeholder }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (query.trim().length < 2) { setResults([]); setError(false); return; }
        let active = true;
        const timer = setTimeout(async () => {
            setLoading(true); setError(false);
            try {
                const matches = await fetchTransitStops(query.trim());
                if (active) setResults(Array.isArray(matches) ? matches.slice(0, 5) : []);
            } catch { if (active) setError(true); }
            finally { if (active) setLoading(false); }
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    return <div className="min-w-0">
        <label className="mb-2 block text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-400">{label}</label>
        <div className={`flex h-11 items-center gap-2 rounded-xl border px-3 ${value ? 'border-accent/40 bg-accent/[0.04]' : 'border-m-line bg-m-panel'}`}>
            <MapPin size={15} className="shrink-0 text-zinc-400" />
            <input value={value?.name || query} onChange={event => { onChange(null); setQuery(event.target.value); }} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white" />
            {loading && <span className="text-[11px] text-zinc-400">Searching…</span>}
        </div>
        {query.length >= 2 && !value && (error || results.length > 0 || (!loading && !error)) && <div className="mt-2 overflow-hidden rounded-xl border border-m-line bg-m-card shadow-sm">
            {error ? <p className="px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">Stop search unavailable. Check the TfNSW server key and try again.</p>
                : results.length ? results.map(stop => <button key={stop.id} type="button" onClick={() => { onChange(stop); setQuery(''); setResults([]); }} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] text-zinc-700 hover:bg-zinc-900/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.05]">
                    <MapPin size={14} className="shrink-0 text-zinc-400" /><span className="min-w-0 flex-1 truncate">{stop.name}</span><span className="text-[10px] capitalize text-zinc-400">{{ station: 'Station', stop: 'Stop', poi: 'Place', point: 'Point' }[stop.type] || stop.type}</span>
                </button>) : <p className="px-3 py-2.5 text-xs text-zinc-500">No matching stops.</p>}
        </div>}
    </div>;
};

const timeAtStop = value => value ? new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '—';
const minutes = seconds => Math.max(1, Math.round((Number(seconds) || 0) / 60));
const routeColor = leg => {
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
    return n >= 0 ? `in ${n} minutes` : `${Math.abs(n)} minutes ago`;
};

const JourneyRow = ({ journey, onClick }) => {
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const departure = first?.origin?.departureTimePlanned;
    const arrival = last?.destination?.arrivalTimePlanned;
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    return <button type="button" onClick={onClick} className="group w-full rounded-2xl border border-m-line bg-m-card p-4 text-left transition-colors hover:border-accent/40 hover:bg-m-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:px-5">
        <div className="flex items-center gap-4 md:gap-6">
            <div className="w-[76px] shrink-0 rounded-xl bg-m-panel px-2 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wide text-zinc-400">Depart</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900 dark:text-white">{timeAtStop(departure)}</div>
                <div className="mt-1 text-[10px] text-accent">{timeUntil(departure)}</div>
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-zinc-900 dark:text-white">
                    <span>{timeAtStop(departure)}</span><span className="text-zinc-400">→</span><span>{timeAtStop(arrival)}</span>
                    <span className="text-xs font-normal text-zinc-500">{minutes(duration)} min</span>
                </div>
                <div className="mt-2 flex min-w-0 flex-wrap gap-2">
                    {legs.map((leg, legIndex) => {
                        const mode = leg.transportation?.product?.name || leg.transportation?.name || 'Walk';
                        const route = leg.transportation?.number || leg.transportation?.disassembledName || mode;
                        const Icon = /bus/i.test(mode) ? Bus : Train;
                        const color = routeColor(leg);
                        return <span key={`${legIndex}-${leg.origin?.id}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-white" style={{ backgroundColor: color }}><Icon size={13} className="shrink-0" /><span className="truncate font-semibold">{route}</span></span>;
                    })}
                </div>
            </div>
            <div className="hidden shrink-0 text-right sm:block"><div className="text-xs text-zinc-400">Arrive</div><div className="mt-1 text-sm font-medium tabular-nums text-zinc-800 dark:text-zinc-200">{timeAtStop(arrival)}</div></div>
            <span className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true">›</span>
        </div>
    </button>;
};

const JourneySheet = ({ journey, onClose }) => {
    useEffect(() => {
        const closeOnEscape = event => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [onClose]);
    if (!journey) return null;
    const legs = journey.legs || [];
    const first = legs[0];
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    return <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <section role="dialog" aria-modal="true" aria-label="Trip details" className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-m-line bg-m-card shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-4 border-b border-m-line px-5 py-4 sm:px-6">
                <div className="min-w-0"><div className="text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-400">Trip details</div><h2 className="mt-1 truncate text-lg font-semibold text-zinc-900 dark:text-white">{first?.origin?.disassembledName || first?.origin?.name || 'Departure'} <span className="text-zinc-400">→</span> {legs[legs.length - 1]?.destination?.disassembledName || legs[legs.length - 1]?.destination?.name || 'Arrival'}</h2><div className="mt-1 text-xs text-zinc-500">{timeAtStop(first?.origin?.departureTimePlanned)} to {timeAtStop(legs[legs.length - 1]?.destination?.arrivalTimePlanned)} · {minutes(duration)} min</div></div>
                <button type="button" aria-label="Close trip details" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-m-line text-zinc-500 hover:bg-m-panel"><X size={17} /></button>
            </div>
            <div className="overflow-y-auto px-5 py-4 sm:px-6">
                <div className="space-y-3">
                    {legs.map((leg, legIndex) => {
                        const mode = leg.transportation?.product?.name || leg.transportation?.name || 'Walk';
                        const route = leg.transportation?.number || leg.transportation?.disassembledName || mode;
                        const Icon = /bus/i.test(mode) ? Bus : Train;
                        const color = routeColor(leg);
                        const stops = (leg.stopSequence || []).filter(stop => stop.arrivalTimePlanned || stop.departureTimePlanned);
                        return <article key={`${legIndex}-${leg.origin?.id}`} className="overflow-hidden rounded-2xl border border-m-line bg-m-panel">
                            <div className="flex items-start gap-3 border-b border-m-line px-4 py-3">
                                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white" style={{ backgroundColor: color }}><Icon size={16} /></span>
                                <div className="min-w-0 flex-1"><div className="font-semibold text-zinc-900 dark:text-white">{route}</div>{leg.platform && <div className="mt-1 text-xs text-accent">Departing {leg.platform}</div>}</div>
                                <div className="shrink-0 text-right text-xs tabular-nums text-zinc-500">{timeAtStop(leg.origin?.departureTimePlanned)}<br />{minutes(leg.duration)} min</div>
                            </div>
                            {stops.length > 0 && <details className="group/stops border-t border-m-line px-4">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-xs font-medium text-zinc-600 marker:hidden dark:text-zinc-300">
                                    <span>Stopping at <span className="ml-1 font-normal text-zinc-400">{stops.length} stops</span></span>
                                    <span className="text-zinc-400 transition-transform group-open/stops:rotate-180" aria-hidden="true">⌄</span>
                                </summary>
                                <ol className="ml-1 pb-3">
                                    {stops.map((stop, stopIndex) => {
                                        const name = stop.disassembledName || stop.name || '';
                                        const platform = stop.platform || '';
                                        const platformSuffix = platform && !name.toLowerCase().includes(platform.toLowerCase()) ? ` · ${platform}` : '';
                                        const isFirst = stopIndex === 0;
                                        const isLast = stopIndex === stops.length - 1;
                                        return <li key={`${stop.id}-${stopIndex}`} className="relative grid min-h-9 grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-x-3 text-xs">
                                            <span className={`relative z-10 h-2 w-2 justify-self-center rounded-full ring-2 ring-m-panel ${isFirst || isLast ? 'bg-accent' : 'bg-zinc-400 dark:bg-zinc-500'}`} />
                                            {!isLast && <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-1/2 w-px bg-m-line" />}
                                            <span className={`min-w-0 truncate ${isFirst || isLast ? 'font-medium text-zinc-800 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-300'}`}>{name}{platformSuffix}</span>
                                            <span className="shrink-0 tabular-nums text-zinc-400">{timeAtStop(stop.departureTimePlanned || stop.arrivalTimePlanned)}</span>
                                        </li>;
                                    })}
                                </ol>
                            </details>}
                        </article>;
                    })}
                </div>
            </div>
        </section>
    </div>;
};

const TransitView = () => {
    const [origin, setOrigin] = useState(null);
    const [destination, setDestination] = useState(null);
    const [journeys, setJourneys] = useState([]);
    const [selectedJourney, setSelectedJourney] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hasPrevious, setHasPrevious] = useState(false);
    const [when, setWhen] = useState(() => localDateTime(new Date()));
    const [timeMode, setTimeMode] = useState('depart');

    const plan = async (time = when, direction = 'next') => {
        if (!origin || !destination) return;
        setLoading(true); setError(''); setJourneys([]); setSelectedJourney(null);
        try {
            const result = await planTransitTrip(origin.id, destination.id, new Date(time).toISOString(), timeMode === 'arrive');
            const nextJourneys = Array.isArray(result.journeys) ? result.journeys.slice(0, 6) : [];
            setJourneys(nextJourneys);
            if (direction === 'next' && nextJourneys.length) setHasPrevious(true);
            if (direction === 'previous' && nextJourneys.length) setHasPrevious(true);
        } catch { setError('Could not plan this trip. Check the TfNSW server key and try again.'); }
        finally { setLoading(false); }
    };

    const pageLater = () => {
        const lastJourney = journeys[journeys.length - 1];
        const pageTime = timeMode === 'arrive'
            ? lastJourney?.legs?.[lastJourney.legs.length - 1]?.destination?.arrivalTimePlanned
            : lastJourney?.legs?.[0]?.origin?.departureTimePlanned;
        const next = pageTime ? new Date(new Date(pageTime).getTime() + 60000) : new Date(new Date(when).getTime() + 30 * 60000);
        const value = localDateTime(next);
        setWhen(value); plan(value, 'next');
    };
    const pageEarlier = () => {
        const firstJourney = journeys[0];
        const pageTime = timeMode === 'arrive'
            ? firstJourney?.legs?.[firstJourney.legs.length - 1]?.destination?.arrivalTimePlanned
            : firstJourney?.legs?.[0]?.origin?.departureTimePlanned;
        const previous = pageTime ? new Date(new Date(pageTime).getTime() - 30 * 60000) : new Date(new Date(when).getTime() - 30 * 60000);
        const value = localDateTime(previous);
        setWhen(value); plan(value, 'previous');
    };
    const canPlan = Boolean(origin && destination);

    return <div className="mx-auto max-w-5xl space-y-5 p-4 pb-28 md:p-8">
        <header><h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1><p className="mt-1 text-sm text-zinc-500">Plan a journey across NSW public transport.</p></header>
        <section className="rounded-2xl border border-m-line bg-m-card p-4 md:p-6">
            <div className="grid items-end gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <StopSearch label="From" value={origin} onChange={value => { setOrigin(value); setJourneys([]); }} placeholder="Search a station or stop" />
                <ArrowDown className="mb-3 hidden text-zinc-400 lg:block" size={17} />
                <StopSearch label="To" value={destination} onChange={value => { setDestination(value); setJourneys([]); }} placeholder="Search a destination" />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-m-line pt-4">
                <div className="flex flex-wrap items-center gap-3">
                    <div role="group" aria-label="Time preference" className="inline-flex rounded-lg border border-m-line p-0.5">
                        <button type="button" aria-pressed={timeMode === 'depart'} onClick={() => setTimeMode('depart')} className={`rounded-md px-3 py-1.5 text-xs ${timeMode === 'depart' ? 'bg-m-panel font-medium text-zinc-900 dark:text-white' : 'text-zinc-500'}`}>Leave at</button>
                        <button type="button" aria-pressed={timeMode === 'arrive'} onClick={() => setTimeMode('arrive')} className={`rounded-md px-3 py-1.5 text-xs ${timeMode === 'arrive' ? 'bg-m-panel font-medium text-zinc-900 dark:text-white' : 'text-zinc-500'}`}>Arrive by</button>
                    </div>
                    <label className="flex items-center gap-2 rounded-full border border-m-line px-3 py-1.5 text-xs text-zinc-500">{timeMode === 'arrive' ? 'Arrive by' : 'Leaving at'} <input aria-label={timeMode === 'arrive' ? 'Trip arrival time' : 'Trip departure time'} type="datetime-local" value={when} onChange={event => setWhen(event.target.value)} className="bg-transparent text-zinc-800 outline-none dark:text-zinc-200" /></label>
                </div>
                <button onClick={() => plan()} disabled={!canPlan || loading} className="h-10 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast disabled:opacity-40">{loading ? 'Planning…' : 'Find trips'}</button>
            </div>
        </section>

        {error && <p role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
        {journeys.length > 0 && <section aria-label="Trip results" className="space-y-3">
            <div className="flex items-center justify-between gap-3 px-1"><h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Next departures <span className="ml-1 font-normal text-zinc-400">({journeys.length})</span></h2><button type="button" onClick={pageEarlier} disabled={!hasPrevious || loading} className="rounded-full border border-m-line px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-m-panel disabled:opacity-40 dark:text-zinc-300">← Earlier</button></div>
            <div className="space-y-2">{journeys.map((journey, index) => <JourneyRow key={`${index}-${journey.legs?.[0]?.origin?.departureTimePlanned}`} journey={journey} onClick={() => setSelectedJourney(journey)} />)}</div>
            <div className="flex justify-center pt-1"><button type="button" onClick={pageLater} disabled={loading || journeys.length < 1} className="rounded-full border border-m-line px-5 py-2 text-xs font-medium text-zinc-600 hover:bg-m-panel disabled:opacity-40 dark:text-zinc-300">{loading ? 'Loading…' : 'Later →'}</button></div>
        </section>}
        {loading && journeys.length === 0 && <div className="space-y-2" aria-label="Loading trips"><div className="h-[88px] animate-pulse rounded-2xl bg-m-panel" /><div className="h-[88px] animate-pulse rounded-2xl bg-m-panel" /></div>}
        {!loading && !error && journeys.length === 0 && canPlan && <p className="text-sm text-zinc-500">No journey options found. Try different stops or departure time.</p>}
        <JourneySheet journey={selectedJourney} onClose={() => setSelectedJourney(null)} />
    </div>;
};

export default TransitView;
