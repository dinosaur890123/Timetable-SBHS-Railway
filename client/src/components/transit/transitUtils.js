export const localDateTime = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

export const timeAtStop = value => value ? new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '—';
export const totalMinutes = seconds => Math.max(1, Math.round((Number(seconds) || 0) / 60));
export const formatDuration = seconds => {
    const mins = totalMinutes(seconds);
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs > 0 ? (rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`) : `${mins} min`;
};

export const isWalkLeg = leg => {
    if (!leg?.transportation) return true;
    const mode = `${leg.transportation.product?.name || ''} ${leg.transportation.name || ''}`.toLowerCase();
    return /footpath|walk/.test(mode) && !leg.transportation.number;
};

export const transportMode = leg => {
    const productClass = Number(leg?.transportation?.product?.class);
    if (productClass === 11) return 'School Bus';
    return leg?.transportation?.product?.name || leg?.transportation?.name || 'Transit';
};

export const routeColor = leg => {
    if (isWalkLeg(leg)) return '#64748B';
    const mode = `${leg.transportation?.product?.name || ''} ${leg.transportation?.name || ''}`.toLowerCase();
    const route = `${leg.transportation?.number || ''} ${leg.transportation?.disassembledName || ''} ${leg.transportation?.name || ''}`.toUpperCase();
    const lineColors = {
        T1: '#F99D1C', T2: '#0098CD', T3: '#F37021', T4: '#005AA3', T5: '#C4258F',
        T6: '#7C3E21', T7: '#6F818E', T8: '#00954C', T9: '#D11F2F',
        M1: '#168388', L1: '#BE1622', L2: '#DD1E25', L3: '#781140', L4: '#BB2043', NLR: '#EE343F',
        'SOUTH COAST': '#005AA3', 'BLUE MOUNTAINS': '#F99D1C', 'CENTRAL COAST & NEWCASTLE': '#D11F2F',
        'HUNTER': '#833134', 'SOUTHERN HIGHLANDS': '#00954C',
        F1: '#00774B', F2: '#144734', F3: '#648C3C', F4: '#BFD730', F5: '#286142',
        F6: '#00AB51', F7: '#00B189', F8: '#55622B', F9: '#65B32E', F10: '#5AB031',
        STKN: '#5AB031'
    };
    const lineMatch = route.match(/\b(T[1-9]|M1|L[1-4]|NLR|F(?:10|[1-9])|STKN)\b/);
    if (lineMatch && lineColors[lineMatch[1]]) return lineColors[lineMatch[1]];
    const namedLine = Object.keys(lineColors).sort((a, b) => b.length - a.length).find(name => route.includes(name));
    if (namedLine) return lineColors[namedLine];
    // Use a line colour only for a line with a published exact match above;
    // otherwise fall back to the broader mode colour.
    if (/metro/i.test(mode)) return '#168388';
    if (/light.?rail/i.test(mode)) return '#BE1622';
    if (/bus|coach/i.test(mode)) return '#00B5EF';
    if (/ferry/i.test(mode)) return '#5AB031';
    if (/train|rail/i.test(mode)) return '#F6891F';
    return '#64748B';
};

export const minutesUntil = value => value ? Math.round((new Date(value).getTime() - Date.now()) / 60000) : null;

export const timeUntil = value => {
    const n = minutesUntil(value);
    if (n === null) return '';
    if (n === 0) return 'Now';
    return n > 0 ? `in ${n} min` : `${Math.abs(n)} min ago`;
};

export const departureStatus = (leg, withStation = true) => {
    const planned = leg?.origin?.departureTimePlanned;
    const estimated = leg?.origin?.departureTimeEstimated;
    if (!planned || !estimated) return null;
    const diffMin = Math.round((new Date(estimated).getTime() - new Date(planned).getTime()) / 60000);
    const status = diffMin >= 1 ? `${diffMin} min late` : diffMin <= -1 ? 'Early' : 'On time';
    const station = withStation ? cleanStopName(leg.origin?.disassembledName || leg.origin?.name) : '';
    const tone = diffMin >= 1 ? 'late' : diffMin <= -1 ? 'early' : 'ontime';
    return { label: station ? `${status} at ${station}` : status, tone };
};

export const statusDotClass = tone => (
    tone === 'late'
        ? 'bg-amber-500'
        : tone === 'early'
            ? 'bg-sky-500'
            : 'bg-emerald-500'
);

// Pick black or white text for a TfNSW route colour, so pale lines stay readable.
export const readableOn = hex => {
    const value = String(hex || '').replace('#', '');
    if (value.length !== 6) return '#ffffff';
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111113' : '#ffffff';
};

export const statusToneClass = tone => (
    tone === 'late'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'early'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-emerald-600 dark:text-emerald-400'
);

const SAVED_TRIPS_KEY = 'sbhs_transit_saved_v1';

export const loadSavedTrips = () => {
    try {
        const raw = localStorage.getItem(SAVED_TRIPS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
        return [];
    }
};

export const persistSavedTrips = trips => {
    try {
        localStorage.setItem(SAVED_TRIPS_KEY, JSON.stringify(trips.slice(0, 6)));
    } catch {
        // Ignore storage quota / private mode errors
    }
};

export const dottedTrackStyle = color => ({
    color,
    backgroundImage: 'radial-gradient(circle, currentColor 1.25px, transparent 1.4px)',
    backgroundSize: '4px 6px',
    backgroundPosition: 'center top',
    backgroundRepeat: 'repeat-y'
});

export const cleanStopName = name => String(name || '').replace(/,\s*Platform\s*\S+/i, '').trim();

