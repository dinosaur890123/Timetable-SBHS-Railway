import React from 'react';
import { ArrowUpDown, Bus, Footprints, MapPin, Train } from 'lucide-react';

export const WalkIcon = ({ size = 14, className = '' }) => <Footprints size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;

export const SwapIcon = ({ size = 15, className = '' }) => <ArrowUpDown size={size} strokeWidth={1.8} className={className} aria-hidden="true" />;

export const ModeIcon = ({ mode, size = 15, className = '' }) => {
    if (/footpath|walk/i.test(mode)) return <WalkIcon size={size} className={className} />;
    const type = /bus|coach/i.test(mode) ? 'B'
        : /ferry/i.test(mode) ? 'F'
            : /light.?rail|tram/i.test(mode) ? 'L'
                : /metro|subway/i.test(mode) ? 'M'
                    : /train|rail/i.test(mode) ? 'T'
                        : null;
    if (!type) return <Train size={size} strokeWidth={1.8} className={className} />;
    return <img src={`/250px-TfNSW_${type}.svg.png`} width={size} height={size} alt="" aria-hidden="true" className={`shrink-0 object-contain ${className}`} />;
};

export const StopTypeIcon = ({ type }) => {
    if (type === 'station') return <Train size={14} strokeWidth={1.8} className="shrink-0 text-zinc-400" />;
    if (type === 'stop' || type === 'platform') return <Bus size={14} strokeWidth={1.8} className="shrink-0 text-zinc-400" />;
    return <MapPin size={14} strokeWidth={1.8} className="shrink-0 text-zinc-400" />;
};
