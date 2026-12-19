'use client';

import { useApp } from '@/context/AppContext';

export function RevenueChart() {
  const { timeRange } = useApp();

  const points =
    timeRange === 'This year'
      ? [32, 44, 39, 53, 48, 62, 70, 64, 76, 72, 83, 91]
      : timeRange === 'This month'
        ? [22, 36, 28, 42, 48, 41, 61, 55, 69, 72, 84, 78]
        : [42, 58, 47, 68, 53, 81, 74];

  const max = Math.max(...points);

  const labels =
    timeRange === 'This year'
      ? ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar']
      : timeRange === 'This month'
        ? ['1 Mar', '4 Mar', '7 Mar', '10 Mar', '13 Mar', '16 Mar', '19 Mar', '22 Mar', '25 Mar', '28 Mar', '31 Mar', '']
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const coords = points
    .map((v, i) => `${(i / (points.length - 1)) * 100},${96 - (v / max) * 78}`)
    .join(' ');

  return (
    <>
      <div className="chart-wrap" aria-label="Revenue line chart">
        <div className="chart-y">
          <span>₹50k</span>
          <span>₹35k</span>
          <span>₹20k</span>
          <span>₹5k</span>
        </div>
        <div className="chart-plot">
          <div className="chart-grid-lines">
            <span />
            <span />
            <span />
            <span />
          </div>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img">
            <defs>
              <linearGradient id="revenueFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#dceee1" stopOpacity=".75" />
                <stop offset="1" stopColor="#dceee1" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points={`0,96 ${coords} 100,96`} fill="url(#revenueFill)" />
            <polyline
              points={coords}
              fill="none"
              stroke="#245c3a"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {points.map((v, i) => (
              <circle
                key={i}
                cx={(i / (points.length - 1)) * 100}
                cy={96 - (v / max) * 78}
                r="1.7"
                fill="#fff"
                stroke="#245c3a"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <div className="chart-tooltip" style={{ left: '54%', top: '19%' }}>
            <strong>₹42,500</strong>
            <small>16 Mar 2024</small>
          </div>
          <div className="chart-x">
            {labels.map((label, i) => (
              <span key={i}>{label}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="chart-footnote">
        <span>
          <i className="legend-dot green" />
          Revenue
        </span>
        <strong>
          ₹2,84,650 <small>+12.5%</small>
        </strong>
      </div>
    </>
  );
}
