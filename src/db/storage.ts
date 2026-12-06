import type {
  AppData,
  CycleDayLog,
  DailyLog,
  DoseEntry,
  FlowIntensity,
  InjectionSite,
  MeasurementEntry,
  MedicationStockItem,
  PhotoLabel,
  ProgressPhoto,
  SavedPresentation,
  ThemePreference,
  UserProfile,
  WeightEntry,
} from '../types/app';
import { toDateKey } from '../utils/calculations';

const DB_NAME = 'tirzetrack_db';
const DB_VERSION = 2;
const STORE_NAME = 'app_state';
const PHOTOS_STORE_NAME = 'photos_store';
const STATE_KEY = 'main';

const VALID_SITES = new Set<InjectionSite>([
  'abdomen_left_top',
  'abdomen_right_top',
  'abdomen_left_bottom',
  'abdomen_right_bottom',
  'thigh_left',
  'thigh_right',
  'arm_left',
  'arm_right',
]);

const VALID_THEMES = new Set<ThemePreference>(['light', 'dark', 'system']);
const VALID_FLOWS = new Set<FlowIntensity>(['none', 'spotting', 'light', 'medium', 'heavy']);
const VALID_PHOTO_LABELS = new Set<PhotoLabel>(['frente', 'lado', 'costas', 'outro']);
const SAFE_DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  medicationBrand: 'Mounjaro',
  heightCm: 165,
  startWeightKg: 80,
  goalWeightKg: 68,
  defaultDoseMg: 2.5,
  doseIntervalDays: 7,
  waterGoalMl: 2500,
  proteinGoalG: 100,
  fiberGoalG: 25,
  caloriesGoalKcal: 0,
  cycleLengthDays: 28,
  periodLengthDays: 5,
  showCycleModule: true,
  penDosesTotal: 4,
  penDosesRemaining: 4,
  changesSinceBackup: 0,
  icsSequence: 0,
  theme: 'system',
  hidePhotos: false,
  onboardingCompleted: false,
};

export function createInitialAppData(): AppData {
  return {
    version: 2,
    profile: { ...DEFAULT_PROFILE },
    doses: [],
    weights: [],
    measurements: [],
    stock: [],
    savedPresentations: [],
    dailyLogs: {},
    cycleLogs: {},
    photos: [],
  };
}

export type LoadAppResult =
  | { status: 'ok'; data: AppData }
  | { status: 'empty'; data: AppData }
  | { status: 'error'; error: string };

export interface StorageHealth {
  persisted: boolean;
  usageBytes: number;
  quotaBytes: number;
}

export interface BackupValidationResult {
  data: AppData;
  photoBlobs: Record<string, Blob>;
  summary: {
    doses: number;
    weights: number;
    measurements: number;
    photos: number;
    dailyDays: number;
    cycleDays: number;
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(PHOTOS_STORE_NAME)) {
        db.createObjectStore(PHOTOS_STORE_NAME);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Falha ao abrir banco de dados local.'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('Banco de dados bloqueado por outra aba aberta.'));
    };
  });

  return dbPromise;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(image\/(?:jpeg|png|webp));base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Erro ao ler imagem.'));
    reader.readAsDataURL(blob);
  });
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeOptionalPositive(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Number(n.toFixed(1));
}

function sanitizeOptionalInteger(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Math.round(n);
}

function isValidIso(val: unknown): val is string {
  if (typeof val !== 'string' || val.length < 8) return false;
  return !Number.isNaN(new Date(val).getTime());
}

function sanitizeProfile(raw: unknown): UserProfile {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const theme = VALID_THEMES.has(obj.theme as ThemePreference)
    ? (obj.theme as ThemePreference)
    : DEFAULT_PROFILE.theme;

  const penTotal = Math.round(clampNumber(obj.penDosesTotal, 1, 20, DEFAULT_PROFILE.penDosesTotal));
  const penRemaining = Math.round(
    clampNumber(obj.penDosesRemaining, 0, penTotal, Math.min(penTotal, DEFAULT_PROFILE.penDosesRemaining))
  );

  return {
    name: typeof obj.name === 'string' ? obj.name.slice(0, 80) : '',
    medicationBrand:
      typeof obj.medicationBrand === 'string' && obj.medicationBrand.trim()
        ? obj.medicationBrand.trim().slice(0, 60)
        : DEFAULT_PROFILE.medicationBrand,
    heightCm: Math.round(clampNumber(obj.heightCm, 100, 230, DEFAULT_PROFILE.heightCm)),
    startWeightKg: Number(clampNumber(obj.startWeightKg, 20, 350, DEFAULT_PROFILE.startWeightKg).toFixed(1)),
    goalWeightKg: Number(clampNumber(obj.goalWeightKg, 20, 350, DEFAULT_PROFILE.goalWeightKg).toFixed(1)),
    defaultDoseMg: Number(clampNumber(obj.defaultDoseMg, 0.1, 50, DEFAULT_PROFILE.defaultDoseMg).toFixed(2)),
    doseIntervalDays: Math.round(clampNumber(obj.doseIntervalDays, 1, 30, DEFAULT_PROFILE.doseIntervalDays)),
    waterGoalMl: Math.round(clampNumber(obj.waterGoalMl, 500, 8000, DEFAULT_PROFILE.waterGoalMl)),
    proteinGoalG: Math.round(clampNumber(obj.proteinGoalG, 20, 350, DEFAULT_PROFILE.proteinGoalG)),
    fiberGoalG: Math.round(clampNumber(obj.fiberGoalG, 5, 100, DEFAULT_PROFILE.fiberGoalG)),
    caloriesGoalKcal: Math.round(clampNumber(obj.caloriesGoalKcal, 0, 5000, DEFAULT_PROFILE.caloriesGoalKcal)),
    cycleLengthDays: Math.round(clampNumber(obj.cycleLengthDays, 18, 60, DEFAULT_PROFILE.cycleLengthDays)),
    periodLengthDays: Math.round(clampNumber(obj.periodLengthDays, 2, 10, DEFAULT_PROFILE.periodLengthDays)),
    showCycleModule: typeof obj.showCycleModule === 'boolean' ? obj.showCycleModule : true,
    penDosesTotal: penTotal,
    penDosesRemaining: penRemaining,
    lastBackupISO: isValidIso(obj.lastBackupISO) ? obj.lastBackupISO : undefined,
    changesSinceBackup: Math.max(0, Math.round(clampNumber(obj.changesSinceBackup, 0, 100000, 0))),
    icsSequence: Math.max(0, Math.round(clampNumber(obj.icsSequence, 0, 100000, 0))),
    theme,
    hidePhotos: Boolean(obj.hidePhotos),
    onboardingCompleted: Boolean(obj.onboardingCompleted),
  };
}

function normalizeLoadedAppData(raw: Partial<AppData>): AppData {
  const base = createInitialAppData();
  return {
    ...base,
    version: 2,
    profile: sanitizeProfile(raw.profile),
    doses: Array.isArray(raw.doses) ? raw.doses : [],
    weights: Array.isArray(raw.weights) ? raw.weights : [],
    measurements: Array.isArray(raw.measurements) ? raw.measurements : [],
    stock: Array.isArray(raw.stock) ? raw.stock : [],
    savedPresentations: Array.isArray(raw.savedPresentations) ? raw.savedPresentations : [],
    dailyLogs: raw.dailyLogs && typeof raw.dailyLogs === 'object' ? raw.dailyLogs : {},
    cycleLogs: raw.cycleLogs && typeof raw.cycleLogs === 'object' ? raw.cycleLogs : {},
    photos: Array.isArray(raw.photos) ? raw.photos : [],
  };
}

export async function savePhotoBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTOS_STORE_NAME, 'readwrite');
    tx.objectStore(PHOTOS_STORE_NAME).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao salvar foto no armazenamento local.'));
    tx.onabort = () => reject(tx.error ?? new Error('Gravação da foto cancelada (espaço insuficiente?).'));
  });
}

export async function deletePhotoBlob(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTOS_STORE_NAME, 'readwrite');
    tx.objectStore(PHOTOS_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao remover foto.'));
    tx.onabort = () => reject(tx.error ?? new Error('Remoção da foto abortada.'));
  });
}

export async function loadAllPhotoBlobs(): Promise<Record<string, Blob>> {
  const db = await openDatabase();
  return await new Promise<Record<string, Blob>>((resolve, reject) => {
    const tx = db.transaction(PHOTOS_STORE_NAME, 'readonly');
    const store = tx.objectStore(PHOTOS_STORE_NAME);
    const result: Record<string, Blob> = {};
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        if (typeof cursor.key === 'string' && cursor.value instanceof Blob) {
          result[cursor.key] = cursor.value;
        }
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao carregar fotos.'));
  });
}

export async function loadAppData(): Promise<LoadAppResult> {
  try {
    const db = await openDatabase();
    const raw = await new Promise<Partial<AppData> | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
      req.onsuccess = () => resolve(req.result as Partial<AppData> | undefined);
      req.onerror = () => reject(req.error ?? new Error('Erro ao ler registros locais.'));
    });

    if (!raw) {
      return { status: 'empty', data: createInitialAppData() };
    }

    const normalized = normalizeLoadedAppData(raw);

    // Migrate legacy v1 inline base64 photos into photos_store as Blobs
    let migrated = false;
    const cleanedPhotos: ProgressPhoto[] = [];
    for (const p of normalized.photos) {
      if (p.dataUrl && SAFE_DATA_URL_RE.test(p.dataUrl)) {
        try {
          const blob = dataUrlToBlob(p.dataUrl);
          await savePhotoBlob(p.id, blob);
          migrated = true;
        } catch {
          // Keep metadata even if blob migration fails
        }
      }
      const { dataUrl: _omitted, ...metaOnly } = p;
      void _omitted;
      cleanedPhotos.push(metaOnly);
    }

    const finalData: AppData = { ...normalized, photos: cleanedPhotos };
    if (migrated) {
      await saveAppData(finalData);
    }

    return { status: 'ok', data: finalData };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Não foi possível acessar o armazenamento local.';
    return { status: 'error', error: message };
  }
}

export function saveAppData(data: AppData): Promise<void> {
  const strippedData: AppData = {
    ...data,
    version: 2,
    photos: data.photos.map(({ dataUrl: _omitted, ...meta }) => {
      void _omitted;
      return meta;
    }),
  };

  const nextTask = writeQueue.then(async () => {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(strippedData, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erro ao salvar dados locais.'));
      tx.onabort = () => {
        const err = tx.error;
        if (err && err.name === 'QuotaExceededError') {
          reject(new Error('Espaço de armazenamento do navegador cheio. Exclua fotos antigas ou faça backup.'));
        } else {
          reject(err ?? new Error('Gravação interrompida pelo navegador.'));
        }
      };
    });
  });

  // Keep queue chain alive even if one write rejects
  writeQueue = nextTask.catch(() => undefined);
  return nextTask;
}

export async function clearAppData(): Promise<void> {
  const db = await openDatabase();
  const fresh = createInitialAppData();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, PHOTOS_STORE_NAME], 'readwrite');
    tx.objectStore(STORE_NAME).put(fresh, STATE_KEY);
    tx.objectStore(PHOTOS_STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao limpar dados locais.'));
    tx.onabort = () => reject(tx.error ?? new Error('Limpeza cancelada.'));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported browsers
  }
  return false;
}

export async function getStorageHealth(): Promise<StorageHealth | null> {
  try {
    if (!navigator.storage || typeof navigator.storage.estimate !== 'function') {
      return null;
    }
    const [est, persisted] = await Promise.all([
      navigator.storage.estimate(),
      typeof navigator.storage.persisted === 'function'
        ? navigator.storage.persisted()
        : Promise.resolve(false),
    ]);
    return {
      persisted,
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}

/**
 * Compresses an image file to a stripped JPEG Blob (removing EXIF/GPS) for photos_store.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1080,
  quality = 0.78
): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('A imagem é muito grande (máximo 25 MB).');
  }

  let source: ImageBitmap | HTMLImageElement;
  let width = 0;
  let height = 0;
  let tempUrl: string | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
    } else {
      tempUrl = URL.createObjectURL(file);
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Formato de imagem não suportado pelo navegador.'));
        img.src = tempUrl!;
      });
      source = image;
      width = image.naturalWidth || image.width;
      height = image.naturalHeight || image.height;
    }

    if (width <= 0 || height <= 0) {
      throw new Error('A imagem selecionada não possui dimensões válidas.');
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível processar a imagem neste navegador.');
    }

    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
    if ('close' in source && typeof source.close === 'function') {
      source.close();
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    });
    if (!blob) {
      throw new Error('Falha ao comprimir a foto selecionada.');
    }
    return blob;
  } finally {
    if (tempUrl) {
      URL.revokeObjectURL(tempUrl);
    }
  }
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function exportAppDataAsJson(
  data: AppData,
  includePhotos: boolean
): Promise<'shared' | 'downloaded'> {
  let photosForExport: ProgressPhoto[] = [];

  if (includePhotos && data.photos.length > 0) {
    const blobs = await loadAllPhotoBlobs();
    photosForExport = await Promise.all(
      data.photos.map(async (photo) => {
        const blob = blobs[photo.id];
        if (!blob) return photo;
        const dataUrl = await blobToDataUrl(blob);
        return { ...photo, dataUrl };
      })
    );
  }

  const payload: AppData = {
    ...data,
    version: 2,
    photos: photosForExport,
  };

  const jsonString = includePhotos ? JSON.stringify(payload) : JSON.stringify(payload, null, 2);
  const todayLocal = toDateKey(new Date());
  const filename = `tirzetrack-copia-${todayLocal}${includePhotos ? '-completa' : '-leve'}.json`;
  const blob = new Blob([jsonString], { type: 'application/json' });

  // Try native Web Share API on mobile so user can send directly to iCloud/Drive/WhatsApp
  try {
    if (typeof File !== 'undefined' && navigator.share && navigator.canShare) {
      const file = new File([blob], filename, { type: 'application/json' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Cópia de segurança TirzeTrack',
          text: 'Guarde este arquivo em um local seguro (iCloud, Google Drive ou Mensagens Salvas).',
        });
        return 'shared';
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Fall through to standard download
  }

  triggerFileDownload(blob, filename);
  return 'downloaded';
}

function escapeCsvCell(val: unknown): string {
  let str = val === undefined || val === null ? '' : String(val);
  str = str.replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportCsvSummary(data: AppData): void {
  const lines: string[] = [
    ['tipo', 'data', 'valor_principal', 'detalhe_1', 'detalhe_2', 'notas']
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const dose of data.doses) {
    lines.push(
      [
        'dose',
        dose.dateISO,
        `${dose.doseMg} mg`,
        dose.brand ?? data.profile.medicationBrand,
        dose.site,
        dose.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const w of data.weights) {
    const measParts = [
      w.waistCm !== undefined ? `cintura:${w.waistCm}cm` : '',
      w.hipCm !== undefined ? `quadril:${w.hipCm}cm` : '',
      w.armCm !== undefined ? `braco:${w.armCm}cm` : '',
      w.thighCm !== undefined ? `coxa:${w.thighCm}cm` : '',
      w.chestCm !== undefined ? `torax:${w.chestCm}cm` : '',
    ].filter(Boolean);

    const bioParts = [
      w.bodyFatPercent !== undefined ? `gordura:${w.bodyFatPercent}%` : '',
      w.muscleMassKg !== undefined ? `musculo:${w.muscleMassKg}kg` : '',
      w.visceralFatLevel !== undefined ? `visceral:${w.visceralFatLevel}` : '',
      w.bodyWaterPercent !== undefined ? `agua:${w.bodyWaterPercent}%` : '',
      w.bmrKcal !== undefined ? `tmb:${w.bmrKcal}kcal` : '',
      w.metabolicAge !== undefined ? `idade_metabolica:${w.metabolicAge}anos` : '',
      w.boneMassKg !== undefined ? `massa_ossea:${w.boneMassKg}kg` : '',
    ].filter(Boolean);

    lines.push(
      [
        'peso',
        w.dateISO,
        `${w.weightKg} kg`,
        measParts.join(' | '),
        bioParts.join(' | '),
        w.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const m of data.measurements) {
    const parts = [
      m.waistCm ? `cintura:${m.waistCm}` : '',
      m.hipCm ? `quadril:${m.hipCm}` : '',
      m.armCm ? `braco:${m.armCm}` : '',
      m.thighCm ? `coxa:${m.thighCm}` : '',
      m.chestCm ? `torax:${m.chestCm}` : '',
    ].filter(Boolean);
    lines.push(
      ['medidas', m.dateISO, parts.join(' | '), '', '', m.notes ?? '']
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const todayLocal = toDateKey(new Date());
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerFileDownload(blob, `tirzetrack-planilha-${todayLocal}.csv`);
}

export function parseAndValidateBackupJson(rawText: string): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo selecionado não é uma cópia de segurança válida.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Estrutura da cópia de segurança inválida.');
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj.profile || typeof obj.profile !== 'object' || Array.isArray(obj.profile)) {
    throw new Error('Arquivo incompatível com o TirzeTrack (perfil ausente).');
  }

  const profile = sanitizeProfile(obj.profile);
  profile.onboardingCompleted = true;

  const doses: DoseEntry[] = [];
  if (Array.isArray(obj.doses)) {
    for (const item of obj.doses) {
      if (!item || typeof item !== 'object') continue;
      const d = item as Record<string, unknown>;
      const doseMg = Number(d.doseMg);
      if (
        typeof d.id === 'string' &&
        isValidIso(d.dateISO) &&
        Number.isFinite(doseMg) &&
        doseMg > 0 &&
        doseMg <= 50 &&
        VALID_SITES.has(d.site as InjectionSite)
      ) {
        doses.push({
          id: d.id,
          dateISO: d.dateISO,
          doseMg: Number(doseMg.toFixed(2)),
          isCustomDose: Boolean(d.isCustomDose),
          brand: typeof d.brand === 'string' && d.brand.trim() ? d.brand.trim().slice(0, 60) : undefined,
          stockItemId: typeof d.stockItemId === 'string' ? d.stockItemId : undefined,
          syringeUnits: sanitizeOptionalPositive(d.syringeUnits, 0.1, 200),
          site: d.site as InjectionSite,
          notes: typeof d.notes === 'string' && d.notes.trim() ? d.notes.trim().slice(0, 500) : undefined,
        });
      }
    }
  }

  const weights: WeightEntry[] = [];
  if (Array.isArray(obj.weights)) {
    for (const item of obj.weights) {
      if (!item || typeof item !== 'object') continue;
      const w = item as Record<string, unknown>;
      const weightKg = Number(w.weightKg);
      if (
        typeof w.id === 'string' &&
        isValidIso(w.dateISO) &&
        Number.isFinite(weightKg) &&
        weightKg >= 20 &&
        weightKg <= 350
      ) {
        weights.push({
          id: w.id,
          dateISO: w.dateISO,
          weightKg: Number(weightKg.toFixed(1)),
          waistCm: sanitizeOptionalPositive(w.waistCm, 30, 250),
          hipCm: sanitizeOptionalPositive(w.hipCm, 30, 250),
          armCm: sanitizeOptionalPositive(w.armCm, 10, 100),
          thighCm: sanitizeOptionalPositive(w.thighCm, 20, 150),
          chestCm: sanitizeOptionalPositive(w.chestCm, 40, 250),
          bodyFatPercent: sanitizeOptionalPositive(w.bodyFatPercent, 2, 75),
          muscleMassKg: sanitizeOptionalPositive(w.muscleMassKg, 10, 120),
          visceralFatLevel: sanitizeOptionalPositive(w.visceralFatLevel, 1, 59),
          bodyWaterPercent: sanitizeOptionalPositive(w.bodyWaterPercent, 20, 85),
          bmrKcal: sanitizeOptionalInteger(w.bmrKcal, 500, 5000),
          metabolicAge: sanitizeOptionalInteger(w.metabolicAge, 10, 110),
          boneMassKg: sanitizeOptionalPositive(w.boneMassKg, 0.5, 10),
          notes: typeof w.notes === 'string' && w.notes.trim() ? w.notes.trim().slice(0, 500) : undefined,
        });
      }
    }
  }

  const measurements: MeasurementEntry[] = [];
  if (Array.isArray(obj.measurements)) {
    for (const item of obj.measurements) {
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      if (typeof m.id === 'string' && isValidIso(m.dateISO)) {
        const entry: MeasurementEntry = {
          id: m.id,
          dateISO: m.dateISO,
          waistCm: sanitizeOptionalPositive(m.waistCm, 30, 250),
          hipCm: sanitizeOptionalPositive(m.hipCm, 30, 250),
          armCm: sanitizeOptionalPositive(m.armCm, 10, 100),
          thighCm: sanitizeOptionalPositive(m.thighCm, 20, 150),
          chestCm: sanitizeOptionalPositive(m.chestCm, 40, 250),
          notes: typeof m.notes === 'string' && m.notes.trim() ? m.notes.trim().slice(0, 500) : undefined,
        };
        if (entry.waistCm || entry.hipCm || entry.armCm || entry.thighCm || entry.chestCm) {
          measurements.push(entry);
        }
      }
    }
  }

  const dailyLogs: Record<string, DailyLog> = {};
  if (obj.dailyLogs && typeof obj.dailyLogs === 'object' && !Array.isArray(obj.dailyLogs)) {
    for (const [key, val] of Object.entries(obj.dailyLogs as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key) || !SAFE_DATE_KEY_RE.test(key) || !val || typeof val !== 'object') {
        continue;
      }
      const l = val as Record<string, unknown>;
      dailyLogs[key] = {
        dateKey: key,
        waterMl: Math.round(clampNumber(l.waterMl, 0, 15000, 0)),
        proteinG: Math.round(clampNumber(l.proteinG, 0, 600, 0)),
        fiberG: l.fiberG !== undefined ? Math.round(clampNumber(l.fiberG, 0, 200, 0)) : undefined,
        caloriesKcal:
          l.caloriesKcal !== undefined
            ? Math.round(clampNumber(l.caloriesKcal, 0, 10000, 0))
            : undefined,
        appetiteLevel: Math.round(clampNumber(l.appetiteLevel, 1, 5, 3)),
        satietyLevel: Math.round(clampNumber(l.satietyLevel, 1, 5, 3)),
        energyLevel: Math.round(clampNumber(l.energyLevel, 1, 5, 3)),
        sideEffects: Array.isArray(l.sideEffects)
          ? l.sideEffects.filter((s): s is string => typeof s === 'string').slice(0, 20)
          : [],
        sideEffectSeverity: Math.round(clampNumber(l.sideEffectSeverity, 0, 3, 0)),
        notes: typeof l.notes === 'string' && l.notes.trim() ? l.notes.trim().slice(0, 1000) : undefined,
      };
    }
  }

  const cycleLogs: Record<string, CycleDayLog> = {};
  if (obj.cycleLogs && typeof obj.cycleLogs === 'object' && !Array.isArray(obj.cycleLogs)) {
    for (const [key, val] of Object.entries(obj.cycleLogs as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key) || !SAFE_DATE_KEY_RE.test(key) || !val || typeof val !== 'object') {
        continue;
      }
      const c = val as Record<string, unknown>;
      const flow = VALID_FLOWS.has(c.flow as FlowIntensity) ? (c.flow as FlowIntensity) : 'none';
      cycleLogs[key] = {
        dateKey: key,
        flow,
        symptoms: Array.isArray(c.symptoms)
          ? c.symptoms.filter((s): s is string => typeof s === 'string').slice(0, 20)
          : [],
        mood: Array.isArray(c.mood)
          ? c.mood.filter((m): m is string => typeof m === 'string').slice(0, 20)
          : [],
        notes: typeof c.notes === 'string' && c.notes.trim() ? c.notes.trim().slice(0, 1000) : undefined,
      };
    }
  }

  const photos: ProgressPhoto[] = [];
  const photoBlobs: Record<string, Blob> = {};
  if (Array.isArray(obj.photos)) {
    for (const item of obj.photos) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      if (
        typeof p.id === 'string' &&
        isValidIso(p.dateISO) &&
        typeof p.dataUrl === 'string' &&
        SAFE_DATA_URL_RE.test(p.dataUrl)
      ) {
        try {
          photoBlobs[p.id] = dataUrlToBlob(p.dataUrl);
          photos.push({
            id: p.id,
            dateISO: p.dateISO,
            label: VALID_PHOTO_LABELS.has(p.label as PhotoLabel) ? (p.label as PhotoLabel) : 'outro',
            weightKg: sanitizeOptionalPositive(p.weightKg, 20, 350),
            notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim().slice(0, 500) : undefined,
          });
        } catch {
          // Skip invalid base64 payload
        }
      }
    }
  }

  const stock: MedicationStockItem[] = [];
  if (Array.isArray(obj.stock)) {
    for (const item of obj.stock) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Record<string, unknown>;
      const totalBoxMg = Number(s.totalBoxMg);
      const remainingMg = Number(s.remainingMg);
      const plannedDoseMg = Number(s.plannedDoseMg);
      if (
        typeof s.id === 'string' &&
        typeof s.brand === 'string' &&
        s.brand.trim() &&
        Number.isFinite(totalBoxMg) &&
        totalBoxMg > 0 &&
        Number.isFinite(remainingMg) &&
        remainingMg >= 0 &&
        Number.isFinite(plannedDoseMg) &&
        plannedDoseMg > 0
      ) {
        stock.push({
          id: s.id,
          brand: s.brand.trim().slice(0, 60),
          presentationLabel:
            typeof s.presentationLabel === 'string' && s.presentationLabel.trim()
              ? s.presentationLabel.trim().slice(0, 80)
              : undefined,
          totalBoxMg: Number(totalBoxMg.toFixed(2)),
          remainingMg: Number(Math.min(totalBoxMg * 2, remainingMg).toFixed(2)),
          plannedDoseMg: Number(plannedDoseMg.toFixed(2)),
          expiryDate:
            typeof s.expiryDate === 'string' && SAFE_DATE_KEY_RE.test(s.expiryDate)
              ? s.expiryDate
              : undefined,
          notes: typeof s.notes === 'string' && s.notes.trim() ? s.notes.trim().slice(0, 300) : undefined,
        });
      }
    }
  }

  const savedPresentations: SavedPresentation[] = [];
  if (Array.isArray(obj.savedPresentations)) {
    for (const item of obj.savedPresentations) {
      if (!item || typeof item !== 'object') continue;
      const sp = item as Record<string, unknown>;
      const totalMg = Number(sp.totalMg);
      const totalVolumeMl = Number(sp.totalVolumeMl);
      const desiredDoseMg = Number(sp.desiredDoseMg);
      if (
        typeof sp.id === 'string' &&
        typeof sp.name === 'string' &&
        sp.name.trim() &&
        Number.isFinite(totalMg) &&
        totalMg > 0 &&
        Number.isFinite(totalVolumeMl) &&
        totalVolumeMl > 0 &&
        Number.isFinite(desiredDoseMg) &&
        desiredDoseMg > 0
      ) {
        savedPresentations.push({
          id: sp.id,
          name: sp.name.trim().slice(0, 80),
          brand: typeof sp.brand === 'string' && sp.brand.trim() ? sp.brand.trim().slice(0, 60) : 'Tirzepatida',
          totalMg: Number(totalMg.toFixed(2)),
          totalVolumeMl: Number(totalVolumeMl.toFixed(2)),
          desiredDoseMg: Number(desiredDoseMg.toFixed(2)),
        });
      }
    }
  }

  const data: AppData = {
    version: 2,
    profile,
    doses,
    weights,
    measurements,
    stock,
    savedPresentations,
    dailyLogs,
    cycleLogs,
    photos,
  };

  return {
    data,
    photoBlobs,
    summary: {
      doses: doses.length,
      weights: weights.length,
      measurements: measurements.length,
      photos: photos.length,
      dailyDays: Object.keys(dailyLogs).length,
      cycleDays: Object.keys(cycleLogs).length,
    },
  };
}

export function mergeAppData(current: AppData, incoming: AppData): AppData {
  const mergeById = <T extends { id: string }>(base: T[], extra: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of base) map.set(item.id, item);
    for (const item of extra) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values());
  };

  return {
    version: 2,
    profile: { ...current.profile, onboardingCompleted: true },
    doses: mergeById(current.doses, incoming.doses),
    weights: mergeById(current.weights, incoming.weights),
    measurements: mergeById(current.measurements, incoming.measurements),
    stock: mergeById(current.stock, incoming.stock),
    savedPresentations: mergeById(current.savedPresentations, incoming.savedPresentations),
    dailyLogs: { ...incoming.dailyLogs, ...current.dailyLogs },
    cycleLogs: { ...incoming.cycleLogs, ...current.cycleLogs },
    photos: mergeById(current.photos, incoming.photos),
  };
}

export async function exportEmergencyRawBackup(): Promise<void> {
  const db = await openDatabase();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const blob = new Blob([JSON.stringify(raw ?? {}, null, 2)], { type: 'application/json' });
  triggerFileDownload(blob, `tirzetrack-emergencia-${toDateKey(new Date())}.json`);
}
