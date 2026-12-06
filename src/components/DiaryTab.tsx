import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Beef,
  Calendar,
  CalendarHeart,
  Check,
  Droplets,
  Flame,
  History,
  Leaf,
  Utensils,
  Zap,
} from 'lucide-react';
import type { CycleDayLog, DailyLog } from '../types/app';
import { formatShortDateBR, parseDateKey } from '../utils/calculations';

interface DiaryTabProps {
  dailyLogs: Record<string, DailyLog>;
  cycleLogs: Record<string, CycleDayLog>;
  todayKey: string;
  waterGoalMl: number;
  proteinGoalG: number;
  fiberGoalG: number;
  caloriesGoalKcal: number;
  onSaveDailyLog: (log: DailyLog) => void;
}

const APPETITE_LABELS: Record<number, string> = {
  1: 'Sem apetite',
  2: 'Baixo',
  3: 'Moderado',
  4: 'Alto',
  5: 'Muito apetite',
};

const SATIETY_LABELS: Record<number, string> = {
  1: 'Pouca',
  2: 'Leve',
  3: 'Moderada',
  4: 'Boa',
  5: 'Muita saciedade',
};

const ENERGY_LABELS: Record<number, string> = {
  1: 'Muito baixa',
  2: 'Baixa',
  3: 'Normal',
  4: 'Boa',
  5: 'Ótima',
};

const SIDE_EFFECT_OPTIONS = [
  'Náusea',
  'Fadiga',
  'Constipação',
  'Refluxo',
  'Dor de cabeça',
  'Tontura',
  'Boca seca',
  'Sem sintomas',
] as const;

const SEVERITY_OPTIONS = [
  { value: 0, label: 'Nenhum' },
  { value: 1, label: 'Leve' },
  { value: 2, label: 'Moderado' },
  { value: 3, label: 'Forte' },
] as const;

function createDefaultDailyLog(dateKey: string): DailyLog {
  return {
    dateKey,
    waterMl: 0,
    proteinG: 0,
    appetiteLevel: 3,
    satietyLevel: 3,
    energyLevel: 3,
    sideEffects: [],
    sideEffectSeverity: 0,
    notes: '',
  };
}

interface RatingScaleProps {
  title: string;
  icon: React.ReactNode;
  value: number;
  labels: Record<number, string>;
  minLabel: string;
  maxLabel: string;
  activeClass: string;
  badgeClass: string;
  onChange: (val: number) => void;
}

function RatingScale({
  title,
  icon,
  value,
  labels,
  minLabel,
  maxLabel,
  activeClass,
  badgeClass,
  onChange,
}: RatingScaleProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]">
          {icon}
          {title}
        </span>
        <span className={`text-xs font-semibold ${badgeClass}`}>{labels[value]}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={`Nível de ${title}`}>
        {[1, 2, 3, 4, 5].map((level) => {
          const active = value === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={active}
              aria-label={`${title}: ${level} — ${labels[level]}`}
              onClick={() => onChange(level)}
              className={`min-h-[40px] rounded-full border text-xs font-semibold tabular-nums transition active:scale-95 ${
                active
                  ? activeClass
                  : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#6C5D64] hover:border-[#E5386B]/40 hover:text-[#1A1518] dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:text-[#F8F3F5]'
              }`}
            >
              {level}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-[#6C5D64] dark:text-[#B4A3AB]">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

export function DiaryTab({
  dailyLogs,
  cycleLogs,
  todayKey,
  waterGoalMl,
  proteinGoalG,
  fiberGoalG,
  caloriesGoalKcal,
  onSaveDailyLog,
}: DiaryTabProps) {
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const currentLog = dailyLogs[selectedDateKey] ?? createDefaultDailyLog(selectedDateKey);
  const [notesDraft, setNotesDraft] = useState<string>(() => currentLog.notes ?? '');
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

  const commitLog = (updated: DailyLog, draftText = notesDraft) => {
    const cleanNotes = draftText.trim();
    onSaveDailyLog({
      ...updated,
      dateKey: selectedDateKey,
      notes: cleanNotes ? cleanNotes : undefined,
    });
    triggerSavedFeedback();
  };

  const switchDateSafely = (nextKey: string) => {
    const trimmedDraft = notesDraft.trim();
    const savedNotes = (dailyLogs[selectedDateKey]?.notes ?? '').trim();
    if (trimmedDraft !== savedNotes) {
      onSaveDailyLog({
        ...currentLog,
        dateKey: selectedDateKey,
        notes: trimmedDraft || undefined,
      });
    }
    setSelectedDateKey(nextKey);
    setNotesDraft(dailyLogs[nextKey]?.notes ?? '');
  };

  const handleWaterDelta = (delta: number) => {
    const nextWater = Math.max(0, currentLog.waterMl + delta);
    commitLog({ ...currentLog, waterMl: nextWater });
  };

  const handleProteinDelta = (delta: number) => {
    const nextProtein = Math.max(0, currentLog.proteinG + delta);
    commitLog({ ...currentLog, proteinG: nextProtein });
  };

  const handleFiberDelta = (delta: number) => {
    const nextFiber = Math.max(0, (currentLog.fiberG ?? 0) + delta);
    commitLog({ ...currentLog, fiberG: nextFiber });
  };

  const handleCaloriesDelta = (delta: number) => {
    const nextCal = Math.max(0, (currentLog.caloriesKcal ?? 0) + delta);
    commitLog({ ...currentLog, caloriesKcal: nextCal });
  };

  const handleToggleSideEffect = (effect: string) => {
    if (effect === 'Sem sintomas') {
      const alreadyOnlyNone =
        currentLog.sideEffects.length === 1 && currentLog.sideEffects[0] === 'Sem sintomas';
      commitLog({
        ...currentLog,
        sideEffects: alreadyOnlyNone ? [] : ['Sem sintomas'],
        sideEffectSeverity: 0,
      });
      return;
    }

    const withoutNone = currentLog.sideEffects.filter((item) => item !== 'Sem sintomas');
    const exists = withoutNone.includes(effect);
    const nextEffects = exists
      ? withoutNone.filter((item) => item !== effect)
      : [...withoutNone, effect];

    const nextSeverity =
      nextEffects.length === 0
        ? 0
        : currentLog.sideEffectSeverity === 0
          ? 1
          : currentLog.sideEffectSeverity;

    commitLog({
      ...currentLog,
      sideEffects: nextEffects,
      sideEffectSeverity: nextSeverity,
    });
  };

  const isNoSymptomsSelected =
    currentLog.sideEffects.length === 1 && currentLog.sideEffects[0] === 'Sem sintomas';

  const handleSeverityChange = (val: number) => {
    const nextEffects =
      val > 0
        ? currentLog.sideEffects.filter((e) => e !== 'Sem sintomas')
        : currentLog.sideEffects;
    commitLog({
      ...currentLog,
      sideEffects: nextEffects,
      sideEffectSeverity: val,
    });
  };

  const waterPercent =
    waterGoalMl > 0 ? Math.min(100, Math.round((currentLog.waterMl / waterGoalMl) * 100)) : 0;
  const proteinPercent =
    proteinGoalG > 0 ? Math.min(100, Math.round((currentLog.proteinG / proteinGoalG) * 100)) : 0;
  const fiberG = currentLog.fiberG ?? 0;
  const fiberPercent =
    fiberGoalG > 0 ? Math.min(100, Math.round((fiberG / fiberGoalG) * 100)) : 0;
  const caloriesKcal = currentLog.caloriesKcal ?? 0;
  const caloriesPercent =
    caloriesGoalKcal > 0
      ? Math.min(100, Math.round((caloriesKcal / caloriesGoalKcal) * 100))
      : 0;

  const recentEntries = useMemo(() => {
    return Object.values(dailyLogs)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, 7);
  }, [dailyLogs]);

  const selectedDateLabel = useMemo(() => {
    if (selectedDateKey === todayKey) return 'Hoje';
    const dt = parseDateKey(selectedDateKey);
    return dt.toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    });
  }, [selectedDateKey, todayKey]);

  const cycleDayInfo = cycleLogs[selectedDateKey];
  const hasCycleContext = Boolean(
    cycleDayInfo &&
      (cycleDayInfo.flow !== 'none' || cycleDayInfo.symptoms.length > 0)
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Date Selector Header */}
      <section className="editorial-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
              Diário do Tratamento (salva automaticamente)
            </p>
            <div className="mt-0.5 flex items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
                {selectedDateLabel}
              </h2>
              {savedFeedback && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 rounded-full bg-[#F5EEFF] px-2.5 py-0.5 text-xs font-semibold text-[#7E3FB2] dark:bg-[#2B1D38] dark:text-[#D5B4FF]"
                >
                  <Check className="h-3 w-3" />
                  Salvo
                </span>
              )}
            </div>
          </div>

          <label className="relative flex items-center gap-2 rounded-full border border-[#EFE0E6] bg-[#FDF7F9] px-3.5 py-2 text-xs font-medium text-[#4A3B42] focus-within:ring-2 focus-within:ring-[#E5386B]/30 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#E5D7DD]">
            <Calendar className="h-4 w-4 text-[#E5386B] dark:text-[#F45D86]" />
            <input
              type="date"
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value) switchDateSafely(e.target.value);
              }}
              aria-label="Selecionar data do diário"
              className="bg-transparent text-xs font-semibold text-[#1A1518] focus:outline-none dark:text-[#F8F3F5] dark:[color-scheme:dark] tabular-nums"
            />
          </label>
        </div>

        {hasCycleContext && cycleDayInfo && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#F5C6D5] bg-[#FDECF1]/80 px-3 py-2 text-[11px] text-[#911B41] dark:border-[#4D2636] dark:bg-[#2C1821] dark:text-[#F8AFC4]">
            <CalendarHeart className="h-3.5 w-3.5 shrink-0 text-[#E5386B] dark:text-[#F45D86]" />
            <span>
              <strong>No ciclo hoje:</strong>{' '}
              {[
                cycleDayInfo.flow !== 'none' ? `fluxo ${cycleDayInfo.flow}` : null,
                ...cycleDayInfo.symptoms,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
        )}
      </section>

      {/* Water & Protein Counters */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Water Card */}
        <div className="editorial-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5EEFF] text-[#8A4FBF] dark:bg-[#2B1D38] dark:text-[#D5B4FF]">
                <Droplets className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">Água</h3>
                <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                  Meta: {waterGoalMl} ml
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-[#7E3FB2] dark:text-[#D5B4FF] tabular-nums">
              {currentLog.waterMl} ml
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Água consumida no dia"
            aria-valuenow={waterPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F8E7EE] dark:bg-[#2E2229]"
          >
            <div
              className="h-full rounded-full bg-[#8A4FBF] dark:bg-[#B882F5] transition-all duration-300"
              style={{ width: `${waterPercent}%` }}
            />
          </div>
          <p className="mt-1 text-right text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
            {waterPercent}% da meta
          </p>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleWaterDelta(-250)}
              className="min-h-[36px] rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-xs font-semibold text-[#6C5D64] dark:text-[#E5D7DD] transition hover:border-[#E5386B]/40 active:scale-95 tabular-nums"
            >
              -250ml
            </button>
            <button
              type="button"
              onClick={() => handleWaterDelta(250)}
              className="min-h-[36px] rounded-full bg-[#FDECF1] dark:bg-[#351B25] text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] transition hover:bg-[#F9DAE4] dark:hover:bg-[#462332] active:scale-95 tabular-nums"
            >
              +250ml
            </button>
            <button
              type="button"
              onClick={() => handleWaterDelta(500)}
              className="min-h-[36px] rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-xs font-semibold text-white shadow-xs transition active:scale-95 tabular-nums"
            >
              +500ml
            </button>
          </div>
        </div>

        {/* Protein Card */}
        <div className="editorial-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
                <Beef className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                  Proteína
                </h3>
                <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                  Meta: {proteinGoalG} g
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-[#C22555] dark:text-[#F78CA9] tabular-nums">
              {currentLog.proteinG} g
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Proteína consumida no dia"
            aria-valuenow={proteinPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F8E7EE] dark:bg-[#2E2229]"
          >
            <div
              className="h-full rounded-full bg-[#E5386B] transition-all duration-300"
              style={{ width: `${proteinPercent}%` }}
            />
          </div>
          <p className="mt-1 text-right text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
            {proteinPercent}% da meta
          </p>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleProteinDelta(-15)}
              className="min-h-[36px] rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-xs font-semibold text-[#6C5D64] dark:text-[#E5D7DD] transition hover:border-[#E5386B]/40 active:scale-95 tabular-nums"
            >
              -15g
            </button>
            <button
              type="button"
              onClick={() => handleProteinDelta(15)}
              className="min-h-[36px] rounded-full bg-[#FDECF1] dark:bg-[#351B25] text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] transition hover:bg-[#F9DAE4] dark:hover:bg-[#462332] active:scale-95 tabular-nums"
            >
              +15g
            </button>
            <button
              type="button"
              onClick={() => handleProteinDelta(30)}
              className="min-h-[36px] rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-xs font-semibold text-white shadow-xs transition active:scale-95 tabular-nums"
            >
              +30g
            </button>
          </div>
        </div>
      </section>

      {/* Fiber & Optional Calories */}
      <section className={`grid grid-cols-1 gap-3 ${caloriesGoalKcal > 0 ? 'sm:grid-cols-2' : ''}`}>
        <div className="editorial-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5EEFF] text-[#7E3FB2] dark:bg-[#2B1D38] dark:text-[#D5B4FF]">
                <Leaf className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">Fibras</h3>
                <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                  Meta: {fiberGoalG} g
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-[#7E3FB2] dark:text-[#D5B4FF] tabular-nums">
              {fiberG} g
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Fibras consumidas no dia"
            aria-valuenow={fiberPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F8E7EE] dark:bg-[#2E2229]"
          >
            <div
              className="h-full rounded-full bg-[#8A4FBF] dark:bg-[#B882F5] transition-all duration-300"
              style={{ width: `${fiberPercent}%` }}
            />
          </div>
          <p className="mt-1 text-right text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
            {fiberPercent}% da meta
          </p>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleFiberDelta(-5)}
              className="min-h-[36px] rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-xs font-semibold text-[#6C5D64] dark:text-[#E5D7DD] transition hover:border-[#E5386B]/40 active:scale-95 tabular-nums"
            >
              -5g
            </button>
            <button
              type="button"
              onClick={() => handleFiberDelta(5)}
              className="min-h-[36px] rounded-full bg-[#FDECF1] dark:bg-[#351B25] text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] transition hover:bg-[#F9DAE4] dark:hover:bg-[#462332] active:scale-95 tabular-nums"
            >
              +5g
            </button>
            <button
              type="button"
              onClick={() => handleFiberDelta(10)}
              className="min-h-[36px] rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-xs font-semibold text-white shadow-xs transition active:scale-95 tabular-nums"
            >
              +10g
            </button>
          </div>
        </div>

        {caloriesGoalKcal > 0 && (
          <div className="editorial-card p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
                  <Flame className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                    Calorias
                  </h3>
                  <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                    Meta: {caloriesGoalKcal} kcal
                  </p>
                </div>
              </div>
              <span className="text-sm font-bold text-[#E5386B] dark:text-[#F45D86] tabular-nums">
                {caloriesKcal} kcal
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Calorias consumidas no dia"
              aria-valuenow={caloriesPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F8E7EE] dark:bg-[#2E2229]"
            >
              <div
                className="h-full rounded-full bg-[#E5386B] transition-all duration-300"
                style={{ width: `${caloriesPercent}%` }}
              />
            </div>
            <p className="mt-1 text-right text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
              {caloriesPercent}% da meta
            </p>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleCaloriesDelta(-150)}
                className="min-h-[36px] rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-xs font-semibold text-[#6C5D64] dark:text-[#E5D7DD] transition hover:border-[#E5386B]/40 active:scale-95 tabular-nums"
              >
                -150
              </button>
              <button
                type="button"
                onClick={() => handleCaloriesDelta(200)}
                className="min-h-[36px] rounded-full bg-[#FDECF1] dark:bg-[#351B25] text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] transition hover:bg-[#F9DAE4] dark:hover:bg-[#462332] active:scale-95 tabular-nums"
              >
                +200
              </button>
              <button
                type="button"
                onClick={() => handleCaloriesDelta(400)}
                className="min-h-[36px] rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-xs font-semibold text-white shadow-xs transition active:scale-95 tabular-nums"
              >
                +400
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Appetite, Satiety & Energy */}
      <section className="editorial-card space-y-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#E5386B] dark:text-[#F45D86]" />
            <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
              Sensações do dia
            </h3>
          </div>
          <span className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
            Entra no resumo médico
          </span>
        </div>

        <RatingScale
          title="Apetite"
          icon={<Utensils className="h-3.5 w-3.5 text-[#6C5D64] dark:text-[#B4A3AB]" />}
          value={currentLog.appetiteLevel}
          labels={APPETITE_LABELS}
          minLabel="Sem apetite"
          maxLabel="Muito apetite"
          activeClass="border-[#E5386B] bg-[#E5386B] text-white shadow-xs"
          badgeClass="text-[#C22555] dark:text-[#F78CA9]"
          onChange={(level) => commitLog({ ...currentLog, appetiteLevel: level })}
        />

        <RatingScale
          title="Saciedade"
          icon={<Zap className="h-3.5 w-3.5 text-[#6C5D64] dark:text-[#B4A3AB]" />}
          value={currentLog.satietyLevel}
          labels={SATIETY_LABELS}
          minLabel="Pouca"
          maxLabel="Muita saciedade"
          activeClass="border-[#911B41] bg-[#911B41] text-white shadow-xs dark:border-[#F06B92] dark:bg-[#C22555]"
          badgeClass="text-[#911B41] dark:text-[#F8AFC4]"
          onChange={(level) => commitLog({ ...currentLog, satietyLevel: level })}
        />

        <RatingScale
          title="Energia"
          icon={<BatteryCharging className="h-3.5 w-3.5 text-[#6C5D64] dark:text-[#B4A3AB]" />}
          value={currentLog.energyLevel}
          labels={ENERGY_LABELS}
          minLabel="Muito baixa"
          maxLabel="Ótima"
          activeClass="border-[#8A4FBF] bg-[#8A4FBF] text-white shadow-xs dark:border-[#B882F5] dark:bg-[#9354CC]"
          badgeClass="text-[#7E3FB2] dark:text-[#D5B4FF]"
          onChange={(level) => commitLog({ ...currentLog, energyLevel: level })}
        />
      </section>

      {/* Side Effects & Notes */}
      <section className="editorial-card p-4">
        <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
          Efeitos colaterais do tratamento
        </h3>

        <div className="mt-3 flex flex-wrap gap-2">
          {SIDE_EFFECT_OPTIONS.map((effect) => {
            const active = currentLog.sideEffects.includes(effect);
            const isNoneOption = effect === 'Sem sintomas';
            return (
              <button
                key={effect}
                type="button"
                aria-pressed={active}
                onClick={() => handleToggleSideEffect(effect)}
                className={`min-h-[36px] rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                  active
                    ? isNoneOption
                      ? 'border-[#8A4FBF] bg-[#F5EEFF] text-[#6E349E] dark:border-[#B882F5] dark:bg-[#2B1D38] dark:text-[#D5B4FF]'
                      : 'border-[#E5386B] bg-[#FDECF1] text-[#C22555] dark:border-[#F45D86] dark:bg-[#351B25] dark:text-[#F78CA9]'
                    : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#6C5D64] hover:border-[#E5386B]/40 hover:text-[#1A1518] dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:text-[#F8F3F5]'
                }`}
              >
                {effect}
              </button>
            );
          })}
        </div>

        {/* Severity Selector */}
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]">
            Intensidade dos efeitos
          </p>
          <div className="grid grid-cols-4 gap-2">
            {SEVERITY_OPTIONS.map((opt) => {
              const active = currentLog.sideEffectSeverity === opt.value;
              const disabled = isNoSymptomsSelected && opt.value > 0;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => handleSeverityChange(opt.value)}
                  className={`min-h-[38px] rounded-full border text-xs font-semibold transition active:scale-95 ${
                    disabled
                      ? 'border-[#F1E0E6] bg-[#FDF7F9] text-[#8C7680] opacity-50 cursor-not-allowed dark:border-[#33272F] dark:bg-[#261D22]/50 dark:text-[#8F7B84]'
                      : active
                        ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                        : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] hover:border-[#E5386B]/40 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#E5D7DD]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes (auto-saves on blur) */}
        <div className="mt-4">
          <label
            htmlFor="diary-notes"
            className="mb-1.5 block text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]"
          >
            Notas do dia
          </label>
          <textarea
            id="diary-notes"
            rows={3}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={() => {
              const trimmed = notesDraft.trim();
              if (trimmed !== (currentLog.notes ?? '').trim()) {
                commitLog(currentLog, notesDraft);
              }
            }}
            placeholder="Como você se sentiu hoje? Alimentação, digestão, sono..."
            className="w-full rounded-xl border border-[#EFE0E6] bg-[#FDF7F9] px-3 py-2 text-base sm:text-sm text-[#1A1518] placeholder:text-[#8C7680] focus:border-[#E5386B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E5386B]/25 dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#F8F3F5] dark:placeholder:text-[#8F7B84] dark:focus:border-[#F45D86] dark:focus:bg-[#1D171B]"
          />
        </div>
      </section>

      {/* Recent Diary Entries */}
      <section className="editorial-card p-4">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-[#E5386B] dark:text-[#F45D86]" />
          <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            Registros recentes
          </h3>
        </div>

        {recentEntries.length === 0 ? (
          <p className="py-3 text-center text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
            Nenhum registro salvo ainda. Comece registrando água, proteína ou sintomas acima.
          </p>
        ) : (
          <div className="space-y-2">
            {recentEntries.map((entry) => {
              const isSelected = entry.dateKey === selectedDateKey;
              const effectsSummary =
                entry.sideEffects.length > 0
                  ? entry.sideEffects.slice(0, 2).join(', ') +
                    (entry.sideEffects.length > 2 ? ` +${entry.sideEffects.length - 2}` : '')
                  : 'Sem efeitos';

              return (
                <button
                  key={entry.dateKey}
                  type="button"
                  onClick={() => switchDateSafely(entry.dateKey)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                    isSelected
                      ? 'border-[#E5386B] bg-[#FDECF1]/75 dark:border-[#F45D86] dark:bg-[#351B25]/70'
                      : 'border-[#F1E0E6] bg-[#FDF7F9] hover:border-[#E5386B]/40 dark:border-[#3A2D35] dark:bg-[#261D22] dark:hover:border-[#F45D86]/40'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                      {entry.dateKey === todayKey
                        ? `Hoje (${formatShortDateBR(entry.dateKey)})`
                        : formatShortDateBR(entry.dateKey)}
                    </p>
                    <p className="truncate text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
                      {effectsSummary}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="rounded-full bg-[#F5EEFF] px-2.5 py-1 text-[#7E3FB2] dark:bg-[#2B1D38] dark:text-[#D5B4FF]">
                      {entry.waterMl}ml
                    </span>
                    <span className="rounded-full bg-[#FDECF1] px-2.5 py-1 text-[#C22555] dark:bg-[#351B25] dark:text-[#F78CA9]">
                      {entry.proteinG}g
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
