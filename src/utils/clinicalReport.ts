import type { AppData } from '../types/app';
import {
  addDaysToDateKey,
  analyzeCycle,
  calculateBMI,
  computeWeightStats,
  diffDaysBetweenKeys,
  formatShortDateBR,
  toDateKey,
} from './calculations';

export type ReportRange = 30 | 90 | 'all';

export interface TitrationRow {
  doseMg: number;
  count: number;
  firstDate: string;
  lastDate: string;
  weightDeltaKg: number | null;
}

export interface ClinicalSummary {
  generatedDateBR: string;
  patientName: string;
  rangeLabel: string;
  totalDoses: number;
  avgDoseIntervalDays: number | null;
  configuredIntervalDays: number;
  startWeightKg: number;
  currentWeightKg: number;
  totalLostKg: number;
  lostPercent: number;
  bmi: number;
  bmiCategory: string;
  weeklyRateKg: number | null;
  titration: TitrationRow[];
  loggedDiaryDays: number;
  avgWaterMl: number | null;
  avgProteinG: number | null;
  avgAppetite: number | null;
  avgSatiety: number | null;
  avgEnergy: number | null;
  topSideEffects: Array<{ name: string; count: number }>;
  avgSideEffectSeverity: number | null;
  showCycle: boolean;
  cycleSummary: {
    cyclesRecorded: number;
    avgCycleLength: number;
    minCycleLength: number | null;
    maxCycleLength: number | null;
    avgPeriodLength: number;
    topSymptoms: Array<{ name: string; count: number }>;
  };
}

export function buildClinicalSummary(
  data: AppData,
  range: ReportRange,
  todayKey: string
): ClinicalSummary {
  const cutoffKey = range === 'all' ? null : addDaysToDateKey(todayKey, -range);

  const inRangeIso = (iso: string) => {
    if (!cutoffKey) return true;
    const key = toDateKey(new Date(iso));
    return key >= cutoffKey;
  };

  const inRangeKey = (dateKey: string) => {
    if (!cutoffKey) return true;
    return dateKey >= cutoffKey;
  };

  const doses = [...data.doses]
    .filter((d) => inRangeIso(d.dateISO))
    .sort((a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime());

  const weights = [...data.weights]
    .filter((w) => inRangeIso(w.dateISO))
    .sort((a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime());

  const stats = computeWeightStats(
    weights.length > 0 ? weights : data.weights,
    data.profile.startWeightKg,
    data.profile.goalWeightKg
  );
  const bmiInfo = calculateBMI(stats.currentWeight, data.profile.heightCm);
  const lostPercent =
    stats.startWeight > 0
      ? Number(((stats.totalLost / stats.startWeight) * 100).toFixed(1))
      : 0;

  // Real average interval between doses
  let avgDoseIntervalDays: number | null = null;
  if (doses.length >= 2) {
    let sumDays = 0;
    for (let i = 1; i < doses.length; i++) {
      const diff =
        (new Date(doses[i].dateISO).getTime() - new Date(doses[i - 1].dateISO).getTime()) /
        (1000 * 60 * 60 * 24);
      sumDays += diff;
    }
    avgDoseIntervalDays = Number((sumDays / (doses.length - 1)).toFixed(1));
  }

  // Titration blocks grouped by doseMg
  const doseMap = new Map<number, { count: number; firstISO: string; lastISO: string }>();
  for (const d of doses) {
    const existing = doseMap.get(d.doseMg);
    if (!existing) {
      doseMap.set(d.doseMg, { count: 1, firstISO: d.dateISO, lastISO: d.dateISO });
    } else {
      existing.count += 1;
      existing.lastISO = d.dateISO;
    }
  }

  const titration: TitrationRow[] = Array.from(doseMap.entries()).map(([doseMg, info]) => {
    const startMs = new Date(info.firstISO).getTime() - 2 * 86400000;
    const endMs = new Date(info.lastISO).getTime() + 7 * 86400000;
    const periodWeights = weights.filter((w) => {
      const t = new Date(w.dateISO).getTime();
      return t >= startMs && t <= endMs;
    });
    const weightDeltaKg =
      periodWeights.length >= 2
        ? Number(
            (
              periodWeights[periodWeights.length - 1].weightKg - periodWeights[0].weightKg
            ).toFixed(1)
          )
        : null;

    return {
      doseMg,
      count: info.count,
      firstDate: formatShortDateBR(info.firstISO),
      lastDate: formatShortDateBR(info.lastISO),
      weightDeltaKg,
    };
  });

  // Daily logs summary
  const dailyList = Object.values(data.dailyLogs).filter((l) => inRangeKey(l.dateKey));
  const loggedDiaryDays = dailyList.length;

  const avg = (nums: number[]) =>
    nums.length > 0 ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)) : null;

  const avgWaterMl =
    dailyList.length > 0
      ? Math.round(dailyList.reduce((acc, l) => acc + l.waterMl, 0) / dailyList.length)
      : null;
  const avgProteinG =
    dailyList.length > 0
      ? Math.round(dailyList.reduce((acc, l) => acc + l.proteinG, 0) / dailyList.length)
      : null;
  const avgAppetite = avg(dailyList.map((l) => l.appetiteLevel));
  const avgSatiety = avg(dailyList.map((l) => l.satietyLevel));
  const avgEnergy = avg(dailyList.map((l) => l.energyLevel));

  const effectCounts = new Map<string, number>();
  const severities: number[] = [];
  for (const l of dailyList) {
    for (const eff of l.sideEffects) {
      if (eff === 'Sem sintomas') continue;
      effectCounts.set(eff, (effectCounts.get(eff) ?? 0) + 1);
    }
    if (l.sideEffectSeverity > 0) {
      severities.push(l.sideEffectSeverity);
    }
  }
  const topSideEffects = Array.from(effectCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  // Cycle summary
  const cycleAnalysis = analyzeCycle(
    data.cycleLogs,
    data.profile.cycleLengthDays,
    data.profile.periodLengthDays,
    todayKey
  );
  const cycleLengths: number[] = [];
  for (let i = 1; i < cycleAnalysis.cycleStarts.length; i++) {
    const diff = diffDaysBetweenKeys(
      cycleAnalysis.cycleStarts[i - 1],
      cycleAnalysis.cycleStarts[i]
    );
    if (diff >= 18 && diff <= 60) cycleLengths.push(diff);
  }

  const cycleSymptomCounts = new Map<string, number>();
  for (const log of Object.values(data.cycleLogs)) {
    if (!inRangeKey(log.dateKey)) continue;
    for (const sym of log.symptoms) {
      cycleSymptomCounts.set(sym, (cycleSymptomCounts.get(sym) ?? 0) + 1);
    }
  }

  const topSymptoms = Array.from(cycleSymptomCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  const rangeLabel =
    range === 30 ? 'Últimos 30 dias' : range === 90 ? 'Últimos 90 dias' : 'Todo o período';

  return {
    generatedDateBR: new Date().toLocaleDateString('pt-BR'),
    patientName: data.profile.name.trim() || 'Paciente',
    rangeLabel,
    totalDoses: doses.length,
    avgDoseIntervalDays,
    configuredIntervalDays: data.profile.doseIntervalDays,
    startWeightKg: stats.startWeight,
    currentWeightKg: stats.currentWeight,
    totalLostKg: stats.totalLost,
    lostPercent,
    bmi: bmiInfo.bmi,
    bmiCategory: bmiInfo.category,
    weeklyRateKg: stats.weeklyRateKg,
    titration,
    loggedDiaryDays,
    avgWaterMl,
    avgProteinG,
    avgAppetite,
    avgSatiety,
    avgEnergy,
    topSideEffects,
    avgSideEffectSeverity: avg(severities),
    showCycle: data.profile.showCycleModule,
    cycleSummary: {
      cyclesRecorded: cycleAnalysis.cycleStarts.length,
      avgCycleLength: cycleAnalysis.averageCycleLength,
      minCycleLength: cycleLengths.length > 0 ? Math.min(...cycleLengths) : null,
      maxCycleLength: cycleLengths.length > 0 ? Math.max(...cycleLengths) : null,
      avgPeriodLength: cycleAnalysis.averagePeriodLength,
      topSymptoms,
    },
  };
}

export function formatClinicalSummaryWhatsApp(summary: ClinicalSummary): string {
  const lines: string[] = [
    `*Resumo de Acompanhamento — Tirzepatida (${summary.rangeLabel})*`,
    `Paciente: ${summary.patientName} | Gerado em: ${summary.generatedDateBR}`,
    '',
    `*Peso e Evolução*`,
    `• Inicial: ${summary.startWeightKg.toFixed(1)} kg → Atual: ${summary.currentWeightKg.toFixed(1)} kg`,
    `• Variação: ${summary.totalLostKg >= 0 ? `-${summary.totalLostKg.toFixed(1)}` : `+${Math.abs(summary.totalLostKg).toFixed(1)}`} kg (${summary.lostPercent >= 0 ? `-${summary.lostPercent}` : `+${Math.abs(summary.lostPercent)}`}%)`,
    `• IMC atual: ${summary.bmi > 0 ? `${summary.bmi.toFixed(1)} (${summary.bmiCategory})` : '—'}`,
    summary.weeklyRateKg !== null
      ? `• Taxa média: ${summary.weeklyRateKg >= 0 ? `-${summary.weeklyRateKg.toFixed(2)}` : `+${Math.abs(summary.weeklyRateKg).toFixed(2)}`} kg/sem`
      : '• Taxa média: período inferior a 7 dias',
    '',
    `*Aplicações e Titulação (${summary.totalDoses} doses)*`,
    summary.avgDoseIntervalDays !== null
      ? `• Intervalo médio real: ${summary.avgDoseIntervalDays} dias (meta: ${summary.configuredIntervalDays} dias)`
      : `• Intervalo configurado: ${summary.configuredIntervalDays} dias`,
  ];

  for (const row of summary.titration) {
    const delta =
      row.weightDeltaKg !== null
        ? ` | variação peso: ${row.weightDeltaKg > 0 ? '+' : ''}${row.weightDeltaKg.toFixed(1)} kg`
        : '';
    lines.push(
      `• ${row.doseMg} mg: ${row.count}x (${row.firstDate} a ${row.lastDate})${delta}`
    );
  }

  lines.push('', `*Diário & Tolerabilidade (${summary.loggedDiaryDays} dias registrados)*`);
  if (summary.avgWaterMl !== null) {
    lines.push(`• Médias diárias: ${summary.avgWaterMl} ml água | ${summary.avgProteinG ?? 0} g proteína`);
  }
  if (summary.avgAppetite !== null) {
    lines.push(
      `• Escalas (1–5): Apetite ${summary.avgAppetite} | Saciedade ${summary.avgSatiety} | Energia ${summary.avgEnergy}`
    );
  }
  if (summary.topSideEffects.length > 0) {
    lines.push(
      `• Efeitos relatados: ${summary.topSideEffects.map((e) => `${e.name} (${e.count}x)`).join(', ')}`
    );
  } else {
    lines.push('• Efeitos relatados: nenhum no período');
  }

  if (summary.showCycle && summary.cycleSummary.cyclesRecorded > 0) {
    lines.push('', '*Ciclo Menstrual*');
    lines.push(
      `• Duração média do ciclo: ${summary.cycleSummary.avgCycleLength} dias | Fluxo médio: ${summary.cycleSummary.avgPeriodLength} dias`
    );
    if (summary.cycleSummary.topSymptoms.length > 0) {
      lines.push(
        `• Sintomas frequentes: ${summary.cycleSummary.topSymptoms.map((s) => `${s.name} (${s.count}x)`).join(', ')}`
      );
    }
  }

  lines.push('', '_Autorregistro gerado pelo TirzeTrack para apoio à consulta médica._');
  return lines.join('\n');
}
