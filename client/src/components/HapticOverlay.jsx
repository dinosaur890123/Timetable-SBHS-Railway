import React, { useCallback, useSyncExternalStore } from 'react';
import { isHapticsEnabled, isIOS, onHapticsChange } from '../utils/haptics';

/**
 * Makes a tap tick on iPhone, where a page can't ask for a vibration itself.
 *
 * The only thing Safari ticks for is its own switch, and since iOS 26.5 only when a real finger is behind it.
 * So the finger lands on an invisible label, which passes the tap on to a hidden switch. The label matters: a
 * switch laid straight over a button takes hold of the touch, and the page can't be scrolled from there.
 *
 * Use it inside a button with nothing else to do, or beside one with `onChange` as what the button does.
 * Either way the parent has to be `position: relative`. Renders nothing anywhere but iOS.
 */
export const HapticOverlay = ({ onChange, className = '' }) => {
    const enabled = useSyncExternalStore(onHapticsChange, isHapticsEnabled);

    const attachSwitch = useCallback((el) => {
        if (!el) return;
        el.setAttribute('switch', '');
        // The label's own tap has already reached the button. This one is only for the tick.
        el.addEventListener('click', event => event.stopPropagation());
    }, []);

    if (!isIOS() || !enabled) return null;

    return (
        <label
            aria-hidden="true"
            onClick={onChange ? () => onChange() : undefined}
            className={`haptic-tap ${className}`}
        >
            {/* Hidden rather than see-through, so it can't take the touch, the focus or the keyboard. */}
            <input ref={attachSwitch} type="checkbox" className="haptic-tap__switch" />
        </label>
    );
};

export default HapticOverlay;
