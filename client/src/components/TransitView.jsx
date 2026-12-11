import React, { useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Star, X } from 'lucide-react';
import { planTransitTrip } from '../services/api';
import { StopSearch } from './transit/TransitStopSearch';
import { JourneyRow, JourneySheet } from './transit/TransitJourney';
import { localDateTime, loadSavedTrips, persistSavedTrips } from './transit/transitUtils';

const TIME_MODES = [
    { id: 'depart', label: 'Leave at' },
    { id: 'arrive', label: 'Arrive by' }
];

const BUTTON_QUIET = 'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-m-line bg-m-card px-3 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-zinc-900/[0.03] hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-white/[0.04] dark:hover:text-white';

const Spinner = () => (
    <span aria-hidden="true" className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-current/30 border-t-current" />
);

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
        const lastJourney = journeys[journeys.length - 1];
        const pageTime = timeMode === 'arrive'
            ? firstJourney?.legs?.[firstJourney.legs.length - 1]?.destination?.arrivalTimePlanned
            : firstJourney?.legs?.[0]?.origin?.departureTimePlanned;
        const lastPageTime = timeMode === 'arrive'
            ? lastJourney?.legs?.[lastJourney.legs.length - 1]?.destination?.arrivalTimePlanned
            : lastJourney?.legs?.[0]?.origin?.departureTimePlanned;
        const pageSpan = pageTime && lastPageTime
            ? Math.max(30 * 60000, new Date(lastPageTime).getTime() - new Date(pageTime).getTime())
            : 30 * 60000;
        const previous = pageTime ? new Date(new Date(pageTime).getTime() - pageSpan - 60000) : new Date(new Date(when).getTime() - 30 * 60000);
        const value = localDateTime(previous);
        setWhen(value); plan(value, 'previous', origin, destination, true);
    };
    const canPlan = Boolean(origin && destination);
    const clearResults = () => { setJourneys([]); setHasSearched(false); setHasPrevious(false); setError(''); };

    return <div className="mx-auto max-w-3xl space-y-5 pb-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
        <header className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-zinc-900 dark:text-white">Transit</h1>
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">Plan a journey across NSW public transport.</p>
        </header>

        <section className="rounded-2xl border border-m-line bg-m-card p-4 sm:p-5">
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-end">
                <StopSearch label="From" value={origin} onChange={value => { setOrigin(value); clearResults(); }} placeholder="Search a station or stop" />
                <div className="-my-2 flex justify-center lg:my-0 lg:pb-0.5">
                    <button
                        type="button"
                        onClick={swapStops}
                        disabled={!origin && !destination}
                        aria-label="Swap origin and destination"
                        title="Swap origin and destination"
                        className="grid h-9 w-9 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-900/[0.05] hover:text-zinc-900 disabled:opacity-40 dark:hover:bg-white/[0.06] dark:hover:text-white"
                    >
                        <ArrowUpDown size={15} strokeWidth={1.8} className="rotate-90 lg:rotate-0" />
                    </button>
                </div>
                <StopSearch label="To" value={destination} onChange={value => { setDestination(value); clearResults(); }} placeholder="Search a destination" />
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-m-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                    <div role="group" aria-label="Time preference" className="paper-toggle-track inline-flex p-0.5 rounded-lg bg-zinc-900/[0.05] dark:bg-white/[0.06]">
                        {TIME_MODES.map(mode => {
                            const active = timeMode === mode.id;
                            return <button
                                key={mode.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setTimeMode(mode.id)}
                                className={`h-8 rounded-md px-3 text-[13px] font-medium transition-colors ${active ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgb(0_0_0/0.05)] dark:bg-white/[0.12] dark:text-white' : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'}`}
                            >
                                {mode.label}
                            </button>;
                        })}
                    </div>
                    <label className="flex h-9 items-center rounded-lg border border-m-line bg-m-panel pl-2.5 pr-1.5 text-[13px] transition-colors focus-within:border-accent/60">
                        <input
                            data-bare
                            aria-label={timeMode === 'arrive' ? 'Trip arrival time' : 'Trip departure time'}
                            type="datetime-local"
                            value={when}
                            onChange={event => setWhen(event.target.value)}
                            className="bg-transparent font-mono text-[12px] tabular-nums text-zinc-700 outline-none dark:text-zinc-200"
                        />
                    </label>
                </div>
                <button
                    type="button"
                    onClick={() => plan()}
                    disabled={!canPlan || loading}
                    className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-40 sm:w-auto"
                >
                    {loading && !journeys.length ? <><Spinner /> Finding trips</> : 'Find trips'}
                </button>
            </div>
        </section>

        {savedTrips.length > 0 && <section className="space-y-2" aria-label="Saved journeys">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500">Saved trips</h2>
            <div className="flex flex-wrap gap-1.5">
                {savedTrips.map(trip => <div key={trip.id} className="inline-flex h-8 max-w-full items-center rounded-lg border border-m-line bg-m-card pl-1 pr-1">
                    <button
                        type="button"
                        onClick={() => togglePinTrip(trip.id)}
                        aria-label={trip.pinned ? `Unpin ${trip.origin.name} to ${trip.destination.name}` : `Pin ${trip.origin.name} to ${trip.destination.name}`}
                        title={trip.pinned ? 'Unpin trip' : 'Pin trip'}
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors ${trip.pinned ? 'text-accent' : 'text-zinc-300 hover:text-zinc-500 dark:text-zinc-600 dark:hover:text-zinc-400'}`}
                    >
                        <Star size={12} strokeWidth={1.8} fill={trip.pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                        type="button"
                        onClick={() => { setOrigin(trip.origin); setDestination(trip.destination); plan(when, 'next', trip.origin, trip.destination); }}
                        className="min-w-0 truncate px-1.5 text-[13px] text-zinc-700 transition-colors hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white"
                    >
                        {trip.origin.name} <span className="text-zinc-400">→</span> {trip.destination.name}
                    </button>
                    <button
                        type="button"
                        onClick={() => removeSavedTrip(trip.id)}
                        aria-label={`Remove ${trip.origin.name} to ${trip.destination.name}`}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-900/[0.05] hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
                    >
                        <X size={12} />
                    </button>
                </div>)}
            </div>
        </section>}

        {error && <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-m-line bg-m-card px-4 py-3 text-[13px] text-zinc-600 dark:text-zinc-300">
            <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
            {error}
        </p>}

        {journeys.length > 0 && <section aria-label="Trip results" className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-medium text-zinc-900 dark:text-white">
                    {timeMode === 'arrive' ? 'Arriving by' : 'Next departures'}
                    <span className="ml-2 text-[13px] font-normal tabular-nums text-zinc-400">{journeys.length}</span>
                </h2>
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500">Sydney time</span>
            </div>
            <div className="space-y-2">
                {journeys.map((journey, index) => <JourneyRow key={`${index}-${journey.legs?.[0]?.origin?.departureTimePlanned}`} journey={journey} onClick={() => setSelectedJourney(journey)} />)}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
                <button type="button" onClick={pageEarlier} disabled={!hasPrevious || loading} className={BUTTON_QUIET}>
                    {loadingDirection === 'previous' ? <Spinner /> : <ChevronLeft size={14} strokeWidth={1.8} />}
                    Earlier
                </button>
                <button type="button" onClick={pageLater} disabled={loading || journeys.length < 1} className={BUTTON_QUIET}>
                    Later
                    {loadingDirection === 'next' ? <Spinner /> : <ChevronRight size={14} strokeWidth={1.8} />}
                </button>
            </div>
        </section>}

        {loading && journeys.length === 0 && <div className="space-y-2" role="status" aria-label="Finding trips">
            {[0, 1, 2].map(index => <div key={index} className="h-[78px] rounded-xl bg-zinc-900/[0.05] animate-pulse-subtle dark:bg-white/[0.06]" />)}
        </div>}

        {!loading && !error && hasSearched && journeys.length === 0 && canPlan && <p className="py-10 text-center text-sm text-zinc-400">
            No trips found. Try another stop or time.
        </p>}

        <JourneySheet journey={selectedJourney} onClose={() => setSelectedJourney(null)} />
    </div>;
};

export default TransitView;
