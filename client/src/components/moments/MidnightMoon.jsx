import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isCurtainUp } from '../loader/curtain';
import './moments.css';

const SEEN = 'moon_seen';
const LENGTH = 5600;
const LEAVING = 1050;

const seenTonight = (night) => { try { return localStorage.getItem(SEEN) === night; } catch { return true; } };

/**
 * Past midnight, the moon comes up once. It plays the first time the app is open after twelve each night, whether that's
 * someone arriving or someone still here as the day turns over. Any press, key or scroll sends it away.
 */
const MidnightMoon = ({ night, headline, detail }) => {
    const [stage, setStage] = useState(null); // null, 'up', then 'leaving'
    const hostRef = useRef(null);
    const ready = Boolean(night && headline);

    useEffect(() => {
        if (!ready || seenTonight(night) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        const waiting = setInterval(() => {
            if (document.hidden || isCurtainUp()) return;
            clearInterval(waiting);
            try { localStorage.setItem(SEEN, night); } catch { return; }
            setStage('up');
        }, 400);
        return () => clearInterval(waiting);
    }, [ready, night]);

    useEffect(() => {
        if (stage !== 'up') return undefined;
        let field = null;
        let cancelled = false;
        let leaving = false;
        const leave = () => {
            if (leaving) return;
            leaving = true;
            field?.leave();
            setStage('leaving');
        };
        import('./moonField')
            .then(({ createMoonField }) => {
                if (cancelled) return;
                field = createMoonField(hostRef.current);
                if (!field) setStage(null);
            })
            .catch(() => setStage(null));
        const timer = setTimeout(leave, LENGTH);
        const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
        events.forEach(type => window.addEventListener(type, leave, { passive: true }));
        return () => {
            cancelled = true;
            clearTimeout(timer);
            events.forEach(type => window.removeEventListener(type, leave));
            setTimeout(() => field?.destroy(), LEAVING);
        };
    }, [stage]);

    useEffect(() => {
        if (stage !== 'leaving') return undefined;
        const timer = setTimeout(() => setStage(null), LEAVING);
        return () => clearTimeout(timer);
    }, [stage]);

    if (!stage) return null;
    return createPortal(
        // The greeting says the same thing, and that's the one to read out.
        <div className="midnight" data-leaving={stage === 'leaving' ? '' : undefined} aria-hidden="true">
            <div ref={hostRef} className="midnight__sky" />
            <div className="midnight__words">
                <p className="midnight__headline">{headline}</p>
                {detail && <p className="midnight__detail">{detail}</p>}
            </div>
        </div>,
        document.body
    );
};

export default MidnightMoon;
