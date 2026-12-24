import React, { useEffect, useRef } from 'react';
import { ARC_ANGLES, createOrbits, HALF_ARC, THICKNESS } from './orbits';

const IN_SYNC = ARC_ANGLES.map(angle => ({ angle, half: HALF_ARC, size: 1, thickness: THICKNESS, tilt: 0, lean: 0, comet: 0, flash: 0 }));
const DOTS_PER_PIXEL = 1.5; // in each arc

/**
 * The loading animation, small: five arcs of dots falling in and out of sync. It takes the text colour around it, with the
 * accent on the one lit arc. With reduced motion the ring stays put and the light goes round it instead.
 */
const SyncMark = ({ size = 48, className = '' }) => {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const dpr = Math.min(window.devicePixelRatio || 1, 2) * (Number(getComputedStyle(document.body).zoom) || 1);
        canvas.width = canvas.height = Math.round(size * dpr);
        const orbits = createOrbits();
        const dots = Array.from({ length: 5 * Math.round(size * DOTS_PER_PIXEL) }, (_, n) => ({
            arc: n % 5, u: Math.random(), v: Math.random() * Math.PI * 2, far: Math.sqrt(Math.random()), size: 0.6 + Math.random() * 0.7
        }));
        const styles = getComputedStyle(canvas);
        const neutral = styles.color;
        const lit = `hsl(${styles.getPropertyValue('--color-accent')})`;
        const R = size * 0.31;
        const dot = 0.6 + size / 300;
        let raf = 0;
        let last = performance.now();
        let time = 0;

        const draw = (arcs, brightness) => {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, size, size);
            ctx.translate(size / 2, size / 2);
            const place = (x, y, scale, colour, alpha) => {
                ctx.globalAlpha = Math.min(1, alpha);
                ctx.fillStyle = colour;
                ctx.beginPath();
                ctx.arc(x, y, dot * scale, 0, Math.PI * 2);
                ctx.fill();
            };
            dots.forEach(({ arc: i, u, v, far, size: scale }) => {
                const arc = arcs[i];
                const s = u * 2 - 1;
                const angle = arc.angle + s * (arc.half + arc.thickness * 0.8);
                const cap = Math.sqrt(Math.max(0.05, 1 - Math.max(0, Math.abs(s) - 0.75) ** 2 * 16));
                const reach = R * (arc.size + arc.thickness * Math.cos(v) * far * cap);
                const [x, y, z] = [Math.sin(angle) * reach, -Math.cos(angle) * reach, R * arc.thickness * Math.sin(v) * far * cap];
                // Lean the orbit over about a line through its middle.
                const [kx, ky, c, sn] = [Math.cos(arc.lean), Math.sin(arc.lean), Math.cos(arc.tilt), Math.sin(arc.tilt)];
                const along = (kx * x + ky * y) * (1 - c);
                const px = x * c + ky * z * sn + kx * along;
                const py = y * c - kx * z * sn + ky * along;
                const depth = 1 + (z * c + (kx * y - ky * x) * sn) / (R * 5);
                const comet = 1 - arc.comet + arc.comet * u ** 1.5;
                place(px * depth, py * depth, scale * depth, i ? neutral : lit, (0.3 + 0.7 * comet + arc.flash) * brightness(i));
            });
            ctx.globalAlpha = brightness(5);
            ctx.fillStyle = neutral;
            ctx.beginPath();
            ctx.arc(0, 0, R * 0.17 * (1 + orbits.pulse * 0.35), 0, Math.PI * 2);
            ctx.fill();
        };

        const loop = (now) => {
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            time += dt;
            if (reducedMotion) {
                draw(IN_SYNC, (i) => (i === 5 ? 0.8 : 0.35 + 0.65 * Math.max(0, Math.cos(time * 1.6 - i * 1.257))));
            } else {
                orbits.update(dt);
                draw(orbits.arcs(), () => 1);
            }
            raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(raf);
    }, [size]);

    return <canvas ref={canvasRef} aria-hidden="true" className={className} style={{ width: size, height: size }} />;
};

export default SyncMark;
