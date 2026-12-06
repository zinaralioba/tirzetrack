import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Info,
  Sparkles,
} from 'lucide-react';
import type { CycleDayLog, DoseEntry, FlowIntensity } from '../types/app';
import {
  analyzeCycle,
  formatShortDateBR,
  parseDateKey,
  toDateKey,
  type CyclePhase,
} from '../utils/calculations';

interface CycleTabProps {
  cycleLogs: Record<string, CycleDayLog>;
  doses: DoseEntry[];
  cycleLengthDays: number;
  periodLengthDays: number;
  todayKey: string;
  onSaveCycleDay: (log: CycleDayLog) => void;
  onBatchTogglePeriodDay: (dateKey: string) => void;
}

const WEEKDAYS: Array<{ short: string; full: string }> = [
  { short: 'D', full: 'Domingo' },
  { short: 'S', full: 'Segunda-feira' },
  { short: 'T', full: 'Terça-feira' },
  { short: 'Q', full: 'Quarta-feira' },
  { short: 'Q', full: 'Quinta-feira' },
  { short: 'S', full: 'Sexta-feira' },
  { short: 'S', full: 'Sábado' },
];

const FLOW_OPTIONS: { value: FlowIntensity; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'spotting', label: 'Escape' },
  { value: 'light', label: 'Leve' },
  { value: 'medium', label: 'Médio' },
  { value: 'heavy', label: 'Intenso' },
];

const SYMPTOM_OPTIONS = [
  'Cólica',
  'Inchaço',
  'Dor de cabeça',
  'Sensibilidade nos seios',
  'Acne',
  'Dor lombar',
  'Fadiga',
] as const;

const MOOD_OPTIONS = [
  'Tranquila',
  'Sensível',
  'Irritada',
  'Ansiosa',
  'Energizada',
] as const;

const PHASE_BADGE_STYLES: Record<CyclePhase, string> = {
  Menstrual:
    'bg-[#FDECF1] text-[#C22555] border-[#F5C6D5] dark:bg-[#351B25] dark:text-[#F78CA9] dark:border-[#522739]',
  Folicular:
    'bg-[#FAF0FA] text-[#8E3A85] border-[#EED3EE] dark:bg-[#311C33] dark:text-[#E7A8E2] dark:border-[#512E54]',
  Ovulatória:
    'bg-[#F5EEFF] text-[#7E3FB2] border-[#E6D5F7] dark:bg-[#2B1D38] dark:text-[#D5B4FF] dark:border-[#4A3361]',
  Lútea:
    'bg-[#F3EBFA] text-[#6E349E] border-[#DEC9F2] dark:bg-[#271A33] dark:text-[#CFA8FF] dark:border-[#46305C]',
  Atrasada:
    'bg-amber-50 text-amber-800 border-amber-300/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  'Sem dados':
    'bg-[#FDF7F9] text-[#6C5D64] border-[#F1E0E6] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:border-[#3A2D35]',
};

function createEmptyDayLog(dateKey: string): CycleDayLog {
  return {
    dateKey,
    flow: 'none',
    symptoms: [],
    mood: [],
    notes: '',
  };
}

export function CycleTab({
  cycleLogs,
  doses,
  cycleLengthDays,
  periodLengthDays,
  todayKey,
  onSaveCycleDay,
  onBatchTogglePeriodDay,
}: CycleTabProps) {
  const [selectedKey, setSelectedKey] = useState<string>(todayKey);
  const [viewDate, setViewDate] = useState<Date>(() => {
    const dt = parseDateKey(todayKey);
    return new Date(dt.getFullYear(), dt.getMonth(), 1);
  });
  const [batchPeriodMode, setBatchPeriodMode] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const selectedLog = cycleLogs[selectedKey] ?? createEmptyDayLog(selectedKey);
  const [notesDraft, setNotesDraft] = useState<string>(() => selectedLog.notes ?? '');
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const triggerSavedFeedback = () => {
    setSavedFeedback(true);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  // Save dirty notes automatically before switching to another date
  const selectDateSafely = (nextKey: string) => {
    const trimmedDraft = notesDraft.trim();
    const savedNotes = (cycleLogs[selectedKey]?.notes ?? '').trim();
    if (trimmedDraft !== savedNotes) {
      onSaveCycleDay({
        ...selectedLog,
        dateKey: selectedKey,
        notes: trimmedDraft || undefined,
      });
    }
    setSelectedKey(nextKey);
    setNotesDraft(cycleLogs[nextKey]?.notes ?? '');
  };

  const analysis = useMemo(
    () => analyzeCycle(cycleLogs, cycleLengthDays, periodLengthDays, todayKey),
    [cycleLogs, cycleLengthDays, periodLengthDays, todayKey]
  );

  const doseDateKeys = useMemo(() => {
    const set = new Set<string>();
    for (const d of doses) {
      const dt = new Date(d.dateISO);
      if (!Number.isNaN(dt.getTime())) {
        set.add(toDateKey(dt));
      }
    }
    return set;
  }, [doses]);

  const calendarCells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateKey: string; dayNumber: number } | null> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = toDateKey(new Date(year, month, day));
      cells.push({ dateKey, dayNumber: day });
    }
    return cells;
  }, [viewDate]);

  const monthLabel = useMemo(() => {
    const label = viewDate.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [viewDate]);

  const selectedDateFormatted = useMemo(() => {
    const dt = parseDateKey(selectedKey);
    const label = dt.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [selectedKey]);

  const handlePrevMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const commitDayUpdate = (updated: CycleDayLog, draftText = notesDraft) => {
    const cleanNotes = draftText.trim();
    onSaveCycleDay({
      ...updated,
      dateKey: selectedKey,
      notes: cleanNotes ? cleanNotes : undefined,
    });
    triggerSavedFeedback();
  };

  const handleFlowChange = (flow: FlowIntensity) => {
    commitDayUpdate({
      ...selectedLog,
      dateKey: selectedKey,
      flow,
    });
  };

  const handleToggleSymptom = (symptom: string) => {
    const exists = selectedLog.symptoms.includes(symptom);
    const nextSymptoms = exists
      ? selectedLog.symptoms.filter((item) => item !== symptom)
      : [...selectedLog.symptoms, symptom];
    commitDayUpdate({
      ...selectedLog,
      dateKey: selectedKey,
      symptoms: nextSymptoms,
    });
  };

  const handleToggleMood = (moodItem: string) => {
    const exists = selectedLog.mood.includes(moodItem);
    const nextMood = exists
      ? selectedLog.mood.filter((item) => item !== moodItem)
      : [...selectedLog.mood, moodItem];
    commitDayUpdate({
      ...selectedLog,
      dateKey: selectedKey,
      mood: nextMood,
    });
  };

  const handleDayClick = (dateKey: string) => {
    if (batchPeriodMode) {
      if (dateKey > todayKey) return;
      onBatchTogglePeriodDay(dateKey);
      triggerSavedFeedback();
      return;
    }
    selectDateSafely(dateKey);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Top Editorial Summary Card */}
      <section className="editorial-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E5386B] dark:text-[#F45D86]">
              <CalendarHeart className="h-4 w-4" />
              <span>Calendário Menstrual</span>
            </div>
            {analysis.hasData && analysis.isLate ? (
              <h2 className="mt-1 flex items-center gap-1.5 text-xl font-extrabold tracking-tight text-amber-800 dark:text-amber-300 tabular-nums">
                <AlertCircle className="h-5 w-5 shrink-0" />
                Atrasada há {analysis.daysLate} {analysis.daysLate === 1 ? 'dia' : 'dias'}
              </h2>
            ) : analysis.hasData && analysis.currentCycleDay !== null ? (
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                Dia {analysis.currentCycleDay} do ciclo
              </h2>
            ) : (
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
                Registre sua menstruação
              </h2>
            )}
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${PHASE_BADGE_STYLES[analysis.currentPhase]}`}
          >
            {analysis.currentPhase}
          </span>
        </div>

        <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB]">
          {analysis.phaseTip}
        </p>

        {/* Batch Toggle CTA */}
        <button
          type="button"
          onClick={() => setBatchPeriodMode((v) => !v)}
          aria-pressed={batchPeriodMode}
          className={`mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-[0.99] ${
            batchPeriodMode
              ? 'bg-[#1A1518] text-white hover:bg-[#2F252B] dark:bg-[#F8F3F5] dark:text-[#1A1518] dark:hover:bg-[#E5D7DD]'
              : 'bg-[#E5386B] text-white shadow-xs hover:bg-[#CF285A]'
          }`}
        >
          <Droplets className="h-4 w-4" />
          {batchPeriodMode
            ? 'Concluir marcação de menstruação'
            : 'Registrar menstruação (toque rápido nos dias)'}
        </button>

        {analysis.hasData && !analysis.isLate && analysis.nextPeriodStart && analysis.fertileStart && analysis.fertileEnd && (
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[#F1E0E6] bg-[#FDF7F9] px-3 py-2.5 dark:border-[#3A2D35] dark:bg-[#261D22]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C22555] dark:text-[#F78CA9]">
                <Droplets className="h-3.5 w-3.5" />
                <span>Próxima menstruação</span>
              </div>
              <p className="mt-0.5 text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {formatShortDateBR(analysis.nextPeriodStart)}
                {analysis.nextPeriodEnd ? ` – ${formatShortDateBR(analysis.nextPeriodEnd)}` : ''}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E6D5F7] bg-[#F5EEFF] px-3 py-2.5 dark:border-[#4A3361] dark:bg-[#2B1D38]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7E3FB2] dark:text-[#D5B4FF]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Janela fértil</span>
              </div>
              <p className="mt-0.5 text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {formatShortDateBR(analysis.fertileStart)} – {formatShortDateBR(analysis.fertileEnd)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Interactive Monthly Calendar */}
      <section className="editorial-card p-4">
        {batchPeriodMode && (
          <div className="mb-3 rounded-2xl border border-[#F5C6D5] bg-[#FDECF1]/80 px-3.5 py-2.5 text-xs text-[#911B41] dark:border-[#4D2636] dark:bg-[#2C1821] dark:text-[#F8AFC4]">
            <strong>Modo rápido ativo:</strong> toque nos dias do calendário abaixo para marcar ou desmarcar sua menstruação.
          </div>
        )}

        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Mês anterior"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] transition hover:bg-[#FDECF1] hover:text-[#E5386B] active:scale-95 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:bg-[#351B25] dark:hover:text-[#F78CA9]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            {monthLabel}
          </h3>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Próximo mês"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] transition hover:bg-[#FDECF1] hover:text-[#E5386B] active:scale-95 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:bg-[#351B25] dark:hover:text-[#F78CA9]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="mb-1.5 grid grid-cols-7 text-center">
          {WEEKDAYS.map((day, idx) => (
            <span
              key={`${day.full}-${idx}`}
              title={day.full}
              aria-label={day.full}
              className="py-1 text-[11px] font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              {day.short}
            </span>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-11" />;
            }

            const { dateKey, dayNumber } = cell;
            const log = cycleLogs[dateKey];
            const flow = log?.flow ?? 'none';
            const isPeriod = flow !== 'none' && flow !== 'spotting';
            const isSpotting = flow === 'spotting';
            const isPredictedPeriod = !isPeriod && analysis.predictedPeriodKeys.has(dateKey);
            const isFertile = !isPeriod && analysis.fertileKeys.has(dateKey);
            const isOvulation = analysis.ovulationKey === dateKey;
            const isToday = dateKey === todayKey;
            const isSelected = !batchPeriodMode && dateKey === selectedKey;
            const hasDose = doseDateKeys.has(dateKey);
            const hasExtraLog = Boolean(
              (log?.symptoms && log.symptoms.length > 0) ||
                (log?.mood && log.mood.length > 0)
            );
            const isFutureBlocked = batchPeriodMode && dateKey > todayKey;

            let circleClasses =
              'text-[#4A3B42] hover:bg-[#FDF7F9] dark:text-[#E5D7DD] dark:hover:bg-[#261D22]';

            if (isPeriod) {
              if (flow === 'heavy') {
                circleClasses = 'bg-[#C22555] text-white font-semibold shadow-xs';
              } else if (flow === 'medium') {
                circleClasses = 'bg-[#E5386B] text-white font-semibold shadow-xs';
              } else {
                circleClasses =
                  'bg-[#F06B92] text-white font-semibold shadow-xs dark:bg-[#E5386B]/85';
              }
            } else if (isSpotting) {
              circleClasses =
                'border-2 border-[#F06B92] bg-[#FDECF1] text-[#C22555] font-medium dark:border-[#F45D86] dark:bg-[#351B25] dark:text-[#F78CA9]';
            } else if (isPredictedPeriod) {
              circleClasses =
                'border border-dashed border-[#E5386B]/70 bg-[#FDECF1]/60 text-[#C22555] dark:border-[#F45D86]/70 dark:bg-[#351B25]/50 dark:text-[#F78CA9]';
            } else if (isOvulation) {
              circleClasses =
                'ring-2 ring-[#8A4FBF] bg-[#F5EEFF] text-[#6E349E] font-semibold dark:ring-[#B882F5] dark:bg-[#2B1D38] dark:text-[#D5B4FF]';
            } else if (isFertile) {
              circleClasses =
                'bg-[#F5EEFF]/90 text-[#7E3FB2] dark:bg-[#2B1D38]/80 dark:text-[#D5B4FF]';
            }

            return (
              <button
                key={dateKey}
                type="button"
                disabled={isFutureBlocked}
                onClick={() => handleDayClick(dateKey)}
                className={`relative flex h-11 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5386B] ${
                  isFutureBlocked ? 'opacity-35 cursor-not-allowed' : ''
                }`}
                aria-label={`${batchPeriodMode ? 'Alternar menstruação em' : 'Selecionar'} ${formatShortDateBR(dateKey)}`}
                aria-pressed={batchPeriodMode ? isPeriod : isSelected}
              >
                <span
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full text-xs tabular-nums transition ${circleClasses} ${
                    isToday && !isPeriod && !isOvulation
                      ? 'font-bold ring-2 ring-[#1A1518]/80 dark:ring-[#F8F3F5]/85'
                      : ''
                  } ${
                    isToday && (isPeriod || isOvulation)
                      ? 'ring-2 ring-[#1A1518] ring-offset-1 dark:ring-[#F8F3F5] dark:ring-offset-[#1D171B]'
                      : ''
                  } ${
                    isSelected
                      ? 'outline-2 outline-offset-2 outline-[#E5386B] dark:outline-[#F45D86]'
                      : ''
                  }`}
                >
                  {dayNumber}

                  {isOvulation && !isPeriod && (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#8A4FBF] dark:bg-[#B882F5] ring-2 ring-white dark:ring-[#1D171B]" />
                  )}
                  {isSpotting && (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#E5386B] ring-2 ring-white dark:ring-[#1D171B]" />
                  )}
                </span>

                <span className="absolute bottom-0.5 flex items-center gap-0.5">
                  {hasDose && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#911B41] dark:bg-[#F45D86]" />
                  )}
                  {hasExtraLog && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#8A4FBF] dark:bg-[#B882F5]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Legend */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-[#F6E8ED] pt-3 text-[11px] text-[#6C5D64] dark:border-[#2E232A] dark:text-[#B4A3AB]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E5386B]" />
            Menstruação
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#E5386B] bg-[#FDECF1] dark:bg-[#351B25]" />
            Prevista
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F5EEFF] ring-1 ring-[#8A4FBF] dark:bg-[#2B1D38] dark:ring-[#B882F5]" />
            Fértil / Ovulação
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#911B41] dark:bg-[#F45D86]" />
            Dose aplicada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#8A4FBF] dark:bg-[#B882F5]" />
            Sintomas
          </span>
        </div>
      </section>

      {/* Selected Day Editor */}
      <section className="editorial-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
              Detalhes do dia (salva automaticamente)
            </p>
            <h3 className="text-base font-bold text-[#1A1518] dark:text-[#F8F3F5]">
              {selectedDateFormatted}
            </h3>
          </div>

          {savedFeedback && (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded-full bg-[#F5EEFF] px-2.5 py-1 text-xs font-semibold text-[#7E3FB2] dark:bg-[#2B1D38] dark:text-[#D5B4FF]"
            >
              <Check className="h-3.5 w-3.5" />
              Salvo
            </span>
          )}
        </div>

        {/* Flow Selector */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]">
            Fluxo menstrual
          </p>
          <div className="flex flex-wrap gap-2">
            {FLOW_OPTIONS.map((opt) => {
              const active = selectedLog.flow === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleFlowChange(opt.value)}
                  className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                    active
                      ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                      : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] hover:border-[#E5386B]/40 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:border-[#F45D86]/40'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
            Dica: &ldquo;Escape&rdquo; fica registrado no dia, mas não inicia um novo ciclo.
          </p>
        </div>

        {/* Symptoms Multi-select */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]">
            Sintomas do ciclo
          </p>
          <div className="flex flex-wrap gap-2">
            {SYMPTOM_OPTIONS.map((symptom) => {
              const active = selectedLog.symptoms.includes(symptom);
              return (
                <button
                  key={symptom}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleSymptom(symptom)}
                  className={`min-h-[36px] rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'border-[#E5386B] bg-[#FDECF1] text-[#C22555] dark:border-[#F45D86] dark:bg-[#351B25] dark:text-[#F78CA9]'
                      : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#6C5D64] hover:border-[#E5386B]/40 hover:text-[#1A1518] dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:text-[#F8F3F5]'
                  }`}
                >
                  {symptom}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mood Multi-select */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]">Humor</p>
          <div className="flex flex-wrap gap-2">
            {MOOD_OPTIONS.map((moodItem) => {
              const active = selectedLog.mood.includes(moodItem);
              return (
                <button
                  key={moodItem}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleMood(moodItem)}
                  className={`min-h-[36px] rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'border-[#8A4FBF] bg-[#F5EEFF] text-[#6E349E] dark:border-[#B882F5] dark:bg-[#2B1D38] dark:text-[#D5B4FF]'
                      : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#6C5D64] hover:border-[#E5386B]/40 hover:text-[#1A1518] dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:text-[#F8F3F5]'
                  }`}
                >
                  {moodItem}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes (auto-saves on blur or explicit button) */}
        <div className="mt-4">
          <label
            htmlFor="cycle-day-notes"
            className="mb-1.5 block text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]"
          >
            Observações do ciclo
          </label>
          <textarea
            id="cycle-day-notes"
            rows={2}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={() => {
              const trimmed = notesDraft.trim();
              if (trimmed !== (selectedLog.notes ?? '').trim()) {
                commitDayUpdate(selectedLog, notesDraft);
              }
            }}
            placeholder="Anote detalhes sobre fluxo, cólicas ou sintomas..."
            className="w-full rounded-xl border border-[#EFE0E6] bg-[#FDF7F9] px-3 py-2 text-base sm:text-sm text-[#1A1518] placeholder:text-[#8C7680] focus:border-[#E5386B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E5386B]/25 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#F8F3F5] dark:placeholder:text-[#8F7B84] dark:focus:border-[#F45D86] dark:focus:bg-[#1D171B]"
          />
        </div>
      </section>

      {/* Clinical disclaimer for tirzepatide & contraception */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#F1E0E6] bg-[#FDF7F9] p-3.5 text-[11px] leading-relaxed text-[#6C5D64] dark:border-[#33272F] dark:bg-[#1D171B] dark:text-[#B4A3AB]">
        <Info className="h-4 w-4 shrink-0 text-[#E5386B] dark:text-[#F45D86] mt-0.5" />
        <p>
          As previsões do calendário são estimativas educativas e <strong>não substituem métodos contraceptivos</strong>.
          A tirzepatida pode reduzir a eficácia de anticoncepcionais orais (especialmente no início e após aumentos de dose) — consulte seu médico.
        </p>
      </div>
    </div>
  );
}
