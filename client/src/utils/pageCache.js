import { useEffect, useState } from 'react';
import { isFresh, outdateEverything, TODAY } from './freshness';

let servingCachedData = false;
const cachedDataListeners = new Set();
export const setServingCachedData = (value) => {
    if (servingCachedData === value) return;
    servingCachedData = value;
    cachedDataListeners.forEach(listener => listener(value));
};
export const onCachedDataChange = (listener) => {
    cachedDataListeners.add(listener);
    listener(servingCachedData);
    return () => cachedDataListeners.delete(listener);
};

// Goes up whenever a request fails or an old copy is served in its place. Anything that was loading
// at the time is saved, but only briefly, so a dropped connection never sticks for the whole day.
let troubles = 0;
export const noteTrouble = () => { troubles += 1; };
export const troubleSince = () => {
    const before = troubles;
    return () => troubles !== before;
};

const pending = new Set();
/** Keeps count of what's still loading, so "Check now" can say when it has finished. */
export const track = (request) => {
    pending.add(request);
    const done = () => pending.delete(request);
    request.then(done, done);
    return request;
};

const store = new Map();
const inFlight = new Map();

const SAVED_PREFIX = 'page_cache:v2:';
const MAX_SAVED_CHARS = 750 * 1000;

const readSaved = (key) => {
    try {
        const raw = localStorage.getItem(SAVED_PREFIX + key);
        if (!raw) return null;
        const entry = JSON.parse(raw);
        return entry && typeof entry.at === 'number' && 'value' in entry ? entry : null;
    } catch {
        return null;
    }
};

const savedKeys = () => {
    try {
        return Object.keys(localStorage).filter(k => k.startsWith('page_cache:'));
    } catch {
        return [];
    }
};

const writeSaved = (key, entry) => {
    let raw;
    try {
        raw = JSON.stringify(entry);
    } catch {
        return;
    }
    if (raw.length > MAX_SAVED_CHARS) return;
    try {
        localStorage.setItem(SAVED_PREFIX + key, raw);
    } catch {
        const oldest = savedKeys()
            .map(k => ({ k, at: readSaved(k.slice(SAVED_PREFIX.length))?.at ?? 0 }))
            .sort((a, b) => a.at - b.at)
            .slice(0, 3);
        oldest.forEach(({ k }) => localStorage.removeItem(k));
        try { localStorage.setItem(SAVED_PREFIX + key, raw); } catch {}
    }
};

const lookup = (key) => {
    if (store.has(key)) return store.get(key);
    const saved = readSaved(key);
    if (saved) store.set(key, saved);
    return saved;
};

const save = (key, entry) => {
    store.set(key, entry);
    writeSaved(key, entry);
};

/** Always asks the server. `load` is given the last value, and whether everything inside it should be new too. */
export const loadCached = (key, load, { force = false } = {}) => {
    if (inFlight.has(key)) return inFlight.get(key);
    const previous = lookup(key)?.value;
    const hadTrouble = troubleSince();
    const request = load(previous, force)
        .then(value => {
            save(key, { value, at: Date.now(), ...(hadTrouble() ? { partial: true } : {}) });
            return value;
        })
        .catch(err => {
            if (previous !== undefined) setServingCachedData(true);
            throw err;
        })
        .finally(() => inFlight.delete(key));
    inFlight.set(key, request);
    return track(request);
};

export const peekCached = (key) => lookup(key)?.value;

/** What's saved on this device, or the server's answer if that's too old. */
export const loadSaved = (key, load, maxAge = TODAY) => {
    const hit = lookup(key);
    return isFresh(hit, maxAge) ? Promise.resolve(hit.value) : loadCached(key, load);
};

export const isSaved = (key, maxAge = TODAY) => isFresh(lookup(key), maxAge);

/** Changes the saved copy after changing something on the server, without making it any newer. */
export const amendSaved = (key, change) => {
    const hit = lookup(key);
    if (hit) save(key, { ...hit, value: change(hit.value) });
};

export const forgetSaved = (prefix) => {
    [...store.keys()].filter(k => k.startsWith(prefix)).forEach(k => store.delete(k));
    savedKeys().filter(k => k.startsWith(SAVED_PREFIX + prefix)).forEach(k => {
        try { localStorage.removeItem(k); } catch {}
    });
};

const CHECK_AGAIN = 'synchron:check-again';
/** Looks at everything again now, for whoever would rather not wait. */
export const checkEverythingNow = async () => {
    const hadTrouble = troubleSince();
    outdateEverything();
    window.dispatchEvent(new Event(CHECK_AGAIN));
    // One answer can lead to another question, so wait until it has all gone quiet.
    while (pending.size) await Promise.allSettled([...pending]);
    return !hadTrouble();
};

/** Runs when the app is come back to, or asked to check again. What's still fresh is left alone. */
export const onCheckAgain = (listener) => {
    const onVisible = () => { if (!document.hidden) listener(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(CHECK_AGAIN, listener);
    return () => {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener(CHECK_AGAIN, listener);
    };
};

export const clearPageCache = () => {
    store.clear();
    savedKeys().forEach(k => {
        try { localStorage.removeItem(k); } catch {}
    });
};

export const useCachedLoad = (key, load, maxAge = TODAY) => {
    const [data, setData] = useState(() => (key ? peekCached(key) : undefined));
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!key) return;
        let live = true;
        const refresh = () => {
            const hit = lookup(key);
            setData(hit?.value);
            setError(null);
            if (isFresh(hit, maxAge)) return;
            loadCached(key, load)
                .then(value => { if (live) setData(value); })
                .catch(err => { if (live && !hit) setError(err); });
        };
        refresh();
        const stop = onCheckAgain(refresh);
        return () => { live = false; stop(); };
    }, [key]);

    const refresh = async () => { if (key) setData(await loadCached(key, load, { force: true })); };

    return { data, loading: !!key && data === undefined && !error, error, refresh };
};
