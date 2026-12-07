import React, { useCallback, useEffect, useState } from 'react';
import { Bus, RefreshCw, Train } from 'lucide-react';
import { fetchTransitDepartures } from '../services/api';

const TransitDepartures = () => {
    const [departures, setDepartures] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await fetchTransitDepartures();
            setDepartures(Array.isArray(rows) ? rows : []);
            setError(false);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    return (
        <section className="max-w-xl rounded-2xl border border-m-line bg-m-card p-4 shadow-sm" aria-label="Transit departures">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Moore Park Light Rail</h2>
                    <p className="mt-0.5 text-xs text-zinc-500">Upcoming departures · TfNSW</p>
                </div>
                <button onClick={refresh} disabled={loading} aria-label="Refresh departures" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-900/5 disabled:opacity-50 dark:hover:bg-white/5">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                </button>
            </div>
            {loading && departures.length === 0 ? <p className="mt-4 text-sm text-zinc-500">Loading…</p>
                : error && departures.length === 0 ? <p className="mt-4 text-sm text-zinc-500">Departures unavailable.</p>
                : departures.length === 0 ? <p className="mt-4 text-sm text-zinc-500">No upcoming departures.</p>
                : <div className="mt-3 divide-y divide-m-line">
                    {departures.slice(0, 5).map((item, index) => {
                        const Icon = item.type === 'Bus' ? Bus : Train;
                        return <div key={`${item.route}-${index}`} className="flex items-center gap-3 py-2 text-sm">
                            <Icon size={16} className="text-zinc-400" />
                            <span className="min-w-0 flex-1 truncate text-zinc-700 dark:text-zinc-300"><strong>{item.route}</strong> · {item.destination}</span>
                            <span className="shrink-0 font-semibold tabular-nums text-zinc-900 dark:text-white">{item.minutes} min</span>
                        </div>;
                    })}
                </div>}
        </section>
    );
};

export default TransitDepartures;
