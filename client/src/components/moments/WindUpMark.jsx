import { useEffect, useRef } from 'react';
import { holdRing, releaseRing, spinAt, watchSpin } from '../ambient/ringSpin';
import './moments.css';

const HOLD = 300;
const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The logo's ring, turning with the day ring. Sits on top of the ordinary mark. */
export const SpinMark = () => {
    const ref = useRef(null);
    useEffect(() => {
        let raf = 0;
        const turn = () => {
            const { angle, active } = spinAt();
            if (ref.current) ref.current.style.transform = active ? `rotate(${angle}rad)` : '';
            raf = active ? requestAnimationFrame(turn) : 0;
        };
        const unwatch = watchSpin(() => { if (!raf) raf = requestAnimationFrame(turn); });
        return () => { cancelAnimationFrame(raf); unwatch(); };
    }, []);
    return <img ref={ref} src="/synchron-ring-warm-vector.svg" alt="" draggable={false} className="spin-mark" />;
};

/** Props for the logo button: a tap does what it always did, and holding it winds up the ring. */
export const useWindUp = (onTap) => {
    const press = useRef({ timer: 0, wound: false });
    const letGo = () => {
        clearTimeout(press.current.timer);
        if (press.current.held) releaseRing();
        press.current.held = false;
    };
    useEffect(() => letGo, []);
    return {
        onPointerDown: (event) => {
            press.current.wound = false;
            if (event.button || isStill()) return;
            const { currentTarget, pointerId } = event;
            press.current.timer = setTimeout(() => {
                Object.assign(press.current, { held: true, wound: true });
                try { currentTarget.setPointerCapture(pointerId); } catch { /* the finger has already gone */ }
                holdRing();
            }, HOLD);
        },
        onPointerUp: letGo,
        onPointerCancel: letGo,
        onPointerLeave: () => { if (!press.current.held) letGo(); },
        onContextMenu: (event) => { if (press.current.held) event.preventDefault(); },
        // The click that ends a hold isn't a request to go anywhere.
        onClick: () => { if (!press.current.wound) onTap(); press.current.wound = false; }
    };
};
