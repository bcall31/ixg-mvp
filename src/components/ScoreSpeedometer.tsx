"use client";

import { useId } from "react";

/**
 * Semicircular gauge only (no score overlay). Green (low) → yellow → red (high) for 0–100 scores.
 */
export function ScoreGauge({ score }: { score: number }) {
  const s = Math.min(100, Math.max(0, score));
  const needleDeg = -90 + (s / 100) * 180;
  const uid = useId().replace(/:/g, "");

  return (
    <div className="flex h-[7.5rem] w-full max-w-[15rem] items-end justify-center justify-self-center md:justify-self-end">
      <svg viewBox="0 0 200 110" className="h-full w-full max-w-[15rem]" aria-hidden>
        <defs>
          <linearGradient id={`gaugeGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
        </defs>
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke={`url(#gaugeGrad-${uid})`}
          strokeWidth="18"
          strokeLinecap="round"
        />
        <g transform="translate(100, 100)">
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="-72"
            stroke="#0f172a"
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${needleDeg})`}
          />
          <circle cx="0" cy="0" r="5" fill="#0f172a" />
        </g>
      </svg>
    </div>
  );
}
