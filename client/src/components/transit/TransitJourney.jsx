import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronDown, ChevronRight, X } from 'lucide-react';
import { ModeIcon, WalkIcon } from './TransitIcons';
import { cleanStopName, departureStatus, dottedTrackStyle, formatDuration, isWalkLeg, routeColor, statusToneClass, timeAtStop, timeUntil, totalMinutes, transportMode } from './transitUtils';

export const JourneyRow = ({ journey, onClick }) => {
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const departure = first?.origin?.departureTimeEstimated || first?.origin?.departureTimePlanned;
    const arrival = last?.destination?.arrivalTimeEstimated || last?.destination?.arrivalTimePlanned;
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    const transitLegs = legs.filter(leg => !isWalkLeg(leg));
    const realtime = departureStatus(transitLegs[0] || first);
    const hasDelayNotice = transitLegs.some(leg => (leg.incidentAlerts || []).some(alert => alert.type === 'tripMessage'));
    const countdown = departure ? timeUntil(departure) : '';

    return <button type="button" onClick={onClick} className="group relative w-full rounded-2xl border border-m-line bg-m-card px-3.5 py-3 text-left transition-colors hover:border-accent/40 hover:bg-m-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-5 sm:py-3.5">
        {hasDelayNotice && <AlertTriangle size={16} className="absolute bottom-3 right-3 text-amber-600 dark:text-amber-400 sm:h-[18px] sm:w-[18px]" aria-label="Service notice in this trip" title="Service notice in this trip" />}
        <div className="flex items-center gap-3 md:gap-4">
            {countdown && (
                <div className="hidden h-12 min-w-12 max-w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-m-line bg-m-panel px-1.5 text-center sm:flex">
                    <span className="text-[11px] font-semibold leading-tight text-accent">{countdown}</span>
                </div>
            )}
            <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {timeAtStop(departure)} <span className="font-normal text-zinc-400">→</span> {timeAtStop(arrival)}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                        {countdown && (
                            <span className="rounded-lg border border-m-line bg-m-panel px-2 py-0.5 text-[11px] font-semibold tabular-nums text-accent sm:hidden">
                                {countdown}
                            </span>
                        )}
                        <span className="hidden text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300 sm:inline">
                            {formatDuration(duration)}
                        </span>
                    </div>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                    {realtime ? (
                        <span className={`min-w-0 truncate font-medium ${statusToneClass(realtime.tone)}`}>{realtime.label}</span>
                    ) : <span />}
                    <span className="shrink-0 font-medium tabular-nums text-zinc-500 dark:text-zinc-400 sm:hidden">
                        {formatDuration(duration)}
                    </span>
                </div>
                <div className="mt-2.5 flex min-w-0 items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {legs.map((leg, legIndex) => {
                        const walk = isWalkLeg(leg);
                        const mode = walk ? 'Walk' : transportMode(leg);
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
                    <ChevronRight size={15} className="shrink-0 text-zinc-400 sm:hidden" aria-hidden="true" />
                </div>
            </div>
            <ChevronRight size={16} className="hidden shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 sm:block" aria-hidden="true" />
        </div>
    </button>;
};

export const JourneySheet = ({ journey, onClose }) => {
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

    return createPortal(<div className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5 md:z-[100]" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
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

                        const mode = transportMode(leg);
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

