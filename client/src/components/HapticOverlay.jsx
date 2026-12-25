import React, { useCallback } from 'react';
import { isHapticsEnabled, isIOS } from '../utils/haptics';

/**
 * Transparent native `<input type="checkbox" switch>` overlay for iOS Safari.
 *
 * iOS 26 blocks programmatic `.click()` haptics, so the user's physical tap
 * must hit a real rendered switch element directly. On Android/desktop (or when
 * haptics are disabled), this renders nothing (zero DOM overhead).
 *
 * Place inside a `position: relative` container.
 */
export const HapticOverlay = ({ onChange, className = '' }) => {
    const attachSwitch = useCallback((el) => {
        if (el) el.setAttribute('switch', '');
    }, []);

    if (!isIOS() || !isHapticsEnabled()) return null;

    return (
        <input
            ref={attachSwitch}
            type="checkbox"
            aria-hidden="true"
            tabIndex={-1}
            onChange={onChange}
            className={`absolute inset-0 z-10 m-0 h-full w-full cursor-pointer appearance-auto opacity-[0.001] ${className}`}
        />
    );
};

export default HapticOverlay;
