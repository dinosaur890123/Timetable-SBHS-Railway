import { useLayoutEffect } from 'react';

// Anything that needs the loading screen holds it up; when nobody does, it opens. It lives outside the app, so it can
// stay in one piece while the page underneath changes, and can let the next page in properly.
const holds = new Map();
const watchers = new Set();
let up = false;

const tell = () => watchers.forEach(watch => watch());

export const watchCurtain = (watch) => {
    watchers.add(watch);
    return () => { watchers.delete(watch); };
};
export const currentHold = () => [...holds.values()].at(-1) ?? null;

/** True while the loading screen covers the page. Something that wants to make an entrance should wait for it. */
export const isCurtainUp = () => up;
export const setCurtainUp = (value) => { up = value; };

export const useCurtain = ({ wait, message, hint }) => {
    useLayoutEffect(() => {
        const id = Symbol('hold');
        holds.set(id, { wait, message, hint });
        tell();
        return () => { holds.delete(id); tell(); };
    }, [wait, message, hint]);
};
