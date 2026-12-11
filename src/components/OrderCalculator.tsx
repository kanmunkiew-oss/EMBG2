import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileDown,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  LaserRateConfig,
  OrderInputs,
  OrderSummaryBreakdown,
  StandardRates,
} from '../types/costing';
import {
  calculateLaserSellingPriceThb,
  DEFAULT_LASER_RATES,
  formatCurrency,
  formatNumber,
  formatSizeWxH,
  formatWorkTypeWithName,
  getWorkTypeLabel,
} from '../utils/costCalculator';

interface OrderCalculatorProps {
  items: OrderInputs[];
  rates: StandardRates;
  summary: OrderSummaryBreakdown;
  onUpdateItems: (next: OrderInputs[]) => void;
  onUpdateRates: (next: StandardRates) => void;
  onResetOrder: () => void;
  onOpenSettings: () => void;
  onOpenQuotation: () => void;
  onExportPdf: () => void;
}

type DetailTab = 'cost_breakdown' | 'row_summary' | 'fanatic_rates';

interface NumberFieldProps {
  id: string;
  label: string;
  unit: string;
  value: number;
  step?: string;
  min?: number;
  hint?: string;
  emphasized?: boolean;
  onChange: (val: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  id,
  label,
  unit,
  value,
  step = 'any',
  min = 0,
  hint,
  emphasized = false,
  onChange,
}) => {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-slate-800">
          {label}
        </label>
        {hint && (
          <span className="font-mono text-xs text-slate-500 tabular-nums">{hint}</span>
        )}
      </div>
      <div className="relative flex items-center">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            onChange(Number.isNaN(parsed) ? 0 : Math.max(min, parsed));
          }}
          className={`w-full rounded-lg border bg-white pl-3.5 pr-20 font-mono tabular-nums transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 ${
            emphasized
              ? 'border-slate-300 py-3 text-base font-semibold text-slate-900'
              : 'border-slate-300 py-2.5 text-sm font-medium text-slate-900'
          }`}
        />
        <span className="pointer-events-none absolute right-3.5 text-xs text-slate-500">
          {unit}
        </span>
      </div>
    </div>
  );
};

export const OrderCalculator: React.FC<OrderCalculatorProps> = ({
  items,
  rates,
  summary,
  onUpdateItems,
  onUpdateRates,
  onResetOrder,
  onOpenSettings,
  onOpenQuotation,
  onExportPdf,
}) => {
  const [activeItemId, setActiveItemId] = useState<string>(items[0]?.id || 'row-1');
  const [detailTab, setDetailTab] = useState<DetailTab>('cost_breakdown');
  const [showInlineRates, setShowInlineRates] = useState(false);
  const [copied, setCopied] = useState(false);

  // Ensure activeItemId always points to an existing row
  const activeRowIndex = Math.max(
    0,
    items.findIndex((it) => it.id === activeItemId)
  );
  const activeItem = items[activeRowIndex] || items[0];
  const activeRowBreakdown = summary.rows[activeRowIndex]?.breakdown || summary.combined;

  const handleItemFieldChange = <K extends keyof OrderInputs>(
    id: string,
    key: K,
    value: OrderInputs[K]
  ) => {
    onUpdateItems(
      items.map((item) => (item.id === id ? { ...item, [key]: value } : item))
    );
  };

  const handleAddRow = () => {
    const newId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newRow: OrderInputs = {
      id: newId,
      orderName: '',
      sizeW: '',
      sizeH: '',
      quantity: 0,
      stitches: 0,
      workType: activeItem?.workType || 'direct',
      upperThreadYards: 0,
      lowerThreadYards: 0,
      backingYards: 0.05,
      fusibleBackingYards: 0,
      foamYards: 0,
    };
    onUpdateItems([...items, newRow]);
    setActiveItemId(newId);
  };

  const handleDuplicateRow = (source: OrderInputs) => {
    const newId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copyRow: OrderInputs = {
      ...source,
      id: newId,
      orderName: source.orderName ? `${source.orderName} (สำเนา)` : '',
    };
    onUpdateItems([...items, copyRow]);
    setActiveItemId(newId);
  };

  const handleRemoveRow = (id: string) => {
    if (items.length <= 1) return;
    const remaining = items.filter((item) => item.id !== id);
    onUpdateItems(remaining);
    if (activeItemId === id && remaining[0]) {
      setActiveItemId(remaining[0].id);
    }
  };

  const handleRateChange = <K extends keyof StandardRates>(key: K, value: StandardRates[K]) => {
    onUpdateRates({ ...rates, [key]: value });
  };

  const handleFanaticRateChange = <K extends keyof StandardRates['fanatic']>(
    key: K,
    value: number
  ) => {
    onUpdateRates({
      ...rates,
      fanatic: { ...rates.fanatic, [key]: value },
    });
  };

  const laserRates = rates.laser || DEFAULT_LASER_RATES;

  const handleLaserRateChange = <K extends keyof LaserRateConfig>(
    key: K,
    value: number
  ) => {
    onUpdateRates({
      ...rates,
      laser: { ...laserRates, [key]: value },
    });
  };

  const handleEstimateThreads = (target: OrderInputs) => {
    const stitches = Math.max(0, target.stitches);
    const estUpper = Number((stitches * 0.0062).toFixed(1));
    const estLower = Number((stitches * 0.0021).toFixed(1));
    onUpdateItems(
      items.map((it) =>
        it.id === target.id
          ? { ...it, upperThreadYards: estUpper, lowerThreadYards: estLower }
          : it
      )
    );
  };

  const combined = summary.combined;
  const fq = combined.fanaticQuote;
  const fx = rates.fanatic.exchangeRate;
  const isProfitable = fq.grossProfitPerPieceThb >= 0;

  const handleCopySummary = async () => {
    const rowLines = summary.rows.map(({ item, breakdown }, i) => {
      const workDetail =
        item.workType === 'laser'
          ? 'งานเลเซอร์'
          : `${formatNumber(breakdown.stitches)} ฝีเข็ม`;
      const rowLabel = formatWorkTypeWithName(item.workType, item.orderName, `รายการที่ ${i + 1}`);
      return `  #${i + 1} ${rowLabel} (${formatSizeWxH(item)}) · ${formatNumber(breakdown.quantity)} ชิ้น · ${workDetail} -> ขาย ${formatCurrency(breakdown.fanaticQuote.totalThbPerPiece, 2)} บ. | ต้นทุน ${formatCurrency(breakdown.grandTotalPerPiece)} บ.`;
    });

    const lines = [
      `ใบสรุปต้นทุนและราคาขายงานปัก (${summary.rowCount} รายการ)`,
      ...rowLines,
      `----------------------------------------`,
      `ยอดขายรวมเรท Fanatic (เรทเงิน ${fx} บ./$): $${formatCurrency(fq.totalUsdOrder, 2)} / ${formatCurrency(fq.totalThbOrder, 2)} บาท`,
      `1. ต้นทุนวัตถุดิบ: ${formatCurrency(combined.material.totalMaterialOrder)} บ.`,
      `2. ต้นทุนค่าแรงงาน: ${formatCurrency(combined.laborTotalOrder)} บ.`,
      `3. ค่าใช้จ่ายในการผลิต: ${formatCurrency(combined.overheadTotalOrder)} บ.`,
      `4. ค่าโสหุ้ย (+${rates.markupPercent}%): ${formatCurrency(combined.markupTotalOrder)} บ.`,
      `ต้นทุนการผลิตสุทธิรวม: ${formatCurrency(combined.grandTotalOrder)} บาท`,
      `กำไรขั้นต้นรวม: ${formatCurrency(fq.grossProfitTotalThb)} บาท (${fq.grossMarginPct.toFixed(1)}%)`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Header Strip */}
      <div className="no-print border-b border-slate-200 pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          คำนวณต้นทุนและราคาขาย
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          กรอกข้อมูลงานปักได้มากกว่า 1 แถว ระบบจะรวมต้นทุนและราคาขายทั้งหมดให้อัตโนมัติพร้อมส่งเข้าใบเสนอราคา
        </p>
      </div>

      {/* Main 2-Column Split Workbench */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column: Multi-Row Order Inputs */}
        <section
          aria-label="ข้อมูลออเดอร์"
          className="no-print space-y-4 lg:col-span-5"
        >
          {/* Multi-Row Header Bar */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                รายการงานปัก ({items.length} แถว)
              </h2>
              <p className="text-xs text-slate-500">
                คลิกที่แถวเพื่อแก้ไข หรือกดเพิ่มแถวใหม่ได้ไม่จำกัด
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onResetOrder}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ล้างค่า</span>
              </button>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เพิ่มแถว</span>
              </button>
            </div>
          </div>

          {/* Accordion List of Order Rows */}
          <div className="space-y-3">
            {items.map((item, idx) => {
              const isExpanded = item.id === activeItem?.id;
              const rowBd = summary.rows[idx]?.breakdown;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border bg-white transition-colors ${
                    isExpanded ? 'border-blue-600/60' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Row Header Bar */}
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setActiveItemId(item.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          <span className="text-blue-700">{getWorkTypeLabel(item.workType)}</span>
                          <span className="mx-1.5 font-normal text-slate-400">-</span>
                          <span>{item.orderName.trim() || `รายการที่ ${idx + 1}`}</span>
                        </div>
                        <div className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
                          <span>{formatSizeWxH(item) === '-' ? 'ไม่ระบุขนาด' : `${formatSizeWxH(item)} ซม.`}</span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            {item.workType === 'laser'
                              ? 'งานเลเซอร์'
                              : `${formatNumber(item.stitches)} ฝีเข็ม`}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatNumber(item.quantity)} ชิ้น</span>
                          {rowBd && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-blue-700 font-medium">
                                ฿{formatCurrency(rowBd.fanaticQuote.totalThbPerPiece, 2)}/ชิ้น
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0 border-l border-slate-100 pl-2">
                      <button
                        type="button"
                        onClick={() => handleDuplicateRow(item)}
                        title="ทำสำเนาแถวนี้"
                        aria-label="ทำสำเนาแถวนี้"
                        className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(item.id)}
                          title="ลบแถวนี้"
                          aria-label="ลบแถวนี้"
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Form Body */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 px-4 pb-5 pt-4 space-y-4">
                      {/* Work Type Segmented Toggle */}
                      <div>
                        <span className="mb-1.5 block text-sm font-medium text-slate-800">
                          ประเภทงาน (รูปแบบการปัก / งานผลิต)
                        </span>
                        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                          <button
                            type="button"
                            onClick={() => handleItemFieldChange(item.id, 'workType', 'direct')}
                            className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                              item.workType === 'direct'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ปัก Direct
                          </button>
                          <button
                            type="button"
                            onClick={() => handleItemFieldChange(item.id, 'workType', 'patch')}
                            className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                              item.workType === 'patch'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ปัก Patch (+${rates.fanatic.patchAddonUsd.toFixed(3)})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleItemFieldChange(item.id, 'workType', 'laser')}
                            className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                              item.workType === 'laser'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            งานเลเซอร์
                          </button>
                        </div>
                      </div>

                      {/* Order Name */}
                      <div>
                        <label
                          htmlFor={`order-name-${item.id}`}
                          className="mb-1.5 block text-sm font-medium text-slate-800"
                        >
                          ชื่องาน / ตำแหน่งปัก
                        </label>
                        <input
                          id={`order-name-${item.id}`}
                          type="text"
                          value={item.orderName}
                          onChange={(e) =>
                            handleItemFieldChange(item.id, 'orderName', e.target.value)
                          }
                          placeholder="เช่น อกซ้าย / แขนเสื้อ / Inner hole"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>

                      {/* Simple W x H Size Input */}
                      <div>
                        <div className="mb-1.5 flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-slate-800">
                            ขนาด (W × H)
                          </span>
                          <span className="text-xs text-slate-500">หน่วย: เซนติเมตร (CM)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="relative flex flex-1 items-center">
                            <span className="pointer-events-none absolute left-3 font-mono text-xs font-semibold text-slate-500">
                              W
                            </span>
                            <input
                              id={`order-size-w-${item.id}`}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.1"
                              value={item.sizeW}
                              onChange={(e) =>
                                handleItemFieldChange(item.id, 'sizeW', e.target.value)
                              }
                              placeholder="กว้าง"
                              aria-label="ความกว้าง (W) เซนติเมตร"
                              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-8 pr-3 font-mono text-sm font-medium text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                            />
                          </div>

                          <span className="font-mono text-sm font-semibold text-slate-400" aria-hidden="true">
                            ×
                          </span>

                          <div className="relative flex flex-1 items-center">
                            <span className="pointer-events-none absolute left-3 font-mono text-xs font-semibold text-slate-500">
                              H
                            </span>
                            <input
                              id={`order-size-h-${item.id}`}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="0.1"
                              value={item.sizeH}
                              onChange={(e) =>
                                handleItemFieldChange(item.id, 'sizeH', e.target.value)
                              }
                              placeholder="สูง"
                              aria-label="ความสูง (H) เซนติเมตร"
                              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-8 pr-3 font-mono text-sm font-medium text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                            />
                          </div>
                        </div>
                      </div>

                      {item.workType === 'laser' ? (
                        <>
                          {/* Quantity for Laser */}
                          <NumberField
                            id={`order-qty-${item.id}`}
                            label="จำนวนชิ้น"
                            unit="ชิ้น"
                            min={0}
                            step="1"
                            emphasized
                            value={item.quantity}
                            onChange={(v) =>
                              handleItemFieldChange(item.id, 'quantity', Math.round(v))
                            }
                          />

                          {/* Laser Pricing Formula Summary */}
                          <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 text-xs text-slate-700 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900">
                                สูตรคำนวณราคางานเลเซอร์ต่อชิ้น
                              </span>
                              <button
                                type="button"
                                onClick={onOpenSettings}
                                className="font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0"
                              >
                                ตั้งค่าตัวแปรเลเซอร์
                              </button>
                            </div>
                            <p className="font-mono text-slate-600 tabular-nums">
                              ({formatCurrency(laserRates.dailyLabor8Hr)} + {formatCurrency(laserRates.dailyDepreciation)}) ÷ {formatNumber(laserRates.output8Hr)} ชิ้น ={' '}
                              <strong className="text-blue-800">
                                {formatCurrency(calculateLaserSellingPriceThb(laserRates), 4)} บ./ชิ้น
                              </strong>
                            </p>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Quantity & Stitches */}
                          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                            <NumberField
                              id={`order-qty-${item.id}`}
                              label="จำนวนชิ้น"
                              unit="ชิ้น"
                              min={0}
                              step="1"
                              emphasized
                              value={item.quantity}
                              onChange={(v) =>
                                handleItemFieldChange(item.id, 'quantity', Math.round(v))
                              }
                            />
                            <NumberField
                              id={`order-stitches-${item.id}`}
                              label="จำนวนฝีเข็ม"
                              unit="ฝีเข็ม/ชิ้น"
                              min={0}
                              step="1"
                              emphasized
                              value={item.stitches}
                              onChange={(v) =>
                                handleItemFieldChange(item.id, 'stitches', Math.round(v))
                              }
                            />
                          </div>

                          {/* Materials */}
                          <div className="border-t border-slate-100 pt-4">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-sm font-semibold text-slate-900">
                                วัตถุดิบที่ใช้ต่อชิ้น
                              </h3>
                              <button
                                type="button"
                                onClick={() => handleEstimateThreads(item)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                                <span>ประเมินความยาวไหมจากฝีเข็ม</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                              <NumberField
                                id={`upper-${item.id}`}
                                label="ไหมบน"
                                unit="หลา/ชิ้น"
                                step="1"
                                hint={`× ${rates.upperThreadRate} บ.`}
                                value={item.upperThreadYards}
                                onChange={(v) =>
                                  handleItemFieldChange(item.id, 'upperThreadYards', v)
                                }
                              />
                              <NumberField
                                id={`lower-${item.id}`}
                                label="ไหมล่าง"
                                unit="หลา/ชิ้น"
                                step="1"
                                hint={`× ${rates.lowerThreadRate} บ.`}
                                value={item.lowerThreadYards}
                                onChange={(v) =>
                                  handleItemFieldChange(item.id, 'lowerThreadYards', v)
                                }
                              />
                              <NumberField
                                id={`backing-${item.id}`}
                                label="วีราเน่"
                                unit="หลา/ชิ้น"
                                step="0.01"
                                hint={`× ${rates.backingRate} บ.`}
                                value={item.backingYards}
                                onChange={(v) =>
                                  handleItemFieldChange(item.id, 'backingYards', v)
                                }
                              />
                              <NumberField
                                id={`fusible-backing-${item.id}`}
                                label="วีราเน่ฟิวส์"
                                unit="หลา/ชิ้น"
                                step="0.01"
                                hint={`× ${rates.fusibleBackingRate ?? 15} บ.`}
                                value={item.fusibleBackingYards ?? 0}
                                onChange={(v) =>
                                  handleItemFieldChange(item.id, 'fusibleBackingYards', v)
                                }
                              />
                              <NumberField
                                id={`foam-${item.id}`}
                                label="โฟมรองปัก"
                                unit="หลา/ชิ้น"
                                step="0.01"
                                hint={`× ${rates.foamRate} บ.`}
                                value={item.foamYards}
                                onChange={(v) =>
                                  handleItemFieldChange(item.id, 'foamYards', v)
                                }
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Another Row Button & Quick Rates */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <button
              type="button"
              onClick={handleAddRow}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-blue-400 bg-blue-50/50 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>เพิ่มแถวงานปักอีก 1 รายการ</span>
            </button>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowInlineRates((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showInlineRates ? 'ซ่อนการปรับอัตราเร็ว' : 'ปรับอัตราแลกเปลี่ยน / ราคาต่อหน่วย'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0"
              >
                ตั้งค่าเครื่องจักรและเรททั้งหมด
              </button>
            </div>

            {showInlineRates && (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <NumberField
                    id="inline-fx-rate"
                    label="เรทเงิน (1$)"
                    unit="บาท"
                    step="0.1"
                    value={rates.fanatic.exchangeRate}
                    onChange={(v) => handleFanaticRateChange('exchangeRate', v)}
                  />
                  <NumberField
                    id="inline-upper-rate"
                    label="ไหมบน"
                    unit="บ./หลา"
                    step="0.001"
                    value={rates.upperThreadRate}
                    onChange={(v) => handleRateChange('upperThreadRate', v)}
                  />
                  <NumberField
                    id="inline-lower-rate"
                    label="ไหมล่าง"
                    unit="บ./หลา"
                    step="0.001"
                    value={rates.lowerThreadRate}
                    onChange={(v) => handleRateChange('lowerThreadRate', v)}
                  />
                  <NumberField
                    id="inline-backing-rate"
                    label="วีราเน่"
                    unit="บ./หลา"
                    step="0.1"
                    value={rates.backingRate}
                    onChange={(v) => handleRateChange('backingRate', v)}
                  />
                  <NumberField
                    id="inline-fusible-backing-rate"
                    label="วีราเน่ฟิวส์"
                    unit="บ./หลา"
                    step="0.1"
                    value={rates.fusibleBackingRate ?? 15}
                    onChange={(v) => handleRateChange('fusibleBackingRate', v)}
                  />
                  <NumberField
                    id="inline-foam-rate"
                    label="โฟมรองปัก"
                    unit="บ./หลา"
                    step="0.05"
                    value={rates.foamRate}
                    onChange={(v) => handleRateChange('foamRate', v)}
                  />
                  <NumberField
                    id="inline-markup-rate"
                    label="ค่าโสหุ้ย"
                    unit="%"
                    step="1"
                    value={rates.markupPercent}
                    onChange={(v) => handleRateChange('markupPercent', v)}
                  />
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-semibold text-slate-700">
                    ตัวแปรราคางานเลเซอร์ (Laser)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <NumberField
                      id="inline-laser-labor"
                      label="ค่าแรง 8 ชม."
                      unit="บ./วัน"
                      step="1"
                      value={laserRates.dailyLabor8Hr}
                      onChange={(v) => handleLaserRateChange('dailyLabor8Hr', v)}
                    />
                    <NumberField
                      id="inline-laser-dep"
                      label="ค่าเสื่อมเลเซอร์"
                      unit="บ./วัน"
                      step="0.01"
                      value={laserRates.dailyDepreciation}
                      onChange={(v) => handleLaserRateChange('dailyDepreciation', v)}
                    />
                    <NumberField
                      id="inline-laser-output"
                      label="งานออก 8 ชม."
                      unit="ชิ้น"
                      step="1"
                      min={1}
                      value={laserRates.output8Hr}
                      onChange={(v) => handleLaserRateChange('output8Hr', Math.max(1, v))}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Clear Results + Switchable Breakdown/Row/Rate Views */}
        <section
          aria-label="สรุปผลลัพธ์"
          className="print-full space-y-5 lg:col-span-7"
        >
          {/* Top Executive Summary Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  สรุปผลลัพธ์การคำนวณ ({summary.rowCount} รายการ)
                </p>
                <h2 className="font-display mt-0.5 truncate text-lg font-semibold text-slate-900">
                  {items.length === 1
                    ? formatWorkTypeWithName(items[0].workType, items[0].orderName, 'รายการที่ 1')
                    : `${formatWorkTypeWithName(items[0].workType, items[0].orderName, 'รายการที่ 1')} และอีก ${items.length - 1} รายการ`}
                </h2>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  <span>รวม {formatNumber(summary.totalStitchesPerUnitSum)} ฝีเข็ม</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {items.length === 1
                      ? `${formatNumber(items[0].quantity)} ชิ้น`
                      : `${items.length} แถวงานปัก`}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>เรทเงิน {fx} บ./$</span>
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenQuotation}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ออกใบเสนอราคา</span>
                </button>
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ส่งออก PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>คัดลอกสรุป</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>พิมพ์</span>
                </button>
              </div>
            </div>

            {/* 3 Primary Figures: Selling Price | Production Cost | Profit */}
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {items.length > 1
                    ? 'ราคาขายรวมต่อชุด (Fanatic)'
                    : items[0]?.workType === 'laser'
                    ? 'ราคาขายงานเลเซอร์'
                    : 'ราคาขายเรท Fanatic'}
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-bold tracking-tight text-blue-700 tabular-nums sm:text-3xl">
                    {formatCurrency(fq.totalThbPerPiece, 3)}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {items.length > 1 ? 'บ./ชุด' : 'บ./ชิ้น'}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                  ${fq.totalUsdPerPiece.toFixed(3)} · รวมทั้งออเดอร์ {formatCurrency(fq.totalThbOrder)} บ.
                </p>
              </div>

              <div className="sm:border-l sm:border-slate-100 sm:pl-5">
                <p className="text-xs font-medium text-slate-500">
                  {items.length === 1 && items[0]?.workType === 'laser'
                    ? 'ต้นทุนต่อชิ้น (งานเลเซอร์)'
                    : `ต้นทุนผลิตสุทธิ (รวมโสหุ้ย ${rates.markupPercent}%)`}
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                    {formatCurrency(combined.grandTotalPerPiece)}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {items.length > 1 ? 'บ./ชุด' : 'บ./ชิ้น'}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                  ต้นทุนรวมทั้งออเดอร์ {formatCurrency(combined.grandTotalOrder)} บาท
                </p>
              </div>

              <div className="sm:border-l sm:border-slate-100 sm:pl-5">
                <p className="text-xs font-medium text-slate-500">
                  {isProfitable ? 'กำไรขั้นต้น' : 'ขาดทุนประมาณการ'}
                </p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span
                    className={`font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                      isProfitable ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {isProfitable ? '+' : ''}
                    {formatCurrency(fq.grossProfitPerPieceThb)}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {items.length > 1 ? 'บ./ชุด' : 'บ./ชิ้น'}
                  </span>
                </div>
                <p
                  className={`mt-1 font-mono text-xs tabular-nums ${
                    isProfitable ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  Margin {fq.grossMarginPct.toFixed(1)}% · รวม {isProfitable ? '+' : ''}
                  {formatCurrency(fq.grossProfitTotalThb)} บ.
                </p>
              </div>
            </div>

            {/* Cost Composition Bar */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium">สัดส่วนต้นทุนการผลิตทั้งหมด</span>
                <span className="font-mono tabular-nums">
                  ต้นทุนรวม {formatCurrency(combined.grandTotalOrder)} บาท
                </span>
              </div>
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                role="img"
                aria-label="กราฟแท่งสัดส่วนต้นทุน"
              >
                <div
                  style={{ width: `${combined.shares.materialPct}%` }}
                  className="bg-blue-600 transition-all duration-200"
                />
                <div
                  style={{ width: `${combined.shares.laborPct}%` }}
                  className="bg-teal-600 transition-all duration-200"
                />
                <div
                  style={{ width: `${combined.shares.overheadPct}%` }}
                  className="bg-amber-500 transition-all duration-200"
                />
                <div
                  style={{ width: `${combined.shares.markupPct}%` }}
                  className="bg-slate-600 transition-all duration-200"
                />
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-blue-600" />
                  <span className="truncate">วัตถุดิบ</span>
                  <span className="ml-auto font-mono font-medium tabular-nums">
                    {combined.shares.materialPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-teal-600" />
                  <span className="truncate">ค่าแรงงาน</span>
                  <span className="ml-auto font-mono font-medium tabular-nums">
                    {combined.shares.laborPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-amber-500" />
                  <span className="truncate">ค่าใช้จ่ายผลิต</span>
                  <span className="ml-auto font-mono font-medium tabular-nums">
                    {combined.shares.overheadPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-slate-600" />
                  <span className="truncate">โสหุ้ย {rates.markupPercent}%</span>
                  <span className="ml-auto font-mono font-medium tabular-nums">
                    {combined.shares.markupPct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Detail View Switcher */}
          <div className="no-print flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setDetailTab('cost_breakdown')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                detailTab === 'cost_breakdown'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รายละเอียดต้นทุน 4 หมวด
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('row_summary')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                detailTab === 'row_summary'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              สรุปแยกแต่ละแถว ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('fanatic_rates')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                detailTab === 'fanatic_rates'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ตารางเรท Fanatic (1$={fx})
            </button>
          </div>

          {/* Tab 1: 4-Category Cost Breakdown Table */}
          {detailTab === 'cost_breakdown' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pl-5 pr-3">หมวดหมู่ / รายการ</th>
                      <th className="px-3 py-2.5">สูตรคำนวณ</th>
                      <th className="px-3 py-2.5 text-right">
                        {items.length > 1 ? 'ต่อชุด (บาท)' : 'ต่อชิ้น (บาท)'}
                      </th>
                      <th className="py-2.5 pl-3 pr-5 text-right">รวมทั้งออเดอร์ (บาท)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {/* Category 1 */}
                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="py-2 pl-5 pr-5 text-xs font-semibold text-slate-800">
                        หมวดที่ 1: ต้นทุนวัตถุดิบ {items.length > 1 ? `(รวม ${items.length} แถว)` : ''}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 text-slate-700">ไหมบน</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {rates.upperThreadRate} บ./หลา
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                        {formatCurrency(combined.material.upperThreadPerPiece, 4)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.upperThreadTotal)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 text-slate-700">ไหมล่าง</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {rates.lowerThreadRate} บ./หลา
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                        {formatCurrency(combined.material.lowerThreadPerPiece, 4)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.lowerThreadTotal)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 text-slate-700">วีราเน่</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {rates.backingRate} บ./หลา
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                        {formatCurrency(combined.material.backingPerPiece, 2)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.backingTotal)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 text-slate-700">วีราเน่ฟิวส์</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {rates.fusibleBackingRate ?? 15} บ./หลา
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                        {formatCurrency(combined.material.fusibleBackingPerPiece ?? 0, 2)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.fusibleBackingTotal ?? 0)}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 text-slate-700">โฟมรองปัก</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {rates.foamRate} บ./หลา
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                        {formatCurrency(combined.material.foamPerPiece, 4)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.foamTotal)}
                      </td>
                    </tr>
                    <tr className="bg-blue-50/40 font-medium">
                      <td className="py-2.5 pl-5 pr-3 text-slate-900">รวมหมวดที่ 1 (วัตถุดิบ)</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">รวม 5 รายการ</td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.totalMaterialPerPiece)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.material.totalMaterialOrder)}
                      </td>
                    </tr>

                    {/* Category 2 */}
                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="py-2 pl-5 pr-5 text-xs font-semibold text-slate-800">
                        หมวดที่ 2: ต้นทุนค่าแรงงาน ({formatCurrency(combined.dailyLaborCost)} บ./วัน)
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 font-medium text-slate-900">
                        {items.length === 1 && items[0]?.workType === 'laser'
                          ? `ค่าแรงงานเลเซอร์ (${formatNumber(laserRates.output8Hr)} ชิ้น/8 ชม.)`
                          : `ค่าแรงปัก (${formatNumber(combined.stitches)} ฝีเข็ม)`}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {items.length === 1 && items[0]?.workType === 'laser'
                          ? `${formatCurrency(laserRates.dailyLabor8Hr)} บ. ÷ ${formatNumber(laserRates.output8Hr)} ชิ้น`
                          : rates.laborCalcMode === 'machine_cycle'
                          ? 'คำนวณตามรอบเครื่องจักรจริง'
                          : `${rates.laborRatePer1kStitches} บ./1,000 ฝีเข็ม`}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(combined.laborPerPiece)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(combined.laborTotalOrder)}
                      </td>
                    </tr>

                    {/* Category 3 */}
                    <tr className="bg-slate-50/50">
                      <td colSpan={4} className="py-2 pl-5 pr-5 text-xs font-semibold text-slate-800">
                        {items.length === 1 && items[0]?.workType === 'laser'
                          ? `หมวดที่ 3: ค่าเสื่อมเครื่องเลเซอร์ (${formatCurrency(combined.dailyDepreciation)} บ./วัน)`
                          : `หมวดที่ 3: ค่าใช้จ่ายในการผลิต (ค่าไฟ ${formatCurrency(rates.electricityPerDay)} + ค่าเสื่อม ${formatCurrency(combined.dailyDepreciation)} = ${formatCurrency(combined.dailyTotalOverhead)} บ./วัน)`}
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-7 pr-3 font-medium text-slate-900">
                        {items.length === 1 && items[0]?.workType === 'laser'
                          ? 'ค่าเสื่อมเครื่องเลเซอร์ต่อชิ้น'
                          : 'ค่าใช้จ่ายเครื่องจักรเฉลี่ย'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        {items.length === 1 && items[0]?.workType === 'laser'
                          ? `${formatCurrency(laserRates.dailyDepreciation)} บ. ÷ ${formatNumber(laserRates.output8Hr)} ชิ้น`
                          : rates.overheadMode === 'fixed'
                          ? `อัตราคงที่ ${rates.overheadPerPiece} บ./ตัว`
                          : 'คำนวณตามรอบเครื่องจักรจริง'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(combined.overheadPerPieceApplied, 4)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(combined.overheadTotalOrder)}
                      </td>
                    </tr>

                    {/* Subtotal 1+2+3 */}
                    <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                      <td className="py-2.5 pl-5 pr-3 text-slate-900">
                        รวมต้นทุนพื้นฐาน (หมวด 1 + 2 + 3)
                      </td>
                      <td className="px-3 py-2.5 text-xs font-normal text-slate-500">
                        ก่อนบวกค่าโสหุ้ย
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.subtotalPerPiece)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono text-slate-900 tabular-nums">
                        {formatCurrency(combined.subtotalOrder)}
                      </td>
                    </tr>

                    {/* Category 4 */}
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-5 pr-3 font-medium text-slate-900">
                        หมวดที่ 4: ค่าโสหุ้ย (+{rates.markupPercent}%)
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                        ต้นทุนพื้นฐาน × {rates.markupPercent}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(combined.markupPerPiece)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(combined.markupTotalOrder)}
                      </td>
                    </tr>
                  </tbody>

                  <tfoot>
                    <tr className="border-t-2 border-slate-900 bg-slate-900 text-white">
                      <td className="py-3.5 pl-5 pr-3 font-display font-semibold">
                        ต้นทุนการผลิตสุทธิทั้งหมด
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs text-slate-300 tabular-nums">
                        (หมวด 1 + 2 + 3) × {(1 + rates.markupPercent / 100).toFixed(2)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-base font-bold text-blue-300 tabular-nums">
                        {formatCurrency(combined.grandTotalPerPiece)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right font-mono text-base font-bold tabular-nums">
                        {formatCurrency(combined.grandTotalOrder)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Tab 2: Per-Row Breakdown Summary */}
          {detailTab === 'row_summary' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-2.5 pl-5 pr-2">#</th>
                      <th className="px-2 py-2.5">ชื่องาน / ขนาด</th>
                      <th className="px-2 py-2.5 text-right">ฝีเข็ม</th>
                      <th className="px-2 py-2.5 text-right">จำนวน</th>
                      <th className="px-2 py-2.5 text-right">ต้นทุน/ชิ้น</th>
                      <th className="px-2 py-2.5 text-right">ขาย Fanatic</th>
                      <th className="py-2.5 pl-2 pr-5 text-right">กำไร/ชิ้น</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.rows.map(({ item, breakdown: rb }, idx) => {
                      const isRowProfit = rb.fanaticQuote.grossProfitPerPieceThb >= 0;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setActiveItemId(item.id)}
                          className={`cursor-pointer transition-colors ${
                            item.id === activeItem?.id ? 'bg-blue-50/40' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 pl-5 pr-2 font-mono text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="font-medium text-slate-900">
                              <span className="text-blue-700">{getWorkTypeLabel(item.workType)}</span>
                              <span className="mx-1 text-slate-400">-</span>
                              <span>{item.orderName.trim() || `รายการที่ ${idx + 1}`}</span>
                            </div>
                            <div className="font-mono text-xs text-slate-500">
                              {formatSizeWxH(item) === '-' ? 'ไม่ระบุขนาด' : `${formatSizeWxH(item)} ซม.`}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono text-xs text-slate-800 tabular-nums">
                            {item.workType === 'laser' ? '-' : formatNumber(rb.stitches)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono text-xs text-slate-800 tabular-nums">
                            {formatNumber(rb.quantity)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                            {formatCurrency(rb.grandTotalPerPiece)} บ.
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums">
                            ${rb.fanaticQuote.totalUsdPerPiece.toFixed(3)} ({formatCurrency(rb.fanaticQuote.totalThbPerPiece, 2)} บ.)
                          </td>
                          <td
                            className={`py-2.5 pl-2 pr-5 text-right font-mono text-xs font-semibold tabular-nums ${
                              isRowProfit ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {isRowProfit ? '+' : ''}
                            {formatCurrency(rb.fanaticQuote.grossProfitPerPieceThb)} บ.
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-900 text-white">
                      <td colSpan={4} className="py-3 pl-5 pr-2 text-xs font-semibold">
                        รวมทุกแถว ({summary.rowCount} รายการ)
                      </td>
                      <td className="px-2 py-3 text-right font-mono text-xs font-bold tabular-nums">
                        {formatCurrency(combined.grandTotalOrder)} บ.
                      </td>
                      <td className="px-2 py-3 text-right font-mono text-xs font-bold text-amber-300 tabular-nums">
                        ${formatCurrency(fq.totalUsdOrder, 2)} ({formatCurrency(fq.totalThbOrder)} บ.)
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right font-mono text-xs font-bold text-emerald-300 tabular-nums">
                        {isProfitable ? '+' : ''}
                        {formatCurrency(fq.grossProfitTotalThb)} บ.
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Fanatic Customer Rate Sheet (for Active Row) */}
          {detailTab === 'fanatic_rates' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    ตารางเรทราคางานปักลูกค้า Fanatic (แถว #{activeRowIndex + 1}: {activeItem?.orderName || 'Artwork'})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeItem?.workType === 'laser'
                      ? `งานเลเซอร์ · สูตร (${formatCurrency(laserRates.dailyLabor8Hr)} + ${formatCurrency(laserRates.dailyDepreciation)}) ÷ ${formatNumber(laserRates.output8Hr)} ชิ้น`
                      : `ช่วงฝีเข็มแถวที่เลือก: ${formatNumber(activeRowBreakdown.stitches)} ฝีเข็ม (${activeRowBreakdown.fanaticQuote.activeTierLabel})`}
                  </p>
                </div>

                <div className="no-print flex items-center gap-2">
                  <label htmlFor="fanatic-fx-inline" className="text-xs font-medium text-slate-600">
                    1 USD =
                  </label>
                  <input
                    id="fanatic-fx-inline"
                    type="number"
                    step="0.1"
                    min="0"
                    value={fx}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      handleFanaticRateChange('exchangeRate', Number.isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                  <span className="text-xs text-slate-600">บาท</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-2.5 pl-5 pr-3"># OF STITCHES (ช่วงฝีเข็ม)</th>
                      <th className="px-3 py-2.5 text-right">Dollar (USD)</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Bath (THB)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr
                      className={
                        activeRowBreakdown.fanaticQuote.activeTierKey === 'tier1'
                          ? 'bg-amber-50 font-semibold text-slate-900'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <span>{formatNumber(rates.fanatic.tier1Max)} &amp; BELOW</span>
                        {activeRowBreakdown.fanaticQuote.activeTierKey === 'tier1' && (
                          <span className="ml-2 text-xs font-medium text-amber-800">
                            (ช่วงงานปัจจุบัน)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        ${rates.fanatic.tier1Usd.toFixed(3)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                        {formatCurrency(rates.fanatic.tier1Usd * fx, 2)}
                      </td>
                    </tr>

                    <tr
                      className={
                        activeRowBreakdown.fanaticQuote.activeTierKey === 'tier2'
                          ? 'bg-amber-50 font-semibold text-slate-900'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <span>
                          {formatNumber(rates.fanatic.tier1Max + 1)} - {formatNumber(rates.fanatic.tier2Max)}
                        </span>
                        {activeRowBreakdown.fanaticQuote.activeTierKey === 'tier2' && (
                          <span className="ml-2 text-xs font-medium text-amber-800">
                            (ช่วงงานปัจจุบัน)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        ${rates.fanatic.tier2Usd.toFixed(3)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                        {formatCurrency(rates.fanatic.tier2Usd * fx, 2)}
                      </td>
                    </tr>

                    <tr
                      className={
                        activeRowBreakdown.fanaticQuote.activeTierKey === 'tier3'
                          ? 'bg-amber-50 font-semibold text-slate-900'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <span>
                          {formatNumber(rates.fanatic.tier2Max + 1)} - {formatNumber(rates.fanatic.tier3Max)}
                        </span>
                        {activeRowBreakdown.fanaticQuote.activeTierKey === 'tier3' && (
                          <span className="ml-2 text-xs font-medium text-amber-800">
                            (ช่วงงานปัจจุบัน)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        ${rates.fanatic.tier3Usd.toFixed(3)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                        {formatCurrency(rates.fanatic.tier3Usd * fx, 2)}
                      </td>
                    </tr>

                    <tr
                      className={
                        activeRowBreakdown.fanaticQuote.activeTierKey === 'tier4'
                          ? 'bg-amber-50 font-semibold text-slate-900'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <span>
                          {formatNumber(rates.fanatic.tier3Max + 1)} &amp; ABOVE (1,000 stitches × $
                          {rates.fanatic.tier4RatePer1kUsd.toFixed(2)})
                        </span>
                        {activeRowBreakdown.fanaticQuote.activeTierKey === 'tier4' && (
                          <span className="ml-2 text-xs font-medium text-amber-800">
                            (ช่วงงานปัจจุบัน)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        ${rates.fanatic.tier4RatePer1kUsd.toFixed(3)} / 1k
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                        {formatCurrency(rates.fanatic.tier4RatePer1kUsd * fx, 2)} / 1k
                      </td>
                    </tr>

                    <tr
                      className={
                        activeItem?.workType === 'patch'
                          ? 'bg-blue-50/60 font-semibold text-slate-900'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <span>PATCH (STITCH + ${rates.fanatic.patchAddonUsd.toFixed(3)} per piece)</span>
                        {activeItem?.workType === 'patch' && (
                          <span className="ml-2 text-xs font-medium text-blue-700">
                            (บวกเพิ่มสำหรับงาน Patch)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        +${rates.fanatic.patchAddonUsd.toFixed(3)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                        +{formatCurrency(rates.fanatic.patchAddonUsd * fx, 2)}
                      </td>
                    </tr>
                    <tr
                      className={
                        activeItem?.workType === 'laser'
                          ? 'bg-amber-50 font-semibold text-slate-900'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <span>LASER (งานเลเซอร์: ({formatCurrency(laserRates.dailyLabor8Hr)} + {formatCurrency(laserRates.dailyDepreciation)}) ÷ {formatNumber(laserRates.output8Hr)})</span>
                        {activeItem?.workType === 'laser' && (
                          <span className="ml-2 text-xs font-medium text-amber-800">
                            (ช่วงงานปัจจุบัน)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        ${(fx > 0 ? calculateLaserSellingPriceThb(laserRates) / fx : 0).toFixed(3)}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                        {formatCurrency(calculateLaserSellingPriceThb(laserRates), 3)}
                      </td>
                    </tr>
                  </tbody>

                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-900 text-white">
                      <td className="py-3 pl-5 pr-3 text-xs font-medium">
                        {activeItem?.workType === 'laser' ? (
                          <>ผลลัพธ์แถว #{activeRowIndex + 1} (งานเลเซอร์)</>
                        ) : (
                          <>
                            ผลลัพธ์แถว #{activeRowIndex + 1} ({activeItem?.workType === 'patch' ? 'ปัก Patch' : 'ปัก Direct'} ·{' '}
                            <span className="font-mono">{formatNumber(activeRowBreakdown.stitches)}</span> ฝีเข็ม)
                          </>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-sm font-bold text-amber-300 tabular-nums">
                        ${activeRowBreakdown.fanaticQuote.totalUsdPerPiece.toFixed(3)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono text-sm font-bold text-amber-300 tabular-nums">
                        {formatCurrency(activeRowBreakdown.fanaticQuote.totalThbPerPiece, 3)} บ.
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
