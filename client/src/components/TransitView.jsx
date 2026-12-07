import React from 'react';
import TransitDepartures from './TransitDepartures';

const TransitView = () => (
    <div className="mx-auto max-w-3xl space-y-6 p-4 pb-28 md:p-8">
        <header>
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">Getting around</div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Upcoming departures near your stop.</p>
        </header>
        <TransitDepartures />
    </div>
);

export default TransitView;
