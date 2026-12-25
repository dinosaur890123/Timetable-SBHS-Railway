import React from 'react';
import { isHapticsEnabled, isIOS } from '../utils/haptics';

/**
 * Transparent native `<input type="checkbox" switch>` wrapped in a full-size
 * `<label>` for iOS Safari.
 *
 * iOS 26 blocks programmatic `.click()` haptics, so the user's physical tap
 * must hit a real rendered switch/label directly. On Android/desktop (or when
 * haptics are disabled), this renders nothing (zero DOM overhead).
 *
 * Place inside a `position: relative` container.
 */
export const HapticOverlay = ({ onChange, className = '' }) => {
    if (!isIOS() || !isHapticsEnabled()) return null;

    return (
        <label
            aria-hidden="true"
            className={`absolute inset-0 z-10 m-0 flex cursor-pointer items-center justify-center overflow-hidden ${className}`}
        >
            <input
                type="checkbox"
                switch=""
                tabIndex={-1}
                onChange={onChange}
                className="m-0 h-full w-full cursor-pointer opacity-[0.001]"
                style={{ WebkitAppearance: 'auto', appearance: 'auto' }}
            />
        </label>
    );
};

export default HapticOverlay;
