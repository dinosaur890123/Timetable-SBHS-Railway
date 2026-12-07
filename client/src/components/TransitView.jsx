import React, { useEffect, useState } from 'react';
import { Bus, MapPin, RefreshCw, Search, Train } from 'lucide-react';
import { fetchTransitDepartures, fetchTransitStops } from '../services/api';

const TransitView = () => {
    const [query, setQuery] = useState('Moore Park');
    const [stops, setStops] = useState([]);
    const [stop, setStop] = useState(null);
    const [departures, setDepartures] = useState([]);
    const [searching, setSearching] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (query.trim().length < 2) {
            setStops([]);
            return;
        }
        let active = true;
        const timer = setTimeout(async () => {
            setSearching(true);
            try {
                const result = await fetchTransitStops(query.trim());
                if (!active) return;
                setStops(result);
                if (!stop && query === 'Moore Park' && result.length) setStop(result[0]);
            } catch {
                if (active) setError('Stop search is unavailable.');
            } finally {
                if (active) setSearching(false);
            }
        }, 250);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    useEffect(() => {
        if (!stop) return;
        let active = true;
        setLoading(true);
        setError('');
        fetchTransitDepartures(stop.id, stop.name)
            .then(rows => { if (active) setDepartures(Array.isArray(rows) ? rows : []); })
            .catch(() => { if (active) setError('Departures are unavailable right now.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [stop]);

    const refresh = () => {
        if (!stop) return;
        setLoading(true);
        fetchTransitDepartures(stop.id, stop.name)
            .then(rows => { setDepartures(Array.isArray(rows) ? rows : []); setError(''); })
            .catch(() => setError('Departures are unavailable right now.'))
            .finally(() => setLoading(false));
    };

    return (
        <div className="mx-auto max-w-7xl space-y-6 p-4 pb-28 md:p-8">
            <header>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">Getting around</div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Find a stop to see upcoming departures.</p>
            </header>

            <div className="grid gap-5 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.4fr)]">
                <section className="rounded-2xl border border-m-line bg-m-card p-4 md:p-5">
                    <label htmlFor="transit-stop-search" className="mb-2 block text-[13px] font-medium text-zinc-700 dark:text-zinc-300">Search stops</label>
                    <div className="flex h-11 items-center gap-2 rounded-xl border border-m-line bg-m-panel px-3 focus-within:border-accent">
                        <Search size={16} className="shrink-0 text-zinc-400" />
                        <input id="transit-stop-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Stop, station or suburb" className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white" />
                        {searching && <RefreshCw size={14} className="animate-spin text-zinc-400" />}
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                        {stops.map(result => {
                            const active = stop?.id === result.id;
                            return <button key={result.id} onClick={() => setStop(result)} className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-colors ${active ? 'border-accent/40 bg-accent/[0.06]' : 'border-m-line hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.04]'}`}>
                                <MapPin size={16} className={active ? 'shrink-0 text-accent' : 'shrink-0 text-zinc-400'} />
                                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-zinc-800 dark:text-zinc-200">{result.name}</span><span className="text-xs text-zinc-500">{result.type === 'station' ? 'Station' : 'Stop'}</span></span>
                            </button>;
                        })}
                        {!searching && query.trim().length >= 2 && stops.length === 0 && !error && <p className="py-3 text-sm text-zinc-500">No matching stops.</p>}
                    </div>
                </section>

                <section className="min-h-64 rounded-2xl border border-m-line bg-m-card p-4 md:p-5" aria-label="Departures">
                    <div className="flex items-center justify-between gap-3 border-b border-m-line pb-4">
                        <div className="min-w-0"><div className="text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-400">Departures</div><h2 className="mt-1 truncate text-lg font-semibold text-zinc-900 dark:text-white">{stop?.name || 'Choose a stop'}</h2></div>
                        <button onClick={refresh} disabled={!stop || loading} aria-label="Refresh departures" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-900/[0.05] disabled:opacity-40 dark:hover:bg-white/[0.06]"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
                    </div>
                    {error ? <p className="py-8 text-sm text-zinc-500">{error}</p>
                        : loading && departures.length === 0 ? <p className="py-8 text-sm text-zinc-500">Loading departures…</p>
                        : departures.length === 0 ? <p className="py-8 text-sm text-zinc-500">{stop ? 'No upcoming departures.' : 'Select a stop to get started.'}</p>
                        : <div className="grid gap-2 pt-4 sm:grid-cols-2">
                            {departures.slice(0, 10).map((item, index) => {
                                const Icon = item.type === 'Bus' ? Bus : Train;
                                return <article key={`${item.route}-${item.destination}-${index}`} className="flex min-w-0 items-center gap-3 rounded-xl border border-m-line bg-m-panel p-3">
                                    <Icon size={17} className="shrink-0 text-zinc-400" />
                                    <div className="min-w-0 flex-1"><div className="truncate text-[13px] text-zinc-700 dark:text-zinc-200"><strong>{item.route}</strong><span className="text-zinc-500"> · {item.destination}</span></div><div className="mt-0.5 text-[11px] text-zinc-400">{item.realtime ? 'Live estimate' : 'Scheduled'}</div></div>
                                    <div className="shrink-0 text-right"><div className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">{item.minutes}</div><div className="text-[10px] text-zinc-500">min</div></div>
                                </article>;
                            })}
                        </div>}
                </section>
            </div>
        </div>
    );
};

export default TransitView;
