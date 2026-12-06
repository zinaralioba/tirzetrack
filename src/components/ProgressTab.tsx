import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Pencil,
  Plus,
  Ruler,
  Scale,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CycleDayLog,
  DoseEntry,
  MeasurementEntry,
  PhotoLabel,
  ProgressPhoto,
  UserProfile,
  WeightEntry,
} from '../types/app';
import {
  analyzeCycle,
  calculateBMI,
  computeWeightStats,
  formatNumBR,
  formatShortDateBR,
  toDateKey,
} from '../utils/calculations';
import { WeightChart } from './WeightChart';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface ProgressTabProps {
  weights: WeightEntry[];
  measurements: MeasurementEntry[];
  doses: DoseEntry[];
  photos: ProgressPhoto[];
  photoUrls: Record<string, string>;
  profile: UserProfile;
  cycleLogs: Record<string, CycleDayLog>;
  nowMs: number;
  todayKey: string;
  onAddWeight: (entry: Omit<WeightEntry, 'id'>) => void;
  onUpdateWeight: (entry: WeightEntry) => void;
  onDeleteWeight: (id: string) => void;
  onAddMeasurement: (entry: Omit<MeasurementEntry, 'id'>) => void;
  onDeleteMeasurement: (id: string) => void;
  onAddPhoto: (
    file: File,
    meta: { label: PhotoLabel; weightKg?: number; notes?: string }
  ) => Promise<void>;
  onDeletePhoto: (id: string) => void;
  onToggleHidePhotos: () => void;
  onOpenClinicalReport: () => void;
  onToast: (msg: string) => void;
}

type ProgressSubTab = 'peso' | 'medidas' | 'fotos';
type MeasurementKey = 'waistCm' | 'hipCm' | 'armCm' | 'thighCm' | 'chestCm';
type BioKey =
  | 'bodyFatPercent'
  | 'muscleMassKg'
  | 'visceralFatLevel'
  | 'bodyWaterPercent'
  | 'bmrKcal'
  | 'metabolicAge'
  | 'boneMassKg';

interface BioFieldConfig {
  key: BioKey;
  label: string;
  shortLabel: string;
  unit: string;
  placeholder: string;
  min: number;
  max: number;
  integer?: boolean;
  inputMode: 'decimal' | 'numeric';
  trendPreference: 'lower' | 'higher' | 'neutral';
}

const BIO_FIELDS: BioFieldConfig[] = [
  {
    key: 'bodyFatPercent',
    label: '% Gordura',
    shortLabel: 'Gordura',
    unit: '%',
    placeholder: 'Ex: 28,4',
    min: 2,
    max: 75,
    inputMode: 'decimal',
    trendPreference: 'lower',
  },
  {
    key: 'muscleMassKg',
    label: 'Massa Muscular (kg)',
    shortLabel: 'Músculo',
    unit: 'kg',
    placeholder: 'Ex: 44,2',
    min: 10,
    max: 120,
    inputMode: 'decimal',
    trendPreference: 'higher',
  },
  {
    key: 'visceralFatLevel',
    label: 'Gordura Visceral',
    shortLabel: 'Visceral',
    unit: '',
    placeholder: 'Ex: 7',
    min: 1,
    max: 59,
    inputMode: 'decimal',
    trendPreference: 'lower',
  },
  {
    key: 'bodyWaterPercent',
    label: '% Água Corporal',
    shortLabel: 'Água',
    unit: '%',
    placeholder: 'Ex: 52,5',
    min: 20,
    max: 85,
    inputMode: 'decimal',
    trendPreference: 'higher',
  },
  {
    key: 'bmrKcal',
    label: 'TMB (kcal)',
    shortLabel: 'TMB',
    unit: 'kcal',
    placeholder: 'Ex: 1480',
    min: 500,
    max: 5000,
    integer: true,
    inputMode: 'numeric',
    trendPreference: 'neutral',
  },
  {
    key: 'metabolicAge',
    label: 'Idade Metabólica',
    shortLabel: 'Idade met.',
    unit: 'anos',
    placeholder: 'Ex: 31',
    min: 10,
    max: 110,
    integer: true,
    inputMode: 'numeric',
    trendPreference: 'lower',
  },
  {
    key: 'boneMassKg',
    label: 'Massa Óssea (kg)',
    shortLabel: 'Óssea',
    unit: 'kg',
    placeholder: 'Ex: 2,4',
    min: 0.5,
    max: 10,
    inputMode: 'decimal',
    trendPreference: 'higher',
  },
];

const EMPTY_BIO_INPUTS: Record<BioKey, string> = {
  bodyFatPercent: '',
  muscleMassKg: '',
  visceralFatLevel: '',
  bodyWaterPercent: '',
  bmrKcal: '',
  metabolicAge: '',
  boneMassKg: '',
};

function hasBioimpedance(entry: WeightEntry): boolean {
  return BIO_FIELDS.some((f) => typeof entry[f.key] === 'number');
}

function formatBioMetricValue(value: number, field: BioFieldConfig): string {
  const decimals = field.integer || (field.key === 'visceralFatLevel' && Number.isInteger(value)) ? 0 : 1;
  const formatted = formatNumBR(value, decimals);
  if (!field.unit) return formatted;
  return field.unit === '%' ? `${formatted}%` : `${formatted} ${field.unit}`;
}

function formatBioDelta(diff: number, field: BioFieldConfig): string {
  const abs = Math.abs(diff);
  const decimals = field.integer || (field.key === 'visceralFatLevel' && Number.isInteger(abs)) ? 0 : 1;
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
  const formatted = formatNumBR(abs, decimals);
  if (!field.unit) return `${sign}${formatted}`;
  return field.unit === '%' ? `${sign}${formatted}%` : `${sign}${formatted} ${field.unit}`;
}

function parseBioFieldValue(
  raw: string,
  field: BioFieldConfig
): { value: number | undefined; invalid: boolean } {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return { value: undefined, invalid: false };
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < field.min || num > field.max) {
    return { value: undefined, invalid: true };
  }
  return {
    value: field.integer ? Math.round(num) : Number(num.toFixed(1)),
    invalid: false,
  };
}

const MEASUREMENT_FIELDS: { key: MeasurementKey; label: string; placeholder: string }[] = [
  { key: 'waistCm', label: 'Cintura', placeholder: 'Ex: 82' },
  { key: 'hipCm', label: 'Quadril', placeholder: 'Ex: 102' },
  { key: 'armCm', label: 'Braço', placeholder: 'Ex: 31' },
  { key: 'thighCm', label: 'Coxa', placeholder: 'Ex: 58' },
  { key: 'chestCm', label: 'Tórax', placeholder: 'Ex: 94' },
];

const PHOTO_LABELS: { value: PhotoLabel; label: string }[] = [
  { value: 'frente', label: 'Frente' },
  { value: 'lado', label: 'Lado' },
  { value: 'costas', label: 'Costas' },
  { value: 'outro', label: 'Outro' },
];

function parseOptionalNumber(raw: string, min = 0.1, max = 500): number | undefined {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return undefined;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return Number(num.toFixed(1));
}

function dateInputToISO(dateStr: string, todayKey: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return new Date().toISOString();
  if (dateStr === todayKey) return new Date().toISOString();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
}

export const ProgressTab: React.FC<ProgressTabProps> = ({
  weights,
  measurements,
  doses,
  photos,
  photoUrls,
  profile,
  cycleLogs,
  nowMs,
  todayKey,
  onAddWeight,
  onUpdateWeight,
  onDeleteWeight,
  onAddMeasurement,
  onDeleteMeasurement,
  onAddPhoto,
  onDeletePhoto,
  onToggleHidePhotos,
  onOpenClinicalReport,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<ProgressSubTab>('peso');
  const weightFormRef = useRef<HTMLFormElement | null>(null);

  const [editingWeightId, setEditingWeightId] = useState<string | null>(null);
  const [weightInput, setWeightInput] = useState('');
  const [dateInput, setDateInput] = useState(todayKey);
  const [notesInput, setNotesInput] = useState('');
  const [showMeasurementsInWeightForm, setShowMeasurementsInWeightForm] = useState(false);
  const [measInputs, setMeasInputs] = useState<Record<MeasurementKey, string>>({
    waistCm: '',
    hipCm: '',
    armCm: '',
    thighCm: '',
    chestCm: '',
  });
  const [showBioInWeightForm, setShowBioInWeightForm] = useState(false);
  const [bioInputs, setBioInputs] = useState<Record<BioKey, string>>({ ...EMPTY_BIO_INPUTS });
  const [confirmDeleteWeightId, setConfirmDeleteWeightId] = useState<string | null>(null);

  const [quickMeas, setQuickMeas] = useState<Record<MeasurementKey, string>>({
    waistCm: '',
    hipCm: '',
    armCm: '',
    thighCm: '',
    chestCm: '',
  });
  const [quickMeasNotes, setQuickMeasNotes] = useState('');
  const [confirmDeleteMeasId, setConfirmDeleteMeasId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoLabel, setPhotoLabel] = useState<PhotoLabel>('frente');
  const [photoWeight, setPhotoWeight] = useState('');
  const [photoNotes, setPhotoNotes] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showSlider, setShowSlider] = useState(false);
  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState<string | null>(null);

  const stats = useMemo(
    () =>
      computeWeightStats(weights, profile.startWeightKg, profile.goalWeightKg, doses, nowMs),
    [weights, profile.startWeightKg, profile.goalWeightKg, doses, nowMs]
  );

  const bmiInfo = useMemo(
    () => calculateBMI(stats.currentWeight, profile.heightCm),
    [stats.currentWeight, profile.heightCm]
  );

  const cycleAnalysis = useMemo(
    () => analyzeCycle(cycleLogs, profile.cycleLengthDays, profile.periodLengthDays, todayKey),
    [cycleLogs, profile.cycleLengthDays, profile.periodLengthDays, todayKey]
  );

  const todayFormatted = useMemo(
    () =>
      new Date(nowMs).toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
    [nowMs]
  );

  const sortedAsc = useMemo(
    () =>
      [...weights].sort(
        (a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()
      ),
    [weights]
  );

  const sortedDesc = useMemo(() => [...sortedAsc].reverse(), [sortedAsc]);

  const sortedMeasurementsDesc = useMemo(
    () =>
      [...measurements].sort(
        (a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime()
      ),
    [measurements]
  );

  const sortedPhotosDesc = useMemo(
    () =>
      [...photos].sort(
        (a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime()
      ),
    [photos]
  );

  const measurementSummaries = useMemo(() => {
    const combined: Array<
      Pick<MeasurementEntry, 'dateISO' | 'waistCm' | 'hipCm' | 'armCm' | 'thighCm' | 'chestCm'>
    > = [...sortedAsc, ...measurements].sort(
      (a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()
    );

    return MEASUREMENT_FIELDS.map((field) => {
      const entriesWithField = combined.filter(
        (item) => typeof item[field.key] === 'number' && (item[field.key] as number) > 0
      );
      const first = entriesWithField[0]?.[field.key];
      const latest = entriesWithField[entriesWithField.length - 1]?.[field.key];
      const diff =
        first !== undefined && latest !== undefined && entriesWithField.length >= 2
          ? Number((latest - first).toFixed(1))
          : null;
      return { ...field, first, latest, diff, count: entriesWithField.length };
    });
  }, [sortedAsc, measurements]);

  const bioSummary = useMemo(() => {
    const entriesWithBio = sortedAsc.filter(hasBioimpedance);
    if (entriesWithBio.length === 0) return null;

    const firstExam = entriesWithBio[0];
    const latestExam = entriesWithBio[entriesWithBio.length - 1];

    const metrics = BIO_FIELDS.map((field) => {
      const withField = entriesWithBio.filter((e) => typeof e[field.key] === 'number');
      if (withField.length === 0) return null;
      const firstVal = withField[0][field.key] as number;
      const latestVal = withField[withField.length - 1][field.key] as number;
      const diff =
        withField.length >= 2
          ? field.integer
            ? Math.round(latestVal - firstVal)
            : Number((latestVal - firstVal).toFixed(1))
          : null;
      return {
        field,
        latest: latestVal,
        first: firstVal,
        diff,
        count: withField.length,
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      examCount: entriesWithBio.length,
      firstDateISO: firstExam.dateISO,
      latestDateISO: latestExam.dateISO,
      metrics,
    };
  }, [sortedAsc]);

  const filledBioCount = useMemo(
    () => BIO_FIELDS.filter((f) => bioInputs[f.key].trim().length > 0).length,
    [bioInputs]
  );

  const resetWeightForm = () => {
    setEditingWeightId(null);
    setWeightInput('');
    setDateInput(todayKey);
    setNotesInput('');
    setShowMeasurementsInWeightForm(false);
    setMeasInputs({ waistCm: '', hipCm: '', armCm: '', thighCm: '', chestCm: '' });
    setShowBioInWeightForm(false);
    setBioInputs({ ...EMPTY_BIO_INPUTS });
  };

  const handleStartEditWeight = (entry: WeightEntry) => {
    setEditingWeightId(entry.id);
    setWeightInput(String(entry.weightKg));
    setDateInput(toDateKey(new Date(entry.dateISO)));
    setNotesInput(entry.notes ?? '');
    const hasMeas = Boolean(
      entry.waistCm || entry.hipCm || entry.armCm || entry.thighCm || entry.chestCm
    );
    setShowMeasurementsInWeightForm(hasMeas);
    setMeasInputs({
      waistCm: entry.waistCm ? String(entry.waistCm) : '',
      hipCm: entry.hipCm ? String(entry.hipCm) : '',
      armCm: entry.armCm ? String(entry.armCm) : '',
      thighCm: entry.thighCm ? String(entry.thighCm) : '',
      chestCm: entry.chestCm ? String(entry.chestCm) : '',
    });
    const entryHasBio = hasBioimpedance(entry);
    setShowBioInWeightForm(entryHasBio);
    setBioInputs({
      bodyFatPercent: entry.bodyFatPercent !== undefined ? String(entry.bodyFatPercent) : '',
      muscleMassKg: entry.muscleMassKg !== undefined ? String(entry.muscleMassKg) : '',
      visceralFatLevel: entry.visceralFatLevel !== undefined ? String(entry.visceralFatLevel) : '',
      bodyWaterPercent: entry.bodyWaterPercent !== undefined ? String(entry.bodyWaterPercent) : '',
      bmrKcal: entry.bmrKcal !== undefined ? String(entry.bmrKcal) : '',
      metabolicAge: entry.metabolicAge !== undefined ? String(entry.metabolicAge) : '',
      boneMassKg: entry.boneMassKg !== undefined ? String(entry.boneMassKg) : '',
    });
    weightFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleAddWeightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWeight = parseOptionalNumber(weightInput, 20, 350);
    if (!parsedWeight) {
      onToast('Informe um peso válido entre 20 e 350 kg.');
      return;
    }

    const parsedBio: Partial<Record<BioKey, number>> = {};
    for (const field of BIO_FIELDS) {
      const res = parseBioFieldValue(bioInputs[field.key], field);
      if (res.invalid) {
        onToast(`Informe um valor válido para ${field.label} (entre ${field.min} e ${field.max}).`);
        setShowBioInWeightForm(true);
        return;
      }
      if (res.value !== undefined) {
        parsedBio[field.key] = res.value;
      }
    }

    const payload: Omit<WeightEntry, 'id'> = {
      dateISO: dateInputToISO(dateInput, todayKey),
      weightKg: parsedWeight,
      waistCm: parseOptionalNumber(measInputs.waistCm, 30, 250),
      hipCm: parseOptionalNumber(measInputs.hipCm, 30, 250),
      armCm: parseOptionalNumber(measInputs.armCm, 10, 100),
      thighCm: parseOptionalNumber(measInputs.thighCm, 20, 150),
      chestCm: parseOptionalNumber(measInputs.chestCm, 40, 250),
      bodyFatPercent: parsedBio.bodyFatPercent,
      muscleMassKg: parsedBio.muscleMassKg,
      visceralFatLevel: parsedBio.visceralFatLevel,
      bodyWaterPercent: parsedBio.bodyWaterPercent,
      bmrKcal: parsedBio.bmrKcal,
      metabolicAge: parsedBio.metabolicAge,
      boneMassKg: parsedBio.boneMassKg,
      notes: notesInput.trim() || undefined,
    };

    if (editingWeightId) {
      onUpdateWeight({ ...payload, id: editingWeightId });
      onToast('Pesagem atualizada!');
    } else {
      onAddWeight(payload);
      onToast('Pesagem registrada!');
    }
    resetWeightForm();
  };

  const handleQuickMeasurementsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: Omit<MeasurementEntry, 'id'> = {
      dateISO: new Date().toISOString(),
      waistCm: parseOptionalNumber(quickMeas.waistCm, 30, 250),
      hipCm: parseOptionalNumber(quickMeas.hipCm, 30, 250),
      armCm: parseOptionalNumber(quickMeas.armCm, 10, 100),
      thighCm: parseOptionalNumber(quickMeas.thighCm, 20, 150),
      chestCm: parseOptionalNumber(quickMeas.chestCm, 40, 250),
      notes: quickMeasNotes.trim() || undefined,
    };

    if (!entry.waistCm && !entry.hipCm && !entry.armCm && !entry.thighCm && !entry.chestCm) {
      onToast('Preencha pelo menos uma medida antes de salvar.');
      return;
    }

    onAddMeasurement(entry);
    setQuickMeas({ waistCm: '', hipCm: '', armCm: '', thighCm: '', chestCm: '' });
    setQuickMeasNotes('');
    onToast('Medidas corporais registradas!');
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const parsedW = parseOptionalNumber(photoWeight, 20, 350);
      await onAddPhoto(file, {
        label: photoLabel,
        weightKg: parsedW,
        notes: photoNotes.trim() || undefined,
      });
      setPhotoWeight('');
      setPhotoNotes('');
      onToast('Foto salva com segurança no aparelho!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Não foi possível salvar esta foto.');
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const estimatedGoalDateStr = stats.estimatedGoalDate
    ? stats.estimatedGoalDate.toLocaleDateString('pt-BR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Editorial Header (Image 4 style) */}
      <header className="flex items-center justify-between gap-2 pt-1 px-0.5">
        <div>
          <p className="text-xs capitalize text-[#6C5D64] dark:text-[#B4A3AB]">
            {todayFormatted}
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
            Progresso
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenClinicalReport}
            aria-label="Relatório médico em PDF"
            title="Relatório médico (PDF)"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-white dark:bg-[#1D171B] text-[#4A3B42] dark:text-[#E5D7DD] transition hover:bg-[#FDF7F9] dark:hover:bg-[#261D22]"
          >
            <FileText className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('peso');
              window.setTimeout(
                () => weightFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                60
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E5386B] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#CF285A] active:scale-95"
          >
            <Scale className="h-3.5 w-3.5" />
            Registrar peso
          </button>
        </div>
      </header>

      {/* Sub-tabs: Peso & IMC | Medidas | Fotos */}
      <div
        role="tablist"
        aria-label="Seções de progresso"
        className="grid grid-cols-3 gap-1 rounded-full bg-white dark:bg-[#1D171B] p-1 border border-[#F1E0E6] dark:border-[#33272F]"
      >
        {(
          [
            { id: 'peso', label: 'Peso & IMC', icon: Scale },
            { id: 'medidas', label: 'Medidas', icon: Ruler },
            { id: 'fotos', label: 'Fotos', icon: Camera },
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
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-2.5 text-xs font-semibold transition-all ${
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

      {/* SUB-TAB 1: PESO & IMC */}
      {subTab === 'peso' && (
        <div className="space-y-4">
          {/* Image 4 Progress Hero Card */}
          <section className="editorial-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-3 py-1 text-xs font-bold text-[#C22555] dark:text-[#F78CA9] tabular-nums">
                Dia {stats.daysOnJourney}
              </span>
              <span className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                IMC {bmiInfo.bmi > 0 ? formatNumBR(bmiInfo.bmi, 1) : '—'} · {bmiInfo.category}
              </span>
            </div>

            <div>
              <p
                className={`text-4xl font-extrabold tracking-tight tabular-nums ${
                  stats.totalLost >= 0
                    ? 'text-[#7E3FB2] dark:text-[#D5B4FF]'
                    : 'text-[#E5386B] dark:text-[#F45D86]'
                }`}
              >
                {stats.totalLost > 0
                  ? `-${formatNumBR(stats.totalLost, 1)}`
                  : stats.totalLost < 0
                    ? `+${formatNumBR(Math.abs(stats.totalLost), 1)}`
                    : '0,0'}{' '}
                <span className="text-lg font-semibold text-[#6C5D64] dark:text-[#B4A3AB]">kg</span>
              </p>
              <p className="mt-1 text-xs text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                {stats.totalLost >= 0
                  ? `perdidos até agora · ${formatNumBR(Math.abs(stats.lostPercent), 1)}% do seu peso inicial`
                  : `acima do peso inicial · continue acompanhando`}
              </p>
            </div>

            {/* Sleek Berry-Rose Slider Progress Bar with circular thumb (Image 4) */}
            <div className="relative py-1">
              <div
                role="progressbar"
                aria-label="Progresso em direção à meta"
                aria-valuenow={stats.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full rounded-full bg-[#F5E4EA] dark:bg-[#2F232A]"
              >
                <div
                  className="relative h-full rounded-full bg-gradient-to-r from-[#F06B92] to-[#E5386B] transition-all duration-500"
                  style={{ width: `${Math.max(4, stats.progressPercent)}%` }}
                >
                  <span className="absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-[#E5386B] bg-white dark:bg-[#1D171B] shadow-sm" />
                </div>
              </div>
            </div>

            {/* 3-column metrics (Início | Agora | Meta) */}
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="text-left">
                <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">Início</p>
                <p className="text-sm font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                  {formatNumBR(stats.startWeight, 1)} <span className="text-xs font-normal">kg</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">Agora</p>
                <p className="text-sm font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                  {formatNumBR(stats.currentWeight, 1)} <span className="text-xs font-normal">kg</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">Meta</p>
                <p className="text-sm font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                  {formatNumBR(stats.goalWeight, 1)} <span className="text-xs font-normal">kg</span>
                </p>
              </div>
            </div>

            {/* Estimated Goal Date Row (Image 4) */}
            <div className="flex items-start gap-2 border-t border-[#F6E8ED] dark:border-[#2E232A] pt-3 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
              <Flag className="h-3.5 w-3.5 shrink-0 text-[#E5386B] mt-0.5" />
              <p>
                <strong className="text-[#1A1518] dark:text-[#F8F3F5]">
                  {stats.progressPercent}% do caminho
                </strong>
                {estimatedGoalDateStr
                  ? ` · meta por volta de ${estimatedGoalDateStr} no seu ritmo (${formatNumBR(stats.weeklyRateKg ?? 0, 1)} kg/sem)`
                  : stats.remainingToGoal <= 0
                    ? ' · parabéns, meta atingida!'
                    : ` · faltam ${formatNumBR(stats.remainingToGoal, 1)} kg`}
              </p>
            </div>
          </section>

          <WeightChart
            weights={weights}
            doses={doses}
            goalWeightKg={profile.goalWeightKg}
            weeklyRateKg={stats.weeklyRateKg}
            todayKey={todayKey}
            cycleLogs={cycleLogs}
            cycleAnalysis={cycleAnalysis}
            showCycle={profile.showCycleModule}
          />

          {/* Latest Bioimpedance Summary Card */}
          {bioSummary && (
            <section className="editorial-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDECF1] dark:bg-[#351B25] text-[#E5386B] dark:text-[#F45D86]">
                    <Activity className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                      Última Bioimpedância
                    </h3>
                    <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                      Exame de {formatShortDateBR(bioSummary.latestDateISO)}
                      {bioSummary.examCount >= 2 &&
                        ` · vs ${formatShortDateBR(bioSummary.firstDateISO)}`}
                    </p>
                  </div>
                </div>
                {bioSummary.examCount >= 2 && (
                  <span className="shrink-0 rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-2.5 py-0.5 text-[11px] font-semibold text-[#C22555] dark:text-[#F78CA9] tabular-nums">
                    {bioSummary.examCount} exames
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {bioSummary.metrics.map(({ field, latest, diff }) => {
                  let deltaColorClass = 'text-[#6C5D64] dark:text-[#B4A3AB]';
                  if (diff !== null && diff !== 0) {
                    if (field.trendPreference === 'lower') {
                      deltaColorClass =
                        diff < 0
                          ? 'text-[#7E3FB2] dark:text-[#D5B4FF]'
                          : 'text-[#E5386B] dark:text-[#F45D86]';
                    } else if (field.trendPreference === 'higher') {
                      deltaColorClass =
                        diff > 0
                          ? 'text-[#7E3FB2] dark:text-[#D5B4FF]'
                          : 'text-[#E5386B] dark:text-[#F45D86]';
                    } else if (diff > 0) {
                      deltaColorClass = 'text-[#7E3FB2] dark:text-[#D5B4FF]';
                    }
                  }

                  return (
                    <div
                      key={field.key}
                      className="rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] p-2.5"
                    >
                      <p className="text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB] truncate">
                        {field.shortLabel}
                      </p>
                      <p className="mt-0.5 text-base font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                        {formatBioMetricValue(latest, field)}
                      </p>
                      {diff !== null ? (
                        <p className={`mt-0.5 text-[11px] font-semibold tabular-nums ${deltaColorClass}`}>
                          {diff === 0 ? 'Estável' : `${formatBioDelta(diff, field)} vs 1º`}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-[#8C7680] dark:text-[#9A8790]">
                          1º exame
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Add / Edit Weight Form */}
          <form
            ref={weightFormRef}
            onSubmit={handleAddWeightSubmit}
            className="editorial-card p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                {editingWeightId ? 'Editando Pesagem' : 'Nova Pesagem'}
              </h3>
              {editingWeightId && (
                <button
                  type="button"
                  onClick={resetWeightForm}
                  className="rounded-full bg-[#FDF7F9] dark:bg-[#261D22] border border-[#F1E0E6] dark:border-[#33272F] px-3 py-1 text-xs font-semibold text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="progress-weight-kg"
                  className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  Peso (kg)
                </label>
                <input
                  id="progress-weight-kg"
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  required
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder={formatNumBR(stats.currentWeight, 1)}
                  className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="progress-weight-date"
                  className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  Data
                </label>
                <input
                  id="progress-weight-date"
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="progress-weight-notes"
                className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
              >
                Observação (opcional)
              </label>
              <input
                id="progress-weight-notes"
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Ex: em jejum, após treino..."
                className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
              />
            </div>

            {/* Collapsible Bioimpedance Section */}
            <div className="space-y-2">
              <button
                type="button"
                aria-expanded={showBioInWeightForm}
                onClick={() => setShowBioInWeightForm((v) => !v)}
                className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-xs font-semibold text-[#C22555] dark:text-[#F78CA9] transition hover:border-[#E5386B]/40"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                  Dados de Bioimpedância (opcional)
                  {filledBioCount > 0 && (
                    <span className="rounded-full bg-[#E5386B] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums leading-none">
                      {filledBioCount}
                    </span>
                  )}
                </span>
                {showBioInWeightForm ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>

              {showBioInWeightForm && (
                <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9]/70 dark:bg-[#261D22]/60 p-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {BIO_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`weight-bio-${field.key}`}
                          className="block text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                        >
                          {field.label}
                        </label>
                        <input
                          id={`weight-bio-${field.key}`}
                          type="text"
                          inputMode={field.inputMode}
                          value={bioInputs[field.key]}
                          onChange={(e) =>
                            setBioInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          placeholder={field.placeholder}
                          className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-white dark:bg-[#1D171B] px-2.5 py-1.5 text-base sm:text-xs font-medium text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              aria-expanded={showMeasurementsInWeightForm}
              onClick={() => setShowMeasurementsInWeightForm((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5386B] dark:text-[#F45D86]"
            >
              {showMeasurementsInWeightForm ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              Adicionar medidas junto (opcional)
            </button>

            {showMeasurementsInWeightForm && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                {MEASUREMENT_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`weight-meas-${field.key}`}
                      className="block text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                    >
                      {field.label} (cm)
                    </label>
                    <input
                      id={`weight-meas-${field.key}`}
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={measInputs[field.key]}
                      onChange={(e) =>
                        setMeasInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-2.5 py-1.5 text-base sm:text-xs text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-white py-2.5 text-sm font-semibold transition-colors"
            >
              <Plus className="h-4 w-4" />
              {editingWeightId ? 'Salvar Alterações' : 'Salvar Pesagem'}
            </button>
          </form>

          {/* Weight History */}
          <div className="editorial-card p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
              Histórico de Pesagens
            </h3>
            {sortedDesc.length === 0 ? (
              <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB] py-3 text-center">
                Nenhuma pesagem registrada ainda.
              </p>
            ) : (
              <ul className="divide-y divide-[#F6E8ED] dark:divide-[#2E232A]">
                {sortedDesc.map((entry) => {
                  const isConfirming = confirmDeleteWeightId === entry.id;
                  const bioPills = BIO_FIELDS.filter((f) => typeof entry[f.key] === 'number').map(
                    (f) => ({
                      key: f.key,
                      text: `${f.shortLabel} ${formatBioMetricValue(entry[f.key] as number, f)}`,
                    })
                  );
                  return (
                    <li key={entry.id} className="flex items-start justify-between gap-2 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                            {formatNumBR(entry.weightKg, 1)} kg
                          </span>
                          <span className="text-xs text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                            {formatShortDateBR(entry.dateISO)}
                          </span>
                        </div>
                        {bioPills.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {bioPills.map((pill) => (
                              <span
                                key={pill.key}
                                className="inline-flex items-center rounded-full bg-[#FDECF1] dark:bg-[#351B25] px-2 py-0.5 text-[10px] font-semibold text-[#A6214A] dark:text-[#F78CA9] tabular-nums"
                              >
                                {pill.text}
                              </span>
                            ))}
                          </div>
                        )}
                        {entry.notes && (
                          <p className="mt-1 text-xs text-[#6C5D64] dark:text-[#B4A3AB] truncate">
                            {entry.notes}
                          </p>
                        )}
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteWeight(entry.id);
                              setConfirmDeleteWeightId(null);
                              if (editingWeightId === entry.id) resetWeightForm();
                              onToast('Pesagem removida.');
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWeightId(null)}
                            aria-label="Cancelar exclusão"
                            className="rounded-full border border-[#F1E0E6] dark:border-[#33272F] p-1.5 text-[#6C5D64] dark:text-[#B4A3AB]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditWeight(entry)}
                            aria-label="Editar pesagem"
                            className="rounded-lg p-2 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDECF1] hover:text-[#E5386B] dark:hover:bg-[#351B25] dark:hover:text-[#F45D86]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWeightId(entry.id)}
                            aria-label="Excluir pesagem"
                            className="rounded-lg p-2 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDECF1] hover:text-rose-600 dark:hover:bg-[#351B25] dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: MEDIDAS */}
      {subTab === 'medidas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {measurementSummaries.map((item) => (
              <div key={item.key} className="editorial-card p-3.5">
                <p className="text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
                  {item.label}
                </p>
                <p className="mt-1 text-lg font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                  {item.latest !== undefined ? `${formatNumBR(item.latest, 1)} cm` : '—'}
                </p>
                {item.diff !== null ? (
                  <p
                    className={`mt-0.5 text-[11px] font-semibold tabular-nums ${
                      item.diff <= 0
                        ? 'text-[#7E3FB2] dark:text-[#D5B4FF]'
                        : 'text-[#E5386B] dark:text-[#F45D86]'
                    }`}
                  >
                    {item.diff > 0 ? `+${formatNumBR(item.diff, 1)}` : formatNumBR(item.diff, 1)} cm
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
                    {item.count === 1 ? '1 registro' : 'Sem registros'}
                  </p>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleQuickMeasurementsSubmit} className="editorial-card p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                Registrar Medidas Corporais
              </h3>
              <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                Salvo separadamente do seu histórico de peso.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {MEASUREMENT_FIELDS.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`standalone-meas-${field.key}`}
                    className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                  >
                    {field.label} (cm)
                  </label>
                  <input
                    id={`standalone-meas-${field.key}`}
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    value={quickMeas[field.key]}
                    onChange={(e) =>
                      setQuickMeas((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                    className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                  />
                </div>
              ))}
            </div>

            <div>
              <label
                htmlFor="standalone-meas-notes"
                className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
              >
                Observação (opcional)
              </label>
              <input
                id="standalone-meas-notes"
                type="text"
                value={quickMeasNotes}
                onChange={(e) => setQuickMeasNotes(e.target.value)}
                placeholder="Ex: fita métrica em jejum"
                className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E5386B] hover:bg-[#CF285A] text-white py-2.5 text-sm font-semibold transition-colors"
            >
              <Ruler className="h-4 w-4" />
              Salvar Medidas
            </button>
          </form>

          {sortedMeasurementsDesc.length > 0 && (
            <div className="editorial-card p-4 space-y-2">
              <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                Histórico de Medidas
              </h3>
              <ul className="divide-y divide-[#F6E8ED] dark:divide-[#2E232A]">
                {sortedMeasurementsDesc.map((m) => {
                  const isConfirming = confirmDeleteMeasId === m.id;
                  const summaryStr = MEASUREMENT_FIELDS.filter((f) => m[f.key] !== undefined)
                    .map((f) => `${f.label}: ${formatNumBR(m[f.key] as number, 1)}cm`)
                    .join(' · ');
                  return (
                    <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                          {formatShortDateBR(m.dateISO)}
                        </p>
                        <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">{summaryStr}</p>
                      </div>
                      {isConfirming ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMeasurement(m.id);
                              setConfirmDeleteMeasId(null);
                              onToast('Medida removida.');
                            }}
                            className="rounded-full bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMeasId(null)}
                            aria-label="Cancelar exclusão"
                            className="rounded-full border border-[#F1E0E6] dark:border-[#33272F] p-1 text-[#6C5D64] dark:text-[#B4A3AB]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMeasId(m.id)}
                          aria-label="Excluir medida"
                          className="rounded-lg p-2 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDECF1] hover:text-rose-600 dark:hover:bg-[#351B25] dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: FOTOS (Image 1 Interactive Before/After Slider!) */}
      {subTab === 'fotos' && (
        <div className="space-y-4">
          <div className="editorial-card flex flex-wrap items-center justify-between gap-2 p-3.5">
            <button
              type="button"
              onClick={onToggleHidePhotos}
              aria-pressed={profile.hidePhotos}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F1E0E6] dark:border-[#33272F] px-3 py-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD]"
            >
              {profile.hidePhotos ? (
                <>
                  <Eye className="h-3.5 w-3.5 text-[#E5386B]" />
                  Mostrar fotos
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-[#6C5D64] dark:text-[#B4A3AB]" />
                  Desfocar fotos
                </>
              )}
            </button>

            {photos.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowSlider((v) => !v)}
                aria-pressed={showSlider}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  showSlider
                    ? 'bg-[#E5386B] text-white'
                    : 'bg-[#FDECF1] text-[#C22555] dark:bg-[#351B25] dark:text-[#F78CA9]'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                {showSlider ? 'Fechar comparador' : 'Comparar antes e depois'}
              </button>
            )}
          </div>

          {showSlider && photos.length >= 2 && (
            <BeforeAfterSlider
              photos={photos}
              photoUrls={photoUrls}
              hidePhotos={profile.hidePhotos}
              onClose={() => setShowSlider(false)}
            />
          )}

          {/* Upload Photo Card */}
          <div className="editorial-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
              Adicionar Foto de Progresso
            </h3>
            <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
              Ficam só no seu aparelho, comprimidas automaticamente e sem dados de localização.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {PHOTO_LABELS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={photoLabel === opt.value}
                  onClick={() => setPhotoLabel(opt.value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                    photoLabel === opt.value
                      ? 'border-[#E5386B] bg-[#E5386B] text-white'
                      : 'border-[#F1E0E6] dark:border-[#33272F] text-[#6C5D64] dark:text-[#B4A3AB]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="photo-weight-input"
                  className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  Peso na foto (opcional)
                </label>
                <input
                  id="photo-weight-input"
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={photoWeight}
                  onChange={(e) => setPhotoWeight(e.target.value)}
                  placeholder={`${formatNumBR(stats.currentWeight, 1)} kg`}
                  className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="photo-notes-input"
                  className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
                >
                  Legenda (opcional)
                </label>
                <input
                  id="photo-notes-input"
                  type="text"
                  value={photoNotes}
                  onChange={(e) => setPhotoNotes(e.target.value)}
                  placeholder="Ex: mês 2"
                  className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8790] dark:placeholder:text-[#7F6D76] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
                />
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#E5386B] hover:bg-[#CF285A] disabled:opacity-60 text-white py-2.5 text-sm font-semibold transition-colors"
            >
              <Upload className="h-4 w-4" />
              {isUploadingPhoto ? 'Processando foto...' : 'Escolher Foto'}
            </button>
          </div>

          {/* Photo Gallery */}
          {sortedPhotosDesc.length === 0 ? (
            <div className="editorial-card border-dashed py-8 text-center">
              <Camera className="mx-auto h-7 w-7 text-[#E5386B]/50" />
              <p className="mt-2 text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5]">
                Nenhuma foto adicionada ainda
              </p>
              <p className="mt-0.5 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                Adicione 2 fotos para desbloquear o comparador antes e depois.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {sortedPhotosDesc.map((photo) => {
                const isConfirming = confirmDeletePhotoId === photo.id;
                const src = photoUrls[photo.id];
                return (
                  <div key={photo.id} className="editorial-card overflow-hidden">
                    <div className="aspect-[3/4] w-full overflow-hidden bg-[#FDF7F9] dark:bg-[#261D22]">
                      {src ? (
                        <img
                          src={src}
                          alt={`Foto ${photo.label} de ${formatShortDateBR(photo.dateISO)}`}
                          className={`h-full w-full object-cover transition ${
                            profile.hidePhotos ? 'blur-xl scale-105' : ''
                          }`}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                          Carregando...
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 flex items-start justify-between gap-1">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1A1518] dark:text-[#F8F3F5] capitalize tabular-nums">
                          {photo.label} · {formatShortDateBR(photo.dateISO)}
                        </p>
                        {photo.weightKg && (
                          <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                            {formatNumBR(photo.weightKg, 1)} kg
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePhoto(photo.id);
                                setConfirmDeletePhotoId(null);
                                onToast('Foto excluída.');
                              }}
                              aria-label="Confirmar exclusão da foto"
                              className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                            >
                              Sim
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePhotoId(null)}
                              aria-label="Cancelar exclusão da foto"
                              className="rounded-full border border-[#F1E0E6] dark:border-[#33272F] p-1 text-[#6C5D64] dark:text-[#B4A3AB]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePhotoId(photo.id)}
                            aria-label="Excluir foto"
                            className="rounded-lg p-1.5 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDECF1] hover:text-rose-600 dark:hover:bg-[#351B25] dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
