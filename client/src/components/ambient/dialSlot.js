import { useEffect, useRef } from 'react';

// Places on the page the ring can move into. The page decides where and how big with ordinary markup and CSS, and the
// ring measures it. Empty when there's nowhere to go, and then the ring rests behind the page.
const slots = new Set();
const watchers = new Set();
const changed = () => watchers.forEach(tell => tell());

export const watchDialSlots = (tell) => {
    watchers.add(tell);
    return () => { watchers.delete(tell); };
};

export const useDialSlot = () => {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        slots.add(el);
        changed();
        return () => { slots.delete(el); changed(); };
    }, []);
    return ref;
};

export const visibleDialSlot = () => {
    for (const el of slots) if (el.isConnected && el.offsetWidth > 0) return el;
    return null;
};
