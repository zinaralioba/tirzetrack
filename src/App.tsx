import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarHeart,
  ChevronDown,
  ChevronUp,
  Download,
  Home,
  RefreshCw,
  Syringe,
  X,
} from 'lucide-react';
import type {
  AppData,
  AppTab,
  CycleDayLog,
  DailyLog,
  DoseEntry,
  MeasurementEntry,
  MedicationStockItem,
  PhotoLabel,
  SavedPresentation,
  UserProfile,
  WeightEntry,
} from './types/app';
import {
  clearAppData,
  compressImageFile,
  createInitialAppData,
  deletePhotoBlob,
  exportEmergencyRawBackup,
  getStorageHealth,
  loadAllPhotoBlobs,
  loadAppData,
  mergeAppData,
  requestPersistentStorage,
  saveAppData,
  savePhotoBlob,
  type StorageHealth,
} from './db/storage';
import { useCurrentTime } from './hooks/useCurrentTime';
import { getNextDoseInfo } from './utils/calculations';
import { DashboardTab } from './components/DashboardTab';
import { DosesTab } from './components/DosesTab';
import { ProgressTab } from './components/ProgressTab';
import { CycleTab } from './components/CycleTab';
import { DiaryTab } from './components/DiaryTab';
import { SettingsTab } from './components/SettingsTab';
import { OnboardingModal } from './components/OnboardingModal';
import { ClinicalReportModal } from './components/ClinicalReportModal';

function makeId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

type NavigatorWithBadge = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

type QuickBioKey =
  | 'bodyFatPercent'
  | 'muscleMassKg'
  | 'visceralFatLevel'
  | 'bodyWaterPercent'
  | 'bmrKcal'
  | 'metabolicAge'
  | 'boneMassKg';

const QUICK_BIO_FIELDS: Array<{
  key: QuickBioKey;
  label: string;
  placeholder: string;
  min: number;
  max: number;
  integer?: boolean;
  inputMode: 'decimal' | 'numeric';
}> = [
  { key: 'bodyFatPercent', label: '% Gordura', placeholder: '28,4', min: 2, max: 75, inputMode: 'decimal' },
  { key: 'muscleMassKg', label: 'Músculo (kg)', placeholder: '44,2', min: 10, max: 120, inputMode: 'decimal' },
  { key: 'visceralFatLevel', label: 'Gord. Visceral', placeholder: '7', min: 1, max: 59, inputMode: 'decimal' },
  { key: 'bodyWaterPercent', label: '% Água', placeholder: '52,5', min: 20, max: 85, inputMode: 'decimal' },
  { key: 'bmrKcal', label: 'TMB (kcal)', placeholder: '1480', min: 500, max: 5000, integer: true, inputMode: 'numeric' },
  { key: 'metabolicAge', label: 'Idade Metab.', placeholder: '31', min: 10, max: 110, integer: true, inputMode: 'numeric' },
  { key: 'boneMassKg', label: 'Massa Óssea (kg)', placeholder: '2,4', min: 0.5, max: 10, inputMode: 'decimal' },
];

const EMPTY_QUICK_BIO: Record<QuickBioKey, string> = {
  bodyFatPercent: '',
  muscleMassKg: '',
  visceralFatLevel: '',
  bodyWaterPercent: '',
  bmrKcal: '',
  metabolicAge: '',
  boneMassKg: '',
};

export function App() {
  const { nowMs, todayKey } = useCurrentTime();

  const [data, setData] = useState<AppData>(createInitialAppData);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadErrorMsg, setLoadErrorMsg] = useState<string>('');
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'log-dose') {
      params.delete('action');
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', cleanUrl);
      return 'doses';
    }
    return 'dashboard';
  });
  const [previousTab, setPreviousTab] = useState<AppTab>('dashboard');
  const [quickWeightOpen, setQuickWeightOpen] = useState(false);
  const [quickWeightValue, setQuickWeightValue] = useState('');
  const [quickWeightError, setQuickWeightError] = useState<string | null>(null);
  const [quickBioOpen, setQuickBioOpen] = useState(false);
  const [quickBioInputs, setQuickBioInputs] = useState<Record<QuickBioKey, string>>({
    ...EMPTY_QUICK_BIO,
  });
  const [clinicalReportOpen, setClinicalReportOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isDirtyRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const photoUrlsRef = useRef<Record<string, string>>({});

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const hydratePhotosFromStore = useCallback(async () => {
    try {
      const blobs = await loadAllPhotoBlobs();
      // Revoke previous URLs before replacing
      for (const url of Object.values(photoUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      const nextUrls: Record<string, string> = {};
      for (const [id, blob] of Object.entries(blobs)) {
        nextUrls[id] = URL.createObjectURL(blob);
      }
      photoUrlsRef.current = nextUrls;
      setPhotoUrls(nextUrls);
    } catch {
      // Non-fatal: photos will show fallback
    }
  }, []);

  const initializeApp = useCallback(async () => {
    setLoadStatus('loading');
    const result = await loadAppData();
    if (result.status === 'error') {
      setLoadErrorMsg(result.error);
      setLoadStatus('error');
      return;
    }
    setData(result.data);
    isDirtyRef.current = false;
    setLoadStatus('ready');
    await hydratePhotosFromStore();
    await requestPersistentStorage();
    const health = await getStorageHealth();
    setStorageHealth(health);
  }, [hydratePhotosFromStore]);

  useEffect(() => {
    let active = true;
    loadAppData().then(async (result) => {
      if (!active) return;
      if (result.status === 'error') {
        setLoadErrorMsg(result.error);
        setLoadStatus('error');
        return;
      }
      setData(result.data);
      isDirtyRef.current = false;
      setLoadStatus('ready');
      await hydratePhotosFromStore();
      await requestPersistentStorage();
      const health = await getStorageHealth();
      if (active) setStorageHealth(health);
    });

    return () => {
      active = false;
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      for (const url of Object.values(photoUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, [hydratePhotosFromStore]);

  // Debounced auto-save ONLY after user mutations (never on initial load or load error)
  useEffect(() => {
    if (loadStatus !== 'ready' || !isDirtyRef.current) return;
    const timer = window.setTimeout(() => {
      saveAppData(data)
        .then(() => getStorageHealth())
        .then((h) => {
          if (h) setStorageHealth(h);
        })
        .catch((err) => {
          const msg =
            err instanceof Error
              ? err.message
              : 'Erro ao salvar no aparelho. Verifique o espaço disponível.';
          showToast(msg);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [data, loadStatus, showToast]);

  // Apply light/dark/system theme and sync meta[name="theme-color"]
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const pref = data.profile.theme;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = pref === 'dark' || (pref === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDark ? '#130F12' : '#FDF7F9');
      }
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [data.profile.theme]);

  // Update PWA App Badge when a dose is due today or overdue
  const nextDoseInfo = useMemo(
    () => getNextDoseInfo(data.doses, data.profile.doseIntervalDays, nowMs),
    [data.doses, data.profile.doseIntervalDays, nowMs]
  );

  useEffect(() => {
    const nav = navigator as NavigatorWithBadge;
    if (nextDoseInfo.hasPreviousDose && (nextDoseInfo.isDueToday || nextDoseInfo.isOverdue)) {
      nav.setAppBadge?.(1).catch(() => undefined);
    } else {
      nav.clearAppBadge?.().catch(() => undefined);
    }
  }, [nextDoseInfo]);

  // Close Quick Weight modal on Escape
  useEffect(() => {
    if (!quickWeightOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickWeightOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickWeightOpen]);

  const mutateData = useCallback((updater: (prev: AppData) => AppData) => {
    isDirtyRef.current = true;
    setData(updater);
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      mutateData((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
    },
    [mutateData]
  );

  const handleOnboardingComplete = (profile: UserProfile, initialWeightKg: number | null) => {
    const initialWeights: WeightEntry[] =
      initialWeightKg !== null
        ? [
            {
              id: makeId(),
              dateISO: new Date().toISOString(),
              weightKg: initialWeightKg,
              notes: 'Peso inicial',
            },
          ]
        : [];
    mutateData((prev) => ({
      ...prev,
      profile,
      weights: prev.weights.length === 0 ? initialWeights : prev.weights,
    }));
  };

  const handleQuickAddWater = (ml: number) => {
    mutateData((prev) => {
      const existing: DailyLog = prev.dailyLogs[todayKey] ?? {
        dateKey: todayKey,
        waterMl: 0,
        proteinG: 0,
        appetiteLevel: 3,
        satietyLevel: 3,
        energyLevel: 3,
        sideEffects: [],
        sideEffectSeverity: 0,
      };
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [todayKey]: {
            ...existing,
            waterMl: Math.max(0, existing.waterMl + ml),
          },
        },
      };
    });
  };

  const handleSetWaterMl = (targetMl: number) => {
    mutateData((prev) => {
      const existing: DailyLog = prev.dailyLogs[todayKey] ?? {
        dateKey: todayKey,
        waterMl: 0,
        proteinG: 0,
        appetiteLevel: 3,
        satietyLevel: 3,
        energyLevel: 3,
        sideEffects: [],
        sideEffectSeverity: 0,
      };
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [todayKey]: {
            ...existing,
            waterMl: Math.max(0, targetMl),
          },
        },
      };
    });
  };

  const handleQuickAddProtein = (g: number) => {
    mutateData((prev) => {
      const existing: DailyLog = prev.dailyLogs[todayKey] ?? {
        dateKey: todayKey,
        waterMl: 0,
        proteinG: 0,
        appetiteLevel: 3,
        satietyLevel: 3,
        energyLevel: 3,
        sideEffects: [],
        sideEffectSeverity: 0,
      };
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [todayKey]: {
            ...existing,
            proteinG: Math.max(0, existing.proteinG + g),
          },
        },
      };
    });
  };

  const handleAddDose = (entry: Omit<DoseEntry, 'id'>) => {
    mutateData((prev) => {
      // Automatically deduct doseMg from selected stock item (or earliest-expiring active item)
      let targetStockId = entry.stockItemId;
      if (targetStockId === undefined && prev.stock.length > 0) {
        const candidates = prev.stock
          .filter((s) => s.remainingMg > 0)
          .sort((a, b) => (a.expiryDate ?? '9999-12-31').localeCompare(b.expiryDate ?? '9999-12-31'));
        targetStockId = candidates[0]?.id;
      }

      const nextStock = targetStockId
        ? prev.stock.map((s) =>
            s.id === targetStockId
              ? {
                  ...s,
                  remainingMg: Math.max(0, Number((s.remainingMg - entry.doseMg).toFixed(2))),
                }
              : s
          )
        : prev.stock;

      return {
        ...prev,
        profile: {
          ...prev.profile,
          penDosesRemaining: Math.max(0, prev.profile.penDosesRemaining - 1),
          changesSinceBackup: prev.profile.changesSinceBackup + 1,
        },
        stock: nextStock,
        doses: [...prev.doses, { ...entry, id: makeId(), stockItemId: targetStockId }],
      };
    });
  };

  const handleQuickConfirmDose = () => {
    const doseMg = nextDoseInfo.lastDose?.doseMg ?? data.profile.defaultDoseMg;
    handleAddDose({
      dateISO: new Date().toISOString(),
      doseMg,
      brand: nextDoseInfo.lastDose?.brand ?? data.profile.medicationBrand,
      isCustomDose: nextDoseInfo.lastDose?.isCustomDose ?? false,
      site: nextDoseInfo.suggestedSite,
    });
    showToast(`Aplicação de ${doseMg} mg registrada!`);
  };

  const handleAddStock = (item: Omit<MedicationStockItem, 'id'>) => {
    mutateData((prev) => ({
      ...prev,
      stock: [...prev.stock, { ...item, id: makeId() }],
    }));
  };

  const handleUpdateStock = (updated: MedicationStockItem) => {
    mutateData((prev) => ({
      ...prev,
      stock: prev.stock.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteStock = (id: string) => {
    mutateData((prev) => ({
      ...prev,
      stock: prev.stock.filter((s) => s.id !== id),
    }));
  };

  const handleSavePresentation = (item: Omit<SavedPresentation, 'id'>) => {
    mutateData((prev) => ({
      ...prev,
      savedPresentations: [{ ...item, id: makeId() }, ...prev.savedPresentations],
    }));
  };

  const handleDeletePresentation = (id: string) => {
    mutateData((prev) => ({
      ...prev,
      savedPresentations: prev.savedPresentations.filter((p) => p.id !== id),
    }));
  };

  const handleUpdateDose = (updated: DoseEntry) => {
    mutateData((prev) => ({
      ...prev,
      doses: prev.doses.map((d) => (d.id === updated.id ? updated : d)),
    }));
  };

  const handleDeleteDose = (id: string) => {
    mutateData((prev) => ({
      ...prev,
      doses: prev.doses.filter((d) => d.id !== id),
    }));
  };

  const handleAddWeight = (entry: Omit<WeightEntry, 'id'>) => {
    mutateData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        changesSinceBackup: prev.profile.changesSinceBackup + 1,
      },
      weights: [...prev.weights, { ...entry, id: makeId() }],
    }));
  };

  const handleUpdateWeight = (updated: WeightEntry) => {
    mutateData((prev) => ({
      ...prev,
      weights: prev.weights.map((w) => (w.id === updated.id ? updated : w)),
    }));
  };

  const handleDeleteWeight = (id: string) => {
    mutateData((prev) => ({
      ...prev,
      weights: prev.weights.filter((w) => w.id !== id),
    }));
  };

  const handleAddMeasurement = (entry: Omit<MeasurementEntry, 'id'>) => {
    mutateData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        changesSinceBackup: prev.profile.changesSinceBackup + 1,
      },
      measurements: [...prev.measurements, { ...entry, id: makeId() }],
    }));
  };

  const handleDeleteMeasurement = (id: string) => {
    mutateData((prev) => ({
      ...prev,
      measurements: prev.measurements.filter((m) => m.id !== id),
    }));
  };

  const handleAddPhoto = async (
    file: File,
    meta: { label: PhotoLabel; weightKg?: number; notes?: string }
  ) => {
    const blob = await compressImageFile(file);
    const id = makeId();
    await savePhotoBlob(id, blob);
    const url = URL.createObjectURL(blob);
    photoUrlsRef.current = { ...photoUrlsRef.current, [id]: url };
    setPhotoUrls((prev) => ({ ...prev, [id]: url }));

    mutateData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        changesSinceBackup: prev.profile.changesSinceBackup + 1,
      },
      photos: [
        {
          id,
          dateISO: new Date().toISOString(),
          label: meta.label,
          weightKg: meta.weightKg,
          notes: meta.notes,
        },
        ...prev.photos,
      ],
    }));
  };

  const handleDeletePhoto = (id: string) => {
    deletePhotoBlob(id).catch(() => undefined);
    const existingUrl = photoUrlsRef.current[id];
    if (existingUrl) {
      URL.revokeObjectURL(existingUrl);
      const copy = { ...photoUrlsRef.current };
      delete copy[id];
      photoUrlsRef.current = copy;
      setPhotoUrls(copy);
    }
    mutateData((prev) => ({
      ...prev,
      photos: prev.photos.filter((p) => p.id !== id),
    }));
  };

  const handleSaveCycleDay = (log: CycleDayLog) => {
    mutateData((prev) => ({
      ...prev,
      cycleLogs: {
        ...prev.cycleLogs,
        [log.dateKey]: log,
      },
    }));
  };

  const handleBatchTogglePeriodDay = (dateKey: string) => {
    mutateData((prev) => {
      const existing = prev.cycleLogs[dateKey];
      const isPeriod =
        existing && existing.flow !== 'none' && existing.flow !== 'spotting';
      const nextLog: CycleDayLog = existing
        ? { ...existing, flow: isPeriod ? 'none' : 'medium' }
        : { dateKey, flow: 'medium', symptoms: [], mood: [] };
      return {
        ...prev,
        cycleLogs: {
          ...prev.cycleLogs,
          [dateKey]: nextLog,
        },
      };
    });
  };

  const handleSaveDailyLog = (log: DailyLog) => {
    mutateData((prev) => ({
      ...prev,
      dailyLogs: {
        ...prev.dailyLogs,
        [log.dateKey]: log,
      },
    }));
  };

  const handleImportReplace = async (
    imported: AppData,
    photoBlobs: Record<string, Blob>
  ) => {
    await clearAppData();
    for (const [id, blob] of Object.entries(photoBlobs)) {
      await savePhotoBlob(id, blob);
    }
    await saveAppData(imported);
    isDirtyRef.current = false;
    setData(imported);
    await hydratePhotosFromStore();
  };

  const handleImportMerge = async (
    imported: AppData,
    photoBlobs: Record<string, Blob>
  ) => {
    for (const [id, blob] of Object.entries(photoBlobs)) {
      if (!photoUrlsRef.current[id]) {
        await savePhotoBlob(id, blob);
      }
    }
    const merged = mergeAppData(data, imported);
    await saveAppData(merged);
    isDirtyRef.current = false;
    setData(merged);
    await hydratePhotosFromStore();
  };

  const handleQuickWeightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuickWeightError(null);
    const val = parseFloat(quickWeightValue.replace(',', '.'));
    if (!Number.isFinite(val) || val < 20 || val > 350) {
      setQuickWeightError('Informe um peso válido entre 20 e 350 kg.');
      return;
    }

    const parsedBio: Partial<Record<QuickBioKey, number>> = {};
    for (const field of QUICK_BIO_FIELDS) {
      const normalized = quickBioInputs[field.key].replace(',', '.').trim();
      if (!normalized) continue;
      const num = Number(normalized);
      if (!Number.isFinite(num) || num < field.min || num > field.max) {
        setQuickWeightError(
          `Informe um valor válido para ${field.label} (${field.min}–${field.max}).`
        );
        setQuickBioOpen(true);
        return;
      }
      parsedBio[field.key] = field.integer ? Math.round(num) : Number(num.toFixed(1));
    }

    handleAddWeight({
      dateISO: new Date().toISOString(),
      weightKg: Number(val.toFixed(1)),
      bodyFatPercent: parsedBio.bodyFatPercent,
      muscleMassKg: parsedBio.muscleMassKg,
      visceralFatLevel: parsedBio.visceralFatLevel,
      bodyWaterPercent: parsedBio.bodyWaterPercent,
      bmrKcal: parsedBio.bmrKcal,
      metabolicAge: parsedBio.metabolicAge,
      boneMassKg: parsedBio.boneMassKg,
    });
    setQuickWeightValue('');
    setQuickBioInputs({ ...EMPTY_QUICK_BIO });
    setQuickBioOpen(false);
    setQuickWeightOpen(false);
    showToast('Peso salvo!');
  };

  const handleClearAll = async () => {
    await clearAppData();
    for (const url of Object.values(photoUrlsRef.current)) {
      URL.revokeObjectURL(url);
    }
    photoUrlsRef.current = {};
    setPhotoUrls({});
    isDirtyRef.current = false;
    setData(createInitialAppData());
    setActiveTab('dashboard');
    showToast('Todos os registros foram apagados.');
  };

  const backupOverdue = useMemo(() => {
    const totalRecords =
      data.doses.length + data.weights.length + data.photos.length;
    if (totalRecords === 0) return false;
    if (data.profile.changesSinceBackup >= 10) return true;
    if (!data.profile.lastBackupISO) return totalRecords >= 3;
    const daysSince =
      (nowMs - new Date(data.profile.lastBackupISO).getTime()) / (1000 * 60 * 60 * 24);
    return daysSince >= 14;
  }, [data.doses.length, data.weights.length, data.photos.length, data.profile.changesSinceBackup, data.profile.lastBackupISO, nowMs]);

  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Início', icon: <Home className="w-5 h-5" /> },
    { id: 'doses', label: 'Doses', icon: <Syringe className="w-5 h-5" /> },
    { id: 'progress', label: 'Progresso', icon: <Activity className="w-5 h-5" /> },
    ...(data.profile.showCycleModule
      ? [{ id: 'cycle' as AppTab, label: 'Ciclo', icon: <CalendarHeart className="w-5 h-5" /> }]
      : []),
    { id: 'diary', label: 'Diário', icon: <BookOpen className="w-5 h-5" /> },
  ];

  const effectiveTab: AppTab =
    activeTab === 'cycle' && !data.profile.showCycleModule ? 'dashboard' : activeTab;

  if (loadStatus === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-dvh flex items-center justify-center bg-[#FDF7F9] dark:bg-[#130F12]"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#F06B92] to-[#E5386B] animate-pulse shadow-sm" />
          <p className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
            Carregando TirzeTrack...
          </p>
        </div>
      </div>
    );
  }

  if (loadStatus === 'error') {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#FDF7F9] dark:bg-[#130F12] p-6">
        <div className="editorial-card w-full max-w-md border-[#F5C6D5] dark:border-[#4D2636] p-6 shadow-xl space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-[#1A1518] dark:text-[#F8F3F5]">
            Não foi possível abrir seus dados locais
          </h1>
          <p className="text-xs leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB]">
            Por segurança, o TirzeTrack bloqueou a gravação automática para proteger seu histórico.
            Tente novamente ou feche outras abas do app.
          </p>
          {loadErrorMsg && (
            <p className="rounded-xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
              {loadErrorMsg}
            </p>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={initializeApp}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#E5386B] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#CF285A]"
            >
              <RefreshCw className="h-4 w-4" />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => exportEmergencyRawBackup().catch(() => undefined)}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-4 py-2.5 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] transition hover:border-[#E5386B]/40"
            >
              <Download className="h-4 w-4" />
              Exportar cópia de emergência
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-dvh bg-[#FDF7F9] dark:bg-[#130F12] text-[#1A1518] dark:text-[#F8F3F5]"
      style={{ paddingBottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
    >
      <main className="max-w-lg mx-auto px-4 pt-safe">
        {effectiveTab === 'dashboard' && (
          <DashboardTab
            data={data}
            nowMs={nowMs}
            todayKey={todayKey}
            backupOverdue={backupOverdue}
            onNavigate={setActiveTab}
            onQuickAddWater={handleQuickAddWater}
            onSetWaterMl={handleSetWaterMl}
            onQuickAddProtein={handleQuickAddProtein}
            onQuickConfirmDose={handleQuickConfirmDose}
            onOpenQuickWeight={() => {
              const latest = [...data.weights].sort(
                (a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime()
              )[0];
              setQuickWeightValue(String(latest?.weightKg ?? data.profile.startWeightKg));
              setQuickWeightError(null);
              setQuickBioInputs({ ...EMPTY_QUICK_BIO });
              setQuickBioOpen(false);
              setQuickWeightOpen(true);
            }}
            onOpenSettings={() => {
              setPreviousTab(effectiveTab);
              setActiveTab('settings');
            }}
            onOpenClinicalReport={() => setClinicalReportOpen(true)}
            onIncrementIcsSequence={() =>
              updateProfile({ icsSequence: data.profile.icsSequence + 1 })
            }
            onToast={showToast}
          />
        )}

        {effectiveTab === 'doses' && (
          <DosesTab
            doses={data.doses}
            stock={data.stock}
            savedPresentations={data.savedPresentations}
            defaultBrand={data.profile.medicationBrand}
            defaultDoseMg={data.profile.defaultDoseMg}
            doseIntervalDays={data.profile.doseIntervalDays}
            nowMs={nowMs}
            todayKey={todayKey}
            icsSequence={data.profile.icsSequence}
            onAddDose={handleAddDose}
            onUpdateDose={handleUpdateDose}
            onDeleteDose={handleDeleteDose}
            onAddStock={handleAddStock}
            onUpdateStock={handleUpdateStock}
            onDeleteStock={handleDeleteStock}
            onSavePresentation={handleSavePresentation}
            onDeletePresentation={handleDeletePresentation}
            onIncrementIcsSequence={() =>
              updateProfile({ icsSequence: data.profile.icsSequence + 1 })
            }
            onToast={showToast}
          />
        )}

        {effectiveTab === 'progress' && (
          <ProgressTab
            weights={data.weights}
            measurements={data.measurements}
            doses={data.doses}
            photos={data.photos}
            photoUrls={photoUrls}
            profile={data.profile}
            cycleLogs={data.cycleLogs}
            nowMs={nowMs}
            todayKey={todayKey}
            onAddWeight={handleAddWeight}
            onUpdateWeight={handleUpdateWeight}
            onDeleteWeight={handleDeleteWeight}
            onAddMeasurement={handleAddMeasurement}
            onDeleteMeasurement={handleDeleteMeasurement}
            onAddPhoto={handleAddPhoto}
            onDeletePhoto={handleDeletePhoto}
            onToggleHidePhotos={() => updateProfile({ hidePhotos: !data.profile.hidePhotos })}
            onOpenClinicalReport={() => setClinicalReportOpen(true)}
            onToast={showToast}
          />
        )}

        {effectiveTab === 'cycle' && (
          <CycleTab
            cycleLogs={data.cycleLogs}
            doses={data.doses}
            cycleLengthDays={data.profile.cycleLengthDays}
            periodLengthDays={data.profile.periodLengthDays}
            todayKey={todayKey}
            onSaveCycleDay={handleSaveCycleDay}
            onBatchTogglePeriodDay={handleBatchTogglePeriodDay}
          />
        )}

        {effectiveTab === 'diary' && (
          <DiaryTab
            dailyLogs={data.dailyLogs}
            cycleLogs={data.cycleLogs}
            todayKey={todayKey}
            waterGoalMl={data.profile.waterGoalMl}
            proteinGoalG={data.profile.proteinGoalG}
            fiberGoalG={data.profile.fiberGoalG}
            caloriesGoalKcal={data.profile.caloriesGoalKcal}
            onSaveDailyLog={handleSaveDailyLog}
          />
        )}

        {effectiveTab === 'settings' && (
          <SettingsTab
            data={data}
            storageHealth={storageHealth}
            onBack={() => setActiveTab(previousTab === 'settings' ? 'dashboard' : previousTab)}
            onUpdateProfile={updateProfile}
            onImportReplace={handleImportReplace}
            onImportMerge={handleImportMerge}
            onClearAllData={handleClearAll}
            onMarkBackupDone={() =>
              updateProfile({
                lastBackupISO: new Date().toISOString(),
                changesSinceBackup: 0,
              })
            }
            onOpenClinicalReport={() => setClinicalReportOpen(true)}
            onToast={showToast}
          />
        )}
      </main>

      {/* Global Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[#33272F]/30 dark:border-[#F1E0E6] bg-[#1A1518] text-[#FDF7F9] dark:bg-[#F8F3F5] dark:text-[#1A1518] px-4 py-3 text-xs font-semibold shadow-xl flex items-center justify-between gap-2"
          style={{ bottom: 'calc(4.75rem + env(safe-area-inset-bottom))' }}
        >
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Fechar aviso"
            className="p-0.5 opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Mobile-first editorial bottom navigation */}
      <nav
        aria-label="Navegação principal"
        className="no-print fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#1D171B]/95 backdrop-blur-md border-t border-[#F1E0E6] dark:border-[#33272F] pb-safe"
      >
        <div
          className={`max-w-lg mx-auto grid px-1.5 pt-1.5 ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {navItems.map((item) => {
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition-colors ${
                  active
                    ? 'text-[#E5386B] dark:text-[#F45D86]'
                    : 'text-[#8C7680] dark:text-[#A9959E] hover:text-[#1A1518] dark:hover:text-[#F8F3F5]'
                }`}
              >
                <span className={active ? 'scale-105 transition-transform' : ''}>{item.icon}</span>
                <span className="text-[11px] font-semibold mt-0.5 tracking-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Accessible Quick Weight Modal */}
      {quickWeightOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#130F12]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickWeightOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-weight-title"
            onSubmit={handleQuickWeightSubmit}
            className="w-full max-w-sm max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#1D171B] rounded-t-3xl sm:rounded-3xl p-5 pb-safe border border-[#F1E0E6] dark:border-[#33272F] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3
                id="quick-weight-title"
                className="text-base font-bold text-[#1A1518] dark:text-[#F8F3F5]"
              >
                Registrar Peso Hoje
              </h3>
              <button
                type="button"
                aria-label="Fechar janela de peso"
                onClick={() => setQuickWeightOpen(false)}
                className="p-1.5 rounded-full text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDECF1] dark:hover:bg-[#351B25] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
                Peso (kg)
              </span>
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                autoFocus
                required
                value={quickWeightValue}
                onChange={(e) => {
                  setQuickWeightValue(e.target.value);
                  setQuickWeightError(null);
                }}
                className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-3 text-lg font-bold text-center text-[#1A1518] dark:text-[#F8F3F5] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
              />
            </label>

            {/* Compact Expandable Bioimpedance Section */}
            <div className="space-y-2">
              <button
                type="button"
                aria-expanded={quickBioOpen}
                onClick={() => setQuickBioOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] transition hover:border-[#E5386B]/40"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                  Adicionar bioimpedância (opcional)
                </span>
                {quickBioOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              {quickBioOpen && (
                <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9]/70 dark:bg-[#261D22]/60 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    {QUICK_BIO_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`quick-bio-${field.key}`}
                          className="block text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                        >
                          {field.label}
                        </label>
                        <input
                          id={`quick-bio-${field.key}`}
                          type="text"
                          inputMode={field.inputMode}
                          value={quickBioInputs[field.key]}
                          onChange={(e) => {
                            setQuickBioInputs((prev) => ({
                              ...prev,
                              [field.key]: e.target.value,
                            }));
                            setQuickWeightError(null);
                          }}
                          placeholder={field.placeholder}
                          className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-white dark:bg-[#1D171B] px-2.5 py-1.5 text-base sm:text-xs font-medium text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {quickWeightError && (
              <p role="alert" className="text-xs font-medium text-[#C22555] dark:text-[#F45D86]">
                {quickWeightError}
              </p>
            )}
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-white font-semibold text-sm transition-colors"
            >
              Salvar Peso
            </button>
          </form>
        </div>
      )}

      {/* Printable Clinical Report Modal */}
      {clinicalReportOpen && (
        <ClinicalReportModal
          data={data}
          todayKey={todayKey}
          onClose={() => setClinicalReportOpen(false)}
          onToast={showToast}
        />
      )}

      {/* Initial Onboarding */}
      {!data.profile.onboardingCompleted && (
        <OnboardingModal
          profile={data.profile}
          onComplete={handleOnboardingComplete}
          onRestoreBackup={async (imported, blobs) => {
            await handleImportReplace(imported, blobs);
            showToast('Cópia de segurança restaurada!');
          }}
        />
      )}
    </div>
  );
}

export default App;
