import React, { useEffect, useState } from 'react';

/**
 * One fixed photo behind the shell. The photo is blurred and dimmed (see `.app-bg` in modern.css) and the main panel
 * stays a frosted sheet, so the picture reads as mood, never as detail behind text.
 */

export const BACKGROUND_KEYS = {
    image: 'background_image',
    dim: 'background_dim',
    wash: 'background_wash'
};

export const normalizeBackgroundWash = (value) => {
    if (value === null || value === undefined || value === '') return 100;
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, Math.round(number))) : 100;
};

export const isValidBackgroundUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return false;
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
        return false;
    }
};

/**
 * Rewrites Google Drive share links (e.g. /file/d/<id>/view, /open?id=<id>, /uc?id=<id>)
 * into a direct image URL so they work in <img> without extra requests.
 */
export const normalizeBackgroundUrl = (value) => {
    if (!isValidBackgroundUrl(value)) return '';
    const trimmed = value.trim();
    try {
        const url = new URL(trimmed);
        if (url.hostname === 'drive.google.com') {
            const fileMatch = url.pathname.match(/^\/file\/d\/([^/]+)/);
            const id = fileMatch?.[1] || url.searchParams.get('id');
            if (id && (fileMatch || url.pathname === '/open' || url.pathname === '/uc')) {
                return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1920`;
            }
        }
    } catch {
        return '';
    }
    return trimmed;
};

export const readBackground = () => {
    try {
        const image = localStorage.getItem(BACKGROUND_KEYS.image) || '';
        return {
            image: normalizeBackgroundUrl(image),
            dim: localStorage.getItem(BACKGROUND_KEYS.dim) !== 'off',
            wash: normalizeBackgroundWash(localStorage.getItem(BACKGROUND_KEYS.wash))
        };
    } catch {
        return { image: '', dim: true, wash: 100 };
    }
};

export const saveBackground = ({ image, dim, wash }) => {
    try {
        localStorage.setItem(BACKGROUND_KEYS.image, image || '');
        localStorage.setItem(BACKGROUND_KEYS.dim, dim === false ? 'off' : 'on');
        localStorage.setItem(BACKGROUND_KEYS.wash, String(normalizeBackgroundWash(wash)));
    } catch {}
};

const AppBackground = ({ image, dim = true, wash = 100 }) => {
    const [failedImage, setFailedImage] = useState(null);
    const active = Boolean(image) && failedImage !== image;

    // Read by modern.css: switches between blurred/dimmed and clearer photo treatment.
    useEffect(() => {
        const root = document.documentElement;
        if (active) {
            root.dataset.appBg = dim ? 'dim' : 'plain';
        } else {
            delete root.dataset.appBg;
        }
        return () => { delete root.dataset.appBg; };
    }, [active, dim]);

    if (!active) return null;

    return (
        <div aria-hidden="true" className="app-bg" style={{ '--app-bg-wash': normalizeBackgroundWash(wash) / 200 }}>
            <img
                key={image}
                src={image}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setFailedImage(image)}
                className="app-bg__image"
            />
        </div>
    );
};

export default AppBackground;
