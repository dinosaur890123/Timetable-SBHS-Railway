import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { fetchTransitStops } from '../../services/api';
import { StopTypeIcon } from './TransitIcons';

export const StopSearch = ({ label, value, onChange, placeholder }) => {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [searchedQuery, setSearchedQuery] = useState('');
    const [open, setOpen] = useState(false);
    const [useShortName, setUseShortName] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
    const rootRef = useRef(null);

    useEffect(() => {
        const media = window.matchMedia('(max-width: 1023px)');
        const update = () => setUseShortName(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        const handleOutsideClick = event => {
            if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setResults([]);
            setError(false);
            setLoading(false);
            setSearchedQuery('');
            return;
        }
        let active = true;
        setLoading(true);
        setError(false);
        const timer = setTimeout(async () => {
            try {
                const matches = await fetchTransitStops(trimmed);
                if (active) {
                    setResults(Array.isArray(matches) ? matches.slice(0, 5) : []);
                    setSearchedQuery(trimmed);
                }
            } catch {
                if (active) {
                    setError(true);
                    setSearchedQuery(trimmed);
                }
            } finally {
                if (active) setLoading(false);
            }
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    const trimmed = query.trim();
    const hasSearchedCurrent = searchedQuery === trimmed && !loading;
    const showDropdown = open && !value && trimmed.length >= 2 && (error || results.length > 0 || hasSearchedCurrent);

    return <div ref={rootRef} className="relative min-w-0">
        <label className="mb-1.5 block text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-400">{label}</label>
        <div className={`flex h-11 items-center gap-2 rounded-xl border px-3 transition-colors focus-within:border-accent/60 ${value ? 'border-accent/40 bg-accent/[0.04]' : 'border-m-line bg-m-panel'}`}>
            <StopTypeIcon type={value?.type} />
            <input
                data-bare
                value={value ? (useShortName ? value.disassembledName || value.name : value.name) : query}
                onFocus={() => setOpen(true)}
                onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
                onChange={event => { onChange(null); setQuery(event.target.value); setOpen(true); }}
                placeholder={placeholder}
                className="min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white"
            />
            {loading && <span className="shrink-0 text-[11px] text-zinc-400">Searching…</span>}
            {(value || query) && (
                <button
                    type="button"
                    aria-label={`Clear ${label.toLowerCase()} stop`}
                    onClick={() => { onChange(null); setQuery(''); setResults([]); setOpen(false); }}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-zinc-900/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.06] dark:hover:text-zinc-200"
                >
                    <X size={13} />
                </button>
            )}
        </div>
        {showDropdown && <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-m-line bg-m-card shadow-lg">
            {error ? <p className="px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">Stop search unavailable. Check the TfNSW server key and try again.</p>
                : results.length ? results.map(stop => <button key={stop.id} type="button" onClick={() => { onChange(stop); setQuery(''); setResults([]); setOpen(false); }} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] text-zinc-700 hover:bg-zinc-900/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.05]">
                    <StopTypeIcon type={stop.type} /><span className="min-w-0 flex-1 truncate">{stop.name}</span><span className="text-[10px] capitalize text-zinc-400">{{ station: 'Station', stop: 'Stop', poi: 'Place', point: 'Point' }[stop.type] || stop.type}</span>
                </button>) : <p className="px-3 py-2.5 text-xs text-zinc-500">No matching stops.</p>}
        </div>}
    </div>;
};

