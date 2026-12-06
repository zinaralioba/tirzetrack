import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  Package,
  Pencil,
  Plus,
  Sparkles,
  Syringe,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DoseEntry,
  InjectionSite,
  MedicationStockItem,
  SavedPresentation,
} from '../types/app';
import {
  INJECTION_SITE_LABELS,
  MEDICATION_BRAND_GROUPS,
  STANDARD_DOSES_MG,
  buildGoogleCalendarUrl,
  computeStockItemDoses,
  downloadDoseCalendarICS,
  formatCountdownShort,
  formatDateTimeBR,
  formatNumBR,
  getNextDoseInfo,
} from '../utils/calculations';
import { StockManager } from './StockManager';
import { DoseCalculator } from './DoseCalculator';
import { InjectionMannequin } from './InjectionMannequin';

interface DosesTabProps {
  doses: DoseEntry[];
  stock: MedicationStockItem[];
  savedPresentations: SavedPresentation[];
  defaultBrand: string;
  defaultDoseMg: number;
  doseIntervalDays: number;
  nowMs: number;
  todayKey: string;
  icsSequence: number;
  onAddDose: (entry: Omit<DoseEntry, 'id'>) => void;
  onUpdateDose: (entry: DoseEntry) => void;
  onDeleteDose: (id: string) => void;
  onAddStock: (item: Omit<MedicationStockItem, 'id'>) => void;
  onUpdateStock: (item: MedicationStockItem) => void;
  onDeleteStock: (id: string) => void;
  onSavePresentation: (item: Omit<SavedPresentation, 'id'>) => void;
  onDeletePresentation: (id: string) => void;
  onIncrementIcsSequence: () => void;
  onToast: (msg: string) => void;
}

type DosesSubTab = 'aplicacoes' | 'estoque' | 'calculadora';

function getLocalDateTimeInputValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function DosesTab({
  doses,
  stock,
  savedPresentations,
  defaultBrand,
  defaultDoseMg,
  doseIntervalDays,
  nowMs,
  todayKey,
  icsSequence,
  onAddDose,
  onUpdateDose,
  onDeleteDose,
  onAddStock,
  onUpdateStock,
  onDeleteStock,
  onSavePresentation,
  onDeletePresentation,
  onIncrementIcsSequence,
  onToast,
}: DosesTabProps) {
  const [subTab, setSubTab] = useState<DosesSubTab>('aplicacoes');

  const nextInfo = useMemo(
    () => getNextDoseInfo(doses, doseIntervalDays, nowMs),
    [doses, doseIntervalDays, nowMs]
  );

  const sortedDoses = useMemo(
    () =>
      [...doses].sort(
        (a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime()
      ),
    [doses]
  );

  const activeStockItems = useMemo(
    () => stock.filter((s) => s.remainingMg > 0),
    [stock]
  );

  const allBrands = useMemo(
    () => MEDICATION_BRAND_GROUPS.flatMap((g) => g.items.map((i) => i.name)),
    []
  );

  const isStandardDefault = (STANDARD_DOSES_MG as readonly number[]).includes(defaultDoseMg);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string>(defaultBrand || 'Mounjaro');
  const [customBrandInput, setCustomBrandInput] = useState<string>('');
  const [isCustomBrand, setIsCustomBrand] = useState<boolean>(
    Boolean(defaultBrand && !allBrands.includes(defaultBrand))
  );
  const [selectedStockId, setSelectedStockId] = useState<string>(
    () => activeStockItems[0]?.id ?? ''
  );
  const [selectedDoseMg, setSelectedDoseMg] = useState<number>(
    isStandardDefault ? defaultDoseMg : STANDARD_DOSES_MG[0]
  );
  const [isCustomDose, setIsCustomDose] = useState<boolean>(!isStandardDefault);
  const [customDoseInput, setCustomDoseInput] = useState<string>(
    isStandardDefault ? '' : String(defaultDoseMg)
  );
  const [syringeUnitsStr, setSyringeUnitsStr] = useState<string>('');
  const [dateTimeStr, setDateTimeStr] = useState<string>(() =>
    getLocalDateTimeInputValue(new Date(nowMs))
  );
  const [selectedSite, setSelectedSite] = useState<InjectionSite>(nextInfo.suggestedSite);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const savedTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const activeDoseMg = isCustomDose
    ? Number(customDoseInput.replace(',', '.'))
    : selectedDoseMg;

  const triggerSaved = () => {
    setJustSaved(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 2600);
  };

  const resetForm = (nextSite: InjectionSite) => {
    setEditingId(null);
    setSelectedSite(nextSite);
    setDateTimeStr(getLocalDateTimeInputValue(new Date()));
    setSyringeUnitsStr('');
    setNotes('');
    setFormError(null);
    setSafetyWarning(null);
  };

  const handleStartEdit = (dose: DoseEntry) => {
    setEditingId(dose.id);
    const std = (STANDARD_DOSES_MG as readonly number[]).includes(dose.doseMg);
    setIsCustomDose(!std);
    if (std) {
      setSelectedDoseMg(dose.doseMg);
      setCustomDoseInput('');
    } else {
      setCustomDoseInput(String(dose.doseMg));
    }
    const b = dose.brand || defaultBrand;
    if (allBrands.includes(b)) {
      setIsCustomBrand(false);
      setSelectedBrand(b);
    } else {
      setIsCustomBrand(true);
      setCustomBrandInput(b);
    }
    setSyringeUnitsStr(dose.syringeUnits ? String(dose.syringeUnits) : '');
    setDateTimeStr(getLocalDateTimeInputValue(new Date(dose.dateISO)));
    setSelectedSite(dose.site);
    setNotes(dose.notes ?? '');
    setFormError(null);
    setSafetyWarning(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUseFromCalculator = (doseMg: number, brand: string, syringeUnits: number) => {
    const std = (STANDARD_DOSES_MG as readonly number[]).includes(doseMg);
    setIsCustomDose(!std);
    if (std) {
      setSelectedDoseMg(doseMg);
    } else {
      setCustomDoseInput(String(doseMg));
    }
    if (allBrands.includes(brand)) {
      setIsCustomBrand(false);
      setSelectedBrand(brand);
    } else {
      setIsCustomBrand(true);
      setCustomBrandInput(brand);
    }
    setSyringeUnitsStr(String(syringeUnits));
    setSubTab('aplicacoes');
    onToast(`Dose de ${formatNumBR(doseMg, 1)} mg (${formatNumBR(syringeUnits, 1)} UI) preenchida!`);
  };

  const commitDose = (parsedDate: Date) => {
    const resolvedBrand = (isCustomBrand ? customBrandInput : selectedBrand).trim() || defaultBrand;
    const parsedUi = parseFloat(syringeUnitsStr.replace(',', '.'));
    const payload: Omit<DoseEntry, 'id'> = {
      dateISO: parsedDate.toISOString(),
      doseMg: Number(activeDoseMg.toFixed(2)),
      isCustomDose,
      brand: resolvedBrand,
      stockItemId: selectedStockId || undefined,
      syringeUnits: Number.isFinite(parsedUi) && parsedUi > 0 ? Number(parsedUi.toFixed(1)) : undefined,
      site: selectedSite,
      notes: notes.trim() ? notes.trim() : undefined,
    };

    if (editingId) {
      onUpdateDose({ ...payload, id: editingId });
      onToast('Aplicação atualizada!');
      resetForm(nextInfo.suggestedSite);
    } else {
      onAddDose(payload);
      const simulated = getNextDoseInfo(
        [...doses, { ...payload, id: 'temp' }],
        doseIntervalDays,
        Date.now()
      );
      onToast('Aplicação registrada!');
      resetForm(simulated.suggestedSite);
    }
    triggerSaved();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!Number.isFinite(activeDoseMg) || activeDoseMg <= 0 || activeDoseMg > 50) {
      setFormError('Informe uma dosagem válida entre 0,1 e 50 mg.');
      return;
    }

    const parsedDate = new Date(dateTimeStr);
    if (Number.isNaN(parsedDate.getTime())) {
      setFormError('Informe uma data e hora válidas.');
      return;
    }

    if (!safetyWarning) {
      const warnings: string[] = [];
      if (activeDoseMg > 15) {
        warnings.push(
          `A dose informada (${formatNumBR(activeDoseMg, 1)} mg) está acima da dose máxima semanal habitual de 15 mg.`
        );
      }
      const targetMs = parsedDate.getTime();
      const closeDose = doses.find(
        (d) =>
          d.id !== editingId &&
          Math.abs(new Date(d.dateISO).getTime() - targetMs) < 72 * 60 * 60 * 1000
      );
      if (closeDose) {
        warnings.push(
          `Já existe uma aplicação em ${formatDateTimeBR(closeDose.dateISO)} (menos de 72h de intervalo).`
        );
      }
      if (warnings.length > 0) {
        setSafetyWarning(warnings.join(' '));
        return;
      }
    }

    commitDose(parsedDate);
  };

  const handleExportICS = () => {
    if (!nextInfo.nextDoseDate) return;
    const doseForReminder = nextInfo.lastDose?.doseMg ?? defaultDoseMg;
    downloadDoseCalendarICS(
      nextInfo.nextDoseDate,
      doseForReminder,
      doseIntervalDays,
      INJECTION_SITE_LABELS[nextInfo.suggestedSite].label,
      icsSequence
    );
    onIncrementIcsSequence();
    onToast('Arquivo de agenda baixado! Toque nele para salvar o lembrete.');
  };

  const googleCalendarUrl = useMemo(() => {
    if (!nextInfo.nextDoseDate) return null;
    const doseForReminder = nextInfo.lastDose?.doseMg ?? defaultDoseMg;
    return buildGoogleCalendarUrl(
      nextInfo.nextDoseDate,
      doseForReminder,
      doseIntervalDays,
      INJECTION_SITE_LABELS[nextInfo.suggestedSite].label
    );
  }, [nextInfo, defaultDoseMg, doseIntervalDays]);

  const countdownLabel = formatCountdownShort(nextInfo);

  return (
    <div className="space-y-4 pb-6">
      {/* 3-way Sub-navigation: Aplicações | Estoque | Calculadora */}
      <div
        role="tablist"
        aria-label="Seções de doses"
        className="grid grid-cols-3 gap-1 rounded-full bg-white dark:bg-[#1D171B] p-1 border border-[#F1E0E6] dark:border-[#33272F] shadow-2xs"
      >
        {(
          [
            { id: 'aplicacoes', label: 'Aplicações', icon: Syringe },
            { id: 'estoque', label: 'Estoque', icon: Package },
            { id: 'calculadora', label: 'Seringa 1mL', icon: Calculator },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-[#E5386B] text-white shadow-xs'
                  : 'text-[#6C5D64] dark:text-[#B4A3AB] hover:text-[#1A1518] dark:hover:text-[#F8F3F5]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB: ESTOQUE */}
      {subTab === 'estoque' && (
        <StockManager
          stock={stock}
          defaultBrand={defaultBrand}
          defaultDoseMg={defaultDoseMg}
          doseIntervalDays={doseIntervalDays}
          todayKey={todayKey}
          onAddStock={onAddStock}
          onUpdateStock={onUpdateStock}
          onDeleteStock={onDeleteStock}
          onToast={onToast}
        />
      )}

      {/* SUB-TAB: CALCULADORA 1 mL */}
      {subTab === 'calculadora' && (
        <DoseCalculator
          defaultBrand={defaultBrand}
          defaultDoseMg={defaultDoseMg}
          doseIntervalDays={doseIntervalDays}
          savedPresentations={savedPresentations}
          onSavePresentation={onSavePresentation}
          onDeletePresentation={onDeletePresentation}
          onUseInDoseForm={handleUseFromCalculator}
          onToast={onToast}
        />
      )}

      {/* SUB-TAB: APLICAÇÕES */}
      {subTab === 'aplicacoes' && (
        <>
          {/* Next Dose & Calendar Summary */}
          <section className="editorial-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    nextInfo.isOverdue
                      ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                      : 'bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]'
                  }`}
                >
                  {nextInfo.isOverdue ? (
                    <AlertCircle className="h-5 w-5" />
                  ) : (
                    <Syringe className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                    Próxima Aplicação
                  </h2>
                  <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                    Intervalo: a cada {doseIntervalDays} dias
                  </p>
                </div>
              </div>

              {nextInfo.hasPreviousDose && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                    nextInfo.isOverdue
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                      : 'bg-[#FDECF1] text-[#C22555] dark:bg-[#351B25] dark:text-[#F78CA9]'
                  }`}
                >
                  {nextInfo.isOverdue
                    ? countdownLabel === 'agora'
                      ? 'Agora'
                      : `Atrasada (${countdownLabel})`
                    : nextInfo.isDueToday
                      ? 'Hoje é o dia!'
                      : `Em ${countdownLabel}`}
                </span>
              )}
            </div>

            {nextInfo.hasPreviousDose && nextInfo.nextDoseDate ? (
              <div className="mt-3.5 space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#F1E0E6]/80 bg-[#FDF7F9] p-3 dark:border-[#33272F] dark:bg-[#261D22]">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Data prevista</span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                      {formatDateTimeBR(nextInfo.nextDoseDate.toISOString())}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#F1E0E6]/80 bg-[#FDF7F9] p-3 dark:border-[#33272F] dark:bg-[#261D22]">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
                      <Sparkles className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                      <span>Local sugerido</span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                      {INJECTION_SITE_LABELS[nextInfo.suggestedSite].label}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {googleCalendarUrl && (
                    <a
                      href={googleCalendarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] transition hover:bg-[#FDECF1] dark:hover:bg-[#351B25]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                      Google Agenda
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleExportICS}
                    className="flex items-center justify-center gap-1.5 rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] transition hover:bg-[#FDECF1] dark:hover:bg-[#351B25]"
                  >
                    <Calendar className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                    Apple / Outra Agenda
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-3 rounded-2xl bg-[#FDF7F9] dark:bg-[#261D22] p-3 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                Registre sua primeira aplicação abaixo para ativar a contagem regressiva, curva estimada e rodízio de locais.
              </p>
            )}
          </section>

          {/* Register / Edit Dose Form */}
          <section className="editorial-card p-4">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {editingId ? (
                  <Pencil className="h-4 w-4 text-[#E5386B] dark:text-[#F45D86]" />
                ) : (
                  <Plus className="h-5 w-5 text-[#E5386B] dark:text-[#F45D86]" />
                )}
                <h2 className="text-base font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                  {editingId ? 'Editando Aplicação' : 'Registrar Aplicação'}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={() => resetForm(nextInfo.suggestedSite)}
                    className="rounded-full border border-[#F1E0E6] bg-[#FDF7F9] px-3 py-1 text-xs font-semibold text-[#6C5D64] transition hover:bg-[#FDECF1] dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:bg-[#351B25]"
                  >
                    Cancelar
                  </button>
                )}
                {justSaved && (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E6D5F7] bg-[#F5EEFF] px-2.5 py-1 text-xs font-semibold text-[#7E3FB2] dark:border-[#4A3361] dark:bg-[#2B1D38] dark:text-[#D5B4FF]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Salva!
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Brand Selector */}
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
                  Marca da tirzepatida
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {allBrands.map((b) => {
                    const active = !isCustomBrand && selectedBrand === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setIsCustomBrand(false);
                          setSelectedBrand(b);
                        }}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#E5386B] text-white shadow-xs'
                            : 'border border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] hover:bg-[#FDECF1]/60 dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:bg-[#351B25]/70'
                        }`}
                      >
                        {b}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={isCustomBrand}
                    onClick={() => setIsCustomBrand(true)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      isCustomBrand
                        ? 'bg-[#E5386B] text-white'
                        : 'border border-dashed border-[#E5C8D3] text-[#6C5D64] dark:border-[#493A43] dark:text-[#B4A3AB]'
                    }`}
                  >
                    Outra
                  </button>
                </div>
                {isCustomBrand && (
                  <input
                    type="text"
                    value={customBrandInput}
                    onChange={(e) => setCustomBrandInput(e.target.value)}
                    placeholder="Nome da marca..."
                    className="mt-2 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                  />
                )}
              </div>

              {/* Optional Stock Deduction Selector */}
              {activeStockItems.length > 0 && !editingId && (
                <div>
                  <label
                    htmlFor="dose-stock-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]"
                  >
                    Descontar do estoque
                  </label>
                  <select
                    id="dose-stock-select"
                    value={selectedStockId}
                    onChange={(e) => setSelectedStockId(e.target.value)}
                    className="w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                  >
                    {activeStockItems.map((item) => {
                      const st = computeStockItemDoses(item, todayKey, defaultDoseMg);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.brand} ({formatNumBR(item.remainingMg, 1)} mg · {st.remainingFullDoses}{' '}
                          {st.remainingFullDoses === 1 ? 'dose' : 'doses'})
                        </option>
                      );
                    })}
                    <option value="">Não descontar do estoque</option>
                  </select>
                </div>
              )}

              {/* Dosage Selection */}
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
                  Dosagem (mg)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STANDARD_DOSES_MG.map((mg) => {
                    const isActive = !isCustomDose && selectedDoseMg === mg;
                    return (
                      <button
                        key={mg}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setIsCustomDose(false);
                          setSelectedDoseMg(mg);
                          setFormError(null);
                          setSafetyWarning(null);
                        }}
                        className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          isActive
                            ? 'bg-[#E5386B] text-white shadow-xs'
                            : 'border border-[#F1E0E6] bg-[#FDF7F9] text-[#4A3B42] hover:bg-[#FDECF1]/60 dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#E5D7DD] dark:hover:bg-[#351B25]/70'
                        }`}
                      >
                        {formatNumBR(mg, mg % 1 === 0 ? 0 : 1)} mg
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    aria-pressed={isCustomDose}
                    onClick={() => {
                      setIsCustomDose(true);
                      if (!customDoseInput) setCustomDoseInput(String(selectedDoseMg));
                    }}
                    className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      isCustomDose
                        ? 'bg-[#E5386B] text-white shadow-xs'
                        : 'border border-dashed border-[#E5C8D3] text-[#6C5D64] hover:border-[#E5386B]/50 dark:border-[#493A43] dark:text-[#B4A3AB] dark:hover:border-[#F45D86]/50'
                    }`}
                  >
                    Outra dose
                  </button>
                </div>

                {isCustomDose && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="custom-dose-input"
                        className="mb-1 block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                      >
                        Dose (mg)
                      </label>
                      <input
                        id="custom-dose-input"
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={customDoseInput}
                        onChange={(e) => {
                          setCustomDoseInput(e.target.value);
                          setSafetyWarning(null);
                        }}
                        placeholder="Ex: 3,5"
                        className="w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="dose-syringe-ui"
                        className="mb-1 block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                      >
                        Seringa 1mL (UI, opc.)
                      </label>
                      <input
                        id="dose-syringe-ui"
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={syringeUnitsStr}
                        onChange={(e) => setSyringeUnitsStr(e.target.value)}
                        placeholder="Ex: 25 UI"
                        className="w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Date & Time */}
              <div>
                <label
                  htmlFor="dose-datetime"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  Data e hora
                </label>
                <input
                  id="dose-datetime"
                  type="datetime-local"
                  value={dateTimeStr}
                  onChange={(e) => {
                    setDateTimeStr(e.target.value);
                    setSafetyWarning(null);
                  }}
                  required
                  className="w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3.5 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                />
              </div>

              {/* Injection Site Rotation — Interactive Editorial Mannequin */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
                  <MapPin className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                  Rodízio de Locais
                </p>

                <InjectionMannequin
                  selectedSite={selectedSite}
                  suggestedSite={nextInfo.suggestedSite}
                  lastUsedSite={nextInfo.lastDose?.site}
                  onSelectSite={setSelectedSite}
                />
              </div>

              {/* Optional Notes */}
              <div>
                <label
                  htmlFor="dose-notes"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Observações (opcional)
                </label>
                <textarea
                  id="dose-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: caneta nova, sem ardência..."
                  className="w-full resize-none rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3.5 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  {formError}
                </p>
              )}

              {safetyWarning && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 flex items-start gap-2"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <p>{safetyWarning} Toque novamente abaixo para confirmar mesmo assim.</p>
                </div>
              )}

              <button
                type="submit"
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#E5386B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#CF285A] active:scale-[0.99]"
              >
                <Syringe className="h-4 w-4" />
                {safetyWarning
                  ? 'Confirmar Mesmo Assim'
                  : editingId
                    ? 'Salvar Alterações'
                    : 'Registrar Aplicação'}
              </button>
            </form>
          </section>

          {/* Dose History */}
          <section className="editorial-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                Histórico de Doses
              </h2>
              <span className="rounded-full bg-[#FDF7F9] dark:bg-[#261D22] px-2.5 py-0.5 text-xs font-semibold text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                {sortedDoses.length} {sortedDoses.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>

            {sortedDoses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#EED9E1] dark:border-[#33272F] py-8 text-center">
                <Syringe className="mx-auto h-7 w-7 text-[#E5386B]/50 dark:text-[#F45D86]/50" />
                <p className="mt-2 text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5]">
                  Nenhuma dose registrada
                </p>
                <p className="mt-0.5 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                  Suas aplicações aparecerão aqui em ordem cronológica.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {sortedDoses.map((dose) => {
                  const isConfirming = confirmDeleteId === dose.id;
                  return (
                    <li
                      key={dose.id}
                      className="rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-full bg-[#E5386B] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                              {formatNumBR(dose.doseMg, dose.doseMg % 1 === 0 ? 0 : 1)} mg
                            </span>
                            {dose.brand && (
                              <span className="rounded-full bg-white dark:bg-[#1D171B] border border-[#F1E0E6] dark:border-[#33272F] px-2 py-0.5 text-[11px] font-semibold text-[#4A3B42] dark:text-[#E5D7DD]">
                                {dose.brand}
                              </span>
                            )}
                            {dose.syringeUnits && (
                              <span className="rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-2 py-0.5 text-[11px] font-semibold text-[#C22555] dark:text-[#F78CA9] tabular-nums">
                                {formatNumBR(dose.syringeUnits, 1)} UI
                              </span>
                            )}
                            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                              {formatDateTimeBR(dose.dateISO)}
                            </span>
                          </div>

                          <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#4A3B42] dark:text-[#E5D7DD]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E5386B] dark:text-[#F45D86]" />
                            <span>{INJECTION_SITE_LABELS[dose.site]?.label ?? dose.site}</span>
                          </div>

                          {dose.notes && (
                            <p className="mt-1.5 rounded-xl bg-white/90 dark:bg-[#1D171B] px-2.5 py-1.5 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                              {dose.notes}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          {isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteDose(dose.id);
                                  setConfirmDeleteId(null);
                                  if (editingId === dose.id) setEditingId(null);
                                  const remaining = doses.filter((d) => d.id !== dose.id);
                                  setSelectedSite(
                                    getNextDoseInfo(remaining, doseIntervalDays, nowMs).suggestedSite
                                  );
                                }}
                                aria-label="Confirmar exclusão"
                                className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                aria-label="Cancelar exclusão"
                                className="rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-white dark:bg-[#1D171B] p-1.5 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDF7F9] dark:hover:bg-[#261D22]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(dose)}
                                aria-label="Editar aplicação"
                                className="rounded-lg p-2 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDECF1] hover:text-[#E5386B] dark:hover:bg-[#351B25] dark:hover:text-[#F45D86]"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(dose.id)}
                                aria-label="Remover aplicação"
                                className="rounded-lg p-2 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
