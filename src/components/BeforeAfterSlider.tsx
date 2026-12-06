import React, { useMemo, useRef, useState } from 'react';
import { GripVertical, X } from 'lucide-react';
import type { ProgressPhoto } from '../types/app';
import { formatNumBR, formatShortDateBR } from '../utils/calculations';

interface BeforeAfterSliderProps {
  photos: ProgressPhoto[];
  photoUrls: Record<string, string>;
  hidePhotos: boolean;
  onClose?: () => void;
}

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  photos,
  photoUrls,
  hidePhotos,
  onClose,
}) => {
  const sortedAsc = useMemo(
    () =>
      [...photos].sort(
        (a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()
      ),
    [photos]
  );

  const [beforeId, setBeforeId] = useState<string>(() => sortedAsc[0]?.id ?? '');
  const [afterId, setAfterId] = useState<string>(
    () => sortedAsc[sortedAsc.length - 1]?.id ?? ''
  );
  const [splitPct, setSplitPct] = useState<number>(50);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);

  const beforePhoto = sortedAsc.find((p) => p.id === beforeId) ?? sortedAsc[0];
  const afterPhoto =
    sortedAsc.find((p) => p.id === afterId) ?? sortedAsc[sortedAsc.length - 1];

  if (!beforePhoto || !afterPhoto) return null;

  const updateSplitFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(5, Math.min(95, Math.round(pct))));
  };

  return (
    <section className="editorial-card p-4 space-y-3.5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
          Comparar fotos
        </h3>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E5386B] dark:text-[#F45D86] hover:underline"
          >
            Fechar
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Draggable Split Comparison Frame (Image 1 inspired) */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          isDraggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateSplitFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          updateSplitFromClientX(e.clientX);
        }}
        onPointerUp={(e) => {
          isDraggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-[#F4EAEF] dark:bg-[#261D22] select-none touch-none cursor-ew-resize"
      >
        {/* Right / After photo (full base layer) */}
        {photoUrls[afterPhoto.id] && (
          <img
            src={photoUrls[afterPhoto.id]}
            alt={`Depois: ${formatShortDateBR(afterPhoto.dateISO)}`}
            draggable={false}
            className={`absolute inset-0 h-full w-full object-cover transition ${
              hidePhotos ? 'blur-xl scale-105' : ''
            }`}
          />
        )}

        {/* Left / Before photo (clipped to splitPct) */}
        {photoUrls[beforePhoto.id] && (
          <img
            src={photoUrls[beforePhoto.id]}
            alt={`Antes: ${formatShortDateBR(beforePhoto.dateISO)}`}
            draggable={false}
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            className={`absolute inset-0 h-full w-full object-cover transition-[filter] ${
              hidePhotos ? 'blur-xl scale-105' : ''
            }`}
          />
        )}

        {/* Vertical divider line & circular berry-rose handle */}
        <div
          style={{ left: `${splitPct}%` }}
          className="pointer-events-none absolute inset-y-0 -translate-x-1/2 flex flex-col items-center justify-center"
        >
          <div className="h-full w-[2px] bg-[#E5386B] shadow-sm" />
          <div className="absolute flex h-9 w-9 items-center justify-center rounded-full bg-[#E5386B] text-white shadow-lg ring-2 ring-white dark:ring-[#1D171B]">
            <GripVertical className="h-4 w-4" />
          </div>
        </div>

        {/* Bottom floating date pills */}
        <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/90 dark:bg-[#1D171B]/90 px-2.5 py-1 text-[11px] font-bold text-[#1A1518] dark:text-[#F8F3F5] shadow-sm tabular-nums">
          {formatShortDateBR(beforePhoto.dateISO)}
          {beforePhoto.weightKg ? ` · ${formatNumBR(beforePhoto.weightKg, 1)} kg` : ''}
        </span>
        <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-white/90 dark:bg-[#1D171B]/90 px-2.5 py-1 text-[11px] font-bold text-[#1A1518] dark:text-[#F8F3F5] shadow-sm tabular-nums">
          {formatShortDateBR(afterPhoto.dateISO)}
          {afterPhoto.weightKg ? ` · ${formatNumBR(afterPhoto.weightKg, 1)} kg` : ''}
        </span>
      </div>

      {/* Accessible range fallback + caption */}
      <div className="space-y-1">
        <input
          type="range"
          min={5}
          max={95}
          value={splitPct}
          onChange={(e) => setSplitPct(Number(e.target.value))}
          aria-label="Posição da linha comparativa entre Antes e Depois"
          className="w-full accent-[#E5386B] h-1.5 cursor-pointer"
        />
        <p className="text-center text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
          Arraste a linha para comparar antes e depois
        </p>
      </div>

      {/* Thumbnail pickers: Antes & Depois */}
      <div className="space-y-2.5 pt-1">
        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-[#6C5D64] dark:text-[#B4A3AB]">
            Antes
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {sortedAsc.map((p) => {
              const selected = p.id === beforePhoto.id;
              return (
                <button
                  key={`before-${p.id}`}
                  type="button"
                  onClick={() => setBeforeId(p.id)}
                  className="shrink-0 text-center"
                >
                  <div
                    className={`h-14 w-11 overflow-hidden rounded-xl border-2 transition ${
                      selected
                        ? 'border-[#E5386B] ring-2 ring-[#E5386B]/25'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    {photoUrls[p.id] && (
                      <img
                        src={photoUrls[p.id]}
                        alt={`Antes ${formatShortDateBR(p.dateISO)}`}
                        className={`h-full w-full object-cover ${hidePhotos ? 'blur-md' : ''}`}
                      />
                    )}
                  </div>
                  <span className="mt-0.5 block text-[10px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                    {formatShortDateBR(p.dateISO)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-[#6C5D64] dark:text-[#B4A3AB]">
            Depois
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[...sortedAsc].reverse().map((p) => {
              const selected = p.id === afterPhoto.id;
              return (
                <button
                  key={`after-${p.id}`}
                  type="button"
                  onClick={() => setAfterId(p.id)}
                  className="shrink-0 text-center"
                >
                  <div
                    className={`h-14 w-11 overflow-hidden rounded-xl border-2 transition ${
                      selected
                        ? 'border-[#E5386B] ring-2 ring-[#E5386B]/25'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    {photoUrls[p.id] && (
                      <img
                        src={photoUrls[p.id]}
                        alt={`Depois ${formatShortDateBR(p.dateISO)}`}
                        className={`h-full w-full object-cover ${hidePhotos ? 'blur-md' : ''}`}
                      />
                    )}
                  </div>
                  <span className="mt-0.5 block text-[10px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                    {formatShortDateBR(p.dateISO)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
