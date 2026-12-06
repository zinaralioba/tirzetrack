import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Minus,
  Package,
  Plus,
  Syringe,
  Trash2,
  X,
} from 'lucide-react';
import type { MedicationStockItem } from '../types/app';
import {
  computeStockItemDoses,
  formatNumBR,
  MEDICATION_BRAND_GROUPS,
  parseDateKey,
} from '../utils/calculations';

interface StockManagerProps {
  stock: MedicationStockItem[];
  defaultBrand: string;
  defaultDoseMg: number;
  doseIntervalDays: number;
  todayKey: string;
  onAddStock: (item: Omit<MedicationStockItem, 'id'>) => void;
  onUpdateStock: (item: MedicationStockItem) => void;
  onDeleteStock: (id: string) => void;
  onToast: (msg: string) => void;
}

const BOX_TOTAL_PRESETS = [10, 20, 30, 40, 50, 60];

function formatLongDateBR(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const StockManager: React.FC<StockManagerProps> = ({
  stock,
  defaultBrand,
  defaultDoseMg,
  doseIntervalDays,
  todayKey,
  onAddStock,
  onUpdateStock,
  onDeleteStock,
  onToast,
}) => {
  const [showAddForm, setShowAddForm] = useState(stock.length === 0);
  const [brand, setBrand] = useState(defaultBrand || 'Mounjaro');
  const [customBrand, setCustomBrand] = useState('');
  const [isCustomBrand, setIsCustomBrand] = useState(false);
  const [presentationLabel, setPresentationLabel] = useState('');
  const [totalBoxMgStr, setTotalBoxMgStr] = useState('20');
  const [plannedDoseStr, setPlannedDoseStr] = useState(String(defaultDoseMg || 5));
  const [expiryDate, setExpiryDate] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const allPresetBrands = useMemo(
    () => MEDICATION_BRAND_GROUPS.flatMap((g) => g.items.map((i) => i.name)),
    []
  );

  const totalRemainingFullDoses = useMemo(() => {
    return stock.reduce(
      (acc, item) => acc + computeStockItemDoses(item, todayKey, defaultDoseMg).remainingFullDoses,
      0
    );
  }, [stock, todayKey, defaultDoseMg]);

  const previewTotalMg = parseFloat(totalBoxMgStr.replace(',', '.'));
  const previewPlannedDose = parseFloat(plannedDoseStr.replace(',', '.'));
  const previewDoses =
    Number.isFinite(previewTotalMg) &&
    previewTotalMg > 0 &&
    Number.isFinite(previewPlannedDose) &&
    previewPlannedDose > 0
      ? Math.floor(previewTotalMg / previewPlannedDose + 1e-9)
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedBrand = (isCustomBrand ? customBrand : brand).trim() || 'Tirzepatida';
    if (!Number.isFinite(previewTotalMg) || previewTotalMg <= 0 || previewTotalMg > 500) {
      onToast('Informe o total em mg da caixa/frasco (ex: 20, 40 ou 60 mg).');
      return;
    }
    if (!Number.isFinite(previewPlannedDose) || previewPlannedDose <= 0 || previewPlannedDose > 50) {
      onToast('Informe uma dose válida em mg.');
      return;
    }

    onAddStock({
      brand: resolvedBrand,
      presentationLabel: presentationLabel.trim() || undefined,
      totalBoxMg: Number(previewTotalMg.toFixed(2)),
      remainingMg: Number(previewTotalMg.toFixed(2)),
      plannedDoseMg: Number(previewPlannedDose.toFixed(2)),
      expiryDate: expiryDate || undefined,
    });

    setPresentationLabel('');
    setExpiryDate('');
    setShowAddForm(false);
    onToast(`Estoque de ${resolvedBrand} adicionado!`);
  };

  const handleStepDose = (item: MedicationStockItem, deltaDoses: number) => {
    const stepMg = item.plannedDoseMg > 0 ? item.plannedDoseMg : defaultDoseMg;
    const nextRemaining = Math.min(
      item.totalBoxMg,
      Math.max(0, Number((item.remainingMg + deltaDoses * stepMg).toFixed(2)))
    );
    onUpdateStock({ ...item, remainingMg: nextRemaining });
  };

  return (
    <div className="space-y-4">
      {/* Editorial Stock Header Summary (Image 5 inspired) */}
      <section className="editorial-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6C5D64] dark:text-[#B4A3AB]">
              Estoque do medicamento
            </p>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#1A1518] dark:text-[#F8F3F5] tabular-nums">
              {totalRemainingFullDoses}{' '}
              <span className="text-sm font-semibold text-[#6C5D64] dark:text-[#B4A3AB]">
                {totalRemainingFullDoses === 1 ? 'dose restante' : 'doses restantes'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[#6C5D64] dark:text-[#B4A3AB]">
              Cada dose registrada é descontada automaticamente do seu estoque.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FDECF1] text-[#E5386B] dark:bg-[#351B25] dark:text-[#F45D86]">
            <Package className="h-5 w-5" />
          </div>
        </div>
      </section>

      {/* Stock Item List (Image 5 clean white cards with blush remaining pill) */}
      {stock.length > 0 && (
        <div className="space-y-3">
          {stock.map((item) => {
            const stats = computeStockItemDoses(item, todayKey, defaultDoseMg);
            const isConfirming = confirmDeleteId === item.id;
            const isLow = stats.remainingFullDoses <= 2;

            return (
              <div key={item.id} className="editorial-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E5386B] text-white">
                        <Syringe className="h-3 w-3" />
                      </span>
                      <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5] truncate">
                        {item.brand}
                      </h3>
                    </div>

                    <p className="mt-1 text-xs text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                      Dose: <strong className="text-[#1A1518] dark:text-[#F8F3F5]">{formatNumBR(item.plannedDoseMg, item.plannedDoseMg % 1 === 0 ? 0 : 1)} mg</strong>{' '}
                      · Caixa/frasco: {formatNumBR(item.remainingMg, 1)} / {formatNumBR(item.totalBoxMg, 1)} mg
                    </p>

                    {item.presentationLabel && (
                      <p className="text-[11px] text-[#6C5D64] dark:text-[#B4A3AB]">
                        {item.presentationLabel}
                      </p>
                    )}

                    {item.expiryDate && (
                      <p
                        className={`mt-1 inline-flex items-center gap-1 text-[11px] font-medium ${
                          stats.isExpired || stats.isExpiringSoon
                            ? 'text-[#E5386B] dark:text-[#F45D86]'
                            : 'text-[#6C5D64] dark:text-[#B4A3AB]'
                        }`}
                      >
                        {(stats.isExpired || stats.isExpiringSoon) && (
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                        )}
                        {stats.isExpired
                          ? `Vencido em ${formatLongDateBR(item.expiryDate)}`
                          : `Válido até ${formatLongDateBR(item.expiryDate)}`}
                      </p>
                    )}
                  </div>

                  {/* Right Blush Pill (Image 5 style) */}
                  <div
                    className={`shrink-0 rounded-2xl border px-3.5 py-2 text-center min-w-[92px] ${
                      isLow
                        ? 'border-[#F5C6D6] bg-[#FDECF1] dark:border-[#572B3B] dark:bg-[#351B25]'
                        : 'border-[#F1E0E6] bg-[#FDF7F9] dark:border-[#33272F] dark:bg-[#261D22]'
                    }`}
                  >
                    <p
                      className={`text-xl font-extrabold leading-none tabular-nums ${
                        isLow
                          ? 'text-[#E5386B] dark:text-[#F45D86]'
                          : 'text-[#1A1518] dark:text-[#F8F3F5]'
                      }`}
                    >
                      {stats.remainingFullDoses}
                    </p>
                    <p
                      className={`mt-1 text-[10px] font-semibold ${
                        isLow
                          ? 'text-[#C22555] dark:text-[#F78CA9]'
                          : 'text-[#6C5D64] dark:text-[#B4A3AB]'
                      }`}
                    >
                      {stats.remainingFullDoses === 1 ? 'dose restante' : 'doses restantes'}
                    </p>
                  </div>
                </div>

                {/* Quick +/- Adjust Bar (Image 5 bottom cards inspired) */}
                <div className="flex items-center justify-between gap-2 border-t border-[#F6E8ED] dark:border-[#2E232A] pt-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStepDose(item, -1)}
                      disabled={item.remainingMg <= 0}
                      aria-label="Descontar 1 dose do estoque"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDECF1] text-[#E5386B] transition hover:bg-[#FAD6E1] disabled:opacity-40 dark:bg-[#351B25] dark:text-[#F45D86] dark:hover:bg-[#492534]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-semibold text-[#6C5D64] dark:text-[#B4A3AB] tabular-nums">
                      Ajustar doses
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStepDose(item, 1)}
                      disabled={item.remainingMg >= item.totalBoxMg}
                      aria-label="Adicionar 1 dose ao estoque"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDECF1] text-[#E5386B] transition hover:bg-[#FAD6E1] disabled:opacity-40 dark:bg-[#351B25] dark:text-[#F45D86] dark:hover:bg-[#492534]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteStock(item.id);
                          setConfirmDeleteId(null);
                          onToast('Item removido do estoque.');
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        <Check className="h-3 w-3" />
                        Remover
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label="Cancelar remoção"
                        className="rounded-full border border-[#F1E0E6] dark:border-[#33272F] bg-white dark:bg-[#1D171B] p-1 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-[#FDF7F9] dark:hover:bg-[#261D22]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={`Excluir ${item.brand} do estoque`}
                      className="rounded-lg p-1.5 text-[#6C5D64] dark:text-[#B4A3AB] hover:bg-rose-50 hover:text-[#E5386B] dark:hover:bg-rose-950/40 dark:hover:text-[#F45D86]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Stock Form or CTA */}
      {!showAddForm ? (
        <button
          type="button"
          onClick={() => setShowAddForm(true)}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#E5386B] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#CF285A] active:scale-[0.99]"
        >
          Adicionar medicamento
          <Plus className="h-4 w-4" />
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="editorial-card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1A1518] dark:text-[#F8F3F5]">
              Nova Caixa / Frasco no Estoque
            </h3>
            {stock.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-xs font-semibold text-[#6C5D64] dark:text-[#B4A3AB] hover:text-[#1A1518] dark:hover:text-[#F8F3F5] hover:underline"
              >
                Fechar
              </button>
            )}
          </div>

          {/* Brand chips */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]">
              Marca da tirzepatida
            </p>
            <div className="flex flex-wrap gap-1.5">
              {allPresetBrands.map((b) => {
                const active = !isCustomBrand && brand === b;
                return (
                  <button
                    key={b}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setIsCustomBrand(false);
                      setBrand(b);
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
                Outra marca
              </button>
            </div>

            {isCustomBrand && (
              <input
                type="text"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                placeholder="Digite o nome da marca..."
                required
                className="mt-2 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
              />
            )}
          </div>

          {/* Total mg in box + quick helpers */}
          <div>
            <label
              htmlFor="stock-total-mg"
              className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              Quantidade total da caixa/frasco (mg)
            </label>
            <div className="mt-1.5 mb-2 flex flex-wrap gap-1.5">
              {BOX_TOTAL_PRESETS.map((mg) => (
                <button
                  key={mg}
                  type="button"
                  onClick={() => setTotalBoxMgStr(String(mg))}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    previewTotalMg === mg
                      ? 'bg-[#E5386B] text-white shadow-xs'
                      : 'border border-[#F1E0E6] bg-[#FDF7F9] text-[#6C5D64] hover:bg-[#FDECF1]/60 dark:border-[#33272F] dark:bg-[#261D22] dark:text-[#B4A3AB] dark:hover:bg-[#351B25]/70'
                  }`}
                >
                  {mg} mg
                </button>
              ))}
            </div>
            <input
              id="stock-total-mg"
              type="number"
              step="0.1"
              inputMode="decimal"
              required
              value={totalBoxMgStr}
              onChange={(e) => setTotalBoxMgStr(e.target.value)}
              placeholder="Ex: 60 (4 canetas de 15 mg)"
              className="w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stock-planned-dose"
                className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
              >
                Dose que vou tomar (mg)
              </label>
              <input
                id="stock-planned-dose"
                type="number"
                step="0.1"
                inputMode="decimal"
                required
                value={plannedDoseStr}
                onChange={(e) => setPlannedDoseStr(e.target.value)}
                placeholder="Ex: 5"
                className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm font-semibold text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
              />
            </div>

            <div>
              <label
                htmlFor="stock-expiry"
                className="flex items-center gap-1 text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
              >
                <Calendar className="h-3 w-3" />
                Validade (opcional)
              </label>
              <input
                id="stock-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="stock-label"
              className="block text-xs font-medium text-[#6C5D64] dark:text-[#B4A3AB]"
            >
              Descrição (opcional)
            </label>
            <input
              id="stock-label"
              type="text"
              value={presentationLabel}
              onChange={(e) => setPresentationLabel(e.target.value)}
              placeholder="Ex: Caixa com 4 canetas de 15 mg"
              className="mt-1 w-full rounded-xl border border-[#EFE0E6] dark:border-[#3A2D35] bg-[#FDF7F9] dark:bg-[#261D22] px-3 py-2 text-base sm:text-sm text-[#1A1518] dark:text-[#F8F3F5] placeholder:text-[#9A8890] dark:placeholder:text-[#7D6C74] focus:outline-none focus:ring-2 focus:ring-[#E5386B]/40"
            />
          </div>

          {previewDoses !== null && (
            <div className="rounded-2xl bg-[#FDECF1] dark:bg-[#351B25] px-3.5 py-2.5 text-xs text-[#A31D48] dark:text-[#F9A8BF]">
              Esta caixa rende{' '}
              <strong className="font-extrabold">
                {previewDoses} {previewDoses === 1 ? 'dose completa' : 'doses completas'}
              </strong>{' '}
              (~{Math.round((previewDoses * doseIntervalDays) / 7)} semanas no intervalo atual).
            </div>
          )}

          <button
            type="submit"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#E5386B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#CF285A] active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            Salvar no Estoque
          </button>
        </form>
      )}
    </div>
  );
};
