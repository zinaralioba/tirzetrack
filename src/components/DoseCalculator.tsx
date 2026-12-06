import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Calculator,
  Info,
  Syringe,
  Trash2,
} from 'lucide-react';
import type { SavedPresentation } from '../types/app';
import {
  calculateSyringeFractionation,
  formatNumBR,
  STANDARD_DOSES_MG,
} from '../utils/calculations';

interface DoseCalculatorProps {
  defaultBrand: string;
  defaultDoseMg: number;
  doseIntervalDays: number;
  savedPresentations: SavedPresentation[];
  onSavePresentation: (item: Omit<SavedPresentation, 'id'>) => void;
  onDeletePresentation: (id: string) => void;
  onUseInDoseForm: (doseMg: number, brand: string, syringeUnits: number) => void;
  onToast: (msg: string) => void;
}

const COMMON_PRESETS: Array<{
  label: string;
  brand: string;
  totalMg: number;
  totalVolumeMl: number;
}> = [
  { label: 'Mounjaro 5 mg / 0,5 mL', brand: 'Mounjaro', totalMg: 5, totalVolumeMl: 0.5 },
  { label: 'Mounjaro 10 mg / 0,5 mL', brand: 'Mounjaro', totalMg: 10, totalVolumeMl: 0.5 },
  { label: 'Mounjaro 15 mg / 0,5 mL', brand: 'Mounjaro', totalMg: 15, totalVolumeMl: 0.5 },
  { label: 'Frasco 15 mg / 3 mL', brand: 'Tirzepatida Manipulada', totalMg: 15, totalVolumeMl: 3 },
  { label: 'Frasco 30 mg / 3 mL', brand: 'Tirzepatida Manipulada', totalMg: 30, totalVolumeMl: 3 },
  { label: 'Frasco 60 mg / 3 mL', brand: 'Tirzepatida Manipulada', totalMg: 60, totalVolumeMl: 3 },
];

export const DoseCalculator: React.FC<DoseCalculatorProps> = ({
  defaultBrand,
  defaultDoseMg,
  doseIntervalDays,
  savedPresentations,
  onSavePresentation,
  onDeletePresentation,
  onUseInDoseForm,
  onToast,
}) => {
  const [brandName, setBrandName] = useState(defaultBrand || 'Tirzepatida Manipulada');
  const [totalMgStr, setTotalMgStr] = useState('30');
  const [totalVolStr, setTotalVolStr] = useState('3');
  const [desiredDoseStr, setDesiredDoseStr] = useState(String(defaultDoseMg || 2.5));

  const parsedTotalMg = parseFloat(totalMgStr.replace(',', '.'));
  const parsedTotalVol = parseFloat(totalVolStr.replace(',', '.'));
  const parsedDesiredDose = parseFloat(desiredDoseStr.replace(',', '.'));

  const calc = useMemo(
    () =>
      calculateSyringeFractionation(
        parsedTotalMg,
        parsedTotalVol,
        parsedDesiredDose,
        doseIntervalDays
      ),
    [parsedTotalMg, parsedTotalVol, parsedDesiredDose, doseIntervalDays]
  );

  const handleApplyPreset = (preset: (typeof COMMON_PRESETS)[number]) => {
    setBrandName(preset.brand);
    setTotalMgStr(String(preset.totalMg));
    setTotalVolStr(String(preset.totalVolumeMl));
  };

  const handleSaveCurrent = () => {
    if (!calc) {
      onToast('Preencha valores válidos para salvar a apresentação.');
      return;
    }
    const cleanBrand = brandName.trim() || 'Tirzepatida';
    onSavePresentation({
      name: `${cleanBrand} ${formatNumBR(parsedTotalMg, parsedTotalMg % 1 === 0 ? 0 : 1)} mg / ${formatNumBR(parsedTotalVol, parsedTotalVol % 1 === 0 ? 0 : 1)} mL`,
      brand: cleanBrand,
      totalMg: Number(parsedTotalMg.toFixed(2)),
      totalVolumeMl: Number(parsedTotalVol.toFixed(2)),
      desiredDoseMg: Number(parsedDesiredDose.toFixed(2)),
    });
    onToast('Apresentação salva nos seus atalhos!');
  };

  const syringeFillPct = calc ? Math.min(100, Math.max(0, calc.units1mlSyringe)) : 0;
  const barrelStart = 64;
  const barrelWidth = 440;
  const fillWidth = (syringeFillPct / 100) * barrelWidth;

  return (
    <div className="space-y-4">
      {/* Intro & Presets */}
      <section className="editorial-card p-4 space-y-3.5">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
            <Calculator className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
              Calculadora de Seringa 1 mL (100 UI)
            </h2>
            <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
              Cadastre a apresentação do frasco ou caneta para ver exatamente quantas unidades (UI) aspirar.
            </p>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
            Apresentações comuns
          </p>
          <div className="flex flex-wrap gap-1.5">
            {COMMON_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="rounded-full border border-[#F1E0E6] bg-[#FDF7F9] px-2.5 py-1 text-[11px] font-medium text-[#4A3B42] transition hover:border-[#E5386B]/50 hover:bg-[#FDECF1] dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:border-[#F45D86]/50 dark:hover:bg-[#351B25]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="col-span-2">
            <label
              htmlFor="calc-brand"
              className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              Marca / Apresentação
            </label>
            <input
              id="calc-brand"
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Ex: Mounjaro, Lipoless, Manipulada"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
            />
          </div>

          <div>
            <label
              htmlFor="calc-total-mg"
              className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              Total do frasco/caneta (mg)
            </label>
            <input
              id="calc-total-mg"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={totalMgStr}
              onChange={(e) => setTotalMgStr(e.target.value)}
              placeholder="Ex: 30"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
            />
          </div>

          <div>
            <label
              htmlFor="calc-total-ml"
              className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              Volume total (mL)
            </label>
            <input
              id="calc-total-ml"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={totalVolStr}
              onChange={(e) => setTotalVolStr(e.target.value)}
              placeholder="Ex: 3"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
            />
          </div>

          <div className="col-span-2">
            <label
              htmlFor="calc-desired-mg"
              className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              Dose que vou tomar (mg)
            </label>
            <div className="mt-1 flex flex-wrap gap-1.5 mb-2">
              {STANDARD_DOSES_MG.map((mg) => {
                const active = parsedDesiredDose === mg;
                return (
                  <button
                    key={mg}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDesiredDoseStr(String(mg))}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#E5386B] text-white shadow-xs'
                        : 'border border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] hover:bg-[#FDECF1]/60 dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:bg-[#351B25]/70'
                    }`}
                  >
                    {formatNumBR(mg, mg % 1 === 0 ? 0 : 1)} mg
                  </button>
                );
              })}
            </div>
            <input
              id="calc-desired-mg"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={desiredDoseStr}
              onChange={(e) => setDesiredDoseStr(e.target.value)}
              placeholder="Ex: 2,5"
              className="w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
            />
          </div>
        </div>
      </section>

      {/* Live Result + Realistic 1 mL Syringe SVG */}
      {calc && (
        <section className="editorial-card p-4 space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
                Aspirar na seringa de 1 mL (U-100)
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight text-[#E5386B] dark:text-[#F45D86] tabular-nums">
                  {formatNumBR(calc.units1mlSyringe, 1)} UI
                </span>
                <span className="text-sm font-semibold text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                  ({formatNumBR(calc.volumeMl, 2)} mL)
                </span>
              </div>
            </div>

            <div className="text-right">
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">Rendimento</p>
              <p className="text-sm font-bold text-[#7E3FB2] dark:text-[#D5B4FF] tabular-nums">
                {calc.fullDosesPerContainer}{' '}
                {calc.fullDosesPerContainer === 1 ? 'dose' : 'doses'}
              </p>
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
                ~{calc.durationDays} dias
              </p>
            </div>
          </div>

          {/* Interactive Visual 1 mL Insulin Syringe SVG */}
          <div className="rounded-2xl bg-[#FDF7F9] dark:bg-[#130F12] border border-[#F1E0E6] dark:border-[#33272F] p-3">
            <svg
              viewBox="0 0 580 105"
              className="w-full h-auto select-none"
              role="img"
              aria-label={`Seringa de 1 mL marcada em ${formatNumBR(calc.units1mlSyringe, 1)} unidades (UI)`}
            >
              {/* Needle */}
              <line
                x1="12"
                y1="44"
                x2="48"
                y2="44"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="stroke-[#9E8B94] dark:stroke-[#B4A3AB]"
              />
              <rect
                x="46"
                y="37"
                width="18"
                height="14"
                rx="3"
                opacity="0.85"
                className="fill-[#E5386B] dark:fill-[#F45D86]"
              />

              {/* Syringe Barrel */}
              <rect
                x={barrelStart}
                y="24"
                width={barrelWidth}
                height="40"
                rx="6"
                className="fill-white dark:fill-[#221B1F] stroke-[#D7C2CB] dark:stroke-[#4A3B44]"
                strokeWidth="2"
              />

              {/* Liquid fill inside barrel */}
              {fillWidth > 0 && (
                <rect
                  x={barrelStart + 1}
                  y="25"
                  width={Math.max(2, fillWidth - 1)}
                  height="38"
                  rx="4"
                  opacity="0.28"
                  className="fill-[#E5386B] dark:fill-[#F45D86]"
                />
              )}

              {/* Plunger stopper at exact UI mark */}
              <rect
                x={barrelStart + fillWidth}
                y="25"
                width="8"
                height="38"
                rx="2"
                className="fill-[#E5386B] dark:fill-[#F45D86]"
              />
              {/* Plunger rod */}
              <rect
                x={barrelStart + fillWidth + 8}
                y="40"
                width={Math.max(16, 540 - (barrelStart + fillWidth + 8))}
                height="8"
                rx="2"
                className="fill-[#E7D4DC] dark:fill-[#493A43]"
              />
              <rect
                x="540"
                y="26"
                width="10"
                height="36"
                rx="4"
                className="fill-[#D7C2CB] dark:fill-[#5E4C56]"
              />

              {/* Flange */}
              <rect
                x={barrelStart + barrelWidth}
                y="16"
                width="7"
                height="56"
                rx="3"
                className="fill-[#D7C2CB] dark:fill-[#5E4C56]"
              />

              {/* Tick marks every 5 UI (0..100) */}
              {Array.from({ length: 21 }, (_, i) => i * 5).map((ui) => {
                const x = barrelStart + (ui / 100) * barrelWidth;
                const isMajor = ui % 10 === 0;
                return (
                  <g key={ui}>
                    <line
                      x1={x}
                      y1="24"
                      x2={x}
                      y2={isMajor ? '40' : '33'}
                      className="stroke-[#6C5D64] dark:stroke-[#B4A3AB]"
                      strokeWidth={isMajor ? '1.5' : '1'}
                    />
                    {isMajor && (
                      <text
                        x={x}
                        y="84"
                        textAnchor="middle"
                        className="fill-[#6C5D64] dark:fill-[#B4A3AB] text-[11px] font-semibold"
                      >
                        {ui}
                      </text>
                    )}
                  </g>
                );
              })}

              <text
                x={barrelStart + barrelWidth / 2}
                y="101"
                textAnchor="middle"
                className="fill-[#8E7B84] dark:fill-[#9D8C95] text-[10px]"
              >
                Escala da seringa de insulina 1 mL (0 a 100 UI)
              </text>
            </svg>
          </div>

          {/* Concentration & math breakdown */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-[#F1E0E6]/80 bg-[#FDF7F9] p-2.5 dark:border-[#33272F] dark:bg-[#261D22]">
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">Concentração</p>
              <p className="font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {formatNumBR(calc.concentrationMgPerMl, 1)} mg/mL
              </p>
            </div>
            <div className="rounded-xl border border-[#F1E0E6]/80 bg-[#FDF7F9] p-2.5 dark:border-[#33272F] dark:bg-[#261D22]">
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">Fórmula</p>
              <p className="font-semibold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {formatNumBR(parsedDesiredDose, 1)} mg ÷ {formatNumBR(calc.concentrationMgPerMl, 1)} mg/mL
              </p>
            </div>
          </div>

          {calc.exceeds1ml && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-3 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <p>
                O volume calculado (<strong>{formatNumBR(calc.volumeMl, 2)} mL</strong> /{' '}
                <strong>{formatNumBR(calc.units1mlSyringe, 1)} UI</strong>) ultrapassa a capacidade de 1 seringa de 1 mL (100 UI). Confira a diluição com seu médico ou farmacêutico.
              </p>
            </div>
          )}

          {calc.verySmallVolume && !calc.exceeds1ml && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 p-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <p>
                Volume muito pequeno (<strong>{formatNumBR(calc.units1mlSyringe, 1)} UI</strong>).
                Em seringas de 1 mL, marcas abaixo de 5 UI exigem atenção redobrada para precisão.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                onUseInDoseForm(
                  Number(parsedDesiredDose.toFixed(2)),
                  brandName.trim() || defaultBrand,
                  calc.units1mlSyringe
                )
              }
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#E5386B] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#CF285A] active:scale-[0.98]"
            >
              <Syringe className="h-3.5 w-3.5" />
              Usar na aplicação
            </button>
            <button
              type="button"
              onClick={handleSaveCurrent}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-white dark:bg-[#261D22] px-3 py-2 text-xs font-semibold text-[#1A1518] dark:text-[#F8F3F5] transition hover:bg-[#FDF7F9] dark:hover:bg-[#351B25]"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
              Salvar atalho
            </button>
          </div>
        </section>
      )}

      {/* Saved Presentations */}
      {savedPresentations.length > 0 && (
        <section className="editorial-card p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            Apresentações Salvas
          </h3>
          <ul className="space-y-2">
            {savedPresentations.map((sp) => {
              const res = calculateSyringeFractionation(
                sp.totalMg,
                sp.totalVolumeMl,
                sp.desiredDoseMg,
                doseIntervalDays
              );
              return (
                <li
                  key={sp.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBrandName(sp.brand);
                      setTotalMgStr(String(sp.totalMg));
                      setTotalVolStr(String(sp.totalVolumeMl));
                      setDesiredDoseStr(String(sp.desiredDoseMg));
                      onToast('Apresentação carregada na calculadora!');
                    }}
                    className="flex-1 text-left"
                  >
                    <p className="text-xs font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                      {sp.name}
                    </p>
                    <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                      Dose {formatNumBR(sp.desiredDoseMg, 1)} mg →{' '}
                      <strong className="text-[#E5386B] dark:text-[#F45D86]">
                        {res ? `${formatNumBR(res.units1mlSyringe, 1)} UI` : '—'}
                      </strong>
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePresentation(sp.id)}
                    aria-label={`Remover ${sp.name}`}
                    className="rounded-lg p-1.5 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex items-start gap-2 rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-white/70 dark:bg-[#1D171B]/60 p-3 text-[11px] leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB]">
        <Info className="h-4 w-4 shrink-0 text-[#E5386B] dark:text-[#F45D86] mt-0.5" />
        <p>
          Ferramenta de apoio matemático baseada na seringa de insulina padrão <strong>U-100 (1 mL = 100 UI)</strong>.
          Sempre confirme a diluição e o fracionamento com seu médico ou farmacêutico antes de aplicar.
        </p>
      </div>
    </div>
  );
};
