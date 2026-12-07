import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowRightLeft, Bus, Clock3, MapPin, Search, Train } from 'lucide-react';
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
                                <MapPin size={14} className="shrink-0 text-zinc-400" /><span className="min-w-0 flex-1 truncate">{stop.name}</span><span className="text-[10px] text-zinc-400">{stop.type}</span>
                            </button>
                        )) : <p className="px-3 py-2.5 text-xs text-zinc-500">No matching stops.</p>}
                </div>
            )}
        </div>
    );
};

const timeAtStop = (value) => value ? new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : null;
const minutes = (seconds = 0) => Math.max(1, Math.round(Number(seconds) / 60));

const JourneyCard = ({ journey, index }) => {
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    return (
        <article className="rounded-2xl border border-m-line bg-m-card p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-m-line pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
                    <span>{timeAtStop(first?.origin?.departureTimePlanned)}</span><span className="text-zinc-400">→</span><span>{timeAtStop(last?.destination?.arrivalTimePlanned)}</span>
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
            <div className="mt-3 text-[11px] text-zinc-400">Option {index + 1}{journey.isAdditional ? ' · additional route' : ''}</div>
        </article>
    );
};

const TransitView = () => {
    const [origin, setOrigin] = useState(null);
    const [destination, setDestination] = useState(null);
    const [journeys, setJourneys] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const plan = async () => {
        if (!origin || !destination) return;
        setLoading(true);
        setError('');
        setJourneys([]);
        try {
            const result = await planTransitTrip(origin.id, destination.id);
            setJourneys(Array.isArray(result.journeys) ? result.journeys : []);
        } catch {
            setError('Could not plan this trip. Check the TfNSW server key and try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 pb-28 md:p-8">
            <header>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">Getting around</div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Plan a public transport trip.</p>
            </header>

            <section className="rounded-2xl border border-m-line bg-m-card p-4 md:p-5">
                <div className="grid items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]">
                    <StopSearch label="From" value={origin} onChange={setOrigin} placeholder="Search a station or stop" />
                    <ArrowDown className="hidden lg:block mb-3 text-zinc-400" size={17} />
                    <StopSearch label="To" value={destination} onChange={setDestination} placeholder="Search a destination" />
                    <button onClick={plan} disabled={!origin || !destination || loading} className="h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast disabled:opacity-40">
                        {loading ? 'Planning…' : 'Plan trip'}
                    </button>
                </div>
            </section>

            {error && <p role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
            {journeys.length > 0 && <div className="grid gap-3 xl:grid-cols-2">{journeys.map((journey, index) => <JourneyCard key={`${index}-${journey.legs?.[0]?.origin?.id}`} journey={journey} index={index} />)}</div>}
            {!loading && !error && journeys.length === 0 && origin && destination && <p className="text-sm text-zinc-500">No journey options found. Try different stops.</p>}
        </div>
    );
};

export default TransitView;
