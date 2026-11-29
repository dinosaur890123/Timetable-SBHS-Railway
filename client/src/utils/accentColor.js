/**
 * Smart accent color normalization and WCAG contrast calculation.
 * Adapts any user-picked hex color to fit Synchron's refined palette
 * and guarantees readable foreground contrast in both light and dark modes.
 */

const clamp = (val, min, max) => Math.min(max, Math.max(min, val));

export function hexToRgb(hex) {
    if (typeof hex !== 'string') return { r: 35, g: 59, b: 121 };
    const clean = hex.replace('#', '').trim();
    const full = clean.length === 3
        ? clean.split('').map(c => c + c).join('')
        : clean;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 35, g: 59, b: 121 };
    const num = parseInt(full, 16);
    return {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255
    };
}

export function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case rn: h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6; break;
            case gn: h = ((bn - rn) / d + 2) / 6; break;
            case bn: h = ((rn - gn) / d + 4) / 6; break;
        }
    }

    return {
        h: Math.round(h * 360),
        s: Math.round(s * 100),
        l: Math.round(l * 100)
    };
}

export function hslToRgb(h, s, l) {
    const sn = s / 100;
    const ln = l / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = ln - c / 2;
    let rn = 0, gn = 0, bn = 0;

    if (h < 60) { rn = c; gn = x; }
    else if (h < 120) { rn = x; gn = c; }
    else if (h < 180) { gn = c; bn = x; }
    else if (h < 240) { gn = x; bn = c; }
    else if (h < 300) { rn = x; bn = c; }
    else { rn = c; bn = x; }

    return {
        r: Math.round((rn + m) * 255),
        g: Math.round((gn + m) * 255),
        b: Math.round((bn + m) * 255)
    };
}

function relativeLuminance(r, g, b) {
    const toLinear = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Normalizes a hex color into Synchron's accent range for the active mode
 * and computes a high-contrast foreground color.
 */
export function computeSmartAccent(hex, isDark) {
    const { r, g, b } = hexToRgb(hex);
    let { h, s, l } = rgbToHsl(r, g, b);

    // Keep near-achromatic picks clean; otherwise clamp saturation to avoid neon glare
    if (s >= 8) {
        s = clamp(s, 28, 82);
    }

    // Yellow/green/cyan hues (45..185) appear brighter at the same lightness;
    // tighten upper lightness in light mode so text-accent remains legible.
    const isBrightHue = h >= 45 && h <= 185;
    if (isDark) {
        l = clamp(l, 52, 70);
    } else {
        l = clamp(l, 26, isBrightHue ? 42 : 48);
    }

    const normRgb = hslToRgb(h, s, l);
    const lum = relativeLuminance(normRgb.r, normRgb.g, normRgb.b);

    // Compare WCAG contrast against white (L=1) vs dark ink (L=0.015)
    const whiteContrast = 1.05 / (lum + 0.05);
    const darkContrast = (lum + 0.05) / 0.065;
    const contrastHsl = whiteContrast >= darkContrast ? '0 0% 100%' : '240 5.9% 10%';

    return {
        accentHsl: `${h} ${s}% ${l}%`,
        contrastHsl
    };
}

export function applyCustomAccent(hex, isDark) {
    const { accentHsl, contrastHsl } = computeSmartAccent(hex, isDark);
    const root = document.documentElement;
    root.style.setProperty('--color-accent', accentHsl);
    root.style.setProperty('--color-accent-contrast', contrastHsl);
}

export function clearCustomAccent() {
    const root = document.documentElement;
    root.style.removeProperty('--color-accent');
    root.style.removeProperty('--color-accent-contrast');
}
