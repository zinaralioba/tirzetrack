import type {
  CycleDayLog,
  DoseEntry,
  InjectionSite,
  MedicationStockItem,
  WeightEntry,
} from '../types/app';

export const STANDARD_DOSES_MG = [2.5, 5, 7.5, 10, 12.5, 15] as const;

export const MEDICATION_BRAND_GROUPS: Array<{
  group: string;
  items: Array<{ name: string; subtitle: string }>;
}> = [
  {
    group: 'Canetas',
    items: [
      { name: 'Mounjaro', subtitle: 'tirzepatida' },
      { name: 'Zepbound', subtitle: 'tirzepatida' },
    ],
  },
  {
    group: 'Genéricos e Manipulados',
    items: [
      { name: 'Tirzepatida Manipulada', subtitle: 'frasco / seringa' },
      { name: 'Lipoless', subtitle: 'tirzepatida' },
      { name: 'TG', subtitle: 'tirzepatida' },
    ],
  },
];

export function formatNumBR(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0';
  return value.toFixed(decimals).replace('.', ',');
}

export function getDoseColor(doseMg: number): string {
  if (doseMg <= 2.5) return '#E5386B';
  if (doseMg <= 5) return '#D13278';
  if (doseMg <= 7.5) return '#B53B96';
  if (doseMg <= 10) return '#9346B5';
  if (doseMg <= 12.5) return '#7E47BF';
  return '#6A3FA8';
}

export interface SyringeCalcResult {
  concentrationMgPerMl: number;
  volumeMl: number;
  units1mlSyringe: number; // U-100: 1 mL = 100 UI
  dosesPerContainer: number;
  fullDosesPerContainer: number;
  durationDays: number;
  exceeds1ml: boolean;
  verySmallVolume: boolean;
}

export function calculateSyringeFractionation(
  totalMg: number,
  totalVolumeMl: number,
  desiredDoseMg: number,
  intervalDays = 7
): SyringeCalcResult | null {
  if (
    !Number.isFinite(totalMg) ||
    !Number.isFinite(totalVolumeMl) ||
    !Number.isFinite(desiredDoseMg) ||
    totalMg <= 0 ||
    totalVolumeMl <= 0 ||
    desiredDoseMg <= 0
  ) {
    return null;
  }

  const concentrationMgPerMl = totalMg / totalVolumeMl;
  const volumeMl = desiredDoseMg / concentrationMgPerMl;
  const units1mlSyringe = volumeMl * 100;
  const dosesPerContainer = totalMg / desiredDoseMg;
  const fullDosesPerContainer = Math.floor(dosesPerContainer + 1e-9);
  const safeInterval = Math.max(1, Math.round(intervalDays || 7));

  return {
    concentrationMgPerMl: Number(concentrationMgPerMl.toFixed(2)),
    volumeMl: Number(volumeMl.toFixed(3)),
    units1mlSyringe: Number(units1mlSyringe.toFixed(1)),
    dosesPerContainer: Number(dosesPerContainer.toFixed(1)),
    fullDosesPerContainer,
    durationDays: Math.round(fullDosesPerContainer * safeInterval),
    exceeds1ml: volumeMl > 1.0001,
    verySmallVolume: units1mlSyringe < 5,
  };
}

export interface StockDoseStats {
  remainingDosesExact: number;
  remainingFullDoses: number;
  totalDosesPlanned: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
}

export function computeStockItemDoses(
  item: MedicationStockItem,
  todayKey: string,
  fallbackDoseMg = 2.5
): StockDoseStats {
  const effectiveDose =
    Number.isFinite(item.plannedDoseMg) && item.plannedDoseMg > 0
      ? item.plannedDoseMg
      : fallbackDoseMg > 0
        ? fallbackDoseMg
        : 2.5;

  const remainingDosesExact = Number(Math.max(0, item.remainingMg / effectiveDose).toFixed(1));
  const remainingFullDoses = Math.floor(Math.max(0, item.remainingMg / effectiveDose) + 1e-9);
  const totalDosesPlanned = Math.floor(Math.max(0, item.totalBoxMg / effectiveDose) + 1e-9);

  let isExpired = false;
  let isExpiringSoon = false;
  if (item.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate)) {
    const daysUntil = diffDaysBetweenKeys(todayKey, item.expiryDate);
    isExpired = daysUntil < 0;
    isExpiringSoon = daysUntil >= 0 && daysUntil <= 30;
  }

  return {
    remainingDosesExact,
    remainingFullDoses,
    totalDosesPlanned,
    isExpired,
    isExpiringSoon,
  };
}

export const INJECTION_SITE_LABELS: Record<InjectionSite, { label: string; short: string; group: string }> = {
  abdomen_left_top: { label: 'Abdômen Superior Esquerdo', short: 'Abd. Sup. Esq.', group: 'Abdômen' },
  abdomen_right_top: { label: 'Abdômen Superior Direito', short: 'Abd. Sup. Dir.', group: 'Abdômen' },
  abdomen_left_bottom: { label: 'Abdômen Inferior Esquerdo', short: 'Abd. Inf. Esq.', group: 'Abdômen' },
  abdomen_right_bottom: { label: 'Abdômen Inferior Direito', short: 'Abd. Inf. Dir.', group: 'Abdômen' },
  thigh_left: { label: 'Coxa Esquerda', short: 'Coxa Esq.', group: 'Coxas' },
  thigh_right: { label: 'Coxa Direita', short: 'Coxa Dir.', group: 'Coxas' },
  arm_left: { label: 'Braço Esquerdo', short: 'Braço Esq.', group: 'Braços' },
  arm_right: { label: 'Braço Direito', short: 'Braço Dir.', group: 'Braços' },
};

const SITE_ROTATION_ORDER: InjectionSite[] = [
  'abdomen_right_top',
  'abdomen_left_top',
  'abdomen_right_bottom',
  'abdomen_left_bottom',
  'thigh_right',
  'thigh_left',
  'arm_right',
  'arm_left',
];

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return toDateKey(dt);
}

export function diffDaysBetweenKeys(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey).getTime();
  const b = parseDateKey(toKey).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatShortDateBR(isoOrKey: string): string {
  const d = isoOrKey.length === 10 ? parseDateKey(isoOrKey) : new Date(isoOrKey);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function formatDateTimeBR(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Tirzepatide 1-compartment subcutaneous Bateman pharmacokinetic approximation:
 * - Half-life ~ 5 days (120 hours) -> ke = ln(2) / 120 ≈ 0.005776 h^-1
 * - Absorption rate ka ≈ 0.085 h^-1 (peaks around ~24-34h)
 * - Subcutaneous bioavailability F ≈ 0.80 (no artificial normalization overshoot)
 */
const KE = Math.LN2 / 120;
const KA = 0.085;
const BIOAVAILABILITY = 0.8;

export function estimateActiveLevelAt(doses: DoseEntry[], targetTimeMs: number): number {
  let total = 0;
  for (const dose of doses) {
    const doseTimeMs = new Date(dose.dateISO).getTime();
    if (Number.isNaN(doseTimeMs)) continue;
    const dtHours = (targetTimeMs - doseTimeMs) / (1000 * 60 * 60);
    if (dtHours < 0 || dtHours > 24 * 45) continue;
    const fraction =
      BIOAVAILABILITY * (KA / (KA - KE)) * (Math.exp(-KE * dtHours) - Math.exp(-KA * dtHours));
    if (fraction > 0) {
      total += dose.doseMg * fraction;
    }
  }
  return Number(Math.max(0, total).toFixed(2));
}

export interface CurvePoint {
  timeMs: number;
  label: string;
  levelMg: number;
  isFuture: boolean;
}

export function buildPharmacokineticCurve(
  doses: DoseEntry[],
  nowMs: number,
  daysBack = 14,
  daysForward = 7
): CurvePoint[] {
  const points: CurvePoint[] = [];
  const stepHours = 6;
  const totalHoursBack = daysBack * 24;
  const totalHoursForward = daysForward * 24;

  for (let h = -totalHoursBack; h <= totalHoursForward; h += stepHours) {
    const t = nowMs + h * 60 * 60 * 1000;
    const d = new Date(t);
    points.push({
      timeMs: t,
      label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      levelMg: estimateActiveLevelAt(doses, t),
      isFuture: h > 0,
    });
  }
  return points;
}

export interface NextDoseInfo {
  hasPreviousDose: boolean;
  lastDose: DoseEntry | null;
  nextDoseDate: Date | null;
  daysRemaining: number;
  hoursRemaining: number;
  minutesRemaining: number;
  isOverdue: boolean;
  isDueToday: boolean;
  suggestedSite: InjectionSite;
}

export function getNextDoseInfo(
  doses: DoseEntry[],
  intervalDays: number,
  nowMs: number
): NextDoseInfo {
  const safeInterval = Math.max(1, Math.min(30, Math.round(Number(intervalDays) || 7)));

  // Only consider doses already applied (<= nowMs) so future planned entries don't hijack lastDose
  const pastDoses = doses
    .filter((d) => {
      const t = new Date(d.dateISO).getTime();
      return !Number.isNaN(t) && t <= nowMs;
    })
    .sort((a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime());

  const lastDose = pastDoses[0] ?? null;

  if (!lastDose) {
    return {
      hasPreviousDose: false,
      lastDose: null,
      nextDoseDate: null,
      daysRemaining: 0,
      hoursRemaining: 0,
      minutesRemaining: 0,
      isOverdue: false,
      isDueToday: true,
      suggestedSite: SITE_ROTATION_ORDER[0],
    };
  }

  // Add calendar days to preserve local clock across DST transitions
  const nextDoseDate = new Date(lastDose.dateISO);
  nextDoseDate.setDate(nextDoseDate.getDate() + safeInterval);

  const diffMs = nextDoseDate.getTime() - nowMs;
  const isOverdue = diffMs < 0;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  const totalRoundedHours = Math.round(absMinutes / 60);
  const daysRemaining = Math.floor(totalRoundedHours / 24);
  const hoursRemaining = totalRoundedHours % 24;
  const minutesRemaining = absMinutes % 60;

  const todayKey = toDateKey(new Date(nowMs));
  const nextKey = toDateKey(nextDoseDate);
  const isDueToday = todayKey === nextKey;

  const idx = SITE_ROTATION_ORDER.indexOf(lastDose.site);
  const suggestedSite =
    idx >= 0 ? SITE_ROTATION_ORDER[(idx + 1) % SITE_ROTATION_ORDER.length] : SITE_ROTATION_ORDER[0];

  return {
    hasPreviousDose: true,
    lastDose,
    nextDoseDate,
    daysRemaining,
    hoursRemaining,
    minutesRemaining,
    isOverdue,
    isDueToday,
    suggestedSite,
  };
}

export function formatCountdownShort(info: NextDoseInfo): string {
  if (info.daysRemaining > 0) {
    return info.hoursRemaining > 0
      ? `${info.daysRemaining}d ${info.hoursRemaining}h`
      : `${info.daysRemaining}d`;
  }
  if (info.hoursRemaining > 0) {
    return `${info.hoursRemaining}h`;
  }
  if (info.minutesRemaining > 0) {
    return `${info.minutesRemaining} min`;
  }
  return 'agora';
}

function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = chunks.length === 0 ? 75 : 74; // continuation lines have a leading space
    if (currentBytes + chBytes > limit) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) chunks.push(current);
  return chunks.join('\r\n ');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadDoseCalendarICS(
  nextDate: Date,
  doseMg: number,
  intervalDays: number,
  suggestedSiteLabel: string,
  sequence = 0
): void {
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatLocalICS = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(
      d.getMinutes()
    )}00`;
  const formatUtcICS = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  const safeInterval = Math.max(1, Math.min(30, Math.round(intervalDays || 7)));
  const endDate = new Date(nextDate.getTime() + 15 * 60 * 1000);
  const appUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/?action=log-dose`
      : 'https://tirzetrack.local/?action=log-dose';

  const summary = escapeIcsText(`Aplicação de Tirzepatida (${doseMg} mg)`);
  const description = escapeIcsText(
    `Lembrete recorrente de aplicação (${doseMg} mg) do TirzeTrack. Próximo local sugerido: ${suggestedSiteLabel}. Abra o app para registrar: ${appUrl}`
  );

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TirzeTrack//Acompanhamento Tirzepatida//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-TIMEZONE:${tz}`,
    'BEGIN:VEVENT',
    'UID:tirzetrack-dose-schedule@tirzetrack.app',
    `SEQUENCE:${Math.max(0, Math.round(sequence))}`,
    `DTSTAMP:${formatUtcICS(new Date())}`,
    `DTSTART;TZID=${tz}:${formatLocalICS(nextDate)}`,
    `DTEND;TZID=${tz}:${formatLocalICS(endDate)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `URL:${appUrl}`,
    `RRULE:FREQ=DAILY;INTERVAL=${safeInterval};COUNT=12`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Em 2h: aplicação de Tirzepatida (${doseMg} mg) — conferir caneta e local (${suggestedSiteLabel})`)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Hora da aplicação de Tirzepatida (${doseMg} mg)`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const ics = rawLines.map(foldIcsLine).join('\r\n') + '\r\n';

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lembrete-tirzepatida-${doseMg}mg.ics`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function buildGoogleCalendarUrl(
  nextDate: Date,
  doseMg: number,
  intervalDays: number,
  suggestedSiteLabel: string
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatLocal = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(
      d.getMinutes()
    )}00`;
  const endDate = new Date(nextDate.getTime() + 15 * 60 * 1000);
  const safeInterval = Math.max(1, Math.min(30, Math.round(intervalDays || 7)));
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  const appUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/?action=log-dose`
      : '';

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Aplicação de Tirzepatida (${doseMg} mg)`,
    dates: `${formatLocal(nextDate)}/${formatLocal(endDate)}`,
    ctz: tz,
    recur: `RRULE:FREQ=DAILY;INTERVAL=${safeInterval};COUNT=12`,
    details: `Lembrete de aplicação (${doseMg} mg) — TirzeTrack.\nLocal sugerido: ${suggestedSiteLabel}.${
      appUrl ? `\nRegistrar no app: ${appUrl}` : ''
    }`,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function calculateBMI(weightKg: number, heightCm: number): {
  bmi: number;
  category: string;
} {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) {
    return { bmi: 0, category: '—' };
  }
  const hM = heightCm / 100;
  const bmi = Number((weightKg / (hM * hM)).toFixed(1));
  let category = 'Faixa saudável';
  if (bmi < 18.5) category = 'Abaixo do peso';
  else if (bmi < 25) category = 'Faixa saudável';
  else if (bmi < 30) category = 'Sobrepeso';
  else if (bmi < 35) category = 'Obesidade I';
  else if (bmi < 40) category = 'Obesidade II';
  else category = 'Obesidade III';
  return { bmi, category };
}

export interface WeightStats {
  currentWeight: number;
  startWeight: number;
  goalWeight: number;
  totalLost: number;
  lostPercent: number;
  remainingToGoal: number;
  progressPercent: number;
  weeklyRateKg: number | null;
  daysOnJourney: number;
  weeksOnJourney: number;
  estimatedGoalDate: Date | null;
}

export function computeWeightStats(
  weights: WeightEntry[],
  fallbackStart: number,
  goalWeight: number,
  doses: DoseEntry[] = [],
  nowMs: number = Date.now()
): WeightStats {
  const sorted = [...weights].sort(
    (a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()
  );

  const safeStart = Number.isFinite(fallbackStart) && fallbackStart > 0 ? fallbackStart : 80;
  const safeGoal = Number.isFinite(goalWeight) && goalWeight > 0 ? goalWeight : 68;

  const startWeight = sorted[0]?.weightKg ?? safeStart;
  const currentWeight = sorted[sorted.length - 1]?.weightKg ?? safeStart;
  const totalLost = Number((startWeight - currentWeight).toFixed(1));
  const lostPercent =
    startWeight > 0 ? Number(((totalLost / startWeight) * 100).toFixed(1)) : 0;
  const remainingToGoal = Number(Math.max(0, currentWeight - safeGoal).toFixed(1));

  const totalToLose = startWeight - safeGoal;
  let progressPercent = 0;
  if (totalToLose > 0) {
    progressPercent = Math.min(100, Math.max(0, Math.round((totalLost / totalToLose) * 100)));
  } else if (currentWeight <= safeGoal) {
    progressPercent = 100;
  }

  let weeklyRateKg: number | null = null;
  if (sorted.length >= 2) {
    const firstMs = new Date(sorted[0].dateISO).getTime();
    const lastMs = new Date(sorted[sorted.length - 1].dateISO).getTime();
    const daysSpan = (lastMs - firstMs) / (1000 * 60 * 60 * 24);
    if (daysSpan >= 7) {
      const weeks = daysSpan / 7;
      weeklyRateKg = Number((totalLost / weeks).toFixed(2));
    }
  }

  // Compute journey days & weeks from earliest valid dose or weight
  const allDates = [
    ...sorted.map((w) => new Date(w.dateISO).getTime()),
    ...doses.map((d) => new Date(d.dateISO).getTime()),
  ].filter((t) => Number.isFinite(t) && t <= nowMs);

  const earliestMs = allDates.length > 0 ? Math.min(...allDates) : nowMs;
  const daysOnJourney = Math.max(1, Math.floor((nowMs - earliestMs) / (1000 * 60 * 60 * 24)) + 1);
  const weeksOnJourney = Math.max(1, Math.ceil(daysOnJourney / 7));

  let estimatedGoalDate: Date | null = null;
  if (weeklyRateKg !== null && weeklyRateKg > 0.05 && remainingToGoal > 0) {
    const daysNeeded = Math.min(1095, Math.round((remainingToGoal / weeklyRateKg) * 7));
    const est = new Date(nowMs);
    est.setDate(est.getDate() + daysNeeded);
    estimatedGoalDate = est;
  }

  return {
    currentWeight,
    startWeight,
    goalWeight: safeGoal,
    totalLost,
    lostPercent,
    remainingToGoal,
    progressPercent,
    weeklyRateKg,
    daysOnJourney,
    weeksOnJourney,
    estimatedGoalDate,
  };
}

export function computeWeightEMA(sortedWeights: WeightEntry[], alpha = 0.35): number[] {
  if (sortedWeights.length === 0) return [];
  const result: number[] = [sortedWeights[0].weightKg];
  for (let i = 1; i < sortedWeights.length; i++) {
    const prev = result[i - 1];
    result.push(Number((alpha * sortedWeights[i].weightKg + (1 - alpha) * prev).toFixed(2)));
  }
  return result;
}

export type CyclePhase =
  | 'Menstrual'
  | 'Folicular'
  | 'Ovulatória'
  | 'Lútea'
  | 'Atrasada'
  | 'Sem dados';

export interface CycleAnalysis {
  hasData: boolean;
  cycleStarts: string[];
  averageCycleLength: number;
  averagePeriodLength: number;
  lastPeriodStart: string | null;
  nextPeriodStart: string | null;
  nextPeriodEnd: string | null;
  ovulationDate: string | null;
  fertileStart: string | null;
  fertileEnd: string | null;
  currentCycleDay: number | null;
  currentPhase: CyclePhase;
  isLate: boolean;
  daysLate: number;
  phaseTip: string;
  predictedPeriodKeys: Set<string>;
  fertileKeys: Set<string>;
  ovulationKey: string | null;
}

export function analyzeCycle(
  cycleLogs: Record<string, CycleDayLog>,
  defaultCycleLength = 28,
  defaultPeriodLength = 5,
  todayKeyArg?: string
): CycleAnalysis {
  const safeDefaultCycle = Math.max(18, Math.min(60, Math.round(Number(defaultCycleLength) || 28)));
  const safeDefaultPeriod = Math.max(2, Math.min(10, Math.round(Number(defaultPeriodLength) || 5)));
  const todayKey = todayKeyArg ?? toDateKey(new Date());

  // Ignore future bleeding logs so they don't corrupt currentCycleDay or phase
  const bleedingKeys = Object.values(cycleLogs)
    .filter(
      (l) =>
        l.flow &&
        l.flow !== 'none' &&
        l.flow !== 'spotting' &&
        l.dateKey <= todayKey
    )
    .map((l) => l.dateKey)
    .sort();

  if (bleedingKeys.length === 0) {
    return {
      hasData: false,
      cycleStarts: [],
      averageCycleLength: safeDefaultCycle,
      averagePeriodLength: safeDefaultPeriod,
      lastPeriodStart: null,
      nextPeriodStart: null,
      nextPeriodEnd: null,
      ovulationDate: null,
      fertileStart: null,
      fertileEnd: null,
      currentCycleDay: null,
      currentPhase: 'Sem dados',
      isLate: false,
      daysLate: 0,
      phaseTip:
        'Toque em "Registrar menstruação" acima para marcar seus dias no calendário e ativar previsões.',
      predictedPeriodKeys: new Set(),
      fertileKeys: new Set(),
      ovulationKey: null,
    };
  }

  // Group bleeding days into episodes (gap > 3 days = new cycle)
  const episodes: string[][] = [];
  for (const key of bleedingKeys) {
    const lastEp = episodes[episodes.length - 1];
    if (!lastEp) {
      episodes.push([key]);
    } else {
      const prevKey = lastEp[lastEp.length - 1];
      if (diffDaysBetweenKeys(prevKey, key) <= 3) {
        lastEp.push(key);
      } else {
        episodes.push([key]);
      }
    }
  }

  const cycleStarts = episodes.map((ep) => ep[0]);
  const lengths: number[] = [];
  for (let i = 1; i < cycleStarts.length; i++) {
    const diff = diffDaysBetweenKeys(cycleStarts[i - 1], cycleStarts[i]);
    if (diff >= 18 && diff <= 60) lengths.push(diff);
  }

  const averageCycleLength = Math.max(
    18,
    Math.min(
      60,
      lengths.length > 0
        ? Math.round(lengths.reduce((acc, v) => acc + v, 0) / lengths.length)
        : safeDefaultCycle
    )
  );

  // Exclude an ongoing period ending today/yesterday if completed episodes exist
  const completedEpisodes =
    episodes.length > 1
      ? episodes.filter((ep) => diffDaysBetweenKeys(ep[ep.length - 1], todayKey) > 1)
      : episodes;
  const epsForAvg = completedEpisodes.length > 0 ? completedEpisodes : episodes;
  const epLengths = epsForAvg.map((ep) => diffDaysBetweenKeys(ep[0], ep[ep.length - 1]) + 1);
  const averagePeriodLength = Math.min(
    10,
    Math.max(
      2,
      epLengths.length > 0
        ? Math.round(epLengths.reduce((a, b) => a + b, 0) / epLengths.length)
        : safeDefaultPeriod
    )
  );

  const lastPeriodStart = cycleStarts[cycleStarts.length - 1];
  const expectedNextStart = addDaysToDateKey(lastPeriodStart, averageCycleLength);
  const rawCycleDay = diffDaysBetweenKeys(lastPeriodStart, todayKey) + 1;
  const currentCycleDay = Math.max(1, rawCycleDay);

  const todayLog = cycleLogs[todayKey];
  const isBleedingToday = Boolean(
    todayLog && todayLog.flow !== 'none' && todayLog.flow !== 'spotting'
  );

  const daysLateRaw = diffDaysBetweenKeys(expectedNextStart, todayKey);
  const isLate = daysLateRaw > 0 && !isBleedingToday;
  const daysLate = isLate ? daysLateRaw : 0;

  const nextPeriodStart = isLate ? expectedNextStart : expectedNextStart;
  const nextPeriodEnd = addDaysToDateKey(nextPeriodStart, averagePeriodLength - 1);

  // For short cycles, ensure ovulation doesn't fall before end of period
  const lutealOffset = Math.min(14, Math.max(10, averageCycleLength - averagePeriodLength - 2));
  const ovulationDate = addDaysToDateKey(expectedNextStart, -lutealOffset);
  const fertileStart = addDaysToDateKey(ovulationDate, -5);
  const fertileEnd = addDaysToDateKey(ovulationDate, 1);

  const predictedPeriodKeys = new Set<string>();
  const fertileKeys = new Set<string>();

  // Predict next 3 cycles safely without unbounded loops
  const anchorForFuture = isLate ? addDaysToDateKey(todayKey, 1) : expectedNextStart;
  for (let c = 0; c < 3; c++) {
    const pStart = addDaysToDateKey(anchorForFuture, c * averageCycleLength);
    for (let d = 0; d < averagePeriodLength; d++) {
      predictedPeriodKeys.add(addDaysToDateKey(pStart, d));
    }
    const ov = addDaysToDateKey(pStart, -lutealOffset);
    for (let d = -5; d <= 1; d++) {
      const fKey = addDaysToDateKey(ov, d);
      if (fKey > lastPeriodStart) {
        fertileKeys.add(fKey);
      }
    }
  }

  let currentPhase: CyclePhase = 'Folicular';
  let phaseTip =
    'Fase folicular: energia tende a subir e a retenção de líquidos costuma diminuir.';

  const ovOffset = diffDaysBetweenKeys(ovulationDate, todayKey);
  if (isBleedingToday || currentCycleDay <= averagePeriodLength) {
    currentPhase = 'Menstrual';
    phaseTip =
      'Fase menstrual: é comum haver leve retenção de líquidos e variação temporária na balança.';
  } else if (isLate) {
    currentPhase = 'Atrasada';
    phaseTip = `Menstruação atrasada há ${daysLate} ${
      daysLate === 1 ? 'dia' : 'dias'
    }. Perda de peso rápida, estresse, alterações hormonais ou gestação podem atrasar o ciclo — acompanhe com seu médico.`;
  } else if (ovOffset >= -2 && ovOffset <= 1) {
    currentPhase = 'Ovulatória';
    phaseTip =
      'Janela ovulatória estimada: mantenha boa hidratação e atenção aos sinais do corpo.';
  } else if (ovOffset > 1) {
    currentPhase = 'Lútea';
    phaseTip =
      'Fase lútea (pré-menstrual): a progesterona pode causar inchaço, fome aumentada ou pausa temporária na balança.';
  }

  return {
    hasData: true,
    cycleStarts,
    averageCycleLength,
    averagePeriodLength,
    lastPeriodStart,
    nextPeriodStart,
    nextPeriodEnd,
    ovulationDate: isLate ? null : ovulationDate,
    fertileStart: isLate ? null : fertileStart,
    fertileEnd: isLate ? null : fertileEnd,
    currentCycleDay,
    currentPhase,
    isLate,
    daysLate,
    phaseTip,
    predictedPeriodKeys,
    fertileKeys,
    ovulationKey: isLate ? null : ovulationDate,
  };
}
