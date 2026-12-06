import { useId, useMemo } from 'react';
import {
  CalendarPlus,
  Check,
  FileText,
  Heart,
  Minus,
  Package,
  Plus,
  Settings,
  Syringe,
} from 'lucide-react';
import type { AppData, AppTab } from '../types/app';
import {
  analyzeCycle,
  computeStockItemDoses,
  computeWeightStats,
  downloadDoseCalendarICS,
  estimateActiveLevelAt,
  formatCountdownShort,
  formatNumBR,
  getNextDoseInfo,
  INJECTION_SITE_LABELS,
} from '../utils/calculations';
import { PharmacokineticChart } from './PharmacokineticChart';

interface DashboardTabProps {
  data: AppData;
  nowMs: number;
  todayKey: string;
  backupOverdue: boolean;
  onNavigate: (tab: AppTab) => void;
  onQuickAddWater: (ml: number) => void;
  onSetWaterMl: (ml: number) => void;
  onQuickAddProtein: (g: number) => void;
  onQuickConfirmDose: () => void;
  onOpenQuickWeight: () => void;
  onOpenSettings: () => void;
  onOpenClinicalReport: () => void;
  onIncrementIcsSequence: () => void;
  onToast: (msg: string) => void;
}

export function DashboardTab({
  data,
  nowMs,
  todayKey,
  backupOverdue,
  onNavigate,
  onQuickAddWater,
  onSetWaterMl,
  onQuickAddProtein,
  onQuickConfirmDose,
  onOpenQuickWeight,
  onOpenSettings,
  onOpenClinicalReport,
  onIncrementIcsSequence,
  onToast,
}: DashboardTabProps) {
  const sparkGradId = `homeSpark-${useId()}`;

  const activeLevelMg = useMemo(
    () => estimateActiveLevelAt(data.doses, nowMs),
    [data.doses, nowMs]
  );

  const nextDoseInfo = useMemo(
    () => getNextDoseInfo(data.doses, data.profile.doseIntervalDays, nowMs),
    [data.doses, data.profile.doseIntervalDays, nowMs]
  );

  const weightStats = useMemo(
    () =>
      computeWeightStats(
        data.weights,
        data.profile.startWeightKg,
        data.profile.goalWeightKg,
        data.doses,
        nowMs
      ),
    [data.weights, data.profile.startWeightKg, data.profile.goalWeightKg, data.doses, nowMs]
  );

  const cycleAnalysis = useMemo(
    () =>
      analyzeCycle(
        data.cycleLogs,
        data.profile.cycleLengthDays,
        data.profile.periodLengthDays,
        todayKey
      ),
    [data.cycleLogs, data.profile.cycleLengthDays, data.profile.periodLengthDays, todayKey]
  );

  const totalStockDoses = useMemo(() => {
    if (data.stock.length === 0) return data.profile.penDosesRemaining;
    return data.stock.reduce(
      (sum, item) =>
        sum + computeStockItemDoses(item, todayKey, data.profile.defaultDoseMg).remainingFullDoses,
      0
    );
  }, [data.stock, data.profile.penDosesRemaining, data.profile.defaultDoseMg, todayKey]);

  const sortedWeightsAsc = useMemo(
    () =>
      [...data.weights]
        .filter((w) => Number.isFinite(w.weightKg))
        .sort((a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()),
    [data.weights]
  );

  // Minimalist sparkline geometry (Image 2 style)
  const sparkline = useMemo(() => {
    if (sortedWeightsAsc.length < 2) return null;
    const w = 320;
    const h = 58;
    const vals = sortedWeightsAsc.map((x) => x.weightKg);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1.5, max - min);
    const pts = sortedWeightsAsc.map((entry, idx) => {
      const x = 6 + (idx / (sortedWeightsAsc.length - 1)) * (w - 12);
      const y = 8 + ((max - entry.weightKg) / span) * (h - 18);
      return { x, y };
    });
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`;
    return { line, area, last: pts[pts.length - 1] };
  }, [sortedWeightsAsc]);

  const todayLog = data.dailyLogs[todayKey];
  const waterMl = todayLog?.waterMl ?? 0;
  const waterGoalMl = Math.max(500, data.profile.waterGoalMl || 2000);
  const totalCups = Math.min(12, Math.max(4, Math.round(waterGoalMl / 250)));
  const filledCups = Math.min(totalCups, Math.floor(waterMl / 250));

  const proteinG = todayLog?.proteinG ?? 0;
  const proteinGoalG = Math.max(20, data.profile.proteinGoalG || 100);
  const proteinPercent = Math.min(100, Math.round((proteinG / proteinGoalG) * 100));

  const fiberG = todayLog?.fiberG ?? 0;
  const fiberGoalG = Math.max(5, data.profile.fiberGoalG || 25);
  const fiberPercent = Math.min(100, Math.round((fiberG / fiberGoalG) * 100));

  const todayLabel = useMemo(
    () =>
      new Date(nowMs).toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
    [nowMs]
  );

  const handleDownloadICS = () => {
    if (!nextDoseInfo.nextDoseDate) return;
    const doseMg = nextDoseInfo.lastDose?.doseMg ?? data.profile.defaultDoseMg;
    downloadDoseCalendarICS(
      nextDoseInfo.nextDoseDate,
      doseMg,
      data.profile.doseIntervalDays,
      INJECTION_SITE_LABELS[nextDoseInfo.suggestedSite].label,
      data.profile.icsSequence
    );
    onIncrementIcsSequence();
    onToast('Lembrete baixado! Abra o arquivo para adicionar à sua agenda.');
  };

  const quickDoseMg = nextDoseInfo.lastDose?.doseMg ?? data.profile.defaultDoseMg;
  const activeBrand = nextDoseInfo.lastDose?.brand || data.profile.medicationBrand || 'Tirzepatida';
  const showOneTapConfirm =
    nextDoseInfo.hasPreviousDose && (nextDoseInfo.isDueToday || nextDoseInfo.isOverdue);

  const countdownStr = formatCountdownShort(nextDoseInfo);

  return (
    <div className="space-y-4 pb-4">
      {/* Editorial Minimalist Top Bar (Image 2 inspired — NO heavy gradient box) */}
      <header className="flex items-center justify-between gap-2 pt-1 px-0.5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C7680] dark:text-[#A9959E]">
            {todayLabel}
          </p>
          <p className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            {data.profile.name.trim()
              ? `Olá, ${data.profile.name.trim().split(' ')[0]}`
              : 'TirzeTrack'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-2.5 py-1 text-[11px] font-semibold text-[#C22555] dark:text-[#F78CA9] tabular-nums">
            Semana {weightStats.weeksOnJourney}
          </span>
          <button
            type="button"
            onClick={onOpenClinicalReport}
            aria-label="Abrir resumo médico"
            title="Resumo para consulta médica"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F1E0E6] bg-white text-[#4A3B42] transition hover:bg-[#FDF7F9] dark:border-[#33272F] dark:bg-[#1D171B] dark:text-[#E5D7DD] dark:hover:bg-[#261D22]"
          >
            <FileText className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Abrir ajustes"
            title="Ajustes e cópia de segurança"
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#F1E0E6] bg-white text-[#4A3B42] transition hover:bg-[#FDF7F9] dark:border-[#33272F] dark:bg-[#1D171B] dark:text-[#E5D7DD] dark:hover:bg-[#261D22]"
          >
            <Settings className="h-4 w-4" />
            {backupOverdue && (
              <span
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#E5386B] ring-2 ring-white dark:ring-[#1D171B]"
                aria-label="Cópia de segurança recomendada"
              />
            )}
          </button>
        </div>
      </header>

      {backupOverdue && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#F5C6D5] bg-[#FDECF1]/80 px-4 py-2.5 text-left text-xs text-[#911B41] transition hover:bg-[#FDECF1] dark:border-[#4D2636] dark:bg-[#2C1821] dark:text-[#F8AFC4]"
        >
          <span>
            <strong>Cópia de segurança:</strong> proteja seus registros salvando uma cópia.
          </span>
          <span className="shrink-0 font-bold underline">Salvar</span>
        </button>
      )}

      {/* Editorial Hero: "Você já eliminou X,X kg" + Sparkline (Image 2) */}
      <section className="editorial-card p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              {weightStats.totalLost >= 0 ? 'Você já eliminou' : 'Variação até agora'}
            </p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-4xl font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {weightStats.totalLost >= 0
                  ? formatNumBR(weightStats.totalLost, 1)
                  : `+${formatNumBR(Math.abs(weightStats.totalLost), 1)}`}
              </span>
              <span className="text-lg font-semibold text-[#6C5D64] dark:text-[#B4A3AB]">kg</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenQuickWeight}
            className="inline-flex items-center gap-1 rounded-full bg-[#E5386B] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#CF285A] active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Peso
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB]">
          {weightStats.weeklyRateKg !== null && weightStats.weeklyRateKg > 0 ? (
            <>
              São <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{formatNumBR(weightStats.weeklyRateKg, 1)} kg por semana</strong>, na média.
              As diretrizes costumam sugerir cerca de 0,5 a 1 kg.
            </>
          ) : (
            <>
              Peso atual: <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{formatNumBR(weightStats.currentWeight, 1)} kg</strong> ·
              Meta: <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{formatNumBR(weightStats.goalWeight, 1)} kg</strong>.
            </>
          )}
        </p>

        {/* Image 2 twin pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#E5386B] px-3 py-1 text-xs font-semibold text-white tabular-nums">
            {weightStats.progressPercent}% do caminho
          </span>
          <span className="rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-1 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] tabular-nums">
            {weightStats.remainingToGoal > 0
              ? `faltam ${formatNumBR(weightStats.remainingToGoal, 1)} kg`
              : 'Meta atingida!'}
          </span>
        </div>

        {/* Minimalist Sparkline (Image 2) */}
        {sparkline && (
          <div className="pt-1">
            <svg viewBox="0 0 320 58" className="w-full h-14 overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={sparkGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E5386B" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#E5386B" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path d={sparkline.area} fill={`url(#${sparkGradId})`} />
              <path
                d={sparkline.line}
                fill="none"
                stroke="#E5386B"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={sparkline.last.x} cy={sparkline.last.y} r="3.5" fill="#E5386B" />
            </svg>
            <div className="mt-0.5 flex items-center justify-between text-[11px] font-medium text-[#8C7680] dark:text-[#A9959E] tabular-nums">
              <span>{formatNumBR(weightStats.startWeight, 1)} kg</span>
              <span>{formatNumBR(weightStats.currentWeight, 1)} kg</span>
            </div>
          </div>
        )}
      </section>

      {/* Inline Application / Next Dose Card (Image 2 clean horizontal rhythm) */}
      <section className="editorial-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#E5386B]" />
              <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5] truncate">
                {!nextDoseInfo.hasPreviousDose
                  ? 'Pronta para a 1ª dose'
                  : nextDoseInfo.isOverdue
                    ? `Dose atrasada (${countdownStr})`
                    : nextDoseInfo.isDueToday
                      ? 'Hoje é dia de aplicar!'
                      : `Próxima dose em ${countdownStr}`}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#6C5D64] dark:text-[#B4A3AB] truncate">
              {activeBrand} · {formatNumBR(quickDoseMg, quickDoseMg % 1 === 0 ? 0 : 1)} mg · próximo local:{' '}
              <strong className="font-semibold text-[#1A1518] dark:text-[#F8F3F5]">
                {INJECTION_SITE_LABELS[nextDoseInfo.suggestedSite].short}
              </strong>
            </p>
          </div>

          {showOneTapConfirm ? (
            <button
              type="button"
              onClick={onQuickConfirmDose}
              className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#E5386B] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#CF285A] active:scale-95"
            >
              <Check className="h-3.5 w-3.5" />
              Confirmar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('doses')}
              className="shrink-0 rounded-full border border-[#E5386B] dark:border-[#F45D86] px-3.5 py-1.5 text-xs font-semibold text-[#E5386B] dark:text-[#F45D86] transition hover:bg-[#FDECF1] dark:hover:bg-[#351B25]"
            >
              Registrar
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F6E8ED] dark:border-[#2E232A] pt-2.5 text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 font-medium tabular-nums">
              <Syringe className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
              ~{formatNumBR(activeLevelMg, 2)} mg ativas
            </span>
            <button
              type="button"
              onClick={() => onNavigate('doses')}
              className="inline-flex items-center gap-1 font-medium hover:text-[#E5386B] dark:hover:text-[#F45D86] tabular-nums"
            >
              <Package className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
              Estoque: {totalStockDoses} {totalStockDoses === 1 ? 'dose' : 'doses'}
            </button>
          </div>

          {nextDoseInfo.hasPreviousDose && (
            <button
              type="button"
              onClick={handleDownloadICS}
              className="inline-flex items-center gap-1 font-semibold text-[#E5386B] dark:text-[#F45D86] hover:underline"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Agenda
            </button>
          )}
        </div>
      </section>

      {/* Water Cups + Protein & Fiber (Image 2 tactile cups & slim bars!) */}
      <section className="editorial-card p-4 space-y-4">
        {/* Água em Copos Interativos */}
        <div>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">Água</h2>
            <span className="text-xs font-semibold text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
              {filledCups} de {totalCups} copos ({waterMl} ml)
            </span>
          </div>

          <div
            className="mt-2.5 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Copos de água de 250 ml"
          >
            {Array.from({ length: totalCups }, (_, idx) => {
              const cupNumber = idx + 1;
              const filled = cupNumber <= filledCups;
              return (
                <button
                  key={cupNumber}
                  type="button"
                  aria-label={`Marcar ${cupNumber} ${cupNumber === 1 ? 'copo' : 'copos'} de água (${cupNumber * 250} ml)`}
                  aria-pressed={filled}
                  onClick={() => {
                    const targetMl = filled && cupNumber === filledCups ? (cupNumber - 1) * 250 : cupNumber * 250;
                    onSetWaterMl(targetMl);
                  }}
                  className={`h-8 w-8 rounded-full transition-all active:scale-90 ${
                    filled
                      ? 'bg-[#E5386B] shadow-xs'
                      : 'border border-[#EED9E1] bg-[#FDF7F9] hover:border-[#E5386B]/50 dark:border-[#3A2D35] dark:bg-[#261D22]'
                  }`}
                />
              );
            })}
            <button
              type="button"
              onClick={() => onQuickAddWater(250)}
              aria-label="Adicionar 250 ml extras"
              className="ml-auto inline-flex h-8 items-center gap-0.5 rounded-full border border-[#F1E0E6] dark:border-[#33272F] px-2.5 text-[11px] font-semibold text-[#E5386B] dark:text-[#F45D86] transition hover:bg-[#FDECF1] dark:hover:bg-[#351B25]"
            >
              <Plus className="h-3 w-3" />
              250ml
            </button>
          </div>
        </div>

        {/* Proteína */}
        <div className="border-t border-[#F6E8ED] dark:border-[#2E232A] pt-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#1A1518] dark:text-[#F8F3F5]">Proteína</span>
            <span className="font-semibold text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
              {proteinG} / {proteinGoalG} g
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Meta de proteína"
            aria-valuenow={proteinPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-[#F8E7EE] dark:bg-[#2E2229]"
          >
            <div
              className="h-full rounded-full bg-[#E5386B] transition-all duration-300"
              style={{ width: `${proteinPercent}%` }}
            />
          </div>
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onQuickAddProtein(-15)}
              aria-label="Remover 15 g de proteína"
              className="flex h-7 w-8 items-center justify-center rounded-full border border-[#F1E0E6] dark:border-[#33272F] text-[#6C5D64] dark:text-[#B4A3AB] transition hover:bg-[#FDF7F9] dark:hover:bg-[#261D22]"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onQuickAddProtein(15)}
              className="rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-3 py-1 text-xs font-semibold text-[#C22555] dark:text-[#F78CA9]"
            >
              +15g
            </button>
            <button
              type="button"
              onClick={() => onQuickAddProtein(30)}
              className="rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-3 py-1 text-xs font-semibold text-[#C22555] dark:text-[#F78CA9]"
            >
              +30g
            </button>
            <button
              type="button"
              onClick={() => onNavigate('diary')}
              className="ml-auto text-xs font-semibold text-[#6C5D64] hover:text-[#E5386B] dark:text-[#B4A3AB]"
            >
              Fibras ({fiberG}/{fiberGoalG}g · {fiberPercent}%) →
            </button>
          </div>
        </div>
      </section>

      {/* Compact Cycle Strip (if enabled) */}
      {data.profile.showCycleModule && (
        <button
          type="button"
          onClick={() => onNavigate('cycle')}
          className="editorial-card flex w-full items-center justify-between gap-3 p-4 text-left transition hover:border-[#E5386B]/40"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
              <Heart className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                {cycleAnalysis.hasData
                  ? cycleAnalysis.isLate
                    ? `Ciclo menstrual · Atrasada há ${cycleAnalysis.daysLate}d`
                    : `Ciclo menstrual · Dia ${cycleAnalysis.currentCycleDay} (${cycleAnalysis.currentPhase})`
                  : 'Calendário Menstrual'}
              </p>
              <p className="truncate text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
                {cycleAnalysis.phaseTip}
              </p>
            </div>
          </div>
          <span className="shrink-0 text-xs font-semibold text-[#E5386B] dark:text-[#F45D86]">Abrir</span>
        </button>
      )}

      {/* Curva Estimada */}
      <PharmacokineticChart
        doses={data.doses}
        nowMs={nowMs}
        onNavigateToDoses={() => onNavigate('doses')}
      />
    </div>
  );
}
