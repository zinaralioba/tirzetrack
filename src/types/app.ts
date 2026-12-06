export type InjectionSite =
  | 'abdomen_left_top'
  | 'abdomen_right_top'
  | 'abdomen_left_bottom'
  | 'abdomen_right_bottom'
  | 'thigh_left'
  | 'thigh_right'
  | 'arm_left'
  | 'arm_right';

export type ThemePreference = 'light' | 'dark' | 'system';

export type FlowIntensity = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';

export type PhotoLabel = 'frente' | 'lado' | 'costas' | 'outro';

export interface MedicationStockItem {
  id: string;
  brand: string;
  presentationLabel?: string;
  totalBoxMg: number;
  remainingMg: number;
  plannedDoseMg: number;
  expiryDate?: string; // YYYY-MM-DD
  notes?: string;
}

export interface SavedPresentation {
  id: string;
  name: string;
  brand: string;
  totalMg: number;
  totalVolumeMl: number;
  desiredDoseMg: number;
}

export interface UserProfile {
  name: string;
  medicationBrand: string;
  heightCm: number;
  startWeightKg: number;
  goalWeightKg: number;
  defaultDoseMg: number;
  doseIntervalDays: number;
  waterGoalMl: number;
  proteinGoalG: number;
  fiberGoalG: number;
  caloriesGoalKcal: number;
  cycleLengthDays: number;
  periodLengthDays: number;
  showCycleModule: boolean;
  penDosesTotal: number;
  penDosesRemaining: number;
  lastBackupISO?: string;
  changesSinceBackup: number;
  icsSequence: number;
  theme: ThemePreference;
  hidePhotos: boolean;
  onboardingCompleted: boolean;
}

export interface DoseEntry {
  id: string;
  dateISO: string;
  doseMg: number;
  isCustomDose: boolean;
  brand?: string;
  stockItemId?: string;
  syringeUnits?: number;
  site: InjectionSite;
  notes?: string;
}

export interface WeightEntry {
  id: string;
  dateISO: string;
  weightKg: number;
  waistCm?: number;
  hipCm?: number;
  armCm?: number;
  thighCm?: number;
  chestCm?: number;
  bodyFatPercent?: number;
  muscleMassKg?: number;
  visceralFatLevel?: number;
  bodyWaterPercent?: number;
  bmrKcal?: number;
  metabolicAge?: number;
  boneMassKg?: number;
  notes?: string;
}

export interface MeasurementEntry {
  id: string;
  dateISO: string;
  waistCm?: number;
  hipCm?: number;
  armCm?: number;
  thighCm?: number;
  chestCm?: number;
  notes?: string;
}

export interface DailyLog {
  dateKey: string; // YYYY-MM-DD
  waterMl: number;
  proteinG: number;
  fiberG?: number;
  caloriesKcal?: number;
  appetiteLevel: number; // 1 (sem apetite) a 5 (muito apetite)
  satietyLevel: number; // 1 (pouca) a 5 (muita saciedade)
  energyLevel: number; // 1 a 5
  sideEffects: string[];
  sideEffectSeverity: number; // 0 (nenhum) a 3 (forte)
  notes?: string;
}

export interface CycleDayLog {
  dateKey: string; // YYYY-MM-DD
  flow: FlowIntensity;
  symptoms: string[];
  mood: string[];
  notes?: string;
}

export interface ProgressPhoto {
  id: string;
  dateISO: string;
  label: PhotoLabel;
  dataUrl?: string;
  weightKg?: number;
  notes?: string;
}

export interface AppData {
  version: number;
  profile: UserProfile;
  doses: DoseEntry[];
  weights: WeightEntry[];
  measurements: MeasurementEntry[];
  stock: MedicationStockItem[];
  savedPresentations: SavedPresentation[];
  dailyLogs: Record<string, DailyLog>;
  cycleLogs: Record<string, CycleDayLog>;
  photos: ProgressPhoto[];
}

export type AppTab = 'dashboard' | 'doses' | 'progress' | 'cycle' | 'diary' | 'settings';
