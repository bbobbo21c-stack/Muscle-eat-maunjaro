import React from 'react';

interface ProteinGaugeProps {
  currentG: number;
  minDefenseG: number;
  targetG: number;
  size?: number;
}

export const ProteinGauge: React.FC<ProteinGaugeProps> = ({
  currentG,
  minDefenseG,
  targetG,
  size = 168,
}) => {
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const pctToTarget = Math.min(1, Math.max(0, currentG / Math.max(1, targetG)));
  const minMarkerRatio = Math.min(1, Math.max(0, minDefenseG / Math.max(1, targetG)));
  const dashOffset = circumference * (1 - pctToTarget);

  const reachedMin = currentG >= minDefenseG;
  const reachedTarget = currentG >= targetG;

  // Compute angle for the minimum defense line marker dot on the track
  const markerAngleDeg = minMarkerRatio * 360 - 90;
  const markerRad = (markerAngleDeg * Math.PI) / 180;
  const cx = size / 2;
  const cy = size / 2;
  const markerX = cx + radius * Math.cos(markerRad);
  const markerY = cy + radius * Math.sin(markerRad);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id="mintProteinGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#14B8A6" />
          </linearGradient>
        </defs>
        {/* Background track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />
        {/* Active progress arc */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="url(#mintProteinGradient)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>

      {/* Minimum defense line notch */}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="pointer-events-none absolute inset-0"
      >
        <circle
          cx={markerX}
          cy={markerY}
          r={4.5}
          fill={reachedMin ? '#047857' : '#0F172A'}
          stroke="#FFFFFF"
          strokeWidth={2}
        />
      </svg>

      {/* Center numeric readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span className="text-xs font-medium text-slate-500">오늘 단백질</span>
        <div className="mt-0.5 flex items-baseline gap-0.5">
          <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {Math.round(currentG * 10) / 10}
          </span>
          <span className="text-sm font-semibold text-slate-500">g</span>
        </div>
        <span
          className={`mt-1 text-xs font-semibold tabular-nums ${
            reachedTarget
              ? 'text-emerald-600'
              : reachedMin
                ? 'text-teal-600'
                : 'text-slate-600'
          }`}
        >
          {reachedTarget
            ? '목표 달성 완료'
            : reachedMin
              ? '방어선 돌파'
              : `목표 ${targetG}g`}
        </span>
      </div>
    </div>
  );
};
