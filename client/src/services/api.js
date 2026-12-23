import { format } from 'date-fns';
import { hasCycleClasses, isV2Day, normalizeV2Complete, normalizeV2Day, rememberSubjectColours } from '../utils/timetable';
import { clearPageCache, setServingCachedData } from '../utils/pageCache';
export { onCachedDataChange } from '../utils/pageCache';
import { normaliseList, normaliseIssuedAward, normaliseIssuedPrize, normaliseRollover, normaliseAward, normaliseHouse, normaliseNomination, normalisePrize } from '../utils/awardScheme';

const CLIENT_ID = import.meta.env.VITE_SBHS_CLIENT_ID?.trim();
const REDIRECT_URI = import.meta.env.VITE_SBHS_REDIRECT_URI?.trim();

const AUTH_ENDPOINT = 'https://auth.sbhs.net.au/authorize';
const API_BASE_URL = 'https://student.sbhs.net.au/api';
const SYSTEM_API_URL = import.meta.env.VITE_ADMIN_API_URL || '/api';
const TOKEN_ENDPOINT = `${SYSTEM_API_URL}/auth/token`;
const STAGING_ACCESS_RESTRICTED_MESSAGE = 'Access restricted to authorized staging testers.';

const PRIVATE_CACHES = ['sbhs-data', 'app-data'];
const clearOfflineData = async () => {
    dayCache.clear();
    clearPageCache();
    try { localStorage.removeItem(SAVED_DAYS_KEY); } catch {}
    try {
        if (!('caches' in window)) return;
        await Promise.all(PRIVATE_CACHES.map(name => caches.delete(name)));
    } catch {
    }
};

const timedFetch = async (url, options = {}, timeoutMs) => {
    const limit = timeoutMs ?? 20000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limit);
    let response;
    try {
        response = await fetch(url, { ...options, signal: controller.signal });
    } catch (error) {
        if (error?.name === 'AbortError') throw new Error(`Request timed out after ${Math.round(limit / 1000)}s`);
        throw error;
    } finally {
        clearTimeout(timer);
    }
    const servedFromCache = !!response.headers.get('X-Synchron-Cached');
    if (servedFromCache) setServingCachedData(true);
    else if (response.ok) setServingCachedData(false);
    return response;
};

const requestToken = (params) => timedFetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
});

export const SCOPES = 'all-ro openid profile email ns.sbhs.au/r/student_app';

export const getOauthConfig = () => ({
  clientId: CLIENT_ID || '(Not configured)',
  redirectUri: REDIRECT_URI || '(Not configured)',
});

export const performLogin = () => {
  if (!CLIENT_ID || !REDIRECT_URI) {
    alert("Configuration Error: Missing Client ID or Redirect URI in .env");
    return;
  }

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const state = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem('sbhs_auth_state', state);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    scope: SCOPES,
    redirect_uri: REDIRECT_URI,
    state: state
  });

  window.location.href = `${AUTH_ENDPOINT}?${params.toString()}`;
};

export const checkAuthState = (returnedState) => {
  const expected = sessionStorage.getItem('sbhs_auth_state');
  sessionStorage.removeItem('sbhs_auth_state');
  return !expected || expected === returnedState;
};

export const exchangeToken = async (code) => {
  try {
    const response = await requestToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error("Token exchange error:", errorData);
        const error = new Error(errorData.error_description || errorData.error || `Token exchange failed: ${response.statusText}`);
        error.status = response.status;
        if (response.status === 403 && error.message === STAGING_ACCESS_RESTRICTED_MESSAGE) {
            clearTokens();
            localStorage.removeItem('cached_user');
        }
        throw error;
    }

    const data = await response.json();
    await clearOfflineData();
    storeTokens(data);
    localStorage.setItem('sbhs_token_scope', SCOPES);
    return data;
  } catch (error) {
    console.error("Auth Error:", error);
    throw error;
  }
};

const getAccessToken = () => localStorage.getItem('sbhs_access_token');

const storeTokens = (data) => {
    localStorage.setItem('sbhs_access_token', data.access_token);
    if (data.refresh_token) localStorage.setItem('sbhs_refresh_token', data.refresh_token);
    localStorage.setItem('sbhs_token_expiry', String(Date.now() + data.expires_in * 1000));
};

const clearTokens = () => {
    ['sbhs_access_token', 'sbhs_refresh_token', 'sbhs_token_expiry', 'sbhs_token_scope'].forEach(key => localStorage.removeItem(key));
};

export const isScopeOutdated = () => {
    const currentScope = localStorage.getItem('sbhs_token_scope');
    const hasSession = !!localStorage.getItem('sbhs_access_token') || !!localStorage.getItem('sbhs_refresh_token');
    return hasSession && currentScope !== SCOPES;
};

const hasFreshToken = () => {
    const expiry = parseInt(localStorage.getItem('sbhs_token_expiry'), 10);
    return !!getAccessToken() && Date.now() < expiry - 60 * 1000;
};

let refreshInFlight = null;
const REFRESH_LOCK = 'sbhs-token-refresh';

const withRefreshLock = (task) => (typeof navigator !== 'undefined' && navigator.locks?.request
    ? navigator.locks.request(REFRESH_LOCK, task)
    : task());

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const runRefresh = async (forced) => {
    const refreshToken = localStorage.getItem('sbhs_refresh_token');
    if (!refreshToken || !CLIENT_ID) return null;
    try {
        const response = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
        if (!response.ok) {
            if (response.status === 403) {
                const errorData = await response.json().catch(() => ({}));
                const error = new Error(errorData.error_description || errorData.error || 'Token refresh was forbidden.');
                error.status = response.status;
                if (error.message === STAGING_ACCESS_RESTRICTED_MESSAGE) {
                    clearTokens();
                    localStorage.removeItem('cached_user');
                }
                throw error;
            }
            if (response.status === 400 || response.status === 401) {
                for (let i = 0; i < 3; i++) {
                    if (localStorage.getItem('sbhs_refresh_token') !== refreshToken) return getAccessToken();
                    await sleep(500);
                }
                if (localStorage.getItem('sbhs_refresh_token') === refreshToken) {
                    clearTokens();
                    notifyReauthRequired();
                } else return getAccessToken();
            }
            return null;
        }
        const data = await response.json();
        storeTokens(data);
        return data.access_token;
    } catch (error) {
        console.error('Token refresh failed:', error);
        if (error?.status === 403) throw error;
        return null;
    }
};

export const validateServerSession = async () => {
    const token = await getValidAccessToken();
    if (!token) throw new Error('No access token');

    const response = await timedFetch(`${SYSTEM_API_URL}/auth/session`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const error = new Error(errorData.error_description || errorData.error || `Session validation failed: ${response.statusText}`);
        error.status = response.status;
        throw error;
    }
    return true;
};

export const refreshAccessToken = ({ forced = true } = {}) => {
    if (refreshInFlight) return refreshInFlight;
    if (!localStorage.getItem('sbhs_refresh_token') || !CLIENT_ID) return Promise.resolve(null);

    const startingToken = localStorage.getItem('sbhs_access_token');
    refreshInFlight = withRefreshLock(async () => {
        const accessNow = localStorage.getItem('sbhs_access_token');
        if (accessNow && accessNow !== startingToken && hasFreshToken()) return accessNow;
        if (!forced && hasFreshToken()) return accessNow;
        return runRefresh(forced);
    }).finally(() => {
        refreshInFlight = null;
    });
    return refreshInFlight;
};

const sessionLapsed = () => !localStorage.getItem('sbhs_refresh_token');
const notifyReauthRequired = () => window.dispatchEvent(new CustomEvent('synchron:reauth-required'));

export const getValidAccessToken = async () => {
    if (hasFreshToken()) return getAccessToken();
    if (!navigator.onLine) return getAccessToken();
    return refreshAccessToken({ forced: false });
};

export const logout = (redirectToLogin = false) => {
    const theme = localStorage.getItem('theme');
    localStorage.clear();
    if (theme) localStorage.setItem('theme', theme);
    clearOfflineData().finally(() => {
        if (redirectToLogin === true) {
            performLogin();
        } else {
            window.location.href = '/';
        }
    });
};

export const isAuthenticated = () => hasFreshToken() || (!!getAccessToken() && !!localStorage.getItem('sbhs_refresh_token'));

async function fetchWithAuth(endpoint) {
    const token = await getValidAccessToken();
    if (!token) {
        if (sessionLapsed()) notifyReauthRequired();
        throw new Error("No access token");
    }

    const send = (bearer) => timedFetch(`${API_BASE_URL}${endpoint}`, {
        headers: { 'Authorization': `Bearer ${bearer}` }
    });
    let response = await send(token);
    if (response.status === 401) {
        const fresh = await refreshAccessToken();
        if (fresh) response = await send(fresh);
    }

    if (!response.ok) {
        if (response.status === 401 && sessionLapsed()) {
            notifyReauthRequired();
        }
        const errorData = await response.json().catch(() => ({}));
        const error = new Error(errorData.error_description || errorData.error || `API Error ${response.status}: ${endpoint}`);
        error.status = response.status;
        throw error;
    }
    return response.json();
}

const DAY_TTL = 5 * 60 * 1000;
const DAY_CACHE_LIMIT = 120;
const dayCache = new Map();
const rangeInFlight = new Map();
const sydneyDateKey = (date) => {
    const parts = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};
const dayKey = (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : sydneyDateKey(date || new Date());
const shiftDayKey = (key, offsetDays) => {
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offsetDays);
    return d.toISOString().slice(0, 10);
};
const mondayToSundayRange = (key) => {
    const weekday = new Date(`${key}T00:00:00Z`).getUTCDay();
    const from = shiftDayKey(key, -((weekday + 6) % 7));
    return [from, shiftDayKey(from, 6)];
};
const enumerateDayKeys = (fromKey, toKey) => {
    const keys = [];
    const cur = new Date(`${fromKey}T00:00:00Z`);
    const end = new Date(`${toKey}T00:00:00Z`);
    for (let i = 0; cur <= end && i < 62; i++) {
        keys.push(cur.toISOString().slice(0, 10));
        cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return keys;
};
const sydneyMinutesOfDay = (date) => {
    const parts = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return Number(values.hour) * 60 + Number(values.minute);
};
const resolveStudentId = (studentId) => {
    if (studentId) return String(studentId);
    try {
        const cached = JSON.parse(localStorage.getItem('cached_user') || 'null');
        return cached?.studentId ? String(cached.studentId) : null;
    } catch {
        return null;
    }
};
const emptyDay = (date) => ({
    date,
    dayNumber: null,
    dayName: '',
    bellPlanName: '',
    periods: [],
    subjects: {},
});

export const peekDayTimetable = (date) => dayCache.get(dayKey(date))?.data ?? null;

export const fetchDayTimetableRange = (from, to, { studentId, fresh = false } = {}) => {
    const id = resolveStudentId(studentId);
    if (!id) return Promise.reject(new Error('No student ID available'));
    const fromKey = dayKey(from);
    const toKey = dayKey(to);
    const keys = enumerateDayKeys(fromKey, toKey);
    const now = Date.now();
    if (!fresh && keys.length && keys.every(key => {
        const hit = dayCache.get(key);
        return hit && now - hit.at < DAY_TTL;
    })) {
        return Promise.resolve(new Map(keys.map(key => [key, dayCache.get(key).data])));
    }
    const rangeKey = `${id}:${fromKey}:${toKey}`;
    if (rangeInFlight.has(rangeKey)) return rangeInFlight.get(rangeKey);

    const query = new URLSearchParams({
        'date[after]': fromKey,
        'date[before]': toKey,
        _itemsPerPage: '60',
    });
    const request = fetchFromBackend(`/students/${encodeURIComponent(id)}/timetable/dates?${query.toString()}`)
        .then(data => {
            const byDate = new Map();
            listItems(data).forEach(item => {
                const normalized = normalizeV2Day(item);
                if (normalized?.date) {
                    byDate.set(normalized.date, rememberDay(normalized.date, normalized));
                }
            });
            keys.forEach(k => {
                if (!byDate.has(k)) {
                    byDate.set(k, rememberDay(k, emptyDay(k)));
                }
            });
            return byDate;
        })
        .catch(err => {
            if (keys.length && keys.every(k => dayCache.has(k))) {
                setServingCachedData(true);
                return new Map(keys.map(k => [k, dayCache.get(k).data]));
            }
            throw err;
        })
        .finally(() => rangeInFlight.delete(rangeKey));
    rangeInFlight.set(rangeKey, request);
    return request;
};

export const fetchDayTimetable = (date, { fresh = false, studentId } = {}) => {
    const key = dayKey(date);
    const hit = dayCache.get(key);
    if (!fresh && hit && Date.now() - hit.at < DAY_TTL) return Promise.resolve(hit.data);
    const [fromKey, toKey] = mondayToSundayRange(key);
    return fetchDayTimetableRange(fromKey, toKey, { studentId, fresh })
        .then(byDate => byDate.get(key) || emptyDay(key))
        .catch(err => {
            if (hit) {
                setServingCachedData(true);
                return hit.data;
            }
            throw err;
        });
};

const resolveStudentYear = () => {
    try {
        const cached = JSON.parse(localStorage.getItem('cached_user') || 'null');
        const year = Number(cached?.yearGroup);
        return Number.isInteger(year) && year > 0 ? year : null;
    } catch {
        return null;
    }
};

const rememberDay = (key, data) => {
    rememberSubjectColours(data, resolveStudentYear());
    dayCache.delete(key);
    dayCache.set(key, { data, at: Date.now() });
    if (dayCache.size > DAY_CACHE_LIMIT) dayCache.delete(dayCache.keys().next().value);
    saveDaysSoon();
    return data;
};

const SAVED_DAYS_KEY = 'day_cache:v3';
const savedDayWindow = () => [dayKey(new Date(Date.now() - 7 * 864e5)), dayKey(new Date(Date.now() + 28 * 864e5))];
let saveDaysTimer = null;
const flushSavedDays = () => {
    if (!saveDaysTimer) return;
    clearTimeout(saveDaysTimer);
    saveDaysTimer = null;
    const [from, to] = savedDayWindow();
    const saved = {};
    [...dayCache.keys()].filter(k => k >= from && k <= to).sort().forEach(k => { saved[k] = dayCache.get(k); });
    try {
        localStorage.setItem(SAVED_DAYS_KEY, JSON.stringify(saved));
    } catch {
    }
};
const saveDaysSoon = () => {
    clearTimeout(saveDaysTimer);
    saveDaysTimer = setTimeout(flushSavedDays, 1000);
};
if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushSavedDays);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushSavedDays();
    });
}
const loadSavedDays = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(SAVED_DAYS_KEY) || '{}');
        const [from, to] = savedDayWindow();
        Object.entries(saved).forEach(([k, entry]) => {
            if (k >= from && k <= to && isV2Day(entry?.data) && !dayCache.has(k)) {
                dayCache.set(k, { data: entry.data, at: Number(entry.at) || 0 });
            }
        });
    } catch {
    }
};
loadSavedDays();

const minutesOf = (time) => {
    const [h, m] = String(time || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

const isUpcomingSchoolDay = (key, data, today, nowMinutes) => {
    if (!data || !Array.isArray(data.periods) || data.periods.length === 0) return false;
    if (key === today) {
        const lastBell = Math.max(...data.periods.map(p => minutesOf(p.endTime) ?? minutesOf(p.time) ?? -1));
        if (nowMinutes >= lastBell) return false;
    }
    return true;
};

export const peekNextSchoolDay = () => {
    const now = new Date();
    const today = dayKey(now);
    const nowMinutes = sydneyMinutesOfDay(now);
    for (const key of [...dayCache.keys()].filter(k => k >= today).sort()) {
        const data = dayCache.get(key)?.data;
        if (isUpcomingSchoolDay(key, data, today, nowMinutes)) {
            return new Date(`${key}T00:00`);
        }
    }
    return null;
};

let nextSchoolDayRequest = null;
export const fetchNextSchoolDay = (studentId) => {
    const id = resolveStudentId(studentId);
    if (!id) return Promise.reject(new Error('No student ID available'));
    if (nextSchoolDayRequest) return nextSchoolDayRequest;
    const now = new Date();
    const today = dayKey(now);
    const nowMinutes = sydneyMinutesOfDay(now);

    const findIn = (byDate) => {
        const match = [...byDate.keys()]
            .filter(k => k >= today)
            .sort()
            .find(k => isUpcomingSchoolDay(k, byDate.get(k), today, nowMinutes));
        return match ? { date: new Date(`${match}T00:00`), data: byDate.get(match) } : null;
    };

    nextSchoolDayRequest = fetchDayTimetableRange(today, shiftDayKey(today, 14), { studentId: id })
        .then(byDate => findIn(byDate) || fetchDayTimetableRange(shiftDayKey(today, 15), shiftDayKey(today, 35), { studentId: id }).then(findIn))
        .then(found => found || { date: new Date(`${today}T00:00`), data: null })
        .catch(err => {
            const cachedDate = peekNextSchoolDay();
            if (cachedDate) {
                setServingCachedData(true);
                return { date: cachedDate, data: peekDayTimetable(cachedDate) };
            }
            throw err;
        })
        .finally(() => { setTimeout(() => { nextSchoolDayRequest = null; }, 30 * 1000); });
    return nextSchoolDayRequest;
};

export const fetchCompleteTimetable = async (studentId) => {
    const id = resolveStudentId(studentId);
    if (!id) throw new Error('No student ID available');
    const today = dayKey(new Date());
    const year = Number(today.slice(0, 4));
    const [raw, classesRaw] = await Promise.all([
        fetchFromBackend(`/students/${encodeURIComponent(id)}/timetable`).catch(() => null),
        fetchFromBackend(`/students/${encodeURIComponent(id)}/timetable/classes?context=${year}&_itemsPerPage=100`).catch(() => null),
    ]);
    const mergedRaw = {
        ...(raw && typeof raw === 'object' ? raw : {}),
        classes: [...(Array.isArray(raw?.classes) ? raw.classes : []), ...listItems(classesRaw)],
    };
    const normalized = normalizeV2Complete(mergedRaw);
    if (!hasCycleClasses(normalized.days)) {
        // The full timetable came back empty or without classes: rebuild the cycle from
        // dated days instead, looking far enough ahead to reach the next term in the holidays.
        const templateDays = normalized.days;
        normalized.days = {};
        const ranges = [[-21, 21], [22, 70]];
        for (const [from, to] of ranges) {
            const byDate = await fetchDayTimetableRange(shiftDayKey(today, from), shiftDayKey(today, to), { studentId: id }).catch(() => new Map());
            byDate.forEach(day => {
                if (day?.dayNumber == null || !Array.isArray(day.periods) || day.periods.length === 0) return;
                if (!normalized.days[day.dayNumber]) normalized.days[day.dayNumber] = day;
                Object.assign(normalized.subjects, day.subjects);
            });
            if (hasCycleClasses(normalized.days)) break;
        }
        if (!hasCycleClasses(normalized.days)) normalized.days = templateDays;
    }
    if (!raw && Object.keys(normalized.days).length === 0 && Object.keys(normalized.subjects).length === 0) {
        throw new Error('Complete timetable unavailable');
    }
    rememberSubjectColours(normalized, normalized.yearGroup ?? resolveStudentYear());
    return normalized;
};

export const fetchDailyNews = async (date) => {
    const dateStr = date ? `?date=${format(date, 'yyyy-MM-dd')}` : '';
    return fetchWithAuth(`/dailynews/list.json${dateStr}`);
};

export const fetchUserInfo = async () => fetchWithAuth('/details/userinfo.json');

export const fetchCalendarEvents = async (from, to) => {
    const params = new URLSearchParams();
    if (from) params.append('from', format(from, 'yyyy-MM-dd'));
    if (to) params.append('to', format(to, 'yyyy-MM-dd'));
    return fetchWithAuth(`/diarycalendar/events.json?${params.toString()}`);
};

export const fetchDateInfo = async (date) => {
    const dateStr = date ? format(date, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
    return fetchWithAuth(`/calendar/days.json?from=${dateStr}&to=${dateStr}`);
};

export const fetchTerms = async (year) => {
    return fetchWithAuth(`/calendar/terms.json${year ? `?year=${year}` : ''}`);
};

export const fetchSystemStatus = async () => {
    try {
        const response = await timedFetch(`${SYSTEM_API_URL}/system/status`, {
            signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) return null;
        return await response.json();
    } catch {
        return null;
    }
};

async function fetchFromBackend(endpoint) {
    const token = await getValidAccessToken();
    const headers = {};
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    const response = await timedFetch(`${SYSTEM_API_URL}${endpoint}`, { headers });
    if (!response.ok) {
        throw new Error(`Backend API Error ${response.status}: ${endpoint}`);
    }
    return response.json();
}

export const fetchStudentAwards = (studentId) =>
    fetchFromBackend(`/students/${studentId}/award-scheme/awards`).then(data => normaliseList(data, normaliseIssuedAward));
export const fetchStudentEnrolments = (studentId, schoolYear) =>
    fetchFromBackend(`/students/${encodeURIComponent(studentId)}/enrolments?context=${encodeURIComponent(schoolYear)}`);
export const fetchTransitStops = (query) => fetchFromBackend(`/transit/stops?query=${encodeURIComponent(query)}`);
export const planTransitTrip = (origin, destination, when, arriveBy = false, modes = []) => {
    const params = new URLSearchParams();
    params.set('origin', origin);
    params.set('destination', destination);
    if (when) params.set('when', when);
    if (arriveBy) params.set('arriveBy', '1');
    if (modes.length) params.set('modes', modes.join(','));
    return fetchFromBackend(`/transit/plan?${params.toString()}`);
};
export const fetchStudentAttendanceScanIn = async (studentId, date) => {
    try {
        return await fetchFromBackend(`/students/${studentId}/attendance/scan-ins/${encodeURIComponent(date)}`);
    } catch (error) {
        if (String(error?.message || '').includes('Backend API Error 404')) return null;
        throw error;
    }
};
const listItems = (data) => (Array.isArray(data?.member) ? data.member : Array.isArray(data) ? data : []);

const fetchAllPortalPages = async (endpoint, params = {}) => {
    const pageSize = 300;
    const items = [];
    const seen = new Set();
    for (let page = 1; page <= 20; page++) {
        const query = new URLSearchParams({ ...params, _itemsPerPage: String(pageSize), _page: String(page) });
        const batch = listItems(await fetchFromBackend(`${endpoint}?${query.toString()}`));
        const fresh = batch.filter(item => item?.id == null || !seen.has(String(item.id)));
        fresh.forEach(item => item?.id != null && seen.add(String(item.id)));
        items.push(...fresh);
        if (batch.length < pageSize || !fresh.length) break;
    }
    return items;
};

const dayKeyOfValue = (value) => {
    const text = String(value || '');
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
};

const clockOfValue = (value) => {
    const text = String(value || '').trim();
    if (!text) return '';
    const bare = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (bare) return formatArrivalTime(`${bare[1]}:${bare[2]}`);
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? '' : format(date, 'h:mm a').toLowerCase();
};

const idFromRef = (ref) => {
    const text = typeof ref === 'string' ? ref : ref?.['@id'] || '';
    const match = text.match(/(\d+)\/?$/);
    return match ? match[1] : '';
};

export const fetchAbsenceReasons = () =>
    fetchFromBackend('/attendance/absence-reasons?_itemsPerPage=200').then(data => listItems(data).map(reason => ({
        id: String(reason.id),
        code: reason.code || '',
        description: reason.description || reason.code || 'Absence',
        unexplained: !!(reason.isUnexplained ?? reason.unexplained),
        counted: (reason.isCounted ?? reason.counted) !== false
    })));

export const fetchStudentAbsences = (studentId, { from, to } = {}) =>
    fetchAllPortalPages(`/students/${studentId}/attendance/absences`, {
        ...(from ? { 'date[after]': from } : {}),
        ...(to ? { 'date[before]': to } : {})
    }).then(items => items.map(item => ({
        id: item.id ?? `${item.date}-${item.timeStart || ''}`,
        dateKey: dayKeyOfValue(item.date),
        type: item.typeExtended || item.type || 'Absence',
        timeStart: clockOfValue(item.timeStart),
        timeEnd: clockOfValue(item.timeEnd),
        partial: !!(item.timeStart || item.timeEnd),
        reasonId: String(item.reason?.id ?? idFromRef(item.reason) ?? ''),
        reason: item.reason && typeof item.reason === 'object' ? {
            code: item.reason.code || '',
            description: item.reason.description || item.reason.code || '',
            unexplained: !!(item.reason.isUnexplained ?? item.reason.unexplained)
        } : null
    })).filter(item => item.dateKey));

export const fetchStudentScanIns = (studentId, { from, to } = {}) =>
    fetchAllPortalPages(`/students/${studentId}/attendance/scan-ins`, {
        ...(from ? { 'date[after]': from } : {}),
        ...(to ? { 'date[before]': to } : {})
    }).then(items => items.map(item => ({
        id: item.id ?? item.dateId ?? item.date,
        dateKey: dayKeyOfValue(item.date) || dayKeyOfValue(item.timestamp),
        time: clockOfValue(item.timestamp),
        kiosk: item.kiosk?.name || item.kioskName || ''
    })).filter(item => item.dateKey));

export const fetchStudentBadges = (studentId) =>
    fetchFromBackend(`/students/${studentId}/award-scheme/badges`).then(data => normaliseList(data, normaliseIssuedAward));
export const fetchStudentDecorations = async (studentId, yearGroup) => {
    const currentYear = new Date().getFullYear();
    const currentYearGroup = Number(yearGroup);
    const firstYear = Number.isInteger(currentYearGroup) && currentYearGroup >= 7 && currentYearGroup <= 12
        ? currentYear - (currentYearGroup - 7)
        : currentYear;
    const years = Array.from({ length: currentYear - firstYear + 1 }, (_, index) => firstYear + index);
    const records = await Promise.all(years.map(year =>
        fetchFromBackend(`/students/${studentId}/award-scheme/decorations?context=${year}&_itemsPerPage=300`)
            .then(data => normaliseList(data, normaliseIssuedAward))
    ));
    return records.flat();
};
export const fetchStudentPrizes = (studentId) =>
    fetchFromBackend(`/students/${studentId}/award-scheme/prizes`).then(data => normaliseList(data, normaliseIssuedPrize));
export const fetchStudentRollover = (studentId) =>
    fetchFromBackend(`/students/${studentId}/award-scheme/rollover`).then(normaliseRollover);

const formatDay = (iso) => (iso ? format(new Date(iso), 'EEE d MMM yyyy') : '');
const formatTimeRange = (start, end) => (start ? `${format(new Date(start), 'h:mm a')}${end ? ` – ${format(new Date(end), 'h:mm a')}` : ''}` : '');

const clipboardStaffName = (member) => {
    if (!member) return '';
    if (typeof member === 'string') {
        return member.includes('://') || member.startsWith('/') ? '' : member;
    }
    return [member.firstName, member.lastName].filter(Boolean).join(' ')
        || member.name || member.displayName || '';
};
const clipboardColour = (hex) => {
    const m = typeof hex === 'string' && hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    return m ? `#${m[1].toLowerCase()}` : null;
};

const clipboardStaffList = (staff) => (Array.isArray(staff) ? staff : staff ? [staff] : [])
    .map(clipboardStaffName)
    .filter(Boolean);

const clipboardFieldKey = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clipboardFieldValue = (value) => {
    if (typeof value === 'string' || typeof value === 'number') {
        const text = String(value).trim();
        return text || '';
    }
    if (!value || typeof value !== 'object') return '';
    for (const key of ['value', 'fieldValue', 'customFieldValue', 'data', 'text']) {
        if (value[key] !== undefined && value[key] !== null) {
            const text = clipboardFieldValue(value[key]);
            if (text) return text;
        }
    }
    return '';
};

const formatArrivalTime = (value) => {
    const text = String(value || '').trim();
    if (!text) return '';
    const digits = /^\d{3,4}$/.test(text) ? text.padStart(4, '0') : null;
    const match = digits
        ? [null, digits.slice(0, 2), digits.slice(2), null]
        : text.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/i);
    if (!match) return text;
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const meridiem = match[3]?.toLowerCase().replace(/\./g, '');
    if (hours > 23 || minutes > 59) return text;
    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
    const period = hours >= 12 ? 'pm' : 'am';
    return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${period}`;
};

const arrivalTimeFromFields = (customFieldsData) => {
    if (customFieldsData && !Array.isArray(customFieldsData) && typeof customFieldsData === 'object') {
        const directValue = customFieldsData.fixtures_arrivalTime;
        if (directValue !== undefined && directValue !== null) {
            return clipboardFieldValue(directValue);
        }
    }
    const isArrivalTime = (value) => clipboardFieldKey(value) === 'arrivaltime';
    const fieldName = (field) => typeof field === 'string'
        ? field
        : field?.name || field?.label || field?.title || field?.fieldName;

    if (Array.isArray(customFieldsData)) {
        const field = customFieldsData.find(item => [
            fieldName(item), fieldName(item?.field), fieldName(item?.customField), fieldName(item?.definition)
        ].some(isArrivalTime));
        return field ? clipboardFieldValue(field) : '';
    }
    if (!customFieldsData || typeof customFieldsData !== 'object') return '';

    for (const [key, value] of Object.entries(customFieldsData)) {
        if (isArrivalTime(key)) return clipboardFieldValue(value);
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            const nestedName = fieldName(value) || fieldName(value.field) || fieldName(value.customField) || fieldName(value.definition);
            if (isArrivalTime(nestedName)) return clipboardFieldValue(value);
            for (const [nestedKey, nestedValue] of Object.entries(value)) {
                if (isArrivalTime(nestedKey)) return clipboardFieldValue(nestedValue);
            }
        }
    }
    return '';
};

const clipboardItemArrivalTime = (item) => {
    if (!item || typeof item !== 'object') return '';
    for (const container of [
        item.customFieldsData,
        item.customFields,
        item.fields,
        item.fixture?.customFieldsData,
        item.session?.customFieldsData
    ]) {
        const value = arrivalTimeFromFields(container);
        if (value) return value;
    }
    for (const key of ['arrivalTime', 'arrival_time', 'arriveAt']) {
        const value = clipboardFieldValue(item[key]);
        if (value) return value;
    }
    return '';
};

export const fetchStudentClipboardAttendance = async (studentId) => {
    const attendanceData = await fetchFromBackend(`/students/${studentId}/clipboard/attendance?_itemsPerPage=300`);
    const attendanceItems = attendanceData && Array.isArray(attendanceData.member)
        ? attendanceData.member
        : Array.isArray(attendanceData) ? attendanceData : [];
    const sessionDates = attendanceItems
        .map(item => item.session?.startDateTime || item.startDateTime)
        .filter(Boolean)
        .sort();
    const padDay = (date, days) => {
        const d = new Date(date);
        d.setDate(d.getDate() + days);
        return d.toISOString().slice(0, 10);
    };
    const sessionOptions = sessionDates.length ? {
        startDate: padDay(sessionDates[0], -1),
        endDate: padDay(sessionDates[sessionDates.length - 1], 1)
    } : {};
    const sessionsData = await fetchStudentClipboardSessions(studentId, sessionOptions).catch(() => []);
    const sessionsById = new Map(sessionsData.map(session => [String(session.id), session]));
    const parseAttendance = (items) => {
        return items.map(item => {
            const sessionId = item.session?.id ?? item.sessionId ?? item.session;
            const session = sessionId != null ? sessionsById.get(String(sessionId)) : null;
            const markedBy = session?.assignedStaff?.find(staff =>
                String(staff.apiRef || '').endsWith('/users/792390')
            )?.name || '';
            const start = item.session?.startDateTime || session?.start || null;
            return {
                id: item.id || Math.random(),
                activity: item.session?.activity?.name || item.session?.title || session?.activity || 'Activity',
                colour: clipboardColour(item.session?.activity?.hexColour) || session?.colour || null,
                start,
                dateKey: start ? format(new Date(start), 'yyyy-MM-dd') : '',
                cancelled: !!(item.session?.cancelled ?? session?.cancelled),
                absent: !!item.absent,
                explained: !!item.explained,
                date: formatDay(start),
                markedBy,
                arrivalTime: session?.arrivalTime || formatArrivalTime(clipboardItemArrivalTime(item)),
                status: item.absent ? (item.explained ? 'Explained' : 'Absent') : 'Present'
            };
        });
    };
    if (attendanceData && Array.isArray(attendanceData.member)) return parseAttendance(attendanceData.member);
    if (Array.isArray(attendanceData)) return parseAttendance(attendanceData);
    return [];
};

export const fetchStudentPreExplainedAbsences = (studentId) => 
    fetchFromBackend(`/students/${studentId}/clipboard/pre-explained-absences?_itemsPerPage=100`)
    .then(data => {
        const parsePreExplained = (items) => {
            return items.map(item => ({
                id: item.id || Math.random(),
                reason: item.reason || 'Absence',
                startDate: formatDay(item.startDateTime),
                endDate: formatDay(item.endDateTime),
                startKey: item.startDateTime ? format(new Date(item.startDateTime), 'yyyy-MM-dd') : '',
                endKey: item.endDateTime ? format(new Date(item.endDateTime), 'yyyy-MM-dd') : '',
                status: item.isExplained ? 'Approved' : 'Pending'
            }));
        };
        if (data && data.member && Array.isArray(data.member)) {
            return parsePreExplained(data.member);
        }
        if (Array.isArray(data)) {
            return parsePreExplained(data);
        }
        return [];
    });

export const fetchStudentClipboardSessions = async (studentId, options = {}) => {
    const currentYear = options.year || new Date().getFullYear();
    const lastYear = options.year ? currentYear : currentYear + 1;
    const params = new URLSearchParams();
    params.set('date[after]', options.startDate || `${options.year ? currentYear : 2000}-01-01`);
    params.set('date[before]', options.endDate || `${lastYear}-12-31`);
    const pageSize = Number(options.itemsPerPage) || 300;
    params.set('_itemsPerPage', String(pageSize));
    if (options.page) params.set('_page', String(options.page));
    if (options.context) params.set('context', String(options.context));

    const parseSessions = (items) => {
        return items.map(item => {
            const arrivalTime = formatArrivalTime(clipboardItemArrivalTime(item));
            return {
                id: item.id || Math.random(),
                activity: item.activity?.name || item.title || 'Session',
                title: item.title && item.title !== item.activity?.name ? item.title : '',
                colour: clipboardColour(item.activity?.hexColour),
                date: formatDay(item.startDateTime),
                time: formatTimeRange(item.startDateTime, item.endDateTime),
                start: item.startDateTime || null,
                end: item.endDateTime || null,
                location: item.location ? {
                    name: item.location.name || '',
                    address: item.location.address || '',
                    latitude: item.location.latitude ?? null,
                    longitude: item.location.longitude ?? null
                } : null,
                opponent: item.opponent?.name || (typeof item.opponent === 'string' ? item.opponent : ''),
                teamIds: [
                    ...(Array.isArray(item.teams) ? item.teams : []),
                    ...(item.team ? [item.team] : [])
                ].map(team => team?.team?.id || team?.id).filter(id => id != null).map(String),
                rawTeams: [
                    ...(Array.isArray(item.teams) ? item.teams : []),
                    ...(item.team ? [item.team] : [])
                ].map(team => ({ id: team?.team?.id || team?.id, name: team?.team?.name || team?.name || '' })),
                teamMembers: Array.isArray(item.team?.members) ? item.team.members.map(member => member.student?.name || member.name || member.studentName).filter(Boolean) : [],
                assignedStaff: (Array.isArray(item.assignedStaff) ? item.assignedStaff : item.assignedStaff ? [item.assignedStaff] : [])
                    .map(member => ({
                        name: clipboardStaffName(member),
                        apiRef: member?.['@id'] || ''
                    })).filter(member => member.name),
                arrivalTime,
                round: item.roundName || '',
                notes: item.studentParentNotes || item.notes || '',
                cancelled: !!item.cancelled,
                result: item.scored ? {
                    outcome: item.result || '',
                    us: item.organisationScore ?? null,
                    them: item.opponentScore ?? null
                } : null
            };
        }).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    };

    const extractItems = (data) => {
        if (data && data.member && Array.isArray(data.member)) return data.member;
        if (Array.isArray(data)) return data;
        return [];
    };

    try {
        const firstData = await fetchFromBackend(`/students/${studentId}/clipboard/sessions?${params.toString()}`);
        const items = extractItems(firstData);

        if (!options.page && items.length >= pageSize) {
            const seenIds = new Set(items.map(item => item?.id).filter(id => id != null).map(String));
            let pageNum = 1;
            while (true) {
                pageNum++;
                params.set('_page', String(pageNum));
                try {
                    const nextPageData = await fetchFromBackend(`/students/${studentId}/clipboard/sessions?${params.toString()}`);
                    const nextItems = extractItems(nextPageData);
                    if (!nextItems.length) break;
                    if (nextItems.every(item => item?.id != null && seenIds.has(String(item.id)))) break;
                    items.push(...nextItems);
                    nextItems.forEach(item => {
                        if (item?.id != null) seenIds.add(String(item.id));
                    });
                    if (nextItems.length < pageSize) break;
                } catch {
                    break;
                }
            }
        }

        return parseSessions(items);
    } catch (err) {
        console.error('Failed to fetch clipboard sessions:', err);
        throw err;
    }
};

export const fetchStudentClipboardTeams = (studentId) => 
    fetchFromBackend(`/students/${studentId}/clipboard/teams?_itemsPerPage=100`)
    .then(data => {
        const parseTeams = (items) => {
            return items.map(item => ({
                id: item.id || Math.random(),
                teamId: item.team?.id || item.teamId || '',
                name: item.team?.name || 'Team',
                season: item.startDateTime ? String(new Date(item.startDateTime).getFullYear()) : '',
                sportOrActivity: item.team?.activity?.name || '',
                category: item.team?.category || ''
            }));
        };
        if (data && data.member && Array.isArray(data.member)) {
            return parseTeams(data.member);
        }
        if (Array.isArray(data)) {
            return parseTeams(data);
        }
        return [];
    });

export const fetchClipboardTeamDetails = (teamId) =>
    fetchFromBackend(`/clipboard/teams/${encodeURIComponent(teamId)}`).then(data => {
        const team = data?.team || data;
        const rawMembers = team?.members || team?.member || team?.students || [];
        const members = (Array.isArray(rawMembers) ? rawMembers : []).map(entry => {
            const student = entry.student || entry.user || entry;
            return {
                id: student.id || entry.id || '',
                name: student.name || [student.givenName, student.familyName].filter(Boolean).join(' ') || student.displayName || ''
            };
        }).filter(member => member.name);
        return { id: team?.id || teamId, name: team?.name || 'Team', members };
    });

export const fetchGlobalAwards = () =>
    fetchFromBackend('/award-scheme/awards').then(data => normaliseList(data, normaliseAward));
export const fetchGlobalHousePoints = async () => {
    const thisYear = await fetchFromBackend(`/award-scheme/house-points?context=${new Date().getFullYear()}`)
        .then(data => normaliseList(data, normaliseHouse))
        .catch(() => []);
    if (thisYear.length > 0) return thisYear;
    return fetchFromBackend('/award-scheme/house-points').then(data => normaliseList(data, normaliseHouse));
};
export const fetchGlobalNominations = () =>
    fetchFromBackend('/award-scheme/nominations').then(data => normaliseList(data, normaliseNomination));
export const fetchGlobalPrizes = () =>
    fetchFromBackend('/award-scheme/prizes').then(data => normaliseList(data, normalisePrize));
export const fetchGlobalActivities = () => 
    fetchFromBackend('/clipboard/activities')
    .then(data => {
        const parseActivities = (items) => {
            return items.map(item => ({
                id: item.id || Math.random(),
                name: item.name || '',
                department: item.department?.name || ''
            }));
        };
        if (data && data.member && Array.isArray(data.member)) {
            return parseActivities(data.member);
        }
        if (Array.isArray(data)) {
            return parseActivities(data);
        }
        return [];
    });

export const fetchAssignments = () => fetchFromBackend('/assignments');

export const fetchUserPreferences = async (studentId) => {
    const token = await getValidAccessToken();
    const headers = {};
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    const response = await timedFetch(`${SYSTEM_API_URL}/users/${studentId}/preferences`, { headers });
    if (!response.ok) {
        throw new Error(`Failed to fetch preferences: ${response.status}`);
    }
    return response.json();
};

export const saveUserPreferences = async (studentId, preferences) => {
    const token = await getValidAccessToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    const response = await timedFetch(`${SYSTEM_API_URL}/users/${studentId}/preferences`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ preferences })
    });
    if (!response.ok) {
        throw new Error(`Failed to save preferences: ${response.status}`);
    }
    return response.json();
};

export const fetchDeletionRequest = async () => {
    const token = await getValidAccessToken();
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await timedFetch(`${SYSTEM_API_URL}/privacy/deletion-request`, { headers });
    if (!response.ok) {
        throw new Error(`Failed to fetch deletion request: ${response.status}`);
    }
    return response.json();
};

export const requestDataDeletion = async () => {
    const token = await getValidAccessToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await timedFetch(`${SYSTEM_API_URL}/privacy/deletion-request`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ confirmation: 'CONFIRM' })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.error || `Failed to request data deletion: ${response.status}`);
    }
    return data;
};

const canvasRequest = async (path, { method = 'GET', body } = {}) => {
    const token = await getValidAccessToken();
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await timedFetch(`${SYSTEM_API_URL}/canvas-links${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.message || data.error || `Canvas links request failed (${response.status})`);
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data;
};

export const fetchCanvasLinks = () => canvasRequest('');

export const saveCanvasLink = (className, url, classKey, confirmDuplicate = false) =>
    canvasRequest(`/${encodeURIComponent(className)}`, { method: 'PUT', body: { url, classKey, confirmDuplicate } });

export const deleteCanvasLink = (className) =>
    canvasRequest(`/${encodeURIComponent(className)}`, { method: 'DELETE' });

export const deleteAllCanvasLinks = () => canvasRequest('', { method: 'DELETE' });

export const importCanvasLinks = (links) => canvasRequest('/import', { method: 'POST', body: { links } });

export const fetchCommunityCanvasLinks = (classKeys = []) =>
    canvasRequest(`/community?classes=${encodeURIComponent(classKeys.join(','))}`);

export const voteCanvasLink = (id, vote) =>
    canvasRequest(`/community/${encodeURIComponent(id)}/vote`, { method: 'POST', body: { vote } });

export const fetchLinkNotifications = () => canvasRequest('/notifications');

export const markLinkNotificationsRead = () => canvasRequest('/notifications/read', { method: 'POST' });

export const fetchBroadcastNotifications = async () => {
    try {
        const token = await getValidAccessToken();
        const response = await timedFetch(`${SYSTEM_API_URL}/broadcast/notifications`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (!response.ok) return [];
        const data = await response.json();
        return data?.notifications || [];
    } catch {
        return [];
    }
};

export const dismissBroadcastNotification = async (id) => {
    const token = await getValidAccessToken();
    const response = await timedFetch(`${SYSTEM_API_URL}/broadcast/notifications/${encodeURIComponent(id)}/dismiss`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!response.ok) {
        throw new Error(`Failed to dismiss notification: ${response.status}`);
    }
};

export const fetchBuildNotes = async () => {
    try {
        const response = await timedFetch(`${SYSTEM_API_URL}/build-notes`);
        if (!response.ok) {
            throw new Error(`Failed to fetch build notes: ${response.status}`);
        }
        const data = await response.json();
        return data?.notes || [];
    } catch (e) {
        console.error('fetchBuildNotes error:', e);
        return [];
    }
};
