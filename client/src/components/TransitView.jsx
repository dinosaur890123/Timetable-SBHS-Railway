import React, { useState } from 'react';
import { Clock, Star, X } from 'lucide-react';
import { planTransitTrip } from '../services/api';
import { StopSearch } from './transit/TransitStopSearch';
import { JourneyRow, JourneySheet } from './transit/TransitJourney';
import { SwapIcon } from './transit/TransitIcons';
import { localDateTime, loadSavedTrips, persistSavedTrips } from './transit/transitUtils';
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

    return <div className="mx-auto max-w-5xl space-y-5 p-4 pb-28 md:p-8">
        <header><h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Transit</h1><p className="mt-1 text-sm text-zinc-500">Plan a journey across NSW public transport.</p></header>
        <section className="rounded-2xl border border-m-line bg-m-card p-4 md:p-6">
            <div className="grid items-end gap-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-3">
                <StopSearch label="From" value={origin} onChange={value => { setOrigin(value); setJourneys([]); setHasSearched(false); setHasPrevious(false); }} placeholder="Search a station or stop" />
                <div className="-my-1 flex justify-center lg:my-0 lg:pb-1">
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
                <button type="button" onClick={() => plan()} disabled={!canPlan || loading} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast disabled:opacity-40 sm:w-auto">{loading && !journeys.length && <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-current/30 border-t-current animate-spin" />}{loading && !journeys.length ? 'Finding trips…' : 'Find trips'}</button>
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
