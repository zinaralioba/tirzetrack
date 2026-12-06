import { useId, useMemo } from 'react';
import { Activity, Plus } from 'lucide-react';
import type { DoseEntry } from '../types/app';
import {
  buildPharmacokineticCurve,
  estimateActiveLevelAt,
  formatNumBR,
  type CurvePoint,
} from '../utils/calculations';

interface PharmacokineticChartProps {
  doses: DoseEntry[];
  nowMs: number;
  onNavigateToDoses?: () => void;
}

function buildMonotonePath(
  coords: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  const n = coords.length;
  if (n === 0) return '';
  if (n === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.0001, coords[i + 1].x - coords[i].x);
    const dyi = coords[i + 1].y - coords[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dyi / dxi);
  }

  const m: number[] = new Array(n).fill(0);
  m[0] = slopes[0];
  m[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    m[i] = slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / slopes[i];
      const b = m[i + 1] / slopes[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        m[i] = t * a * slopes[i];
        m[i + 1] = t * b * slopes[i];
      }
    }
  }

  const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const segDx = dx[i];
    const cp1x = p1.x + segDx / 3;
    const cp1y = clampY(p1.y + (m[i] * segDx) / 3);
    const cp2x = p2.x - segDx / 3;
    const cp2y = clampY(p2.y - (m[i + 1] * segDx) / 3);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  return d;
}

export function PharmacokineticChart({
  doses,
  nowMs,
  onNavigateToDoses,
}: PharmacokineticChartProps) {
  const uid = useId();
  const pastGradId = `tirzePastArea-${uid}`;
  const futureGradId = `tirzeFutureArea-${uid}`;

  const curve = useMemo(
    () => buildPharmacokineticCurve(doses, nowMs, 14, 7),
    [doses, nowMs]
  );
  const currentLevel = useMemo(
    () => estimateActiveLevelAt(doses, nowMs),
    [doses, nowMs]
  );

  const width = 600;
  const height = 188;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 28;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const baselineY = padTop + chartH;

  const chartGeometry = useMemo(() => {
    if (curve.length === 0) return null;

    const rawMax = Math.max(...curve.map((p) => p.levelMg), 1);
    const maxMg = Math.max(2.5, Math.ceil(rawMax * 1.18 * 2) / 2);

    const toCoord = (p: CurvePoint, idx: number) => {
      const x = padLeft + (idx / Math.max(1, curve.length - 1)) * chartW;
      const clampedVal = Math.max(0, Math.min(maxMg, p.levelMg));
      const y = padTop + chartH - (clampedVal / maxMg) * chartH;
      return { x, y, point: p, idx };
    };

    const allCoords = curve.map(toCoord);

    let lastPastIdx = allCoords.length - 1;
    for (let i = 0; i < allCoords.length; i++) {
      if (allCoords[i].point.isFuture) {
        lastPastIdx = Math.max(0, i - 1);
        break;
      }
    }

    const pastCoords = allCoords.slice(0, lastPastIdx + 1);
    const futureCoords = allCoords.slice(lastPastIdx);

    const pastLine = buildMonotonePath(pastCoords, padTop, baselineY);
    const pastArea =
      pastCoords.length > 0
        ? `${pastLine} L ${pastCoords[pastCoords.length - 1].x.toFixed(1)} ${baselineY} L ${pastCoords[0].x.toFixed(1)} ${baselineY} Z`
        : '';

    const futureLine =
      futureCoords.length > 1
        ? buildMonotonePath(futureCoords, padTop, baselineY)
        : '';
    const futureArea =
      futureCoords.length > 1
        ? `${futureLine} L ${futureCoords[futureCoords.length - 1].x.toFixed(1)} ${baselineY} L ${futureCoords[0].x.toFixed(1)} ${baselineY} Z`
        : '';

    const todayCoord = allCoords[lastPastIdx];

    const yTicks = [0, maxMg / 2, maxMg].map((val) => ({
      val,
      label: formatNumBR(val, val % 1 === 0 ? 0 : 1),
      y: padTop + chartH - (val / maxMg) * chartH,
    }));

    const xLabelIndices = Array.from(
      new Set([
        0,
        Math.round(lastPastIdx / 2),
        lastPastIdx,
        Math.round((lastPastIdx + allCoords.length - 1) / 2),
        allCoords.length - 1,
      ])
    ).filter((idx) => idx >= 0 && idx < allCoords.length);

    const xLabels = xLabelIndices.map((idx, pos) => ({
      x: allCoords[idx].x,
      label: idx === lastPastIdx ? 'Hoje' : allCoords[idx].point.label,
      isToday: idx === lastPastIdx,
      anchor:
        pos === 0
          ? ('start' as const)
          : pos === xLabelIndices.length - 1
            ? ('end' as const)
            : ('middle' as const),
    }));

    return { pastLine, pastArea, futureLine, futureArea, todayCoord, yTicks, xLabels };
  }, [curve, chartW, chartH, baselineY]);

  return (
    <section className="editorial-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            Nível Estimado no Organismo
          </h2>
          <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
            Últimos 14 dias e projeção de 7 dias
          </p>
        </div>

        {doses.length > 0 && (
          <span className="rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-2.5 py-1 text-xs font-bold text-[#E5386B] dark:text-[#F45D86] tabular-nums">
            ~{formatNumBR(currentLevel, 2)} mg
          </span>
        )}
      </div>

      {doses.length === 0 || !chartGeometry ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#EED9E1] bg-[#FDF7F9] px-4 py-6 text-center dark:border-[#33272F] dark:bg-[#171215]">
          <Activity className="mb-2 h-6 w-6 text-[#E5386B]/70" />
          <p className="text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5]">
            Nenhuma dose registrada ainda
          </p>
          <p className="mt-1 max-w-xs text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
            Registre sua primeira aplicação para acompanhar a estimativa ativa ao longo da semana.
          </p>
          {onNavigateToDoses && (
            <button
              type="button"
              onClick={onNavigateToDoses}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E5386B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#CF285A]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar 1ª dose
            </button>
          )}
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={`Gráfico do nível estimado de tirzepatida. Nível atual aproximado: ${formatNumBR(currentLevel, 2)} mg.`}
          >
            <defs>
              <linearGradient id={pastGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E5386B" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#E5386B" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id={futureGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9B3FA0" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#9B3FA0" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {chartGeometry.yTicks.map((tick) => (
              <g key={tick.label}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  className="stroke-[#F2E2E8] dark:stroke-[#2F242B]"
                  strokeWidth="1"
                  strokeDasharray={tick.val === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-[#6C5D64] text-[11px] dark:fill-[#B4A3AB]"
                >
                  {tick.label} mg
                </text>
              </g>
            ))}

            {chartGeometry.futureArea && (
              <path d={chartGeometry.futureArea} fill={`url(#${futureGradId})`} />
            )}
            {chartGeometry.futureLine && (
              <path
                d={chartGeometry.futureLine}
                fill="none"
                stroke="#9B3FA0"
                strokeWidth="2.2"
                strokeDasharray="5 4"
                strokeLinecap="round"
              />
            )}

            {chartGeometry.pastArea && (
              <path d={chartGeometry.pastArea} fill={`url(#${pastGradId})`} />
            )}
            {chartGeometry.pastLine && (
              <path
                d={chartGeometry.pastLine}
                fill="none"
                stroke="#E5386B"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            <line
              x1={chartGeometry.todayCoord.x}
              y1={padTop - 6}
              x2={chartGeometry.todayCoord.x}
              y2={baselineY}
              stroke="#E5386B"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.6"
            />
            <rect
              x={chartGeometry.todayCoord.x - 18}
              y={2}
              width="36"
              height="16"
              rx="8"
              fill="#E5386B"
            />
            <text
              x={chartGeometry.todayCoord.x}
              y={13.5}
              textAnchor="middle"
              className="fill-white text-[10px] font-semibold"
            >
              Hoje
            </text>

            <circle
              cx={chartGeometry.todayCoord.x}
              cy={chartGeometry.todayCoord.y}
              r="6"
              fill="#E5386B"
              opacity="0.2"
            />
            <circle
              cx={chartGeometry.todayCoord.x}
              cy={chartGeometry.todayCoord.y}
              r="3.5"
              fill="#E5386B"
              className="stroke-white dark:stroke-[#1D171B]"
              strokeWidth="1.5"
            />

            {chartGeometry.xLabels.map((lbl) => (
              <text
                key={`${lbl.x}-${lbl.label}`}
                x={lbl.x}
                y={height - 6}
                textAnchor={lbl.anchor}
                className={
                  lbl.isToday
                    ? 'fill-[#E5386B] dark:fill-[#F45D86] text-[11px] font-bold'
                    : 'fill-[#6C5D64] text-[11px] dark:fill-[#B4A3AB]'
                }
              >
                {lbl.label}
              </text>
            ))}
          </svg>
        </div>
      )}

      <p className="mt-2 text-[11px] leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB]">
        Como a tirzepatida permanece ativa por vários dias (~5 dias de meia-vida), parte das doses
        anteriores se soma à nova aplicação — isso é esperado. Estimativa educativa.
      </p>
    </section>
  );
}
