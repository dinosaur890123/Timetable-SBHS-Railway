import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { AlertTriangle, ChevronDown, ChevronRight, X } from 'lucide-react';
import { ModeIcon, WalkIcon } from './TransitIcons';
import { cleanStopName, departureStatus, dottedTrackStyle, formatDuration, isWalkLeg, minutesUntil, readableOn, routeColor, statusDotClass, timeAtStop, timeUntil, totalMinutes, transportMode } from './transitUtils';

const COUNTER_SPRING = { type: 'spring', stiffness: 500, damping: 36 };

const RouteBadge = ({ leg, size = 'sm' }) => {
    const mode = transportMode(leg);
    const label = leg.transportation?.disassembledName || leg.transportation?.number || mode;
    const colour = routeColor(leg);
    return <span
        className={`inline-flex min-w-0 shrink-0 items-center rounded px-1.5 py-0.5 font-semibold leading-[1.5] ${size === 'sm' ? 'text-[11px]' : 'text-[12px]'}`}
        style={{ backgroundColor: colour, color: readableOn(colour) }}
    >
        <span className="truncate">{label}</span>
    </span>;
};

const WalkLabel = ({ leg, className = '' }) => (
    <span className={`inline-flex items-center gap-1 text-[12px] text-zinc-500 dark:text-zinc-400 ${className}`}>
        <WalkIcon size={13} />
        {totalMinutes(leg.duration)} min walk
    </span>
);

export const JourneyRow = ({ journey, onClick }) => {
    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const departure = first?.origin?.departureTimeEstimated || first?.origin?.departureTimePlanned;
    const arrival = last?.destination?.arrivalTimeEstimated || last?.destination?.arrivalTimePlanned;
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);
    const transitLegs = legs.filter(leg => !isWalkLeg(leg));
    const status = departureStatus(transitLegs[0] || first, false);
    const hasNotice = transitLegs.some(leg => (leg.incidentAlerts || []).some(alert => alert.type === 'tripMessage'));
    const countdown = departure ? timeUntil(departure) : '';
    const minutes = departure ? minutesUntil(departure) : null;
    const isNow = minutes !== null && minutes >= 0 && minutes <= 5;

    return <button
        type="button"
        onClick={onClick}
        className="group flex w-full items-center gap-2 rounded-xl border border-m-line bg-m-card px-4 py-3 text-left transition-colors hover:bg-zinc-900/[0.02] dark:hover:bg-white/[0.03]"
    >
        <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 items-baseline gap-2">
                    <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {timeAtStop(departure)}<span className="mx-1 font-normal text-zinc-300 dark:text-zinc-600">–</span>{timeAtStop(arrival)}
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-zinc-400 dark:text-zinc-500">{formatDuration(duration)}</span>
                </div>
                {countdown && <span className={`shrink-0 whitespace-nowrap text-[12px] tabular-nums ${isNow ? 'font-medium text-accent' : 'text-zinc-500 dark:text-zinc-400'}`}>
                    {countdown}
                </span>}
            </div>

            <div className="mt-2 flex min-w-0 items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
                    {legs.map((leg, legIndex) => <React.Fragment key={`${legIndex}-${leg.origin?.id}`}>
                        {legIndex > 0 && <span aria-hidden="true" className="h-[3px] w-[3px] shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-600" />}
                        {isWalkLeg(leg)
                            ? <WalkLabel leg={leg} />
                            : <span className="inline-flex min-w-0 items-center gap-1.5">
                                <ModeIcon mode={transportMode(leg)} size={15} />
                                <RouteBadge leg={leg} />
                            </span>}
                    </React.Fragment>)}
                    {hasNotice && <AlertTriangle size={13} strokeWidth={1.8} className="shrink-0 text-amber-500" aria-label="Service notice on this trip" />}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {status
                        ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-zinc-500 dark:text-zinc-400">
                            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusDotClass(status.tone)}`} />
                            {status.label}
                        </span>
                        : <span className="whitespace-nowrap text-[12px] text-zinc-400 dark:text-zinc-500">Scheduled</span>}
                </div>
            </div>
        </div>
        <ChevronRight size={16} strokeWidth={1.8} className="shrink-0 text-zinc-300 transition-transform group-hover:translate-x-0.5 dark:text-zinc-600" aria-hidden="true" />
    </button>;
};

const CloseButton = ({ onClick }) => (
    <button
        type="button"
        aria-label="Close trip details"
        onClick={onClick}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-900/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
    >
        <X size={16} strokeWidth={1.8} />
    </button>
);

export const JourneySheet = ({ journey, onClose }) => {
    useEffect(() => {
        const onKeyDown = event => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);
    if (!journey) return null;

    const legs = journey.legs || [];
    const first = legs[0];
    const last = legs[legs.length - 1];
    const departure = first?.origin?.departureTimeEstimated || first?.origin?.departureTimePlanned;
    const arrival = last?.destination?.arrivalTimeEstimated || last?.destination?.arrivalTimePlanned;
    const duration = legs.reduce((total, leg) => total + (Number(leg.duration) || 0), 0);

    return createPortal(<div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-zinc-950/30 backdrop-blur-[2px] dark:bg-black/60"
            onClick={onClose}
        />
        <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Trip details"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={COUNTER_SPRING}
            className="relative flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-m-line bg-m-card m-shadow-lg sm:rounded-2xl"
        >
            <div className="flex items-start justify-between gap-3 border-b border-m-line px-4 py-3.5 sm:px-5">
                <div className="min-w-0 space-y-0.5">
                    <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500">Trip details</div>
                    <h2 className="truncate text-[15px] font-medium text-zinc-900 dark:text-white">
                        {cleanStopName(first?.origin?.disassembledName || first?.origin?.name) || 'Departure'}
                        <span className="mx-1 font-normal text-zinc-300 dark:text-zinc-600">→</span>
                        {cleanStopName(last?.destination?.disassembledName || last?.destination?.name) || 'Arrival'}
                    </h2>
                    <div className="font-mono text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        {timeAtStop(departure)} – {timeAtStop(arrival)} · {formatDuration(duration)}
                    </div>
                </div>
                <CloseButton onClick={onClose} />
            </div>

            <div className="overflow-y-auto px-4 py-3.5 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
                <div className="space-y-2">
                    {legs.map((leg, legIndex) => {
                        const originName = cleanStopName(leg.origin?.disassembledName || leg.origin?.name) || 'Origin';
                        const destName = cleanStopName(leg.destination?.disassembledName || leg.destination?.name) || 'Destination';
                        const depTime = timeAtStop(leg.origin?.departureTimeEstimated || leg.origin?.departureTimePlanned);
                        const arrTime = timeAtStop(leg.destination?.arrivalTimeEstimated || leg.destination?.arrivalTimePlanned);

                        if (isWalkLeg(leg)) {
                            const walkLabel = destName && destName !== originName ? `Walk to ${destName}` : 'Walk';
                            return <div key={`walk-${legIndex}`} className="flex items-center gap-3 px-1 py-1 text-[13px]">
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-m-line bg-m-panel text-zinc-400">
                                    <WalkIcon size={15} />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-zinc-600 dark:text-zinc-300">{walkLabel}</div>
                                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">{formatDuration(leg.duration)} · {depTime} – {arrTime}</div>
                                </div>
                            </div>;
                        }

                        const mode = transportMode(leg);
                        const colour = routeColor(leg);
                        const leStatus = departureStatus(leg, false);
                        const stops = (leg.stopSequence || []).filter(stop => stop.arrivalTimePlanned || stop.departureTimePlanned);
                        const alerts = leg.incidentAlerts || [];

                        return <article key={`leg-${legIndex}`} className="overflow-hidden rounded-xl border border-m-line bg-m-panel">
                            <div className="flex items-start gap-3 px-3.5 py-3">
                                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-m-line bg-m-card">
                                    <ModeIcon mode={mode} size={18} />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <RouteBadge leg={leg} size="md" />
                                        {leg.platform && <span className="rounded-[5px] border border-m-line bg-m-card px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{leg.platform}</span>}
                                    </div>
                                    <div className="mt-0.5 truncate text-[12px] text-zinc-500 dark:text-zinc-400">to {destName}</div>
                                    {leStatus && <div className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusDotClass(leStatus.tone)}`} />
                                        {leStatus.label}
                                    </div>}
                                </div>
                                <div className="shrink-0 text-right">
                                    <div className="text-[13px] font-medium tabular-nums text-zinc-800 dark:text-zinc-200">{depTime}</div>
                                    <div className="mt-0.5 text-[11px] tabular-nums text-zinc-400">{formatDuration(leg.duration)}</div>
                                </div>
                            </div>

                            {alerts.length > 0 && <div className="space-y-2 border-t border-m-line px-3.5 py-3">
                                {alerts.map((alert, alertIndex) => <div key={`${alert.title}-${alertIndex}`} className="flex items-start gap-2 text-[12px]">
                                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                    <div className="min-w-0">
                                        <div className="font-medium text-zinc-800 dark:text-zinc-100">{alert.title}</div>
                                        {alert.detail && <p className="mt-0.5 whitespace-pre-line text-zinc-500 dark:text-zinc-400">{alert.detail}</p>}
                                    </div>
                                </div>)}
                            </div>}

                            {stops.length > 0 && <details className="group/stops border-t border-m-line">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 text-[12px] font-medium text-zinc-600 marker:hidden transition-colors hover:bg-zinc-900/[0.02] dark:text-zinc-300 dark:hover:bg-white/[0.03]">
                                    <span>Stops <span className="ml-1 font-normal tabular-nums text-zinc-400">{stops.length}</span></span>
                                    <ChevronDown size={14} strokeWidth={1.8} className="text-zinc-400 transition-transform duration-200 group-open/stops:rotate-180" aria-hidden="true" />
                                </summary>
                                <div className="px-3.5 pb-3 pt-1">
                                    <ol className="relative">
                                        {stops.length > 1 && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[6px] w-1 opacity-55" style={dottedTrackStyle(colour)} />}
                                        {stops.map((stop, stopIndex) => {
                                            const name = stop.disassembledName || stop.name || '';
                                            const platform = stop.platform || '';
                                            const platformSuffix = platform && !name.toLowerCase().includes(platform.toLowerCase()) ? ` · ${platform}` : '';
                                            const isEndpoint = stopIndex === 0 || stopIndex === stops.length - 1;
                                            return <li key={`${stop.id}-${stopIndex}`} className="relative grid min-h-8 grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-3 text-[12px]">
                                                <span className="relative flex w-4 items-center justify-center self-stretch">
                                                    {stopIndex === 0 && <span aria-hidden="true" className="absolute inset-x-0 top-0 bottom-1/2 bg-m-panel" />}
                                                    {stopIndex === stops.length - 1 && <span aria-hidden="true" className="absolute inset-x-0 top-1/2 bottom-0 bg-m-panel" />}
                                                    <span className="relative z-10 flex items-center justify-center rounded-full bg-m-panel p-[3px]">
                                                        {isEndpoint
                                                            ? <span className="block h-2.5 w-2.5 rounded-full border-[2.5px] bg-m-panel" style={{ borderColor: colour }} />
                                                            : <span className="block h-1.5 w-1.5 rounded-full opacity-80" style={{ backgroundColor: colour }} />}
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
        </motion.section>
    </div>, document.body);
};
