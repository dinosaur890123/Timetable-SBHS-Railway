import { useState, useEffect, useCallback } from 'react';

const MOBILE_QUERY = '(max-width: 639px), (pointer: coarse), (hover: none)';

const checkIsMobile = () => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(MOBILE_QUERY).matches;
};

const syncDocumentRoot = (targetDoc) => {
    const src = document.documentElement;
    const dst = targetDoc.documentElement;
    dst.className = src.className;
    dst.style.cssText = src.style.cssText;
    for (const attr of ['data-ui', 'data-look']) {
        const val = src.getAttribute(attr);
        if (val === null) dst.removeAttribute(attr);
        else dst.setAttribute(attr, val);
    }
};

const copyHeadStyles = (targetDoc) => {
    document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
        targetDoc.head.appendChild(node.cloneNode(true));
    });
};

export const useNowCardPip = () => {
    const [pipWindow, setPipWindow] = useState(null);
    const [isMobile, setIsMobile] = useState(checkIsMobile);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia(MOBILE_QUERY);
        const onChange = () => setIsMobile(mq.matches);
        onChange();
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    const isSupported = typeof window !== 'undefined' && 'documentPictureInPicture' in window;
    const canPopout = isSupported && !isMobile;

    const closePip = useCallback(() => {
        setPipWindow((prev) => {
            if (prev && !prev.closed) prev.close();
            return null;
        });
    }, []);

    const openPip = useCallback(async () => {
        if (!canPopout || pipWindow) return;
        try {
            const win = await window.documentPictureInPicture.requestWindow({
                width: 312,
                height: 204,
            });

            win.document.title = 'Synchron — Now';
            copyHeadStyles(win.document);
            syncDocumentRoot(win.document);

            win.document.body.className = 'm-0 p-2.5 min-h-screen flex items-center justify-center antialiased overflow-hidden select-none';
            win.document.body.style.backgroundColor = 'rgb(var(--m-page, 255 255 255))';

            const observer = new MutationObserver(() => syncDocumentRoot(win.document));
            observer.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class', 'style', 'data-ui', 'data-look'],
            });

            const handlePageHide = () => {
                observer.disconnect();
                setPipWindow(null);
            };
            win.addEventListener('pagehide', handlePageHide, { once: true });

            setPipWindow(win);
        } catch (err) {
            console.error('Failed to open Picture-in-Picture window:', err);
        }
    }, [canPopout, pipWindow]);

    useEffect(() => {
        if (!pipWindow) return;
        const handleBeforeUnload = () => {
            if (!pipWindow.closed) pipWindow.close();
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [pipWindow]);

    return {
        pipWindow,
        isPipOpen: Boolean(pipWindow),
        canPopout,
        openPip,
        closePip,
    };
};
