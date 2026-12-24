import React from 'react';

// Exact 5-arc geometry from synchron-ring-warm-vector.svg, ordered clockwise from top-right.
const RING_ARCS = [
  'M28.203 8.562A16 16 0 0 1 37.384 15.232',
  'M39.981 23.227A16 16 0 0 1 36.475 34.019',
  'M29.674 38.96A16 16 0 0 1 18.326 38.96',
  'M11.525 34.019A16 16 0 0 1 8.019 23.227',
  'M10.616 15.232A16 16 0 0 1 19.797 8.562'
];

const SynchronLoader = ({ size = 48, className = '', decorative = false }) => (
  <svg
    viewBox="0 0 48 48"
    width={size}
    height={size}
    role={decorative ? undefined : 'status'}
    aria-label={decorative ? undefined : 'Loading'}
    aria-hidden={decorative || undefined}
    className={`synchron-loader ${className}`.trim()}
  >
    <g fill="none" strokeLinecap="round">
      <path d={RING_ARCS.join('')} strokeWidth="4.6" className="synchron-loader__base" />
      {RING_ARCS.map((d, i) => (
        <g
          key={i}
          className="synchron-loader__pulse"
          style={{ animationDelay: `${-(5 - i) * 0.19}s` }}
        >
          <path d={d} strokeWidth="12" className="synchron-loader__bloom" />
          <path d={d} strokeWidth="7.4" className="synchron-loader__glow" />
          <path d={d} strokeWidth="4.6" className="synchron-loader__arc" />
          <path d={d} strokeWidth="1.9" className="synchron-loader__core" />
        </g>
      ))}
    </g>
  </svg>
);

export default SynchronLoader;
