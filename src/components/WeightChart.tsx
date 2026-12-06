import React, { useId, useMemo, useState } from 'react';
import { Scale } from 'lucide-react';
import type { CycleDayLog, DoseEntry, WeightEntry } from '../types/app';
import {
  addDaysToDateKey,
  computeWeightEMA,
  diffDaysBetweenKeys,
  formatNumBR,
  formatShortDateBR,
  getDoseColor,
  toDateKey,
  type CycleAnalysis,
} from '../utils/calculations';

interface WeightChartProps {
  weights: WeightEntry[];
  doses?: DoseEntry[];
  goalWeightKg: number;
  weeklyRateKg?: number | null;
  todayKey?: string;
  cycleLogs: Record<string, CycleDayLog>;
  cycleAnalysis: CycleAnalysis;
  showCycle?: boolean;
}

type TimeRange = '1M' | '3M' | '6M' | 'all';

function getDateKeyFromISO(iso: string): string {
  if (iso.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return toDateKey(new Date(iso));
}

function isCycleHighlightedDay(
  dateKey: string,
  cycleLogs: Record<string, CycleDayLog>,
  cycleAnalysis: CycleAnalysis
): { highlighted: boolean; reason: string } {
  const log = cycleLogs[dateKey];
  if (log && log.flow !== 'none' && log.flow !== 'spotting') {
    return { highlighted: true, reason: 'Dia menstrual registrado' };
  }
  if (cycleAnalysis.predictedPeriodKeys.has(dateKey)) {
    return { highlighted: true, reason: 'Menstruação prevista' };
  }
  if (cycleAnalysis.hasData) {
    if (cycleAnalysis.ovulationDate && cycleAnalysis.nextPeriodStart) {
      const afterOv = diffDaysBetweenKeys(cycleAnalysis.ovulationDate, dateKey);
      const beforeNext = diffDaysBetweenKeys(dateKey, cycleAnalysis.nextPeriodStart);
      if (afterOv > 1 && beforeNext > 0) {
        return { highlighted: true, reason: 'Fase lútea (TPM — retenção comum)' };
      }
    }
    for (const startKey of cycleAnalysis.cycleStarts) {
      const daysBeforeStart = diffDaysBetweenKeys(dateKey, startKey);
      if (daysBeforeStart >= 1 && daysBeforeStart <= 13) {
        return { highlighted: true, reason: 'Fase pré-menstrual (retenção comum)' };
      }
    }
  }
  return { highlighted: false, reason: '' };
}

export const WeightChart: React.FC<WeightChartProps> = ({
  weights,
  doses = [],
  goalWeightKg,
  weeklyRateKg = null,
  todayKey,
  cycleLogs,
  cycleAnalysis,
  showCycle = true,
}) => {
  const uid = useId();
  const gradId = `weightAreaGrad-${uid}`;
  const [range, setRange] = useState<TimeRange>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showTrend, setShowTrend] = useState(false);

  const sortedAll = useMemo(
    () =>
      [...weights]
        .filter((w) => Number.isFinite(w.weightKg) && !Number.isNaN(new Date(w.dateISO).getTime()))
        .sort((a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()),
    [weights]
  );

  const sortedDoses = useMemo(
    () =>
      [...doses]
        .filter((d) => !Number.isNaN(new Date(d.dateISO).getTime()))
        .sort((a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()),
    [doses]
  );

  const sorted = useMemo(() => {
    if (range === 'all' || sortedAll.length === 0) return sortedAll;
    const anchorKey = todayKey ?? toDateKey(new Date(sortedAll[sortedAll.length - 1].dateISO));
    const daysBack = range === '1M' ? 30 : range === '3M' ? 90 : 180;
    const cutoff = addDaysToDateKey(anchorKey, -daysBack);
    const filtered = sortedAll.filter((w) => getDateKeyFromISO(w.dateISO) >= cutoff);
    return filtered.length > 0 ? filtered : sortedAll;
  }, [sortedAll, range, todayKey]);

  const emaValues = useMemo(() => computeWeightEMA(sorted, 0.35), [sorted]);

  // Active dose at any timestamp
  const getActiveDoseAt = (timeMs: number): number | null => {
    let active: number | null = null;
    for (const d of sortedDoses) {
      if (new Date(d.dateISO).getTime() <= timeMs) {
        active = d.doseMg;
      } else {
        break;
      }
    }
    return active;
  };

  if (sorted.length < 1) {
    return (
      <div className="editorial-card p-6 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FDECF1] dark:bg-[#351B25] text-[#E5386B] dark:text-[#F45D86]">
          <Scale className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5]">
          Ainda não há pesagens registradas
        </p>
        <p className="mt-1 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
          Adicione seu primeiro peso abaixo para acompanhar sua curva dose a dose.
        </p>
      </div>
    );
  }

  const width = 600;
  const height = 258;
  const padLeft = 18;
  const padRight = 46; // Y-axis labels on the right like Image 4!
  const padTop = 36;
  const padBottom = 32;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const safeGoal = Number.isFinite(goalWeightKg) && goalWeightKg > 0 ? goalWeightKg : null;
  const allValues = sorted.map((w) => w.weightKg);
  const weightMin = Math.min(...allValues);
  const weightMax = Math.max(...allValues);

  const includeGoalInScale =
    safeGoal !== null &&
    Math.abs(safeGoal - weightMin) <= 15 &&
    Math.abs(safeGoal - weightMax) <= 15;

  const rawMin = includeGoalInScale && safeGoal !== null ? Math.min(weightMin, safeGoal) : weightMin;
  const rawMax = includeGoalInScale && safeGoal !== null ? Math.max(weightMax, safeGoal) : weightMax;
  const span = Math.max(3, rawMax - rawMin);
  const yMin = Math.floor((rawMin - span * 0.16) * 2) / 2;
  const yMax = Math.ceil((rawMax + span * 0.18) * 2) / 2;
  const yRange = Math.max(1, yMax - yMin);

  const times = sorted.map((w) => new Date(w.dateISO).getTime());
  const minTime = times[0];
  const lastTime = times[times.length - 1];
  const hasProjection =
    sorted.length >= 2 && weeklyRateKg !== null && weeklyRateKg > 0.05 && safeGoal !== null;
  const projectionHorizonMs = hasProjection ? 21 * 86400000 : 0;
  const maxTime = lastTime + projectionHorizonMs;
  const timeSpan = maxTime - minTime;

  const getXByTime = (t: number) => {
    if (sorted.length === 1 || timeSpan <= 0) return padLeft + chartW / 2;
    return padLeft + ((t - minTime) / timeSpan) * chartW;
  };

  const getY = (kg: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, kg));
    return padTop + ((yMax - clamped) / yRange) * chartH;
  };

  const points = sorted.map((entry, idx) => {
    const dateKey = getDateKeyFromISO(entry.dateISO);
    const activeDose = getActiveDoseAt(times[idx]);
    const color = activeDose !== null ? getDoseColor(activeDose) : '#E5386B';
    const cycleInfo = showCycle
      ? isCycleHighlightedDay(dateKey, cycleLogs, cycleAnalysis)
      : { highlighted: false, reason: '' };
    return {
      entry,
      dateKey,
      activeDose,
      color,
      x: getXByTime(times[idx]),
      y: getY(entry.weightKg),
      emaY: getY(emaValues[idx] ?? entry.weightKg),
      ...cycleInfo,
    };
  });

  // Floating dose pills at the start of each dose tier (Image 4 signature!)
  const dosePills: Array<{ id: string; x: number; y: number; doseMg: number; color: string }> = [];
  let prevPillDose: number | null = null;
  let lastPillX = -100;
  for (const pt of points) {
    if (pt.activeDose !== null && pt.activeDose !== prevPillDose) {
      if (pt.x - lastPillX >= 56) {
        dosePills.push({
          id: `${pt.entry.id}-${pt.activeDose}`,
          x: Math.max(padLeft + 26, Math.min(width - padRight - 26, pt.x)),
          y: Math.max(padTop - 8, pt.y - 20),
          doseMg: pt.activeDose,
          color: pt.color,
        });
        lastPillX = pt.x;
      }
      prevPillDose = pt.activeDose;
    }
  }

  const areaPath =
    points.length > 1
      ? points
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ') +
        ` L ${points[points.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const emaPath =
    points.length > 2
      ? points
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.emaY.toFixed(1)}`)
          .join(' ')
      : '';

  // Future dashed projection
  const lastPt = points[points.length - 1];
  const projectedWeight =
    hasProjection && weeklyRateKg !== null && safeGoal !== null
      ? Math.max(safeGoal, lastPt.entry.weightKg - weeklyRateKg * 3)
      : null;
  const projEndX = getXByTime(maxTime);
  const projEndY = projectedWeight !== null ? getY(projectedWeight) : null;

  const goalY = safeGoal !== null ? getY(safeGoal) : null;
  const goalLabelText = safeGoal !== null ? `Meta ${formatNumBR(safeGoal, 1)} kg` : '';
  const goalBadgeWidth = Math.max(82, goalLabelText.length * 6.3 + 16);

  const yTicks = [0, 1 / 3, 2 / 3, 1].map((t) => {
    const val = yMax - t * yRange;
    return { val: Number(val.toFixed(1)), y: padTop + t * chartH };
  });

  const xLabelIndices = (() => {
    if (points.length <= 4) return points.map((_, i) => i);
    const step = (points.length - 1) / 3;
    return Array.from(
      new Set([0, Math.round(step), Math.round(step * 2), points.length - 1])
    );
  })();

  const activePoint =
    (selectedId ? points.find((p) => p.entry.id === selectedId) : null) ??
    points[points.length - 1];

  return (
    <div className="editorial-card p-4 space-y-3">
      {/* Time Range Segmented Pill (1M | 3M | 6M | Tudo) — Image 4 */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Período do gráfico"
          className="grid flex-1 grid-cols-4 rounded-full bg-[#FDF7F9] dark:bg-[#261D22] p-1 border border-[#F1E0E6] dark:border-[#33272F]"
        >
          {(
            [
              { id: '1M', label: '1M' },
              { id: '3M', label: '3M' },
              { id: '6M', label: '6M' },
              { id: 'all', label: 'Tudo' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={range === opt.id}
              onClick={() => setRange(opt.id)}
              className={`rounded-full py-1 text-xs font-semibold transition ${
                range === opt.id
                  ? 'bg-white dark:bg-[#1D171B] text-[#1A1518] dark:text-[#F8F3F5] shadow-xs'
                  : 'text-[#6C5D64] dark:text-[#B4A3AB]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {points.length > 2 && (
          <button
            type="button"
            onClick={() => setShowTrend((v) => !v)}
            aria-pressed={showTrend}
            className={`shrink-0 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              showTrend
                ? 'border-[#9B3FA0] bg-[#F7EBF8] text-[#7D2F82] dark:bg-[#311C33] dark:text-[#DF9CE3]'
                : 'border-[#F1E0E6] dark:border-[#33272F] text-[#6C5D64] dark:text-[#B4A3AB]'
            }`}
          >
            Tendência
          </button>
        )}
      </div>

      {/* Floating Callout Summary (Image 4 style) */}
      <div className="flex items-center justify-between gap-2">
        <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-1.5">
          <p className="text-sm font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
            {formatNumBR(activePoint.entry.weightKg, 1)}{' '}
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">kg</span>
          </p>
          <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
            {formatShortDateBR(activePoint.entry.dateISO)}
            {activePoint.activeDose !== null && (
              <>
                {' '}
                ·{' '}
                <span style={{ color: activePoint.color }} className="font-semibold">
                  {formatNumBR(activePoint.activeDose, activePoint.activeDose % 1 === 0 ? 0 : 1)} mg
                </span>
              </>
            )}
            {activePoint.entry.bodyFatPercent !== undefined && (
              <> · {formatNumBR(activePoint.entry.bodyFatPercent, 1)}% gord.</>
            )}
            {activePoint.highlighted && ` · ${activePoint.reason}`}
          </p>
        </div>

        {showCycle && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E5386B] ring-2 ring-[#E5386B]/20" />
            Ciclo / TPM
          </span>
        )}
      </div>

      {/* SVG Chart */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="group"
          aria-label="Gráfico interativo de evolução do peso por dose"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E5386B" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#E5386B" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid + Right-side Y Labels (Image 4) */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                className="stroke-[#F2E2E8] dark:stroke-[#2F242B]"
                strokeWidth="1"
              />
              <text
                x={width - padRight + 8}
                y={tick.y + 4}
                textAnchor="start"
                className="fill-[#6C5D64] dark:fill-[#B4A3AB] text-[11px]"
              >
                {formatNumBR(tick.val, 0)}
              </text>
            </g>
          ))}

          {/* Goal Line + Lilac Pill on left */}
          {goalY !== null && safeGoal !== null && (
            <>
              <line
                x1={padLeft}
                y1={goalY}
                x2={width - padRight}
                y2={goalY}
                stroke="#8A4FBF"
                strokeWidth="1.5"
                strokeDasharray="5 4"
                opacity="0.7"
              />
              <g transform={`translate(${padLeft + 4}, ${Math.max(padTop + 14, goalY)})`}>
                <rect
                  x="0"
                  y="-9"
                  width={goalBadgeWidth}
                  height="18"
                  rx="9"
                  className="fill-[#F5EEFF] dark:fill-[#2B1D38] stroke-[#E6D5F7] dark:stroke-[#4A3361]"
                  strokeWidth="1"
                />
                <text
                  x={goalBadgeWidth / 2}
                  y="3.5"
                  textAnchor="middle"
                  className="fill-[#7E3FB2] dark:fill-[#D5B4FF] text-[10px] font-bold"
                >
                  {goalLabelText}
                </text>
              </g>
            </>
          )}

          {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

          {/* Multi-colored Dose Segments */}
          {points.length > 1 &&
            points.slice(0, -1).map((pt, i) => {
              const next = points[i + 1];
              return (
                <line
                  key={`seg-${pt.entry.id}-${next.entry.id}`}
                  x1={pt.x}
                  y1={pt.y}
                  x2={next.x}
                  y2={next.y}
                  stroke={pt.color}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              );
            })}

          {/* Dashed future projection line */}
          {hasProjection && projEndY !== null && (
            <line
              x1={lastPt.x}
              y1={lastPt.y}
              x2={projEndX}
              y2={projEndY}
              stroke={lastPt.color}
              strokeWidth="2.2"
              strokeDasharray="4 5"
              opacity="0.65"
            />
          )}

          {/* Optional EMA trend line */}
          {showTrend && emaPath && (
            <path
              d={emaPath}
              fill="none"
              stroke="#9B3FA0"
              strokeWidth="2"
              strokeDasharray="4 4"
              opacity="0.85"
            />
          )}

          {/* Colored Floating Dose Pills (Image 4) */}
          {dosePills.map((pill) => {
            const txt = `${formatNumBR(pill.doseMg, pill.doseMg % 1 === 0 ? 0 : 1)} mg`;
            const w = Math.max(46, txt.length * 6.5 + 14);
            return (
              <g key={pill.id} transform={`translate(${pill.x}, ${pill.y})`}>
                <rect
                  x={-w / 2}
                  y="-11"
                  width={w}
                  height="19"
                  rx="9.5"
                  fill={pill.color}
                />
                <text
                  x="0"
                  y="2"
                  textAnchor="middle"
                  className="fill-white text-[10px] font-bold"
                >
                  {txt}
                </text>
              </g>
            );
          })}

          {/* Interactive Data Points */}
          {points.map((pt) => {
            const isSelected = activePoint?.entry.id === pt.entry.id;
            return (
              <g
                key={pt.entry.id}
                role="button"
                tabIndex={0}
                aria-label={`${formatShortDateBR(pt.entry.dateISO)}: ${formatNumBR(pt.entry.weightKg, 1)} kg`}
                className="cursor-pointer focus:outline-none"
                onClick={() => setSelectedId(pt.entry.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(pt.entry.id);
                  }
                }}
              >
                {pt.highlighted && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 11.5 : 9}
                    fill="rgba(229, 56, 107, 0.18)"
                    stroke="rgba(229, 56, 107, 0.55)"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 5.5 : 3.8}
                  fill={pt.color}
                  className="stroke-white dark:stroke-[#1D171B]"
                  strokeWidth="2"
                />
                <circle cx={pt.x} cy={pt.y} r="16" fill="transparent" />
              </g>
            );
          })}

          {/* X Axis Labels */}
          {xLabelIndices.map((idx, pos) => {
            const pt = points[idx];
            if (!pt) return null;
            const anchor =
              pos === 0 && xLabelIndices.length > 1
                ? 'start'
                : pos === xLabelIndices.length - 1 && xLabelIndices.length > 1
                  ? 'end'
                  : 'middle';
            return (
              <text
                key={pt.entry.id}
                x={pt.x}
                y={height - 8}
                textAnchor={anchor}
                className="fill-[#6C5D64] dark:fill-[#B4A3AB] text-[11px]"
              >
                {formatShortDateBR(pt.entry.dateISO)}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
