import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarHeart,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Monitor,
  Moon,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppData, ThemePreference, UserProfile } from '../types/app';
import {
  exportAppDataAsJson,
  exportCsvSummary,
  parseAndValidateBackupJson,
  type BackupValidationResult,
  type StorageHealth,
} from '../db/storage';
import { formatDateTimeBR } from '../utils/calculations';

interface SettingsTabProps {
  data: AppData;
  storageHealth: StorageHealth | null;
  onBack: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onImportReplace: (imported: AppData, photoBlobs: Record<string, Blob>) => Promise<void>;
  onImportMerge: (imported: AppData, photoBlobs: Record<string, Blob>) => Promise<void>;
  onClearAllData: () => Promise<void>;
  onMarkBackupDone: () => void;
  onOpenClinicalReport: () => void;
  onToast: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  data,
  storageHealth,
  onBack,
  onUpdateProfile,
  onImportReplace,
  onImportMerge,
  onClearAllData,
  onMarkBackupDone,
  onOpenClinicalReport,
  onToast,
}) => {
  const { profile } = data;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Local string drafts so numeric inputs never fight the mobile keyboard while typing
  const [heightDraft, setHeightDraft] = useState(String(profile.heightCm));
  const [goalWeightDraft, setGoalWeightDraft] = useState(String(profile.goalWeightKg));
  const [doseDraft, setDoseDraft] = useState(String(profile.defaultDoseMg));
  const [intervalDraft, setIntervalDraft] = useState(String(profile.doseIntervalDays));
  const [waterDraft, setWaterDraft] = useState(String(profile.waterGoalMl));
  const [proteinDraft, setProteinDraft] = useState(String(profile.proteinGoalG));
  const [fiberDraft, setFiberDraft] = useState(String(profile.fiberGoalG));
  const [caloriesDraft, setCaloriesDraft] = useState(String(profile.caloriesGoalKcal));
  const [cycleLenDraft, setCycleLenDraft] = useState(String(profile.cycleLengthDays));
  const [periodLenDraft, setPeriodLenDraft] = useState(String(profile.periodLengthDays));
  const [penTotalDraft, setPenTotalDraft] = useState(String(profile.penDosesTotal));

  const [pendingRestore, setPendingRestore] = useState<BackupValidationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const commitNumericField = (
    raw: string,
    min: number,
    max: number,
    fallback: number,
    decimals: number,
    setter: (v: string) => void,
    apply: (num: number) => void
  ) => {
    const parsed = parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      setter(String(fallback));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    const rounded = decimals === 0 ? Math.round(clamped) : Number(clamped.toFixed(decimals));
    setter(String(rounded));
    apply(rounded);
  };

  const handleExportBackup = async (includePhotos: boolean) => {
    setIsExporting(true);
    setErrorMsg(null);
    try {
      const mode = await exportAppDataAsJson(data, includePhotos);
      onMarkBackupDone();
      onToast(
        mode === 'shared'
          ? 'Cópia de segurança compartilhada com sucesso!'
          : 'Cópia de segurança salva nos seus arquivos!'
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // User cancelled share sheet
      } else {
        setErrorMsg('Não foi possível gerar a cópia de segurança agora.');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const validated = parseAndValidateBackupJson(text);
      setPendingRestore(validated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler este arquivo. Verifique se é uma cópia gerada pelo TirzeTrack.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const themes: { value: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { value: 'light', label: 'Claro', icon: <Sun className="w-4 h-4" /> },
    { value: 'dark', label: 'Escuro', icon: <Moon className="w-4 h-4" /> },
    { value: 'system', label: 'Sistema', icon: <Monitor className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4 pb-6">
      {/* Header with Back Button */}
      <div className="flex items-center gap-3 px-0.5 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#F1E0E6] bg-white text-[#4A3B42] transition hover:bg-[#FDF7F9] dark:border-[#33272F] dark:bg-[#1D171B] dark:text-[#E5D7DD] dark:hover:bg-[#261D22]"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
            Ajustes & Segurança
          </h1>
          <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
            Alterações salvas automaticamente neste aparelho.
          </p>
        </div>
      </div>

      {/* Aparência */}
      <section className="editorial-card p-4 space-y-3">
        <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">Aparência</h2>
        <div className="grid grid-cols-3 gap-2">
          {themes.map((t) => {
            const active = profile.theme === t.value;
            return (
              <button
                key={t.value}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateProfile({ theme: t.value })}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                    : 'border-[#F1E0E6] bg-[#FDF7F9] text-[#6C5D64] hover:border-[#E5386B]/40 hover:text-[#1A1518] dark:border-[#3A2D35] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:text-[#F8F3F5]'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Perfil e Metas */}
      <section className="editorial-card p-4 space-y-3">
        <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">Perfil & Metas</h2>

        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Seu nome (opcional)
            </span>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => onUpdateProfile({ name: e.target.value })}
              placeholder="Ex: Maria"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30"
            />
          </label>

          <label className="col-span-2 block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Marca da tirzepatida
            </span>
            <input
              type="text"
              value={profile.medicationBrand}
              onChange={(e) => onUpdateProfile({ medicationBrand: e.target.value })}
              placeholder="Ex: Mounjaro, Zepbound, Lipoless, Manipulada"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Altura (cm)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={heightDraft}
              onChange={(e) => setHeightDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  heightDraft,
                  100,
                  230,
                  profile.heightCm,
                  0,
                  setHeightDraft,
                  (v) => onUpdateProfile({ heightCm: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Meta de peso (kg)
            </span>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              value={goalWeightDraft}
              onChange={(e) => setGoalWeightDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  goalWeightDraft,
                  20,
                  350,
                  profile.goalWeightKg,
                  1,
                  setGoalWeightDraft,
                  (v) => onUpdateProfile({ goalWeightKg: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Dose padrão (mg)
            </span>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              value={doseDraft}
              onChange={(e) => setDoseDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  doseDraft,
                  0.1,
                  50,
                  profile.defaultDoseMg,
                  2,
                  setDoseDraft,
                  (v) => onUpdateProfile({ defaultDoseMg: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Intervalo entre doses (dias)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={intervalDraft}
              onChange={(e) => setIntervalDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  intervalDraft,
                  1,
                  30,
                  profile.doseIntervalDays,
                  0,
                  setIntervalDraft,
                  (v) => onUpdateProfile({ doseIntervalDays: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Meta de água (ml)
            </span>
            <input
              type="number"
              step={100}
              inputMode="numeric"
              value={waterDraft}
              onChange={(e) => setWaterDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  waterDraft,
                  500,
                  8000,
                  profile.waterGoalMl,
                  0,
                  setWaterDraft,
                  (v) => onUpdateProfile({ waterGoalMl: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Meta proteína (g)
            </span>
            <input
              type="number"
              step={5}
              inputMode="numeric"
              value={proteinDraft}
              onChange={(e) => setProteinDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  proteinDraft,
                  20,
                  350,
                  profile.proteinGoalG,
                  0,
                  setProteinDraft,
                  (v) => onUpdateProfile({ proteinGoalG: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Meta fibras (g)
            </span>
            <input
              type="number"
              step={5}
              inputMode="numeric"
              value={fiberDraft}
              onChange={(e) => setFiberDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  fiberDraft,
                  5,
                  100,
                  profile.fiberGoalG,
                  0,
                  setFiberDraft,
                  (v) => onUpdateProfile({ fiberGoalG: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Meta calorias (0 = ocultar)
            </span>
            <input
              type="number"
              step={50}
              inputMode="numeric"
              value={caloriesDraft}
              onChange={(e) => setCaloriesDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  caloriesDraft,
                  0,
                  5000,
                  profile.caloriesGoalKcal,
                  0,
                  setCaloriesDraft,
                  (v) => onUpdateProfile({ caloriesGoalKcal: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Ciclo menstrual (dias)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={cycleLenDraft}
              onChange={(e) => setCycleLenDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  cycleLenDraft,
                  18,
                  60,
                  profile.cycleLengthDays,
                  0,
                  setCycleLenDraft,
                  (v) => onUpdateProfile({ cycleLengthDays: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Duração da menstruação (dias)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={periodLenDraft}
              onChange={(e) => setPeriodLenDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  periodLenDraft,
                  2,
                  10,
                  profile.periodLengthDays,
                  0,
                  setPeriodLenDraft,
                  (v) => onUpdateProfile({ periodLengthDays: v })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="col-span-2 block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Doses por caneta (padrão KwikPen: 4)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={penTotalDraft}
              onChange={(e) => setPenTotalDraft(e.target.value)}
              onBlur={() =>
                commitNumericField(
                  penTotalDraft,
                  1,
                  20,
                  profile.penDosesTotal,
                  0,
                  setPenTotalDraft,
                  (v) =>
                    onUpdateProfile({
                      penDosesTotal: v,
                      penDosesRemaining: Math.min(profile.penDosesRemaining, v),
                    })
                )
              }
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Módulos & Privacidade */}
      <section className="editorial-card p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CalendarHeart className="w-5 h-5 text-[#E5386B] dark:text-[#F45D86] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                Exibir Calendário Menstrual
              </p>
              <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                Mostra a aba Ciclo e marcações de menstruação no gráfico de peso.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.showCycleModule}
            aria-label="Alternar exibição do calendário menstrual"
            onClick={() => onUpdateProfile({ showCycleModule: !profile.showCycleModule })}
            className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 ${
              profile.showCycleModule ? 'bg-[#E5386B]' : 'bg-[#E4D1D9] dark:bg-[#3A2D35]'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                profile.showCycleModule ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="border-t border-[#F6E8ED] dark:border-[#2E232A] pt-4 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-[#E5386B] dark:text-[#F45D86] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                Discrição visual nas fotos
              </p>
              <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                Aplica desfoque nas fotos contra olhares curiosos até você tocar para visualizar.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.hidePhotos}
            aria-label="Alternar discrição visual das fotos"
            onClick={() => onUpdateProfile({ hidePhotos: !profile.hidePhotos })}
            className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 ${
              profile.hidePhotos ? 'bg-[#E5386B]' : 'bg-[#E4D1D9] dark:bg-[#3A2D35]'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                profile.hidePhotos ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Cópia de Segurança & Relatórios */}
      <section className="editorial-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            Cópia de Segurança & Relatórios
          </h2>
          {profile.lastBackupISO && (
            <span className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
              Última: {formatDateTimeBR(profile.lastBackupISO)}
            </span>
          )}
        </div>
        <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
          Seus dados ficam apenas neste celular. Envie uma cópia de segurança para seu iCloud,
          Google Drive ou Mensagens Salvas do WhatsApp periodicamente.
        </p>

        {storageHealth && (
          <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3.5 py-2.5 text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] flex items-center justify-between tabular-nums">
            <span>
              Espaço usado:{' '}
              <strong className="text-[#1A1518] dark:text-[#F8F3F5]">
                {formatBytes(storageHealth.usageBytes)}
              </strong>
            </span>
            <span
              className={
                storageHealth.persisted
                  ? 'text-[#7E3FB2] dark:text-[#D5B4FF] font-semibold'
                  : ''
              }
            >
              {storageHealth.persisted ? 'Armazenamento protegido' : 'Armazenamento padrão'}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExportBackup(true)}
            className="flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-full bg-[#E5386B] hover:bg-[#CF285A] disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            Salvar cópia completa ({data.photos.length} fotos)
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExportBackup(false)}
            className="flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] hover:bg-[#FDECF1] dark:bg-[#261D22] dark:hover:bg-[#351B25] text-[#1A1518] dark:text-[#F8F3F5] text-xs font-semibold transition-colors"
          >
            <Download className="w-4 h-4 text-[#E5386B] dark:text-[#F45D86]" />
            Salvar cópia leve (sem fotos)
          </button>

          <button
            type="button"
            onClick={onOpenClinicalReport}
            className="flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-full border border-[#F5C6D5] dark:border-[#522739] bg-[#FDECF1] dark:bg-[#351B25] hover:bg-[#F9DAE4] dark:hover:bg-[#462332] text-[#C22555] dark:text-[#F78CA9] text-xs font-semibold transition-colors"
          >
            <FileText className="w-4 h-4" />
            Relatório para Consulta (PDF)
          </button>

          <button
            type="button"
            onClick={() => {
              exportCsvSummary(data);
              onToast('Planilha exportada com sucesso!');
            }}
            className="flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-white dark:bg-[#1D171B] hover:bg-[#FDF7F9] dark:hover:bg-[#261D22] text-[#4A3B42] dark:text-[#E5D7DD] text-xs font-semibold transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#8A4FBF] dark:text-[#D5B4FF]" />
            Exportar Planilha (Excel)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="sm:col-span-2 flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-full border border-[#E5386B]/50 dark:border-[#F45D86]/50 bg-[#FDF7F9] dark:bg-[#261D22] hover:bg-[#FDECF1] dark:hover:bg-[#351B25] text-[#C22555] dark:text-[#F78CA9] text-xs font-semibold transition-colors"
          >
            <Upload className="w-4 h-4" />
            Recuperar cópia salva
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleSelectBackupFile}
          className="hidden"
        />

        {pendingRestore && (
          <div className="rounded-2xl border border-[#E6D5F7] dark:border-[#4A3361] bg-[#F5EEFF] dark:bg-[#2B1D38] p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-[#1A1518] dark:text-[#F8F3F5]">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#8A4FBF] dark:text-[#D5B4FF] mt-0.5" />
              <div>
                <p className="font-bold">Cópia pronta para restaurar:</p>
                <p className="mt-0.5 text-[11px] text-[#7E3FB2] dark:text-[#D5B4FF] tabular-nums">
                  {pendingRestore.summary.doses} doses · {pendingRestore.summary.weights} pesagens ·{' '}
                  {pendingRestore.summary.photos} fotos · {pendingRestore.summary.cycleDays} dias de ciclo
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onImportMerge(pendingRestore.data, pendingRestore.photoBlobs);
                  setPendingRestore(null);
                  onToast('Registros mesclados com sucesso!');
                }}
                className="flex-1 rounded-full bg-[#E5386B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#CF285A] transition-colors"
              >
                Mesclar com meus dados
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onImportReplace(pendingRestore.data, pendingRestore.photoBlobs);
                  setPendingRestore(null);
                  onToast('Cópia restaurada com sucesso!');
                }}
                className="flex-1 rounded-full border border-[#F5C6D5] dark:border-[#522739] bg-white dark:bg-[#1D171B] px-3.5 py-2 text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] hover:bg-[#FDECF1] dark:hover:bg-[#351B25] transition-colors"
              >
                Substituir tudo
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="rounded-full px-3 py-2 text-xs font-semibold text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-white/70 dark:hover:bg-[#261D22]"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs text-[#911B41] dark:text-[#F8AFC4] border border-[#F5C6D5] dark:border-[#522739] bg-[#FDECF1] dark:bg-[#351B25] p-3 rounded-2xl"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#E5386B] dark:text-[#F45D86]" />
            {errorMsg}
          </div>
        )}
      </section>

      {/* Guia de Instalação no Celular */}
      <section className="editorial-card p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[#E5386B] dark:text-[#F45D86]" />
          <h2 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            Como instalar na Tela de Início
          </h2>
        </div>
        <div className="space-y-2 text-xs text-[#6C5D64] dark:text-[#B4A3AB] leading-relaxed">
          <p>
            <strong className="text-[#1A1518] dark:text-[#F8F3F5]">No iPhone (Safari):</strong> abra o link direto no Safari (não dentro do WhatsApp),
            toque em <strong className="text-[#1A1518] dark:text-[#F8F3F5]">Compartilhar</strong> e depois em{' '}
            <strong className="text-[#1A1518] dark:text-[#F8F3F5]">Adicionar à Tela de Início</strong>.
          </p>
          <p>
            <strong className="text-[#1A1518] dark:text-[#F8F3F5]">No Android (Chrome):</strong> toque no menu <strong className="text-[#1A1518] dark:text-[#F8F3F5]">⋮</strong> no canto superior
            e escolha <strong className="text-[#1A1518] dark:text-[#F8F3F5]">Instalar aplicativo</strong> ou <strong className="text-[#1A1518] dark:text-[#F8F3F5]">Adicionar à tela inicial</strong>.
          </p>
          <p className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/35 p-3 text-[11px] text-amber-900 dark:text-amber-200">
            <strong>Importante:</strong> evite usar o app dentro do navegador interno do WhatsApp ou
            Instagram, pois eles podem apagar seus dados locais ao fechar.
          </p>
        </div>
      </section>

      {/* Zona de perigo */}
      <section className="editorial-card border-[#F5C6D5] dark:border-[#522739] p-4 space-y-2">
        <h2 className="text-sm font-bold text-[#C22555] dark:text-[#F78CA9]">Limpar Dados</h2>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="flex items-center gap-2 text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] hover:underline"
          >
            <Trash2 className="w-4 h-4" />
            Apagar todos os registros deste dispositivo
          </button>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
              Tem certeza? Isso apagará todas as doses, pesos, fotos e ciclo menstrual salvos neste
              aparelho.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearAllData();
                  setConfirmReset(false);
                }}
                className="px-4 py-2 rounded-full bg-[#C22555] hover:bg-[#A61E48] text-white text-xs font-semibold transition-colors"
              >
                Sim, apagar tudo
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-[#4A3B42] dark:text-[#E5D7DD] text-xs font-semibold transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
