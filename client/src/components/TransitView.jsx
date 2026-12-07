import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowRightLeft, Bus, Clock3, MapPin, Train } from 'lucide-react';
import { planTransitTrip, fetchTransitStops } from '../services/api';

const StopSearch = ({ label, value, onChange, placeholder }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (query.trim().length < 2) {
            setResults([]);
            setError(false);
            return;
        }
        let active = true;
        const timer = setTimeout(async () => {
            setLoading(true);
            setError(false);
            try {
                const matches = await fetchTransitStops(query.trim());
                if (active) setResults(Array.isArray(matches) ? matches.slice(0, 5) : []);
            } catch {
                if (active) setError(true);
            } finally {
                if (active) setLoading(false);
            }
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    return (
        <div className="min-w-0">
            <label className="mb-2 block text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-400">{label}</label>
            <div className={`flex h-11 items-center gap-2 rounded-xl border px-3 ${value ? 'border-accent/40 bg-accent/[0.04]' : 'border-m-line bg-m-panel'}`}>
                <MapPin size={15} className="shrink-0 text-zinc-400" />
                <input value={value?.name || query} onChange={event => { onChange(null); setQuery(event.target.value); }} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white" />
                {loading && <span className="text-[11px] text-zinc-400">Searching…</span>}
            </div>
            {query.length >= 2 && !value && (error || results.length > 0 || (!loading && !error)) && (
                <div className="mt-2 overflow-hidden rounded-xl border border-m-line bg-m-card shadow-sm">
                    {error ? <p className="px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">Stop search unavailable. Check the TfNSW server key and try again.</p>
                        : results.length ? results.map(stop => (
                            <button key={stop.id} type="button" onClick={() => { onChange(stop); setQuery(''); setResults([]); }} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] text-zinc-700 hover:bg-zinc-900/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.05]">
                                <MapPin size={14} className="shrink-0 text-zinc-400" /><span className="min-w-0 flex-1 truncate">{stop.name}</span><span className="text-[10px] capitalize text-zinc-400">{{station:'Station',stop:'Stop',poi:'Place'}[stop.type] || stop.type}</span>
                            </button>
                        )) : <p className="px-3 py-2.5 text-xs text-zinc-500">No matching stops.</p>}
                </div>
            )}
        </div>
    );
};

const timeAtStop = (value) => value ? new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : null;
const minutes = (seconds = 0) => Math.max(1, Math.round(Number(seconds) / 60));
const timeUntil = value => {
    if (!value) return '';
    const n = Math.round((new Date(value).getTime() - Date.now()) / 60000);
    return n >= 0 ? `in ${n} minutes` : `${Math.abs(n)} minutes ago`;
};

const JourneyCard = ({ journey, index }) => {
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    return (
        <details className="group rounded-2xl border border-m-line bg-m-card p-4 md:p-5">
            <summary className="cursor-pointer list-none">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-m-line pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
                    <span>{timeAtStop(first?.origin?.departureTimePlanned)}</span><span className="text-zinc-400">→</span><span>{timeAtStop(last?.destination?.arrivalTimePlanned)}</span><span className="ml-2 text-xs font-normal text-accent">{timeUntil(first?.origin?.departureTimePlanned)}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1"><Clock3 size={13} />{minutes(duration)} min</span>
                    <span className="inline-flex items-center gap-1"><ArrowRightLeft size={13} />{journey.interchanges || 0} changes</span>
                </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {legs.map((leg, legIndex) => {
                    const mode = leg.transportation?.product?.name || leg.transportation?.name || 'Walk';
                    const route = leg.transportation?.number || leg.transportation?.disassembledName;
                    const Icon = /bus/i.test(mode) ? Bus : Train;
                    return <div key={`${legIndex}-${leg.origin?.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border border-m-line bg-m-panel p-3">
                        <Icon size={16} className="shrink-0 text-zinc-400" />
                        <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-medium text-zinc-800 dark:text-zinc-200">{route || mode}</div><div className="truncate text-[11px] text-zinc-500">to {leg.destination?.disassembledName || leg.destination?.name || 'Next stop'}</div></div>
                        <span className="shrink-0 text-xs tabular-nums text-zinc-500">{minutes(leg.duration)}m</span>
                    </div>;
                })}
            </div>
            <div className="mt-3 flex justify-between text-[11px] text-zinc-400"><span>Option {index + 1}{journey.isAdditional ? ' · additional route' : ''}</span><span>View stops and platforms</span></div>
            </summary>
            <div className="mt-4 border-t border-m-line pt-3">
                {legs.map((leg, legIndex) => <div key={`stops-${legIndex}`} className="mb-4 last:mb-0">
                    <div className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">{leg.transportation?.number || leg.transportation?.name || 'Walk'}{leg.platform ? ` · Platform ${leg.platform.replace(/^Platform /i, '')}` : ''}</div>
                    <ol className="ml-2 border-l border-accent/30 pl-4">
                        {(leg.stopSequence || []).map((stop, stopIndex) => <li key={`${stop.id}-${stopIndex}`} className="relative flex justify-between gap-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                            <span className="absolute -left-[21px] top-2.5 h-2 w-2 rounded-full bg-accent/60" />
                            <span className="min-w-0 truncate">{stop.disassembledName || stop.name}{stop.platform ? ` · ${stop.platform}` : ''}</span>
                            <span className="shrink-0 tabular-nums text-zinc-400">{timeAtStop(stop.departureTimePlanned || stop.arrivalTimePlanned)}</span>
                        </li>)}
                    </ol>
                </div>)}
            </div>
        </details>
    );
};

const TransitView = () => {
    const [origin, setOrigin] = useState(null);
    const [destination, setDestination] = useState(null);
    const [journeys, setJourneys] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [when, setWhen] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    });

    const plan = async (time = when) => {
        if (!origin || !destination) return;
        setLoading(true);
        setError('');
        setJourneys([]);
        try {
            const result = await planTransitTrip(origin.id, destination.id, new Date(time).toISOString());
            setJourneys(Array.isArray(result.journeys) ? result.journeys : []);
        } catch {
            setError('Could not plan this trip. Check the TfNSW server key and try again.');
        } finally {
            setLoading(false);
        }
    };
    const shiftWhen = amount => {
        const d = new Date(when);
        d.setMinutes(d.getMinutes() + amount);
        const next = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
        setWhen(next);
        plan(next);
    };

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 pb-28 md:p-8">
            <header>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1>
            </header>

            <section className="rounded-2xl border border-m-line bg-m-card p-4 md:p-6">
                <div className="grid items-end gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                    <StopSearch label="From" value={origin} onChange={setOrigin} placeholder="Search a station or stop" />
                    <ArrowDown className="hidden lg:block mb-3 text-zinc-400" size={17} />
                    <StopSearch label="To" value={destination} onChange={setDestination} placeholder="Search a destination" />
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-m-line pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <button onClick={() => shiftWhen(-30)} disabled={!origin || !destination || loading} className="rounded-full border border-m-line px-3 py-2 text-xs text-zinc-600 disabled:opacity-40 hover:bg-m-panel dark:text-zinc-300">Earlier</button>
                        <label className="flex items-center gap-2 rounded-full border border-m-line px-3 py-1.5 text-xs text-zinc-500">Leaving at <input aria-label="Trip departure time" type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} className="bg-transparent text-zinc-800 outline-none dark:text-zinc-200" /></label>
                        <button onClick={() => shiftWhen(30)} disabled={!origin || !destination || loading} className="rounded-full border border-m-line px-3 py-2 text-xs text-zinc-600 disabled:opacity-40 hover:bg-m-panel dark:text-zinc-300">Later</button>
                    </div>
                    <button onClick={plan} disabled={!origin || !destination || loading} className="h-10 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast disabled:opacity-40">{loading ? 'Planning…' : 'Find trips'}</button>
                </div>
            </section>

            {error && <p role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
            {journeys.length > 0 && <div className="grid gap-3 xl:grid-cols-2">{journeys.map((journey, index) => <JourneyCard key={`${index}-${journey.legs?.[0]?.origin?.id}`} journey={journey} index={index} />)}</div>}
            {!loading && !error && journeys.length === 0 && origin && destination && <p className="text-sm text-zinc-500">No journey options found. Try different stops.</p>}
        </div>
    );
};

export default TransitView;
