const STORAGE_KEY = 'synchron_haptics_enabled';
const MAX_PULSE_MS = 18;
const MIN_GAP_MS = 35;

const hasVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const iosDevice = typeof navigator !== 'undefined' && (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

let lastFireTs = 0;
let cachedEnabled = (() => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw === null ? true : raw === 'true';
    } catch {
        return true;
    }
})();

export function isIOS() {
    return iosDevice;
}

export function isHapticsEnabled() {
    return cachedEnabled;
}

const listeners = new Set();
export function onHapticsChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function setHapticsEnabled(enabled) {
    cachedEnabled = Boolean(enabled);
    try {
        localStorage.setItem(STORAGE_KEY, String(cachedEnabled));
    } catch {
        // Ignore storage errors.
    }
    listeners.forEach(listener => listener());
}

function clampSnap(pattern) {
    if (Array.isArray(pattern)) {
        // Even indices are vibration durations; odd indices are silent gaps.
        return pattern.map((ms, i) => (i % 2 === 0 ? Math.min(ms, MAX_PULSE_MS) : ms));
    }
    return Math.min(pattern, MAX_PULSE_MS);
}

function fire(pattern, { force = false } = {}) {
    if (!cachedEnabled || !hasVibrate) return;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - lastFireTs < MIN_GAP_MS) return;
    lastFireTs = now;

    try {
        // Cancel any lingering pulse so consecutive snaps never smear together.
        navigator.vibrate(0);
        navigator.vibrate(clampSnap(pattern));
    } catch {
        // Fail silently — never fall back to a spongy buzz.
    }
}

/**
 * Crisp, zero-mush Taptic-style Web JS primitives (Android / Vibration API browsers).
 * - All active pulses clamped to <= 18ms (instant-stop mechanical snaps).
 * - Throttled (35ms minimum gap) so rapid drags/taps never blur into a buzz.
 * - Trigger on `pointerdown` for zero touch-down latency.
 * - On iPhone, pair controls with <HapticOverlay /> for direct-touch native ticks.
 */
export const haptic = {
    // 4 core interactions
    lightTap: () => fire(10),                          // buttons / tabs
    selectionTick: () => fire(8),                      // toggles / sliders
    success: () => fire([10, 45, 14], { force: true }), // 2 snaps, clean 45ms gap
    error: () => fire([12, 32, 12, 32, 12], { force: true }), // 3 tight staccato knocks

    // Aliases for existing call sites
    tick: () => fire(8),
    light: () => fire(10),
    medium: () => fire(14),
    warning: () => fire([14, 40, 10], { force: true }),
};

export default haptic;
