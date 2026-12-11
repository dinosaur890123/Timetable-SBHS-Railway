import React from 'react';
import { Bus, MapPin, Train } from 'lucide-react';

export const WalkIcon = ({ size = 14, className = '' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <circle cx="13" cy="4.5" r="1.5" />
        <path d="M13 8l-2 4.5 3 2.5v5" />
        <path d="M11 12.5L8.5 20" />
        <path d="M9.5 10.5L13 8l3 2.5" />
    </svg>
);

export const SwapIcon = ({ size = 15, className = '' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M7 16l-4-4 4-4" />
        <path d="M3 12h14" />
        <path d="M17 8l4 4-4 4" />
        <path d="M21 12H7" />
    </svg>
);

export const ModeIcon = ({ mode, size = 15, className = '' }) => {
    if (/footpath|walk/i.test(mode)) return <WalkIcon size={size} className={className} />;
    const type = /bus|coach/i.test(mode) ? 'B'
        : /ferry/i.test(mode) ? 'F'
            : /light.?rail|tram/i.test(mode) ? 'L'
                : /metro|subway/i.test(mode) ? 'M'
                    : /train|rail/i.test(mode) ? 'T'
                        : null;
    if (!type) return <Train size={size} className={className} />;
    return <img src={`/250px-TfNSW_${type}.svg.png`} width={size} height={size} alt="" aria-hidden="true" className={`shrink-0 object-contain ${className}`} />;
};

export const StopTypeIcon = ({ type }) => {
    if (type === 'station') return <Train size={14} className="shrink-0 text-zinc-400" />;
    if (type === 'stop' || type === 'platform') return <Bus size={14} className="shrink-0 text-zinc-400" />;
    return <MapPin size={14} className="shrink-0 text-zinc-400" />;
};

