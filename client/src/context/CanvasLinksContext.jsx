import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { fetchCanvasLinks, saveCanvasLink, deleteCanvasLink, deleteAllCanvasLinks, importCanvasLinks, fetchCommunityCanvasLinks, voteCanvasLink, fetchLinkNotifications, markLinkNotificationsRead } from '../services/api';
import { amendSaved, loadCached, loadSaved } from '../utils/pageCache';
import { FEW_HOURS } from '../utils/freshness';
import { DEFAULT_CANVAS_HOST, classKey, collectClasses, parseLinkInput } from '../utils/canvasLinks';

const CanvasLinksContext = createContext(null);

const LEGACY_KEY = 'canvas_links';
const CACHE_KEY = 'canvas_links_cache';
const SNOOZE_KEY = 'canvas_link_snoozed';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const schoolYear = () => Number(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', year: 'numeric' }).format(new Date()));

const readJson = (key) => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};
const writeJson = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
    }
};

const readCache = () => {
    const cache = readJson(CACHE_KEY);
    return cache?.schoolYear === schoolYear() && cache.links && typeof cache.links === 'object' ? cache.links : {};
};

const readSnoozed = () => {
    const now = Date.now();
    const stored = readJson(SNOOZE_KEY) || {};
    return Object.fromEntries(Object.entries(stored).filter(([, until]) => typeof until === 'number' && until > now));
};

const errorMessage = (error, fallback) => (error?.status ? error.message : fallback);

export const CanvasLinksProvider = ({ children, completeTimetable, timetableData, currentYear, linksEnabled = true }) => {
    const [links, setLinks] = useState(readCache);
    const [community, setCommunity] = useState({});
    const [canvasHost, setCanvasHost] = useState(DEFAULT_CANVAS_HOST);
    const [status, setStatus] = useState('loading');
    const [snoozed, setSnoozed] = useState(readSnoozed);
    const [linkNotices, setLinkNotices] = useState([]);

    const classes = useMemo(
        () => collectClasses(completeTimetable, timetableData, currentYear ?? completeTimetable?.yearGroup),
        [completeTimetable, timetableData, currentYear]
    );
    const classKeys = useMemo(() => [...classes.keys()].sort(), [classes]);
    const classKeysParam = classKeys.join(',');

    const titleToKey = useMemo(() => {
        const map = new Map();
        classes.forEach((period, key) => {
            map.set(period.title, map.has(period.title) ? null : key);
        });
        return map;
    }, [classes]);

    const storeLinks = useCallback((update) => {
        setLinks(prev => {
            const next = update(prev);
            writeJson(CACHE_KEY, { schoolYear: schoolYear(), links: next });
            amendSaved('canvas-links:v1', saved => ({
                ...saved,
                links: Object.entries(next).map(([className, canvasUrl]) => ({ className, canvasUrl }))
            }));
            return next;
        });
    }, []);

    const loadLinks = useCallback(async ({ force = false } = {}) => {
        const legacy = readJson(LEGACY_KEY);
        if (legacy && typeof legacy === 'object') {
            try {
                await importCanvasLinks(legacy);
                localStorage.removeItem(LEGACY_KEY);
            } catch (error) {
                if (error?.status === 400) localStorage.removeItem(LEGACY_KEY);
            }
        }
        try {
            const data = await (force ? loadCached : loadSaved)('canvas-links:v1', fetchCanvasLinks);
            const next = {};
            (data.links || []).forEach(link => { next[link.className] = link.canvasUrl; });
            storeLinks(() => next);
            if (data.canvasHost) setCanvasHost(data.canvasHost);
            setStatus('ready');
        } catch (error) {
            console.warn('Failed to load Canvas links; using the copy saved on this device:', error);
            setStatus('offline');
        }
    }, [storeLinks]);

    const communityKey = `canvas-community:v1:${classKeysParam}`;
    const storeCommunity = useCallback((key, entry) => {
        setCommunity(prev => ({ ...prev, [key]: entry }));
        amendSaved(communityKey, saved => ({ ...saved, classes: { ...saved?.classes, [key]: entry } }));
    }, [communityKey]);

    const loadCommunity = useCallback(async () => {
        try {
            const data = await loadSaved(communityKey, () => fetchCommunityCanvasLinks(classKeysParam ? classKeysParam.split(',') : []), FEW_HOURS);
            setCommunity(data.classes || {});
        } catch (error) {
            console.warn('Failed to load shared Canvas links:', error);
        }
    }, [classKeysParam, communityKey]);

    const loadNotices = useCallback(async ({ force = true } = {}) => {
        try {
            const data = await (force ? loadCached('canvas-notices:v1', fetchLinkNotifications) : loadSaved('canvas-notices:v1', fetchLinkNotifications, FEW_HOURS));
            setLinkNotices(data.notifications || []);
        } catch (error) {
            console.warn('Failed to load link notifications:', error);
        }
    }, []);

    useEffect(() => { loadLinks(); }, [loadLinks]);

    useEffect(() => {
        if (status === 'ready' && classKeysParam) loadCommunity();
    }, [status, classKeysParam, loadCommunity]);

    useEffect(() => {
        if (status === 'ready') loadNotices({ force: false });
    }, [status, loadNotices]);

    const markLinkNoticesRead = useCallback(() => {
        markLinkNotificationsRead().catch(() => {});
    }, []);

    const keyFor = useCallback((title, year) => {
        if (year != null && year !== '') {
            return classKey(year, title);
        }
        const key = titleToKey.get(title);
        if (key === null) {
            console.warn('[canvasLinks] Class title is ambiguous across years, year is required:', title);
        }
        return key;
    }, [titleToKey]);

    const getLink = useCallback((title, year) => {
        if (!title) return null;
        const key = keyFor(title, year);
        const entry = community[key];
        if (entry) {
            if (entry.link && entry.link.myVote !== -1) return entry.link.canvasUrl;
            const backed = entry.suggestions?.find(s => s.myVote === 1)?.canvasUrl;
            if (backed) return backed;
        }
        if (links[key]) return links[key];
        if (links[title]) return links[title];
        return null;
    }, [links, community, keyFor]);

    const saveLink = useCallback(async (title, input, year) => {
        const parsed = parseLinkInput(input, canvasHost);
        if (parsed.error) return { ok: false, error: parsed.error };
        const key = keyFor(title, year);
        const canonicalName = key || title;
        try {
            let data;
            try {
                data = await saveCanvasLink(canonicalName, parsed.url, key || undefined);
            } catch (error) {
                if (error?.status !== 409 || error?.data?.error !== 'duplicate_course') throw error;
                const names = (error.data.classes || []).join(', ');
                if (!window.confirm(`This course is already shared under ${names || 'another class'}. Save it anyway?`)) {
                    return { ok: false, error: 'Cancelled — that course is shared under another class.' };
                }
                data = await saveCanvasLink(canonicalName, parsed.url, key || undefined, true);
            }
            storeLinks(prev => ({ ...prev, [canonicalName]: data.link.canvasUrl }));
            if (key && data.community) storeCommunity(key, data.community);
            loadNotices();
            return { ok: true, shared: data.shared };
        } catch (error) {
            return { ok: false, error: errorMessage(error, 'Couldn’t save. Check your connection and try again.') };
        }
    }, [canvasHost, keyFor, storeLinks, storeCommunity, loadNotices]);

    const removeLink = useCallback(async (title) => {
        try {
            const key = keyFor(title);
            const canonicalName = key || title;
            await deleteCanvasLink(canonicalName);
            storeLinks(prev => {
                const next = { ...prev };
                delete next[canonicalName];
                delete next[title];
                return next;
            });
            return { ok: true };
        } catch (error) {
            return { ok: false, error: errorMessage(error, 'Couldn’t remove the link. Check your connection and try again.') };
        }
    }, [storeLinks]);

    const removeAllLinks = useCallback(async () => {
        try {
            await deleteAllCanvasLinks();
            storeLinks(() => ({}));
            return { ok: true };
        } catch (error) {
            return { ok: false, error: errorMessage(error, 'Couldn’t remove your links. Check your connection and try again.') };
        }
    }, [storeLinks]);

    const vote = useCallback(async (id, value) => {
        try {
            const data = await voteCanvasLink(id, value);
            if (data.classKey) storeCommunity(data.classKey, data.community);
            loadNotices();
            return { ok: true };
        } catch (error) {
            return { ok: false, error: errorMessage(error, 'Couldn’t send that. Check your connection and try again.') };
        }
    }, [loadNotices, storeCommunity]);

    const snooze = useCallback((id) => {
        setSnoozed(prev => {
            const next = { ...prev, [id]: Date.now() + SNOOZE_MS };
            writeJson(SNOOZE_KEY, next);
            return next;
        });
    }, []);

    const prompts = useMemo(() => {
        const now = Date.now();
        const list = [];
        classes.forEach((period, key) => {
            if (links[period.title]) return;
            const entry = community[key];
            if (!entry || entry.link) return;
            entry.suggestions.forEach(suggestion => {
                if (suggestion.myVote === 0 && !(snoozed[suggestion.id] > now)) {
                    list.push({ ...suggestion, classKey: key, title: period.title });
                }
            });
        });
        return list.sort((a, b) => b.confirmations - a.confirmations);
    }, [classes, links, community, snoozed]);

    const pending = useMemo(() => {
        const list = [];
        classes.forEach((period, key) => {
            if (links[period.title]) return;
            const entry = community[key];
            if (!entry || entry.link) return;
            entry.suggestions.forEach(suggestion => {
                if (suggestion.myVote === 0) {
                    list.push({ ...suggestion, classKey: key, title: period.title });
                }
            });
        });
        return list.sort((a, b) => b.confirmations - a.confirmations);
    }, [classes, links, community]);

    const value = useMemo(() => ({
        links,
        linksEnabled,
        community,
        classes,
        canvasHost,
        status,
        prompts,
        pending,
        linkNotices,
        markLinkNoticesRead,
        getLink,
        keyFor,
        saveLink,
        removeLink,
        removeAllLinks,
        vote,
        snooze,
        reload: loadLinks
    }), [links, linksEnabled, community, classes, canvasHost, status, prompts, pending, linkNotices, markLinkNoticesRead, getLink, keyFor, saveLink, removeLink, removeAllLinks, vote, snooze, loadLinks]);

    return (
        <CanvasLinksContext.Provider value={value}>
            {children}
        </CanvasLinksContext.Provider>
    );
};

export const useCanvasLinks = () => {
    const context = useContext(CanvasLinksContext);
    if (!context) {
        throw new Error('useCanvasLinks must be used within CanvasLinksProvider');
    }
    return context;
};
