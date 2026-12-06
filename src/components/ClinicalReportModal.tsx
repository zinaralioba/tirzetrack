import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileText, Printer, X } from 'lucide-react';
import type { AppData } from '../types/app';
import {
  buildClinicalSummary,
  formatClinicalSummaryWhatsApp,
  type ReportRange,
} from '../utils/clinicalReport';

interface ClinicalReportModalProps {
  data: AppData;
  todayKey: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const ClinicalReportModal: React.FC<ClinicalReportModalProps> = ({
  data,
  todayKey,
  onClose,
  onToast,
}) => {
  const [range, setRange] = useState<ReportRange>(90);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const summary = useMemo(
    () => buildClinicalSummary(data, range, todayKey),
    [data, range, todayKey]
  );

  const handleCopyWhatsApp = async () => {
    const text = formatClinicalSummaryWhatsApp(summary);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onToast('Resumo copiado! Agora é só colar no WhatsApp ou prontuário.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onToast('Não foi possível copiar automaticamente neste navegador.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#130F12]/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clinical-report-title"
        className="print-container w-full max-w-xl bg-white dark:bg-[#1D171B] rounded-t-3xl sm:rounded-3xl border border-[#F1E0E6] dark:border-[#33272F] shadow-2xl max-h-[92dvh] overflow-y-auto pb-safe"
      >
        {/* Top bar (hidden on print) */}
        <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#F1E0E6] dark:border-[#33272F] bg-white/95 dark:bg-[#1D171B]/95 backdrop-blur-sm px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#E5386B] dark:text-[#F45D86]" />
            <h2
              id="clinical-report-title"
              className="text-base font-bold text-[#1A1518] dark:text-[#F8F3F5]"
            >
              Resumo para Consulta Médica
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo médico"
            className="rounded-full p-1.5 text-[#6C5D64] hover:bg-[#FDF7F9] hover:text-[#1A1518] dark:text-[#B4A3AB] dark:hover:bg-[#261D22] dark:hover:text-[#F8F3F5] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Range filter & actions (hidden on print) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-[#FDF7F9] dark:bg-[#261D22] p-1">
              {(
                [
                  { id: 30, label: '30 dias' },
                  { id: 90, label: '90 dias' },
                  { id: 'all', label: 'Tudo' },
                ] as const
              ).map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    range === opt.id
                      ? 'bg-[#E5386B] text-white shadow-xs'
                      : 'text-[#6C5D64] dark:text-[#B4A3AB] hover:text-[#1A1518] dark:hover:text-[#F8F3F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3.5 py-2 text-xs font-semibold text-[#4A3B42] dark:text-[#E5D7DD] hover:bg-[#FDECF1] dark:hover:bg-[#351B25] transition-colors"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#7E3FB2] dark:text-[#D5B4FF]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#E5386B] dark:text-[#F45D86]" />
                )}
                {copied ? 'Copiado' : 'Copiar texto'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E5386B] hover:bg-[#CF285A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir / PDF
              </button>
            </div>
          </div>

          {/* Printable Header */}
          <div className="border-b border-[#F1E0E6] dark:border-[#33272F] pb-3">
            <h3 className="text-lg font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5]">
              Dossiê de Acompanhamento — Tirzepatida
            </h3>
            <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
              Paciente: <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{summary.patientName}</strong> · Período: {summary.rangeLabel} · Gerado em {summary.generatedDateBR}
            </p>
          </div>

          {/* Weight & Adherence KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] p-3">
              <p className="text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]">Peso atual</p>
              <p className="mt-0.5 text-base font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {summary.currentWeightKg.toFixed(1)} kg
              </p>
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                Início: {summary.startWeightKg.toFixed(1)} kg
              </p>
            </div>

            <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] p-3">
              <p className="text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]">Variação</p>
              <p
                className={`mt-0.5 text-base font-extrabold tabular-nums ${
                  summary.totalLostKg >= 0
                    ? 'text-[#7E3FB2] dark:text-[#D5B4FF]'
                    : 'text-[#E5386B] dark:text-[#F45D86]'
                }`}
              >
                {summary.totalLostKg >= 0
                  ? `-${summary.totalLostKg.toFixed(1)} kg`
                  : `+${Math.abs(summary.totalLostKg).toFixed(1)} kg`}
              </p>
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                {summary.lostPercent >= 0 ? `-${summary.lostPercent}%` : `+${Math.abs(summary.lostPercent)}%`}
              </p>
            </div>

            <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] p-3">
              <p className="text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]">IMC atual</p>
              <p className="mt-0.5 text-base font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {summary.bmi > 0 ? summary.bmi.toFixed(1) : '—'}
              </p>
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">{summary.bmiCategory}</p>
            </div>

            <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] p-3">
              <p className="text-[11px] font-medium text-[#6C5D64] dark:text-[#B4A3AB]">Aplicações</p>
              <p className="mt-0.5 text-base font-extrabold text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
                {summary.totalDoses}
              </p>
              <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                {summary.avgDoseIntervalDays !== null
                  ? `Média: ${summary.avgDoseIntervalDays}d`
                  : `Meta: ${summary.configuredIntervalDays}d`}
              </p>
            </div>
          </div>

          {/* Titration Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
              Titulação de Doses
            </h4>
            {summary.titration.length === 0 ? (
              <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                Nenhuma aplicação registrada neste período.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FDF7F9] dark:bg-[#261D22] text-[#6C5D64] dark:text-[#B4A3AB]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Dose</th>
                      <th className="px-3 py-2 font-semibold">Aplicações</th>
                      <th className="px-3 py-2 font-semibold">Período</th>
                      <th className="px-3 py-2 font-semibold">Peso na fase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F6E8ED] dark:divide-[#2E232A] tabular-nums">
                    {summary.titration.map((row) => (
                      <tr key={row.doseMg}>
                        <td className="px-3 py-2 font-bold text-[#1A1518] dark:text-[#F8F3F5]">
                          {row.doseMg} mg
                        </td>
                        <td className="px-3 py-2 text-[#4A3B42] dark:text-[#E5D7DD]">{row.count}x</td>
                        <td className="px-3 py-2 text-[#6C5D64] dark:text-[#B4A3AB]">
                          {row.firstDate} – {row.lastDate}
                        </td>
                        <td className="px-3 py-2 text-[#4A3B42] dark:text-[#E5D7DD]">
                          {row.weightDeltaKg !== null
                            ? `${row.weightDeltaKg > 0 ? '+' : ''}${row.weightDeltaKg.toFixed(1)} kg`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Habits & Tolerability */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] p-3.5 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                Hábitos & Sensações ({summary.loggedDiaryDays} dias)
              </h4>
              <p className="text-xs text-[#4A3B42] dark:text-[#E5D7DD] tabular-nums">
                Água média:{' '}
                <strong className="text-[#1A1518] dark:text-[#F8F3F5]">
                  {summary.avgWaterMl !== null ? `${summary.avgWaterMl} ml/dia` : '—'}
                </strong>
              </p>
              <p className="text-xs text-[#4A3B42] dark:text-[#E5D7DD] tabular-nums">
                Proteína média:{' '}
                <strong className="text-[#1A1518] dark:text-[#F8F3F5]">
                  {summary.avgProteinG !== null ? `${summary.avgProteinG} g/dia` : '—'}
                </strong>
              </p>
              {summary.avgAppetite !== null && (
                <p className="text-xs text-[#4A3B42] dark:text-[#E5D7DD] tabular-nums">
                  Escalas (1–5): Apetite{' '}
                  <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{summary.avgAppetite}</strong> · Saciedade{' '}
                  <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{summary.avgSatiety}</strong> · Energia{' '}
                  <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{summary.avgEnergy}</strong>
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#F1E0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] p-3.5 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
                Efeitos Colaterais Relatados
              </h4>
              {summary.topSideEffects.length === 0 ? (
                <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                  Nenhum efeito colateral registrado no período.
                </p>
              ) : (
                <ul className="space-y-1 text-xs text-[#4A3B42] dark:text-[#E5D7DD] tabular-nums">
                  {summary.topSideEffects.map((e) => (
                    <li key={e.name} className="flex justify-between">
                      <span>{e.name}</span>
                      <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{e.count} dia(s)</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Menstrual Cycle Summary */}
          {summary.showCycle && (
            <div className="rounded-2xl border border-[#F5C6D5] dark:border-[#4D2636] bg-[#FDECF1]/65 dark:bg-[#2C1821] p-3.5 space-y-1">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#C22555] dark:text-[#F78CA9]">
                Resumo do Ciclo Menstrual
              </h4>
              {summary.cycleSummary.cyclesRecorded === 0 ? (
                <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                  Nenhum ciclo menstrual registrado ainda.
                </p>
              ) : (
                <>
                  <p className="text-xs text-[#4A3B42] dark:text-[#E5D7DD] tabular-nums">
                    Ciclo médio:{' '}
                    <strong className="text-[#1A1518] dark:text-[#F8F3F5]">
                      {summary.cycleSummary.avgCycleLength} dias
                    </strong>
                    {summary.cycleSummary.minCycleLength !== null &&
                      summary.cycleSummary.maxCycleLength !== null &&
                      ` (variação ${summary.cycleSummary.minCycleLength}–${summary.cycleSummary.maxCycleLength} dias)`}{' '}
                    · Fluxo médio:{' '}
                    <strong className="text-[#1A1518] dark:text-[#F8F3F5]">
                      {summary.cycleSummary.avgPeriodLength} dias
                    </strong>
                  </p>
                  {summary.cycleSummary.topSymptoms.length > 0 && (
                    <p className="text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
                      Sintomas frequentes:{' '}
                      {summary.cycleSummary.topSymptoms
                        .map((s) => `${s.name} (${s.count}x)`)
                        .join(', ')}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-[#6C5D64] dark:text-[#B4A3AB] pt-1">
            Este documento é um autorregistro gerado localmente pelo TirzeTrack para apoio à
            consulta médica. Fotos de progresso são omitidas automaticamente por privacidade.
          </p>
        </div>
      </div>
    </div>
  );
};
