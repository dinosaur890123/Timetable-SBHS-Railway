import React, { useEffect, useRef, useState } from 'react';
import { currentHold, setCurtainUp, useCurtain, watchCurtain } from './curtain';
import { createLoaderField } from './loaderField';
import SynchronLoader from '../SynchronLoader';
import './loader.css';

const FADE_MS = 260;

/**
 * Put this where something is loading. If it takes longer than `wait` milliseconds the loading screen goes up, and when
 * this unmounts the screen opens onto whatever took its place.
 */
export const LoadingHold = ({ wait = 150, message, hint }) => {
    useCurtain({ wait, message, hint });
    return <div className="min-h-screen bg-m-page" />;
};

const Curtain = ({ hold, leaving, onGone }) => {
    const rootRef = useRef(null);
    const hostRef = useRef(null);
    const fieldRef = useRef(null);
    const raisedAt = useRef(performance.now());
    const [plain, setPlain] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const [fading, setFading] = useState(false);

    useEffect(() => {
        if (plain) return undefined;
        const root = rootRef.current;
        let field = null;
        try {
            field = createLoaderField({
                host: hostRef.current,
                onOpen: (radius, x, y) => {
                    // From here the page underneath is showing, and can be used.
                    setCurtainUp(false);
                    // The field measures the screen; CSS lengths in here are scaled by --ui-scale.
                    const scale = root.getBoundingClientRect().width / root.offsetWidth || 1;
                    root.dataset.open = '';
                    Object.entries({ '--open': radius, '--x': x, '--y': y })
                        .forEach(([name, value]) => root.style.setProperty(name, `${(value / scale).toFixed(1)}px`));
                },
                onDone: onGone
            });
        } catch (error) {
            console.warn('Loading screen is drawing without WebGL:', error);
        }
        if (!field) {
            setPlain(true);
            return undefined;
        }
        fieldRef.current = field;
        return () => {
            field.destroy();
            fieldRef.current = null;
        };
    }, [plain, onGone]);

    useEffect(() => {
        if (!leaving) return undefined;
        // Barely seen: just fade, rather than make anyone sit through an ending.
        if (fieldRef.current && performance.now() - raisedAt.current > 700) {
            fieldRef.current.finish();
            return undefined;
        }
        setFading(true);
        setCurtainUp(false);
        const timer = setTimeout(onGone, FADE_MS);
        return () => clearTimeout(timer);
    }, [leaving, onGone]);

    return (
        <div
            ref={rootRef}
            className="curtain dark"
            data-instant={hold.wait === 0 ? '' : undefined}
            data-fading={fading ? '' : undefined}
            data-leaving={leaving ? '' : undefined}
        >
            <div ref={hostRef} className="curtain__field" aria-hidden="true" />
            {plain && <SynchronLoader size={120} decorative className="curtain__mark" />}
            <div role="status" className="curtain__words">
                <p className={hold.message ? '' : 'sr-only'}>{hold.message || 'Loading Synchron'}</p>
                {hold.hint && <p className="curtain__hint">{hold.hint}</p>}
            </div>
        </div>
    );
};

/** The loading screen. One of these sits beside the app for good; LoadingHold raises it. */
const LoadingCurtain = () => {
    const [hold, setHold] = useState(null);
    const [leaving, setLeaving] = useState(false);
    const shown = useRef(false);
    const settleRef = useRef(() => {});

    useEffect(() => {
        let timer = 0;
        const settle = () => {
            clearTimeout(timer);
            const next = currentHold();
            if (shown.current) {
                if (next) setHold(next);
                // One thing often hands over to another, so make sure nobody else needs it first.
                timer = setTimeout(() => { if (!currentHold()) setLeaving(true); }, 40);
            } else if (next) {
                const show = () => {
                    shown.current = true;
                    setCurtainUp(true);
                    setLeaving(false);
                    setHold(currentHold());
                };
                if (next.wait <= 0) show();
                else timer = setTimeout(show, next.wait);
            }
        };
        settleRef.current = settle;
        const unwatch = watchCurtain(settle);
        settle();
        return () => { clearTimeout(timer); unwatch(); };
    }, []);

    const onGone = useRef(() => {
        shown.current = false;
        setCurtainUp(false);
        setHold(null);
        setLeaving(false);
        settleRef.current(); // in case something started loading while it was opening
    }).current;

    return hold && <Curtain hold={hold} leaving={leaving} onGone={onGone} />;
};

export default LoadingCurtain;
