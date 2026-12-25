import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { isSameDayAsBefore, reloadRemark, reloads } from './reloads';

/** A dry word for anyone who keeps refreshing. Only when the page is fine and nothing really has changed. */
const StillSame = ({ day, on, healthy }) => {
    const [remark, setRemark] = useState(null);
    const latest = useRef({});
    latest.current = { on, healthy };
    const said = useRef(false);

    useEffect(() => {
        if (!day || said.current) return undefined;
        said.current = true;
        if (!isSameDayAsBefore(day) || !reloads.previous) return undefined;
        let hide;
        // Long enough for the page to find out whether it's offline or out of date.
        const show = setTimeout(() => {
            if (!latest.current.healthy || document.hidden) return;
            setRemark(reloadRemark({ count: reloads.count, secondsAgo: Math.max(1, Math.round((Date.now() - reloads.previous) / 1000)), on: latest.current.on }));
            hide = setTimeout(() => setRemark(null), 4200);
        }, 1100);
        return () => { clearTimeout(show); clearTimeout(hide); said.current = false; };
    }, [day]);

    return (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[92px] z-40 flex justify-center px-4 md:bottom-7">
            <AnimatePresence>
                {remark && (
                    <motion.p
                        initial={{ opacity: 0, y: 14, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="m-shadow-lg rounded-full border border-m-line bg-m-card px-4 py-2 text-[13px] font-medium text-zinc-700 dark:text-zinc-200"
                    >
                        {remark}
                    </motion.p>
                )}
            </AnimatePresence>
        </div>
    );
};

export default StillSame;
