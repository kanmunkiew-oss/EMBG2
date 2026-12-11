import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  ClipboardPaste,
  FileDown,
  History,
  ImagePlus,
  Percent,
  Plus,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  ConsumptionItem,
  ConsumptionMaterialConfig,
  ConsumptionRollSettings,
  ConsumptionSheetData,
  QuotationImage,
} from '../types/costing';
import {
  calculateConsumptionRow,
  calculateMaterialConsumption,
  createConsumptionColorRow,
  createDefaultMaterialConfig,
  createEmptyConsumptionItem,
  formatConsumptionArtworkSizeText,
  formatMeters,
  formatPiecesPerYard,
  formatYdsPerPiece,
  parseConsumptionArtworkSizeText,
} from '../utils/consumptionCalculator';
import { ConsumptionRollSettingsPanel } from './ConsumptionRollSettingsPanel';

interface ConsumptionCalculatorProps {
  sheet: ConsumptionSheetData;
  onUpdateSheet: (next: ConsumptionSheetData) => void;
  rollSettings: ConsumptionRollSettings;
  onUpdateRollSettings: (next: ConsumptionRollSettings) => void;
  onResetRollSettings: () => void;
  onSaveConsumption: () => Promise<void> | void;
  onClearConsumption: () => void;
  onExportPdf: () => void;
  onOpenHistory: () => void;
  onSendToCostCalculator: (items: ConsumptionItem[]) => void;
  savedCount: number;
  isSaving: boolean;
}

type MaterialKey = 'stabilizer' | 'fusibleInterlining' | 'puffFoam';

const MATERIAL_META: Array<{
  key: MaterialKey;
  orderNo: string;
  titleTh: string;
  titleEn: string;
  addBtnLabel: string;
}> = [
  {
    key: 'stabilizer',
    orderNo: '1.',
    titleTh: 'วีราเน่',
    titleEn: 'Stabilizer (Ysd)/per piece',
    addBtnLabel: 'เพิ่มวีราเน่',
  },
  {
    key: 'fusibleInterlining',
    orderNo: '2.',
    titleTh: 'วีราเน่ฟิวส์',
    titleEn: 'Fusible Interlining (Ysd)/per piece',
    addBtnLabel: 'เพิ่มวีราเน่ฟิวส์',
  },
  {
    key: 'puffFoam',
    orderNo: '3.',
    titleTh: 'โฟมรองปัก',
    titleEn: '3D puff foam (Ysd)/per piece',
    addBtnLabel: 'เพิ่มโฟมรองปัก',
  },
];

async function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/png');
        resolve(compressed || raw);
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.onerror = () => reject(reader.error || new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });
}

export const ConsumptionCalculator: React.FC<ConsumptionCalculatorProps> = ({
  sheet,
  onUpdateSheet,
  rollSettings,
  onUpdateRollSettings,
  onResetRollSettings,
  onSaveConsumption,
  onClearConsumption,
  onExportPdf,
  onOpenHistory,
  onSendToCostCalculator,
  savedCount,
  isSaving,
}) => {
  const [selectedItemId, setSelectedItemId] = useState<string>(
    () => sheet.items[0]?.id || ''
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [isRollMenuOpen, setIsRollMenuOpen] = useState(false);
  const [globalExtraInput, setGlobalExtraInput] = useState<string>('10');
  const [pasteTargetRowId, setPasteTargetRowId] = useState<string | null>(null);
  const [formFeedback, setFormFeedback] = useState<Record<string, boolean>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const activeItem = useMemo(() => {
    return sheet.items.find((it) => it.id === selectedItemId) || sheet.items[0] || null;
  }, [sheet.items, selectedItemId]);

  // Separate Draft Forms for:
  // 1) Thread (Metr)/per piece (multi-color add form)
  // 2) Bobbin thread (Metr)/per piece
  // 3) วีราเน่ (Stabilizer)
  // 4) วีราเน่ฟิวส์ (Fusible Interlining)
  // 5) โฟมรองปัก (3D Puff Foam)
  const [threadDraftColor, setThreadDraftColor] = useState('');
  const [threadDraftMeters, setThreadDraftMeters] = useState('');
  const [threadDraftCone, setThreadDraftCone] = useState('3000');
  const [threadDraftExtraPct, setThreadDraftExtraPct] = useState('0');

  const [bobbinDraftMeters, setBobbinDraftMeters] = useState('');
  const [bobbinDraftExtraPct, setBobbinDraftExtraPct] = useState('0');

  const [materialDrafts, setMaterialDrafts] = useState<
    Record<MaterialKey, ConsumptionMaterialConfig>
  >(() => ({
    stabilizer: createDefaultMaterialConfig({
      enabled: true,
      rollWidthCm: rollSettings.stabilizer.rollWidthCm,
      rollLengthYards: rollSettings.stabilizer.rollLengthYards,
    }),
    fusibleInterlining: createDefaultMaterialConfig({
      enabled: true,
      rollWidthCm: rollSettings.fusibleInterlining.rollWidthCm,
      rollLengthYards: rollSettings.fusibleInterlining.rollLengthYards,
    }),
    puffFoam: createDefaultMaterialConfig({
      enabled: true,
      rollWidthCm: rollSettings.puffFoam.rollWidthCm,
      rollLengthYards: rollSettings.puffFoam.rollLengthYards,
    }),
  }));

  useEffect(() => {
    if (!activeItem) return;
    setThreadDraftExtraPct(String(activeItem.threadExtraPercent || 0));
    setBobbinDraftMeters(
      activeItem.bobbinThreadMetersBase > 0 ? String(activeItem.bobbinThreadMetersBase) : ''
    );
    setBobbinDraftExtraPct(String(activeItem.bobbinExtraPercent || 0));
    setMaterialDrafts({
      stabilizer: {
        ...activeItem.stabilizer,
        calcMode: 'by_size',
        rollWidthCm: rollSettings.stabilizer.rollWidthCm,
        rollLengthYards: rollSettings.stabilizer.rollLengthYards,
      },
      fusibleInterlining: {
        ...activeItem.fusibleInterlining,
        calcMode: 'by_size',
        rollWidthCm: rollSettings.fusibleInterlining.rollWidthCm,
        rollLengthYards: rollSettings.fusibleInterlining.rollLengthYards,
      },
      puffFoam: {
        ...activeItem.puffFoam,
        calcMode: 'by_size',
        rollWidthCm: rollSettings.puffFoam.rollWidthCm,
        rollLengthYards: rollSettings.puffFoam.rollLengthYards,
      },
    });
  }, [activeItem?.id]);

  useEffect(() => {
    setMaterialDrafts((prev) => ({
      stabilizer: {
        ...prev.stabilizer,
        rollWidthCm: rollSettings.stabilizer.rollWidthCm,
        rollLengthYards: rollSettings.stabilizer.rollLengthYards,
      },
      fusibleInterlining: {
        ...prev.fusibleInterlining,
        rollWidthCm: rollSettings.fusibleInterlining.rollWidthCm,
        rollLengthYards: rollSettings.fusibleInterlining.rollLengthYards,
      },
      puffFoam: {
        ...prev.puffFoam,
        rollWidthCm: rollSettings.puffFoam.rollWidthCm,
        rollLengthYards: rollSettings.puffFoam.rollLengthYards,
      },
    }));
  }, [rollSettings]);

  const triggerFeedback = (key: string) => {
    setFormFeedback((prev) => ({ ...prev, [key]: true }));
    window.setTimeout(() => {
      setFormFeedback((prev) => ({ ...prev, [key]: false }));
    }, 1500);
  };

  const rowResults = useMemo(() => {
    return sheet.items.map((item) => ({
      item,
      result: calculateConsumptionRow(item),
    }));
  }, [sheet.items]);

  const updateItem = (itemId: string, updater: (prev: ConsumptionItem) => ConsumptionItem) => {
    onUpdateSheet({
      ...sheet,
      items: sheet.items.map((it) => (it.id === itemId ? updater(it) : it)),
    });
  };

  const handleAddItem = () => {
    const nextNo = sheet.items.length + 1;
    const newItem = createEmptyConsumptionItem(nextNo, rollSettings);
    onUpdateSheet({
      ...sheet,
      items: [...sheet.items, newItem],
    });
    setSelectedItemId(newItem.id);
  };

  const handleRemoveItem = (itemId: string) => {
    const remaining = sheet.items
      .filter((it) => it.id !== itemId)
      .map((it, idx) => ({ ...it, no: idx + 1 }));
    onUpdateSheet({
      ...sheet,
      items: remaining,
    });
    if (selectedItemId === itemId) {
      setSelectedItemId(remaining[0]?.id || '');
    }
  };

  const handleAddColorFromForm = () => {
    if (!activeItem) return;
    const meters = Math.max(0, parseFloat(threadDraftMeters) || 0);
    const cone = Math.max(1, parseFloat(threadDraftCone) || 3000);
    const extraPct = Math.max(0, parseFloat(threadDraftExtraPct) || 0);
    const colorName = threadDraftColor.trim();
    if (!colorName && meters <= 0) return;

    const newColor = createConsumptionColorRow(
      colorName || `Color ${activeItem.colors.length + 1}`,
      meters,
      cone
    );

    updateItem(activeItem.id, (prev) => {
      const hasOnlyBlankPlaceholder =
        prev.colors.length === 1 &&
        !prev.colors[0].colorName.trim() &&
        prev.colors[0].threadMetersBase === 0;
      return {
        ...prev,
        threadExtraPercent: extraPct,
        colors: hasOnlyBlankPlaceholder ? [newColor] : [...prev.colors, newColor],
      };
    });

    setThreadDraftColor('');
    setThreadDraftMeters('');
    triggerFeedback('thread');
  };

  const handleAddBobbinFromForm = () => {
    if (!activeItem) return;
    const meters = Math.max(0, parseFloat(bobbinDraftMeters) || 0);
    const extraPct = Math.max(0, parseFloat(bobbinDraftExtraPct) || 0);
    updateItem(activeItem.id, (prev) => ({
      ...prev,
      bobbinThreadMetersBase: meters,
      bobbinExtraPercent: extraPct,
    }));
    triggerFeedback('bobbin');
  };

  const updateMaterialDraft = (key: MaterialKey, patch: Partial<ConsumptionMaterialConfig>) => {
    setMaterialDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
      },
    }));
  };

  const handleAddMaterialFromForm = (key: MaterialKey) => {
    if (!activeItem) return;
    const spec = rollSettings[key];
    const draft = {
      ...materialDrafts[key],
      enabled: true,
      calcMode: 'by_size' as const,
      rollWidthCm: spec.rollWidthCm,
      rollLengthYards: spec.rollLengthYards,
    };
    setMaterialDrafts((prev) => ({ ...prev, [key]: draft }));
    updateItem(activeItem.id, (prev) => ({
      ...prev,
      [key]: draft,
    }));
    triggerFeedback(key);
  };

  const handleDisableMaterial = (key: MaterialKey) => {
    if (!activeItem) return;
    const nextCfg = { ...materialDrafts[key], enabled: false };
    setMaterialDrafts((prev) => ({ ...prev, [key]: nextCfg }));
    updateItem(activeItem.id, (prev) => ({
      ...prev,
      [key]: nextCfg,
    }));
  };

  const handleAddColor = (itemId: string) => {
    updateItem(itemId, (prev) => ({
      ...prev,
      colors: [...prev.colors, createConsumptionColorRow('', 0, 3000)],
    }));
  };

  const handleRemoveColor = (itemId: string, colorId: string) => {
    updateItem(itemId, (prev) => {
      if (prev.colors.length <= 1) return prev;
      return {
        ...prev,
        colors: prev.colors.filter((c) => c.id !== colorId),
      };
    });
  };

  const handleColorChange = (
    itemId: string,
    colorId: string,
    patch: Partial<ConsumptionItem['colors'][number]>
  ) => {
    updateItem(itemId, (prev) => ({
      ...prev,
      colors: prev.colors.map((c) => (c.id === colorId ? { ...c, ...patch } : c)),
    }));
  };

  const handleDimensionChange = (
    itemId: string,
    patch: { artworkName?: string; artworkWidthCm?: number; artworkHeightCm?: number }
  ) => {
    updateItem(itemId, (prev) => {
      const nextName = patch.artworkName ?? prev.artworkName;
      const nextW = patch.artworkWidthCm ?? prev.artworkWidthCm;
      const nextH = patch.artworkHeightCm ?? prev.artworkHeightCm;
      return {
        ...prev,
        artworkName: nextName,
        artworkWidthCm: nextW,
        artworkHeightCm: nextH,
        artworkSizeText: formatConsumptionArtworkSizeText(nextName, nextW, nextH),
      };
    });
  };

  const handleImageFileSelected = async (itemId: string, file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      const imageObj: QuotationImage = {
        id: `cimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        name: file.name || 'graphic-emb.png',
        caption: '',
      };
      updateItem(itemId, (prev) => ({
        ...prev,
        graphicImage: imageObj,
        hasGraphicImage: true,
      }));
    } catch {
      // Ignore invalid image read
    }
  };

  const handlePasteImage = async (itemId: string, e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const clipItem = items[i];
      if (clipItem.type.startsWith('image/')) {
        e.preventDefault();
        const file = clipItem.getAsFile();
        if (file) {
          await handleImageFileSelected(itemId, file);
        }
        return;
      }
    }
  };

  const handleApplyGlobalExtraPercent = (pctValue: number) => {
    const cleanPct = Math.max(0, Number.isFinite(pctValue) ? pctValue : 0);
    setGlobalExtraInput(String(cleanPct));
    setThreadDraftExtraPct(String(cleanPct));
    setBobbinDraftExtraPct(String(cleanPct));
    setMaterialDrafts((prev) => ({
      stabilizer: { ...prev.stabilizer, extraPercent: cleanPct },
      fusibleInterlining: { ...prev.fusibleInterlining, extraPercent: cleanPct },
      puffFoam: { ...prev.puffFoam, extraPercent: cleanPct },
    }));
    onUpdateSheet({
      ...sheet,
      items: sheet.items.map((it) => ({
        ...it,
        threadExtraPercent: cleanPct,
        bobbinExtraPercent: cleanPct,
        stabilizer: { ...it.stabilizer, extraPercent: cleanPct },
        fusibleInterlining: { ...it.fusibleInterlining, extraPercent: cleanPct },
        puffFoam: { ...it.puffFoam, extraPercent: cleanPct },
      })),
    });
  };

  const tableGroupHeader = sheet.items[0]?.positionLabel?.trim() || 'Consumtion';

  return (
    <div className="space-y-6">
      {/* Top Action Toolbar */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
              คำนวน Consumption วัสดุงานปัก
            </h1>
            <p className="text-xs text-slate-500">
              กรอกข้อมูลแต่ละวัสดุแยกตามฟอร์มแล้วกดเพิ่มลงตาราง · รองรับคำนวณ 1 หลาปักได้กี่ตัว และบวกเพิ่ม %
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsRollMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isRollMenuOpen
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ตั้งค่าม้วนวัตถุดิบ</span>
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <History className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>ประวัติ Consumption ({savedCount})</span>
            </button>

            {confirmClear ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    onClearConsumption();
                    setConfirmClear(false);
                  }}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
                >
                  ยืนยันเริ่มใบใหม่
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เคลียร์ข้อมูล</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSaving || sheet.items.length === 0}
              onClick={() => void onSaveConsumption()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึก Consumption'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>พิมพ์</span>
            </button>

            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ส่งออก PDF</span>
            </button>
          </div>
        </div>

        {/* Tier 2: Global +% & Sheet Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
              <Percent className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>บวกเพิ่มเปอร์เซ็นต์ทั้งตาราง (+%):</span>
            </span>
            {[0, 5, 10, 15, 20].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => handleApplyGlobalExtraPercent(pct)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
              >
                +{pct}%
              </button>
            ))}
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                min="0"
                step="0.5"
                value={globalExtraInput}
                onChange={(e) => setGlobalExtraInput(e.target.value)}
                aria-label="กำหนดเปอร์เซ็นต์บวกเพิ่มทั้งหมด"
                className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleApplyGlobalExtraPercent(parseFloat(globalExtraInput) || 0)}
                className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                ใช้กับทุกช่อง
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เพิ่มรายการ Style ใหม่</span>
            </button>
            {sheet.items.length > 0 && (
              <button
                type="button"
                onClick={() => onSendToCostCalculator(sheet.items)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <ArrowRightCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ส่งค่าเข้าหน้าคำนวณต้นทุน</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Roll Width & Length Settings Menu for all 3 materials */}
      {isRollMenuOpen && (
        <div className="no-print">
          <ConsumptionRollSettingsPanel
            rollSettings={rollSettings}
            onChangeRollSettings={onUpdateRollSettings}
            onResetDefaults={onResetRollSettings}
            onClose={() => setIsRollMenuOpen(false)}
          />
        </div>
      )}

      {/* Dedicated 5-Form Input Section (Separate Input Form + "เพิ่ม" Button for Each Material) */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              ฟอร์มรับข้อมูล Consumption แยกตามวัสดุ {activeItem ? `(รายการ No.${activeItem.no})` : ''}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              กรอกข้อมูลแต่ละรายการด้านล่างแล้วกดปุ่ม &ldquo;เพิ่ม&rdquo; เพื่อบันทึกลงในตาราง Consumption
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {sheet.items.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {sheet.items.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setSelectedItemId(it.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      it.id === activeItem?.id
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    No.{it.no} {it.style ? `· ${it.style.split('\n')[0]}` : ''}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เพิ่ม Style ใหม่</span>
            </button>
          </div>
        </div>

        {!activeItem ? (
          <div className="py-8 text-center text-sm text-slate-500">
            ยังไม่มีรายการในตาราง — กดปุ่ม &ldquo;เพิ่ม Style ใหม่&rdquo; เพื่อเริ่มกรอกข้อมูล
          </div>
        ) : (
          <div className="space-y-6">
            {/* Style, Size, Order Qty & Custom Position Label (Free-text only, no list) */}
            <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-6 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Style (ชื่องาน / รหัสงาน)
                </label>
                <input
                  type="text"
                  value={activeItem.style.replace(/\n/g, ' / ')}
                  onChange={(e) =>
                    updateItem(activeItem.id, (prev) => ({
                      ...prev,
                      style: e.target.value,
                    }))
                  }
                  placeholder="เช่น 03AV-3VR"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700">
                  ขนาด Artwork (H × W ซม.)
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-2.5 font-mono text-[10px] font-semibold text-slate-400">
                      H
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={activeItem.artworkHeightCm || ''}
                      placeholder="สูง"
                      aria-label="ความสูง Artwork (H ซม.)"
                      onChange={(e) =>
                        handleDimensionChange(activeItem.id, {
                          artworkHeightCm: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white pl-6 pr-2.5 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-2.5 font-mono text-[10px] font-semibold text-slate-400">
                      W
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={activeItem.artworkWidthCm || ''}
                      placeholder="กว้าง"
                      aria-label="ความกว้าง Artwork (W ซม.)"
                      onChange={(e) =>
                        handleDimensionChange(activeItem.id, {
                          artworkWidthCm: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white pl-7 pr-2.5 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  จำนวนสั่งผลิตอ้างอิง (ตัว)
                </label>
                <input
                  type="number"
                  min="1"
                  value={activeItem.orderQuantity || ''}
                  placeholder="1"
                  onChange={(e) =>
                    updateItem(activeItem.id, (prev) => ({
                      ...prev,
                      orderQuantity: Math.max(0, parseInt(e.target.value, 10) || 0),
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="lg:col-span-4">
                <label htmlFor="cons-position-label" className="block text-xs font-semibold text-slate-700">
                  หัวข้อตำแหน่งงานปัก
                </label>
                <input
                  id="cons-position-label"
                  type="text"
                  value={activeItem.positionLabel}
                  onChange={(e) =>
                    updateItem(activeItem.id, (prev) => ({
                      ...prev,
                      positionLabel: e.target.value,
                    }))
                  }
                  placeholder="พิมพ์หัวข้อตำแหน่งงานปักเอง"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Row 1 of Separate Forms: Thread (Metr)/per piece & Bobbin thread (Metr)/per piece */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Form 1: Thread (Metr)/per piece (ไหมบน) */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/40 p-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        ไหมบน · Thread (Metr)/per piece
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        กรอกสีด้ายและความยาวต่อชิ้น (เพิ่มได้หลายสีในตาราง)
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                      มี {activeItem.colors.length} สี
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-medium text-slate-600">
                        สีที่ใช้ (Color EMB)
                      </label>
                      <input
                        type="text"
                        value={threadDraftColor}
                        onChange={(e) => setThreadDraftColor(e.target.value)}
                        placeholder="เช่น 10A WHITE - COATS#B1719 - 3000m./Con"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Thread (Metr)/pc
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={threadDraftMeters}
                        onChange={(e) => setThreadDraftMeters(e.target.value)}
                        placeholder="29.78"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-slate-600">
                        บวกเพิ่ม (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={threadDraftExtraPct}
                        onChange={(e) => setThreadDraftExtraPct(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>ขนาดหลอด:</span>
                    <input
                      type="number"
                      min="1"
                      value={threadDraftCone}
                      onChange={(e) => setThreadDraftCone(e.target.value)}
                      aria-label="ขนาดหลอดไหมบน (เมตรต่อหลอด)"
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <span>m/Con</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddColorFromForm}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                  >
                    {formFeedback.thread ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>เพิ่มสีไหมบนแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>เพิ่มไหมบน</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Form 2: Bobbin thread (Metr)/per piece (ไหมล่าง) */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/40 p-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        ไหมล่าง · Bobbin thread (Metr)/per piece
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        กรอกความยาวไหมล่างต่อชิ้นและเปอร์เซ็นต์เผื่อสูญเสีย
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      สุทธิ:{' '}
                      {formatMeters(
                        (parseFloat(bobbinDraftMeters) || 0) *
                          (1 + (parseFloat(bobbinDraftExtraPct) || 0) / 100)
                      )}{' '}
                      m
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Bobbin thread (Metr)/per piece
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={bobbinDraftMeters}
                        onChange={(e) => setBobbinDraftMeters(e.target.value)}
                        placeholder="19.16"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        บวกเพิ่ม (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={bobbinDraftExtraPct}
                        onChange={(e) => setBobbinDraftExtraPct(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    ค่าในตารางปัจจุบัน: {formatMeters(activeItem.bobbinThreadMetersBase)} m (+
                    {activeItem.bobbinExtraPercent}%)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddBobbinFromForm}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                  >
                    {formFeedback.bobbin ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>เพิ่มไหมล่างแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>เพิ่มไหมล่าง</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2 of Separate Forms: 1. วีราเน่ | 2. วีราเน่ฟิวส์ | 3. โฟมรองปัก */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {MATERIAL_META.map(({ key, orderNo, titleTh, titleEn, addBtnLabel }) => {
                const draftCfg = materialDrafts[key];
                const spec = rollSettings[key];
                const previewRes = calculateMaterialConsumption(
                  {
                    ...draftCfg,
                    enabled: true,
                    calcMode: 'by_size',
                    rollWidthCm: spec.rollWidthCm,
                    rollLengthYards: spec.rollLengthYards,
                  },
                  activeItem.artworkWidthCm,
                  activeItem.artworkHeightCm,
                  activeItem.orderQuantity
                );
                const isActiveInTable = activeItem[key].enabled;
                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/40 p-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                        <div>
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            {orderNo} {titleTh}
                          </h3>
                          <p className="mt-0.5 text-[11px] text-slate-500">{titleEn}</p>
                        </div>
                        {isActiveInTable && (
                          <button
                            type="button"
                            onClick={() => handleDisableMaterial(key)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            นำออก
                          </button>
                        )}
                      </div>

                      {/* Active Roll Summary + Shortcut to Roll Settings */}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">
                          ม้วน: กว้าง {spec.rollWidthCm} ซม. · ยาว {spec.rollLengthYards} หลา
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsRollMenuOpen(true)}
                          className="font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                        >
                          ตั้งค่าม้วน
                        </button>
                      </div>

                      {/* Material Width x Length */}
                      <div className="space-y-3.5">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-700">
                              ขนาดชิ้นงาน (กว้าง × ยาว ซม.)
                            </span>
                            {!draftCfg.pieceWidthCm &&
                              !draftCfg.pieceHeightCm &&
                              activeItem.artworkWidthCm > 0 &&
                              activeItem.artworkHeightCm > 0 && (
                                <span className="text-[10px] text-slate-400">
                                  อ้างอิงขนาด Artwork
                                </span>
                              )}
                          </div>
                          <div className="mt-1.5 grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500">
                                กว้าง W (ซม.)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={draftCfg.pieceWidthCm || ''}
                                placeholder={
                                  activeItem.artworkWidthCm > 0
                                    ? String(activeItem.artworkWidthCm)
                                    : 'กว้าง'
                                }
                                onChange={(e) =>
                                  updateMaterialDraft(key, {
                                    pieceWidthCm: Math.max(0, parseFloat(e.target.value) || 0),
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-medium text-slate-500">
                                ยาว H (ซม.)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={draftCfg.pieceHeightCm || ''}
                                placeholder={
                                  activeItem.artworkHeightCm > 0
                                    ? String(activeItem.artworkHeightCm)
                                    : 'ยาว'
                                }
                                onChange={(e) =>
                                  updateMaterialDraft(key, {
                                    pieceHeightCm: Math.max(0, parseFloat(e.target.value) || 0),
                                  })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Border Margin */}
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600">
                            ระยะเผื่อขอบ (ซม.)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={draftCfg.marginCm}
                            onChange={(e) =>
                              updateMaterialDraft(key, {
                                marginCm: Math.max(0, parseFloat(e.target.value) || 0),
                              })
                            }
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-600">
                          <input
                            type="checkbox"
                            checked={draftCfg.allowRotate}
                            onChange={(e) =>
                              updateMaterialDraft(key, { allowRotate: e.target.checked })
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          <span>หมุนแนววาง 90° หาจำนวนสูงสุดต่อหลา</span>
                        </label>
                      </div>

                      {/* Extra +% */}
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-medium text-slate-600">
                            + บวกเพิ่ม (%) เผื่อสูญเสีย
                          </label>
                          <div className="flex items-center gap-1.5">
                            {[0, 5, 10].map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => updateMaterialDraft(key, { extraPercent: p })}
                                className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                                  draftCfg.extraPercent === p
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                +{p}%
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={draftCfg.extraPercent || 0}
                          onChange={(e) =>
                            updateMaterialDraft(key, {
                              extraPercent: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 pt-1">
                      {/* Preview Calculation Box */}
                      <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-3 text-slate-500">
                          <span>1 หลา ปักได้ (พื้นฐาน):</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatPiecesPerYard(previewRes.basePiecesPerYard)} ตัว/หลา
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-semibold text-emerald-700">
                            หลังบวก +{previewRes.extraPercent}%:
                          </span>
                          <span className="font-mono font-bold text-emerald-700 tabular-nums">
                            {formatPiecesPerYard(previewRes.finalPiecesPerYard)} ตัว/หลา
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                          <span className="text-slate-600">ต่อ 1 ม้วน ({spec.rollLengthYards} หลา):</span>
                          <span className="font-mono font-semibold text-slate-800 tabular-nums">
                            {formatPiecesPerYard(previewRes.piecesPerRoll)} ตัว/ม้วน
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                          <span className="text-slate-600">ค่า Consumption ต่อชิ้น:</span>
                          <span className="font-mono font-bold text-blue-700 tabular-nums">
                            {formatYdsPerPiece(previewRes.finalYdsPerPiece)} Ysd/piece
                          </span>
                        </div>
                      </div>

                      {/* Explicit Add Button */}
                      <button
                        type="button"
                        onClick={() => handleAddMaterialFromForm(key)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                      >
                        {formFeedback[key] ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>บันทึก{titleTh}ลงตารางแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{addBtnLabel}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Consumption Sheet Card (Printable Spreadsheet Table) */}
      <div className="print-full rounded-xl border border-slate-300 bg-white p-5 sm:p-6 print:border-none print:p-0">
        {/* Document Metadata Header */}
        <div className="grid grid-cols-1 gap-4 border-b border-slate-200 pb-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cons-date" className="block text-[11px] font-semibold text-slate-500">
              Date / วันที่
            </label>
            <input
              id="cons-date"
              type="text"
              value={sheet.dateText}
              onChange={(e) => onUpdateSheet({ ...sheet, dateText: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:px-0"
            />
          </div>
          <div>
            <label htmlFor="cons-customer" className="block text-[11px] font-semibold text-slate-500">
              Customer / ลูกค้า
            </label>
            <input
              id="cons-customer"
              type="text"
              value={sheet.customerName}
              onChange={(e) => onUpdateSheet({ ...sheet, customerName: e.target.value })}
              placeholder="ชื่อลูกค้า / แบรนด์"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:px-0"
            />
          </div>
          <div>
            <label htmlFor="cons-ref" className="block text-[11px] font-semibold text-slate-500">
              Ref / Order No.
            </label>
            <input
              id="cons-ref"
              type="text"
              value={sheet.referenceCode}
              onChange={(e) => onUpdateSheet({ ...sheet, referenceCode: e.target.value })}
              placeholder="เลขที่ Order / PO"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:px-0"
            />
          </div>
          <div>
            <label htmlFor="cons-prepared" className="block text-[11px] font-semibold text-slate-500">
              Prepared By / ผู้จัดทำ
            </label>
            <input
              id="cons-prepared"
              type="text"
              value={sheet.preparedBy}
              onChange={(e) => onUpdateSheet({ ...sheet, preparedBy: e.target.value })}
              placeholder="ชื่อผู้คำนวณ"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:px-0"
            />
          </div>
        </div>

        {/* Spreadsheet Table */}
        <div className="mt-5 w-full">
          <table className="w-full table-fixed border-collapse border border-slate-800 text-xs">
            <thead>
              {/* Group Header Bar */}
              <tr>
                <th
                  colSpan={3}
                  className="border border-slate-800 bg-slate-900 px-2 py-1.5 text-center text-[11px] font-semibold text-white"
                >
                  Order &amp; Style Info
                </th>
                <th
                  colSpan={7}
                  className="border border-slate-800 bg-[#FFFF00] px-2 py-1.5 text-center text-xs font-bold text-slate-950"
                >
                  {tableGroupHeader}
                </th>
                <th className="no-print w-[3%] border border-slate-800 bg-slate-100" aria-label="จัดการ" />
              </tr>

              {/* Column Headers */}
              <tr className="text-center font-bold">
                <th className="w-[3.5%] border border-slate-800 bg-slate-900 px-1 py-2 text-white">
                  No.
                </th>
                <th className="w-[13%] border border-slate-800 bg-slate-900 px-1.5 py-2 text-white">
                  Style
                </th>
                <th className="w-[8.5%] border border-slate-800 bg-slate-900 px-1.5 py-2 text-white">
                  Artwork Size
                </th>
                <th className="w-[9%] border border-slate-800 bg-[#FFFF00] px-1 py-2 text-slate-950">
                  Graphic / รูปงานปัก
                </th>
                <th className="w-[22.5%] border border-slate-800 bg-[#FFFF00] px-2 py-2 text-slate-950">
                  Color EMB
                </th>
                <th className="w-[7.5%] border border-slate-800 bg-[#FFFF00] px-1 py-2 text-slate-950">
                  Thread (m/pc)
                  <div className="text-[10px] font-normal text-slate-700">(ไหมบน)</div>
                </th>
                <th className="w-[7.5%] border border-slate-800 bg-[#FFFF00] px-1 py-2 text-slate-950">
                  Bobbin (m/pc)
                  <div className="text-[10px] font-normal text-slate-700">(ไหมล่าง)</div>
                </th>
                <th className="w-[8.5%] border border-slate-800 bg-[#FFFF00] px-1 py-2 text-slate-950">
                  Stabilizer (yd/pc)
                  <div className="text-[10px] font-normal text-slate-700">(1. วีราเน่)</div>
                </th>
                <th className="w-[8.5%] border border-slate-800 bg-[#FFFF00] px-1 py-2 text-slate-950">
                  Fusible (yd/pc)
                  <div className="text-[10px] font-normal text-slate-700">(2. วีราเน่ฟิวส์)</div>
                </th>
                <th className="w-[8.5%] border border-slate-800 bg-[#FFFF00] px-1 py-2 text-slate-950">
                  3D Foam (yd/pc)
                  <div className="text-[10px] font-normal text-slate-700">(3. โฟมรองปัก)</div>
                </th>
                <th className="no-print w-[3%] border border-slate-800 bg-slate-100 px-0.5 py-2" aria-label="ลบ" />
              </tr>
            </thead>
            <tbody>
              {rowResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="border border-slate-800 px-4 py-8 text-center text-xs text-slate-500"
                  >
                    ยังไม่มีรายการ Consumption — กดปุ่ม &ldquo;เพิ่มรายการ Style ใหม่&rdquo; ด้านบนเพื่อเริ่มคำนวณ
                  </td>
                  <td className="no-print border border-slate-800" />
                </tr>
              ) : (
                rowResults.map(({ item, result }) => {
                  const isSelected = activeItem?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedItemId(item.id)}
                      className={`align-middle transition-colors ${
                        isSelected ? 'bg-blue-50/35' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* No. */}
                      <td className="border border-slate-800 px-1.5 py-2 text-center font-mono font-semibold text-slate-900 tabular-nums">
                        {item.no}
                      </td>

                      {/* Style */}
                      <td className="border border-slate-800 px-2 py-2 align-middle">
                        <input
                          type="text"
                          value={item.style.replace(/\n+/g, ' / ')}
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({ ...prev, style: e.target.value }))
                          }
                          placeholder="รหัส Style"
                          className="w-full rounded bg-transparent px-1.5 py-1 text-center text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </td>

                      {/* Artwork Size (HxW direct edit) */}
                      <td className="border border-slate-800 px-2 py-2 align-middle">
                        <input
                          type="text"
                          value={item.artworkSizeText}
                          onChange={(e) => {
                            const nextText = e.target.value;
                            const parsed = parseConsumptionArtworkSizeText(nextText);
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              artworkSizeText: nextText,
                              ...(parsed.heightCm !== undefined
                                ? { artworkHeightCm: parsed.heightCm }
                                : {}),
                              ...(parsed.widthCm !== undefined
                                ? { artworkWidthCm: parsed.widthCm }
                                : {}),
                            }));
                          }}
                          placeholder="H5xW5"
                          className="w-full rounded bg-transparent px-1.5 py-1 text-center font-mono text-xs font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </td>

                      {/* Graphic / Artwork Image */}
                      <td
                        className="border border-slate-800 p-1.5 text-center"
                        tabIndex={0}
                        onFocus={() => setPasteTargetRowId(item.id)}
                        onPaste={(e) => void handlePasteImage(item.id, e)}
                      >
                        <input
                          ref={(el) => {
                            fileInputRefs.current[item.id] = el;
                          }}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handleImageFileSelected(item.id, file);
                            e.target.value = '';
                          }}
                        />
                        {item.graphicImage?.dataUrl ? (
                          <div className="group relative mx-auto flex flex-col items-center">
                            <img
                              src={item.graphicImage.dataUrl}
                              alt={item.style || `Graphic EMB ${item.no}`}
                              className="mx-auto max-h-20 max-w-full object-contain"
                            />
                            <div className="no-print mt-1 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => fileInputRefs.current[item.id]?.click()}
                                className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50"
                              >
                                เปลี่ยนรูป
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(item.id, (prev) => ({
                                    ...prev,
                                    graphicImage: null,
                                    hasGraphicImage: false,
                                  }))
                                }
                                title="ลบรูป"
                                aria-label="ลบรูปภาพ"
                                className="rounded border border-red-200 bg-white p-0.5 text-red-600 hover:bg-red-50"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="no-print flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-1 py-2">
                            <button
                              type="button"
                              onClick={() => fileInputRefs.current[item.id]?.click()}
                              className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-1 text-[10px] font-medium text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <ImagePlus className="h-3 w-3 text-blue-700" aria-hidden="true" />
                              <span>เลือกรูป</span>
                            </button>
                            <span className="inline-flex items-center gap-0.5 text-[9.5px] text-slate-400">
                              <ClipboardPaste className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              <span>{pasteTargetRowId === item.id ? 'Ctrl+V วาง' : 'Ctrl+V'}</span>
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Color EMB */}
                      <td className="border border-slate-800 p-0 align-top">
                        <div className="divide-y divide-slate-200">
                          {item.colors.map((colorRow, cIdx) => (
                            <div
                              key={colorRow.id}
                              className="flex min-h-[34px] items-center gap-1.5 px-2 py-1"
                            >
                              <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums">
                                {cIdx + 1}.
                              </span>
                              <input
                                type="text"
                                value={colorRow.colorName}
                                onChange={(e) =>
                                  handleColorChange(item.id, colorRow.id, {
                                    colorName: e.target.value,
                                  })
                                }
                                placeholder="รหัสสี / ชนิดด้าย เช่น 10A WHITE - 3000m./Con"
                                className="w-full min-w-0 bg-transparent text-left text-xs text-slate-900 placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                              />
                              {item.colors.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveColor(item.id, colorRow.id)}
                                  title="ลบสีนี้"
                                  aria-label={`ลบสีที่ ${cIdx + 1}`}
                                  className="no-print shrink-0 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <X className="h-3 w-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="no-print flex items-center justify-between border-t border-dashed border-slate-200 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => handleAddColor(item.id)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>เพิ่มสี</span>
                          </button>
                          <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                            {item.colors.length} สี
                          </span>
                        </div>
                      </td>

                      {/* Thread (Metr)/per piece */}
                      <td className="border border-slate-800 p-0 align-top">
                        <div className="divide-y divide-slate-200">
                          {item.colors.map((colorRow, cIdx) => {
                            const cRes = result.colorResults[cIdx];
                            return (
                              <div
                                key={colorRow.id}
                                className="flex min-h-[34px] flex-col items-center justify-center px-2 py-1"
                              >
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={colorRow.threadMetersBase || ''}
                                  placeholder="0"
                                  onChange={(e) =>
                                    handleColorChange(item.id, colorRow.id, {
                                      threadMetersBase: Math.max(0, parseFloat(e.target.value) || 0),
                                    })
                                  }
                                  className="w-full bg-transparent text-center font-mono text-xs font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                                />
                                {item.threadExtraPercent > 0 && cRes && cRes.finalMeters > 0 && (
                                  <span className="font-mono text-[10px] font-semibold text-blue-700 tabular-nums">
                                    +{item.threadExtraPercent}% = {formatMeters(cRes.finalMeters)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="border-t border-slate-300 bg-slate-50 px-1 py-1 text-center font-mono text-[10.5px] font-bold text-slate-900 tabular-nums">
                          รวม {formatMeters(result.totalThreadFinalMeters)} m
                        </div>
                      </td>

                      {/* Bobbin thread (Metr)/per piece */}
                      <td className="border border-slate-800 px-2 py-2 text-center">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.bobbinThreadMetersBase || ''}
                          placeholder="0"
                          onChange={(e) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              bobbinThreadMetersBase: Math.max(0, parseFloat(e.target.value) || 0),
                            }))
                          }
                          className="w-full bg-transparent text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                        />
                        {item.bobbinExtraPercent > 0 && result.bobbinFinalMeters > 0 && (
                          <div className="mt-1 font-mono text-[10px] font-semibold text-blue-700 tabular-nums">
                            +{item.bobbinExtraPercent}% = {formatMeters(result.bobbinFinalMeters)}
                          </div>
                        )}
                      </td>

                      {/* 1. Stabilizer (Ysd)/per piece */}
                      <td className="border border-slate-800 px-1 py-2 text-center">
                        {result.stabilizer.enabled ? (
                          <div className="space-y-0.5 font-mono tabular-nums">
                            <div className="text-xs font-bold text-slate-900">
                              {formatYdsPerPiece(result.stabilizer.finalYdsPerPiece)}
                            </div>
                            <div className="text-[9.5px] font-medium leading-tight text-emerald-700">
                              1 หลา = {formatPiecesPerYard(result.stabilizer.finalPiecesPerYard)} ตัว
                            </div>
                            {result.stabilizer.extraPercent > 0 && (
                              <div className="text-[10px] text-blue-700">
                                (+{result.stabilizer.extraPercent}%)
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>

                      {/* 2. Fusible Interlining (Ysd)/per piece */}
                      <td className="border border-slate-800 px-1 py-2 text-center">
                        {result.fusibleInterlining.enabled ? (
                          <div className="space-y-0.5 font-mono tabular-nums">
                            <div className="text-xs font-bold text-slate-900">
                              {formatYdsPerPiece(result.fusibleInterlining.finalYdsPerPiece)}
                            </div>
                            <div className="text-[9.5px] font-medium leading-tight text-emerald-700">
                              1 หลา ={' '}
                              {formatPiecesPerYard(result.fusibleInterlining.finalPiecesPerYard)} ตัว
                            </div>
                            {result.fusibleInterlining.extraPercent > 0 && (
                              <div className="text-[10px] text-blue-700">
                                (+{result.fusibleInterlining.extraPercent}%)
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>

                      {/* 3. 3D puff foam (Ysd)/per piece */}
                      <td className="border border-slate-800 px-1 py-2 text-center">
                        {result.puffFoam.enabled ? (
                          <div className="space-y-0.5 font-mono tabular-nums">
                            <div className="text-xs font-bold text-slate-900">
                              {formatYdsPerPiece(result.puffFoam.finalYdsPerPiece)}
                            </div>
                            <div className="text-[9.5px] font-medium leading-tight text-emerald-700">
                              1 หลา = {formatPiecesPerYard(result.puffFoam.finalPiecesPerYard)} ตัว
                            </div>
                            {result.puffFoam.extraPercent > 0 && (
                              <div className="text-[10px] text-blue-700">
                                (+{result.puffFoam.extraPercent}%)
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>

                      {/* Delete Row */}
                      <td className="no-print border border-slate-800 px-1 py-1 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveItem(item.id);
                          }}
                          aria-label="ลบรายการ"
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Notes */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <label htmlFor="cons-notes" className="block font-display text-sm font-bold text-slate-900">
          หมายเหตุ / เงื่อนไขเพิ่มเติม
        </label>
        <textarea
          id="cons-notes"
          rows={3}
          value={sheet.notes}
          onChange={(e) => onUpdateSheet({ ...sheet, notes: e.target.value })}
          placeholder="ระบุหมายเหตุ เช่น เผื่อเสียหน้าเครื่อง, รหัสเข็ม, หมายเหตุการจัดเตรียมวัสดุ..."
          className="mt-2.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none print:border-slate-300 print:bg-white"
        />
      </div>
    </div>
  );
};
