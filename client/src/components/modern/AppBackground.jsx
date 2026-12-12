import React, { useEffect, useState } from 'react';

/**
 * One fixed photo behind the shell. The photo is blurred and dimmed (see `.app-bg` in modern.css) and the main panel
 * stays a frosted sheet, so the picture reads as mood, never as detail behind text.
 */

export const BACKGROUND_KEYS = {
    image: 'background_image',
    dim: 'background_dim'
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

export const readBackground = () => {
    try {
        const image = localStorage.getItem(BACKGROUND_KEYS.image) || '';
        return {
            image: isValidBackgroundUrl(image) ? image.trim() : '',
            dim: localStorage.getItem(BACKGROUND_KEYS.dim) !== 'off'
        };
    } catch {
        return { image: '', dim: true };
    }
};

export const saveBackground = ({ image, dim }) => {
    try {
        localStorage.setItem(BACKGROUND_KEYS.image, image || '');
        localStorage.setItem(BACKGROUND_KEYS.dim, dim === false ? 'off' : 'on');
    } catch {}
};

const AppBackground = ({ image, dim = true }) => {
    const [failed, setFailed] = useState(false);
    const active = Boolean(image) && !failed;

    useEffect(() => setFailed(false), [image]);

    // Read by modern.css: the panel turns translucent and the photo gets its veil.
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
        <div aria-hidden="true" className="app-bg">
            <img
                key={image}
                src={image}
                alt=""
                referrerPolicy="no-referrer"
                decoding="async"
                onError={() => setFailed(true)}
                className="app-bg__image"
            />
        </div>
    );
};

export default AppBackground;
