const STORAGE_KEY = 'synchron_haptics_enabled';

let iosLabelEl = null;

function canVibrate() {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

function isIOS() {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function triggerIOSTick() {
    if (typeof document === 'undefined') return;
    try {
        if (!iosLabelEl) {
            const id = 'synchron-haptic-switch';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.id = id;
            input.setAttribute('switch', '');
            input.tabIndex = -1;
            input.ariaHidden = 'true';
            input.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none;width:1px;height:1px;';

            const label = document.createElement('label');
            label.htmlFor = id;
            label.ariaHidden = 'true';
            label.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none;width:1px;height:1px;';

            document.body.appendChild(input);
            document.body.appendChild(label);
            iosLabelEl = label;
        }
        iosLabelEl.click();
    } catch {
        // Ignore unsupported browser errors.
    }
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
    if (canVibrate()) {
        try {
            navigator.vibrate(pattern);
        } catch {
            // Ignore vibration errors (e.g. before first user gesture).
        }
        return;
    }
    if (isIOS()) {
        triggerIOSTick();
    }
}

// Short, crisp, Taptic-inspired presets.
export const haptic = {
    tick: () => fire(4),
    light: () => fire(6),
    medium: () => fire(10),
    success: () => fire([6, 28, 10]),
    warning: () => fire([12, 32, 8]),
    error: () => fire([14, 28, 10, 28, 6]),
};

export default haptic;
