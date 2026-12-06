import React, { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import type { AppData, UserProfile } from '../types/app';
import { parseAndValidateBackupJson } from '../db/storage';
import { MEDICATION_BRAND_GROUPS, STANDARD_DOSES_MG } from '../utils/calculations';

interface OnboardingModalProps {
  profile: UserProfile;
  onComplete: (profile: UserProfile, initialWeightKg: number | null) => void;
  onRestoreBackup: (imported: AppData, photoBlobs: Record<string, Blob>) => Promise<void>;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  profile,
  onComplete,
  onRestoreBackup,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.name);
  const [medicationBrand, setMedicationBrand] = useState(profile.medicationBrand || 'Mounjaro');
  const [customBrandStr, setCustomBrandStr] = useState('');
  const [isCustomBrand, setIsCustomBrand] = useState(false);
  const [startWeightStr, setStartWeightStr] = useState('');
  const [goalWeightStr, setGoalWeightStr] = useState('');
  const [heightStr, setHeightStr] = useState('');
  const [isCustomDose, setIsCustomDose] = useState(false);
  const [defaultDoseMg, setDefaultDoseMg] = useState(profile.defaultDoseMg);
  const [customDoseStr, setCustomDoseStr] = useState('');
  const [intervalStr, setIntervalStr] = useState(String(profile.doseIntervalDays));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const validated = parseAndValidateBackupJson(text);
      await onRestoreBackup(validated.data, validated.photoBlobs);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Arquivo de cópia de segurança inválido.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedStart = startWeightStr.trim()
      ? parseFloat(startWeightStr.replace(',', '.'))
      : null;
    const parsedGoal = goalWeightStr.trim()
      ? parseFloat(goalWeightStr.replace(',', '.'))
      : null;
    const parsedHeight = heightStr.trim() ? parseFloat(heightStr.replace(',', '.')) : null;
    const parsedInterval = parseInt(intervalStr, 10);
    const resolvedDose = isCustomDose
      ? parseFloat(customDoseStr.replace(',', '.'))
      : defaultDoseMg;

    if (parsedStart !== null && (!Number.isFinite(parsedStart) || parsedStart < 20 || parsedStart > 350)) {
      setErrorMsg('Informe um peso atual válido (entre 20 e 350 kg).');
      return;
    }
    if (parsedGoal !== null && (!Number.isFinite(parsedGoal) || parsedGoal < 20 || parsedGoal > 350)) {
      setErrorMsg('Informe uma meta de peso válida (entre 20 e 350 kg).');
      return;
    }
    if (parsedHeight !== null && (!Number.isFinite(parsedHeight) || parsedHeight < 100 || parsedHeight > 230)) {
      setErrorMsg('Informe uma altura válida em centímetros (entre 100 e 230 cm).');
      return;
    }
    if (!Number.isFinite(resolvedDose) || resolvedDose <= 0 || resolvedDose > 50) {
      setErrorMsg('Informe uma dose válida em mg (entre 0.1 e 50 mg).');
      return;
    }

    const safeInterval =
      Number.isFinite(parsedInterval) && parsedInterval >= 1 && parsedInterval <= 30
        ? parsedInterval
        : 7;

    onComplete(
      {
        ...profile,
        name: name.trim(),
        medicationBrand:
          (isCustomBrand ? customBrandStr : medicationBrand).trim() || 'Mounjaro',
        heightCm: parsedHeight !== null ? Math.round(parsedHeight) : profile.heightCm,
        startWeightKg: parsedStart !== null ? Number(parsedStart.toFixed(1)) : profile.startWeightKg,
        goalWeightKg: parsedGoal !== null ? Number(parsedGoal.toFixed(1)) : profile.goalWeightKg,
        defaultDoseMg: Number(resolvedDose.toFixed(2)),
        doseIntervalDays: safeInterval,
        onboardingCompleted: true,
      },
      parsedStart !== null ? Number(parsedStart.toFixed(1)) : null
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#130F12]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#1D171B] rounded-t-3xl sm:rounded-3xl p-6 pb-safe shadow-2xl border border-[#F1E0E6] dark:border-[#33272F] max-h-[92dvh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#E5386B] flex items-center justify-center text-white shadow-sm shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 id="onboarding-title" className="text-lg font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
              Bem-vinda ao TirzeTrack
            </h2>
            <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
              Configure o básico para começar (você pode ajustar tudo depois em Ajustes).
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-2xl border border-[#F5C6D5] dark:border-[#4D2636] bg-[#FDECF1]/80 dark:bg-[#2C1821] p-3 text-[11px] text-[#911B41] dark:text-[#F8AFC4]">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#E5386B] dark:text-[#F45D86] mt-0.5" />
          <span>
            <strong>100% privado neste aparelho:</strong> sem conta ou nuvem. Lembre-se de salvar uma
            cópia de segurança em <em>Ajustes</em> de tempos em tempos.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Como quer ser chamada? (opcional)
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Maria"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Peso atual (kg)
            </span>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              value={startWeightStr}
              onChange={(e) => setStartWeightStr(e.target.value)}
              placeholder="Ex: 78.5"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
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
              value={goalWeightStr}
              onChange={(e) => setGoalWeightStr(e.target.value)}
              placeholder="Ex: 65.0"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Altura (cm)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={heightStr}
              onChange={(e) => setHeightStr(e.target.value)}
              placeholder="Ex: 165"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Intervalo entre doses (dias)
            </span>
            <input
              type="number"
              inputMode="numeric"
              value={intervalStr}
              onChange={(e) => setIntervalStr(e.target.value)}
              placeholder="7"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2.5 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
            />
          </label>

          <div className="col-span-2">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Qual marca de tirzepatida você usa?
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {MEDICATION_BRAND_GROUPS.flatMap((g) => g.items).map((item) => {
                const active = !isCustomBrand && medicationBrand === item.name;
                return (
                  <button
                    key={item.name}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setIsCustomBrand(false);
                      setMedicationBrand(item.name);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                      active
                        ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                        : 'border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-[#4A3B42] dark:text-[#E5D7DD] hover:border-[#E5386B]/40'
                    }`}
                  >
                    {item.name}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={isCustomBrand}
                onClick={() => setIsCustomBrand(true)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                  isCustomBrand
                    ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                    : 'border-dashed border-[#E5C8D3] dark:border-[#493A43] text-[#6C5D64] dark:text-[#B4A3AB] hover:border-[#E5386B]/50'
                }`}
              >
                Outra
              </button>
            </div>
            {isCustomBrand && (
              <input
                type="text"
                value={customBrandStr}
                onChange={(e) => setCustomBrandStr(e.target.value)}
                placeholder="Digite o nome da marca..."
                className="mt-2 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30"
              />
            )}
          </div>

          <div className="col-span-2">
            <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Dose atual de tirzepatida
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {STANDARD_DOSES_MG.map((d) => {
                const active = !isCustomDose && defaultDoseMg === d;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setIsCustomDose(false);
                      setDefaultDoseMg(d);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition tabular-nums ${
                      active
                        ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                        : 'border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-[#4A3B42] dark:text-[#E5D7DD] hover:border-[#E5386B]/40'
                    }`}
                  >
                    {d} mg
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={isCustomDose}
                onClick={() => setIsCustomDose(true)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                  isCustomDose
                    ? 'border-[#E5386B] bg-[#E5386B] text-white shadow-xs'
                    : 'border-dashed border-[#E5C8D3] dark:border-[#493A43] text-[#6C5D64] dark:text-[#B4A3AB] hover:border-[#E5386B]/50'
                }`}
              >
                Outra dose
              </button>
            </div>
            {isCustomDose && (
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                value={customDoseStr}
                onChange={(e) => setCustomDoseStr(e.target.value)}
                placeholder="Ex: 1.25 mg"
                className="mt-2 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#8C7680] dark:placeholder:text-[#8F7B84] focus:border-[#E5386B] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/30 tabular-nums"
              />
            )}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-[#F5C6D5] dark:border-[#522739] bg-[#FDECF1] dark:bg-[#351B25] p-3 text-xs text-[#911B41] dark:text-[#F8AFC4]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#E5386B] dark:text-[#F45D86]" />
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          className="w-full py-3 rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
        >
          Começar Acompanhamento
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="w-full py-2.5 rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] hover:bg-[#FDECF1] dark:hover:bg-[#351B25] flex items-center justify-center gap-1.5 transition-colors"
        >
          <Upload className="w-3.5 h-3.5 text-[#E5386B] dark:text-[#F45D86]" />
          Já tenho uma cópia de segurança
        </button>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          onChange={handleRestoreFile}
          className="hidden"
        />
      </form>
    </div>
  );
};
