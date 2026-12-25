const STORAGE_KEY = 'synchron_haptics_enabled';

function canVibrate() {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function isIOS() {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isHapticsEnabled() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw === null) return true;
        return raw === 'true';
    } catch {
        return true;
    }
}

export function setHapticsEnabled(enabled) {
    try {
        localStorage.setItem(STORAGE_KEY, String(Boolean(enabled)));
    } catch {
        // Ignore storage errors.
    }
}

function fire(pattern) {
    if (!isHapticsEnabled()) return;
    if (!canVibrate()) return;
    try {
        navigator.vibrate(pattern);
    } catch {
        // Ignore vibration errors (e.g. before first user gesture).
    }
}

// Short, crisp, Taptic-inspired presets (Android / Vibration API browsers).
// On iOS 26+ Safari, programmatic clicks on hidden switches are blocked;
// use <HapticOverlay /> on tap targets for direct-touch native Taptic ticks.
export const haptic = {
    tick: () => fire(4),
    light: () => fire(6),
    medium: () => fire(10),
    success: () => fire([6, 28, 10]),
    warning: () => fire([12, 32, 8]),
    error: () => fire([14, 28, 10, 28, 6]),
};

export default haptic;
