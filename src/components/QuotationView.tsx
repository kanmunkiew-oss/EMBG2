import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  FileDown,
  History,
  ImagePlus,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ContactInput,
  ContactRecord,
  OrderSummaryBreakdown,
  QuotationColorEntry,
  QuotationData,
  QuotationImage,
  QuotationItem,
  StandardRates,
} from '../types/costing';
import {
  calculateFanaticQuote,
  createQuotationColorEntry,
  createQuotationItemFromOrder,
  formatCurrency,
  formatNumber,
  getQuotationItemColors,
  mergeExistingQuotationFields,
} from '../utils/costCalculator';
import { ContactDatabaseModal } from './ContactDatabaseModal';

interface QuotationViewProps {
  quotation: QuotationData;
  onUpdateQuotation: (next: QuotationData) => void;
  orderSummary: OrderSummaryBreakdown;
  rates: StandardRates;
  onBackToCalculator: () => void;
  onExportPdf: () => void;
  contacts: ContactRecord[];
  contactsLoading: boolean;
  contactsError: string | null;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAddContact: (input: ContactInput) => Promise<void>;
  onUpdateContact: (id: string, input: ContactInput) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onSaveQuotation: () => Promise<void> | void;
  onClearQuotation: () => void;
  onOpenQuotationHistory: () => void;
  savedQuotationCount: number;
  isSavingQuotation?: boolean;
}

export const QuotationView: React.FC<QuotationViewProps> = ({
  quotation,
  onUpdateQuotation,
  orderSummary,
  rates,
  onBackToCalculator,
  onExportPdf,
  contacts,
  contactsLoading,
  contactsError,
  userEmail,
  onSignIn,
  onSignOut,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onSaveQuotation,
  onClearQuotation,
  onOpenQuotationHistory,
  savedQuotationCount,
  isSavingQuotation = false,
}) => {
  const sampleFileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageCols, setImageCols] = useState<2 | 3 | 4>(3);
  const [isDraggingSample, setIsDraggingSample] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isSavingAttn, setIsSavingAttn] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const fx = rates.fanatic.exchangeRate;
  const primaryWorkType = orderSummary.rows[0]?.item.workType || 'direct';

  const readImageFile = (file: File) =>
    new Promise<QuotationImage>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          dataUrl: String(reader.result || ''),
          name: file.name,
          caption: '',
        });
      };
      reader.readAsDataURL(file);
    });

  const processSampleFile = (files: FileList | File[]) => {
    const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
    if (!imageFile) return;

    readImageFile(imageFile).then((loaded) => {
      onUpdateQuotation({
        ...quotation,
        sampleImage: loaded,
      });
    });
  };

  const processFiles = (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    Promise.all(imageFiles.map(readImageFile)).then((loaded) => {
      onUpdateQuotation({
        ...quotation,
        images: [...quotation.images, ...loaded],
      });
    });
  };

  // Support Ctrl+V / Cmd+V screenshot paste anywhere while viewing Quotation
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        processFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const handleFieldChange = <K extends keyof QuotationData>(key: K, value: QuotationData[K]) => {
    onUpdateQuotation({ ...quotation, [key]: value });
  };

  const handleItemChange = <K extends keyof QuotationItem>(
    id: string,
    key: K,
    value: QuotationItem[K]
  ) => {
    const nextItems = quotation.items.map((item) => {
      if (item.id !== id) return item;
      const updated = { ...item, [key]: value };
      // If user edits stitches directly on a row, recalculate Fanatic USD & THB automatically
      if (key === 'stitches') {
        const stitchesNum = Number(value) || 0;
        if (stitchesNum > 0) {
          const quote = calculateFanaticQuote(
            stitchesNum,
            1,
            primaryWorkType === 'laser' ? 'direct' : primaryWorkType,
            rates.fanatic,
            0,
            0,
            rates.laser
          );
          updated.usdPrice = Number(quote.totalUsdPerPiece.toFixed(3));
          updated.thbPrice = Number(quote.totalThbPerPiece.toFixed(2));
        } else {
          updated.usdPrice = 0;
          updated.thbPrice = 0;
        }
      }
      // If user edits USD price manually, sync THB price using exchange rate
      if (key === 'usdPrice') {
        const usdNum = Number(value) || 0;
        updated.thbPrice = Number((usdNum * fx).toFixed(2));
      }
      return updated;
    });
    onUpdateQuotation({ ...quotation, items: nextItems });
  };

  const updateItemColors = (itemId: string, nextColors: QuotationColorEntry[]) => {
    const safeColors =
      nextColors.length > 0 ? nextColors : [createQuotationColorEntry('-', '-')];
    const nextItems = quotation.items.map((item) => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        colors: safeColors,
        itemMa: safeColors.map((c) => c.itemMa).join('\n'),
        typePanton: safeColors.map((c) => c.typePanton).join('\n'),
      };
    });
    onUpdateQuotation({ ...quotation, items: nextItems });
  };

  const handleColorEntryChange = (
    itemId: string,
    colorId: string,
    field: 'itemMa' | 'typePanton',
    value: string
  ) => {
    const targetItem = quotation.items.find((it) => it.id === itemId);
    if (!targetItem) return;
    const currentColors = getQuotationItemColors(targetItem);
    const nextColors = currentColors.map((c) =>
      c.id === colorId ? { ...c, [field]: value } : c
    );
    updateItemColors(itemId, nextColors);
  };

  const handleAddColorEntry = (itemId: string) => {
    const targetItem = quotation.items.find((it) => it.id === itemId);
    if (!targetItem) return;
    const currentColors = getQuotationItemColors(targetItem);
    // Clean default '-' placeholder on first entry if user adds a second color while keeping inputs tidy
    updateItemColors(itemId, [...currentColors, createQuotationColorEntry('', '')]);
  };

  const handleRemoveColorEntry = (itemId: string, colorId: string) => {
    const targetItem = quotation.items.find((it) => it.id === itemId);
    if (!targetItem) return;
    const currentColors = getQuotationItemColors(targetItem);
    if (currentColors.length <= 1) {
      updateItemColors(itemId, [createQuotationColorEntry('-', '-')]);
      return;
    }
    updateItemColors(
      itemId,
      currentColors.filter((c) => c.id !== colorId)
    );
  };

  const handleSyncAllFromCalculator = () => {
    const syncedItems = orderSummary.rows.map(({ item, breakdown }, idx) => {
      const existing = quotation.items[idx];
      const generated = createQuotationItemFromOrder(item, breakdown, idx + 1);
      return mergeExistingQuotationFields(generated, existing);
    });
    onUpdateQuotation({ ...quotation, items: syncedItems });
  };

  const handleAppendFromCalculator = () => {
    const startNo = quotation.items.length;
    const appended = orderSummary.rows.map(({ item, breakdown }, idx) =>
      createQuotationItemFromOrder(item, breakdown, startNo + idx + 1)
    );
    onUpdateQuotation({
      ...quotation,
      items: [...quotation.items, ...appended],
    });
  };

  const handleAddEmptyRow = () => {
    const nextNo = quotation.items.length + 1;
    const emptyItem: QuotationItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      no: nextNo,
      style: '',
      option: '',
      itemMa: '-',
      typePanton: '-',
      colors: [createQuotationColorEntry('-', '-')],
      sizeCm: '-',
      stitches: 0,
      usdPrice: 0,
      thbPrice: 0,
    };
    onUpdateQuotation({
      ...quotation,
      items: [...quotation.items, emptyItem],
    });
  };

  const handleRemoveItem = (id: string) => {
    const nextItems = quotation.items
      .filter((item) => item.id !== id)
      .map((item, index) => ({ ...item, no: index + 1 }));
    onUpdateQuotation({ ...quotation, items: nextItems });
  };

  const handleSampleCaptionChange = (caption: string) => {
    if (!quotation.sampleImage) return;
    onUpdateQuotation({
      ...quotation,
      sampleImage: { ...quotation.sampleImage, caption },
    });
  };

  const handleRemoveSampleImage = () => {
    onUpdateQuotation({
      ...quotation,
      sampleImage: null,
    });
  };

  const handleImageCaptionChange = (id: string, caption: string) => {
    onUpdateQuotation({
      ...quotation,
      images: quotation.images.map((img) => (img.id === id ? { ...img, caption } : img)),
    });
  };

  const handleRemoveImage = (id: string) => {
    onUpdateQuotation({
      ...quotation,
      images: quotation.images.filter((img) => img.id !== id),
    });
  };

  const sumUsd = quotation.items.reduce((acc, item) => acc + (Number(item.usdPrice) || 0), 0);
  const sumThb = quotation.items.reduce((acc, item) => acc + (Number(item.thbPrice) || 0), 0);

  const gridColsClass =
    imageCols === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : imageCols === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-3';

  const trimmedAttn = quotation.attn.trim();
  const isAttnSaved =
    trimmedAttn.length > 0 &&
    contacts.some((c) => c.name.trim().toLowerCase() === trimmedAttn.toLowerCase());

  const handleQuickSaveAttn = async () => {
    if (!trimmedAttn || isAttnSaved || isSavingAttn) return;
    setIsSavingAttn(true);
    try {
      await onAddContact({
        name: trimmedAttn,
        company: '',
        phone: '',
        note: '',
      });
    } finally {
      setIsSavingAttn(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Clean 2-Tier Top Action Toolbar (Hidden when printing) */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        {/* Tier 1: Back + Title on Left | Contacts DB + Print PDF on Right */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToCalculator}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>กลับหน้าคำนวณ</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-display truncate text-lg font-bold text-slate-900 sm:text-xl">
                ออกใบเสนอราคา (Quotation)
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenQuotationHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <History className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>ประวัติใบเสนอราคา ({savedQuotationCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setIsContactModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>ผู้ติดต่อ ({contacts.length})</span>
            </button>
            {confirmClear ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    onClearQuotation();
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
              disabled={isSavingQuotation}
              onClick={() => void onSaveQuotation()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSavingQuotation ? 'กำลังบันทึก...' : 'บันทึกใบเสนอราคา'}</span>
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

        {/* Tier 2: Table Row Sync Tools */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">เครื่องมือตาราง:</span>
            <button
              type="button"
              onClick={handleSyncAllFromCalculator}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ซิงค์ข้อมูลจากหน้าคำนวณ</span>
            </button>
            <button
              type="button"
              onClick={handleAppendFromCalculator}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เพิ่มรายการจากหน้าคำนวณ</span>
            </button>
            <button
              type="button"
              onClick={handleAddEmptyRow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เพิ่มแถวรายละเอียดย่อย</span>
            </button>
          </div>

          <p className="text-xs text-slate-500">
            คลิกแก้ไขในตารางได้โดยตรง · วางรูปภาพด้วย Ctrl+V ได้ทันที
          </p>
        </div>
      </div>

      {/* Printable Quotation Document */}
      <div className="print-full rounded-xl border border-slate-300 bg-white p-4 sm:p-6 print:border-none print:p-0">
        {/* Yellow QUOTATION Header Bar */}
        <div className="bg-[#FFFF00] py-2 text-center border border-slate-800">
          <h2 className="font-display text-xl font-bold tracking-wide text-slate-950">
            QUOTATION
          </h2>
        </div>

        {/* Metadata Block: Date, Attn, Reference Code, Exchange Rate Box */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2 text-sm text-slate-900 flex-1">
            <div className="flex items-center gap-2">
              <label htmlFor="qt-date" className="w-16 shrink-0 text-xs font-medium text-slate-600">
                Date:
              </label>
              <input
                id="qt-date"
                type="text"
                value={quotation.dateText}
                onChange={(e) => handleFieldChange('dateText', e.target.value)}
                className="w-48 rounded border border-slate-200 px-2 py-1 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:p-0"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="qt-attn" className="w-16 shrink-0 text-xs font-medium text-slate-600">
                  Attn:
                </label>
                <input
                  id="qt-attn"
                  type="text"
                  list="attn-contacts-datalist"
                  value={quotation.attn}
                  onChange={(e) => handleFieldChange('attn', e.target.value)}
                  placeholder="ชื่อผู้ติดต่อ / ลูกค้า"
                  className="w-60 rounded border border-slate-200 px-2 py-1 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:p-0"
                />
                <datalist id="attn-contacts-datalist">
                  {contacts.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.company ? `${c.name} (${c.company})` : c.name}
                    </option>
                  ))}
                </datalist>

                <button
                  type="button"
                  onClick={() => setIsContactModalOpen(true)}
                  className="no-print inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Users className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>เลือกผู้ติดต่อ</span>
                </button>

                {trimmedAttn && !isAttnSaved && (
                  <button
                    type="button"
                    disabled={isSavingAttn}
                    onClick={handleQuickSaveAttn}
                    className="no-print inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSavingAttn ? 'กำลังบันทึก...' : 'บันทึกชื่อนี้'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="qt-ref" className="shrink-0 text-xs font-medium text-slate-600">
                  Ref / Style:
                </label>
                <input
                  id="qt-ref"
                  type="text"
                  value={quotation.referenceCode}
                  onChange={(e) => handleFieldChange('referenceCode', e.target.value)}
                  placeholder="รหัส Style / Order"
                  className="w-52 rounded border border-slate-200 px-2 py-1 font-mono text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none print:border-none print:p-0"
                />
              </div>
            </div>
          </div>

          <div className="shrink-0 self-end border border-slate-800 bg-slate-200/80 px-4 py-1 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums">
            Rate: 1 USD = {fx} THB
          </div>
        </div>

        {/* Quotation Items Table */}
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[960px] table-fixed border-collapse border border-slate-800 text-xs sm:text-sm print:min-w-0">
            <thead>
              <tr className="bg-[#FFFF00] text-center font-bold text-slate-950">
                <th className="border border-slate-800 px-1.5 py-2 w-10">No.</th>
                <th className="border border-slate-800 px-1.5 py-2 w-[84px]">Artwork</th>
                <th className="border border-slate-800 px-2.5 py-2">Option</th>
                <th className="border border-slate-800 px-2 py-2 w-24">Item MA</th>
                <th className="border border-slate-800 px-2 py-2 w-32">Type Pantone</th>
                <th className="border border-slate-800 px-2 py-2 w-24">Size (cm)</th>
                <th className="border border-slate-800 px-2 py-2 w-20">Stitches</th>
                <th className="border border-slate-800 px-2 py-2 w-[74px]">USD ($)</th>
                <th className="border border-slate-800 px-2 py-2 w-[76px]">THB (฿)</th>
                <th className="no-print border border-slate-800 px-1.5 py-2 w-9" aria-label="ลบแถว" />
              </tr>
            </thead>
            <tbody>
              {quotation.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="border border-slate-800 px-4 py-8 text-center text-xs text-slate-500"
                  >
                    ไม่มีรายการในใบเสนอราคา — กดปุ่ม &ldquo;เพิ่มแถวรายละเอียดย่อย&rdquo; หรือไปที่หน้าคำนวณต้นทุนแล้วกด &ldquo;ออกใบเสนอราคา&rdquo; เพื่อนำข้อมูลเข้ามาใหม่
                  </td>
                  <td className="no-print border border-slate-800" />
                </tr>
              ) : (
                quotation.items.map((item) => {
                  const colors = getQuotationItemColors(item);
                  return (
                  <tr key={item.id} className="align-middle hover:bg-slate-50/60">
                  <td className="border border-slate-800 px-1.5 py-1.5 text-center font-mono tabular-nums">
                    <input
                      type="text"
                      value={item.no === 0 ? '' : String(item.no)}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        handleItemChange(item.id, 'no', Number.isNaN(v) ? 0 : v);
                      }}
                      className="w-8 bg-transparent text-center font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                    />
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5">
                    <input
                      type="text"
                      value={item.style}
                      onChange={(e) => handleItemChange(item.id, 'style', e.target.value)}
                      placeholder="Artwork"
                      className="w-full min-w-0 bg-transparent text-center text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                    />
                  </td>
                  <td className="border border-slate-800 px-2.5 py-1.5">
                    <div className="print:hidden grid text-xs leading-relaxed">
                      <span
                        aria-hidden="true"
                        className="col-start-1 row-start-1 invisible whitespace-pre-wrap break-words py-0.5 min-h-[24px]"
                      >
                        {item.option ? (item.option.endsWith('\n') ? `${item.option} ` : item.option) : ' '}
                      </span>
                      <textarea
                        rows={1}
                        value={item.option}
                        onChange={(e) => handleItemChange(item.id, 'option', e.target.value)}
                        placeholder="ประเภทงาน - ชื่องาน / ตำแหน่งปัก"
                        className="col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent py-0.5 text-left text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                      />
                    </div>
                    <div className="hidden print:block whitespace-pre-wrap break-words text-left text-xs leading-relaxed text-slate-900">
                      {item.option || '-'}
                    </div>
                  </td>
                  <td className="border border-slate-800 p-0 align-top">
                    <div className="divide-y divide-slate-200">
                      {colors.map((colorEntry, colorIdx) => (
                        <div key={colorEntry.id} className="flex h-8 items-center gap-1 px-1.5">
                          {colors.length > 1 && (
                            <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums">
                              {colorIdx + 1}.
                            </span>
                          )}
                          <input
                            type="text"
                            value={colorEntry.itemMa}
                            onChange={(e) =>
                              handleColorEntryChange(item.id, colorEntry.id, 'itemMa', e.target.value)
                            }
                            placeholder="รหัสสี"
                            aria-label={`ITEM MA สีที่ ${colorIdx + 1}`}
                            className="w-full min-w-0 bg-transparent text-center text-xs text-slate-800 placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded print:placeholder:text-transparent"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="no-print border-t border-dashed border-slate-200 px-1 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleAddColorEntry(item.id)}
                        className="inline-flex w-full items-center justify-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>เพิ่มสี</span>
                      </button>
                    </div>
                  </td>
                  <td className="border border-slate-800 p-0 align-top">
                    <div className="divide-y divide-slate-200">
                      {colors.map((colorEntry, colorIdx) => (
                        <div key={colorEntry.id} className="flex h-8 items-center gap-1 px-1.5">
                          <input
                            type="text"
                            value={colorEntry.typePanton}
                            onChange={(e) =>
                              handleColorEntryChange(
                                item.id,
                                colorEntry.id,
                                'typePanton',
                                e.target.value
                              )
                            }
                            placeholder="ชื่อสี / Pantone"
                            aria-label={`TYPE PANTON สีที่ ${colorIdx + 1}`}
                            className="w-full min-w-0 bg-transparent text-center text-xs text-slate-800 placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded print:placeholder:text-transparent"
                          />
                          {colors.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveColorEntry(item.id, colorEntry.id)}
                              title="ลบสีนี้"
                              aria-label={`ลบสีที่ ${colorIdx + 1}`}
                              className="no-print shrink-0 rounded p-0.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="no-print border-t border-dashed border-slate-200 px-1 py-1 text-center">
                      <span className="inline-block py-0.5 text-[10px] font-medium text-slate-400 tabular-nums">
                        {colors.length} สี
                      </span>
                    </div>
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5">
                    <input
                      type="text"
                      value={item.sizeCm}
                      onChange={(e) => handleItemChange(item.id, 'sizeCm', e.target.value)}
                      placeholder="H x W"
                      title="ระบุความสูง x ความกว้าง (H x W) ซม."
                      className="w-full bg-transparent text-center font-mono text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                    />
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5">
                    <input
                      type="number"
                      min="0"
                      value={item.stitches || ''}
                      placeholder="-"
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        handleItemChange(item.id, 'stitches', Number.isNaN(v) ? 0 : Math.max(0, v));
                      }}
                      className="w-full bg-transparent text-center font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                    />
                  </td>
                  <td className="border border-slate-800 bg-slate-100/70 px-1.5 py-1.5">
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={item.usdPrice || ''}
                      placeholder="-"
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        handleItemChange(item.id, 'usdPrice', Number.isNaN(v) ? 0 : Math.max(0, v));
                      }}
                      className="w-full bg-transparent text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                    />
                  </td>
                  <td className="border border-slate-800 bg-slate-100/70 px-1.5 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.thbPrice || ''}
                      placeholder="-"
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        handleItemChange(item.id, 'thbPrice', Number.isNaN(v) ? 0 : Math.max(0, v));
                      }}
                      className="w-full bg-transparent text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                    />
                  </td>
                  <td className="no-print border border-slate-800 px-1 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label="ลบแถว"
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
            <tfoot>
              <tr>
                <td colSpan={6} className="border-t border-slate-800" />
                <td className="border border-slate-800 bg-slate-600 px-2 py-1.5 text-center font-mono text-xs font-bold text-white">
                  Total
                </td>
                <td className="border border-slate-800 bg-slate-600 px-2 py-1.5 text-center font-mono text-xs font-bold text-white tabular-nums">
                  {sumUsd.toFixed(sumUsd % 1 === 0 ? 2 : 3).replace(/0$/, '')}
                </td>
                <td className="border border-slate-800 bg-slate-600 px-2 py-1.5 text-center font-mono text-xs font-bold text-white tabular-nums">
                  {formatCurrency(sumThb, 2)}
                </td>
                <td className="no-print" />
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Split Image Area: Left 1-Slot Garment Sample + Right Multi-Image Artwork Gallery */}
        <div className="mt-4">
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                รูปภาพประกอบใบเสนอราคา (ซ้าย: รูปเสื้อตัวอย่าง · ขวา: รูป Artwork {quotation.images.length} รูป)
              </h3>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
                {([2, 3, 4] as const).map((cols) => (
                  <button
                    key={cols}
                    type="button"
                    onClick={() => setImageCols(cols)}
                    className={`rounded-md px-2 py-1 font-medium transition-colors whitespace-nowrap ${
                      imageCols === cols
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cols} รูป/แถว
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={sampleFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    processSampleFile(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => sampleFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <span>{quotation.sampleImage ? 'เปลี่ยนรูปเสื้อตัวอย่าง (ซ้าย)' : 'เพิ่มรูปเสื้อตัวอย่าง (ซ้าย 1 รูป)'}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    processFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>เพิ่มรูป Artwork ด้านขวา (เลือกได้หลายรูป)</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4 md:flex-row md:items-stretch print:flex-row print:items-stretch">
            {/* Left Box: 1 Sample Garment Image Slot */}
            <div
              className={`w-full shrink-0 md:w-64 lg:w-72 print:w-60 ${
                !quotation.sampleImage ? 'no-print' : ''
              }`}
            >
              {quotation.sampleImage ? (
                <div className="relative flex h-full flex-col justify-between border border-slate-800 bg-white p-2.5">
                  <div className="no-print absolute right-2 top-2 z-10 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => sampleFileInputRef.current?.click()}
                      title="เปลี่ยนรูปเสื้อตัวอย่าง"
                      aria-label="เปลี่ยนรูปเสื้อตัวอย่าง"
                      className="rounded-md border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
                    >
                      เปลี่ยนรูป
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveSampleImage}
                      aria-label="ลบรูปเสื้อตัวอย่าง"
                      className="rounded-md border border-slate-200 bg-white/95 p-1 text-slate-500 shadow-sm transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-1 min-h-[192px] items-center justify-center overflow-hidden bg-white">
                    <img
                      src={quotation.sampleImage.dataUrl}
                      alt={quotation.sampleImage.caption || 'รูปเสื้อตัวอย่าง'}
                      referrerPolicy="no-referrer"
                      className="max-h-56 max-w-full object-contain"
                    />
                  </div>

                  <div className="mt-2 border-t border-slate-100 pt-1.5">
                    <input
                      type="text"
                      value={quotation.sampleImage.caption}
                      onChange={(e) => handleSampleCaptionChange(e.target.value)}
                      placeholder="รูปเสื้อตัวอย่าง (Sample Garment)"
                      className="w-full bg-transparent text-center text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded print:placeholder:text-transparent"
                    />
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingSample(true);
                  }}
                  onDragLeave={() => setIsDraggingSample(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingSample(false);
                    if (e.dataTransfer.files) processSampleFile(e.dataTransfer.files);
                  }}
                  onClick={() => sampleFileInputRef.current?.click()}
                  className={`flex h-full min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
                    isDraggingSample
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <ImagePlus className="h-7 w-7 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold text-slate-800">
                    รูปเสื้อตัวอย่าง (ด้านซ้าย 1 ช่อง)
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    คลิกหรือลากรูปเสื้อมาวางที่นี่
                  </p>
                </div>
              )}
            </div>

            {/* Right Gallery: Multiple Artwork & Detail Images */}
            <div className="min-w-0 flex-1">
              {quotation.images.length === 0 ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files) processFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`no-print flex h-full min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                    isDragging
                      ? 'border-blue-600 bg-blue-50/70'
                      : 'border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <ImagePlus className="h-7 w-7 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    รูปภาพประกอบด้านขวา (แนบได้มากกว่า 1 รูป)
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    คลิกเลือกหลายรูป, ลากไฟล์มาวาง หรือกด Ctrl+V เพื่อวางภาพจากคลิปบอร์ด
                  </p>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files) processFiles(e.dataTransfer.files);
                  }}
                  className={`grid gap-4 ${gridColsClass} ${
                    isDragging ? 'rounded-xl ring-2 ring-blue-500 ring-offset-2' : ''
                  }`}
                >
                  {quotation.images.map((img, idx) => (
                    <div
                      key={img.id}
                      className="group relative flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-2.5 print:border-slate-400"
                    >
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(img.id)}
                        aria-label="ลบรูปภาพ"
                        className="no-print absolute right-2 top-2 z-10 rounded-md border border-slate-200 bg-white/95 p-1 text-slate-500 shadow-sm transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <div className="flex h-48 items-center justify-center overflow-hidden bg-white">
                        <img
                          src={img.dataUrl}
                          alt={img.caption || `Artwork ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>

                      <div className="mt-2 border-t border-slate-100 pt-1.5">
                        <input
                          type="text"
                          value={img.caption}
                          onChange={(e) => handleImageCaptionChange(img.id, e.target.value)}
                          placeholder={`คำอธิบายรูปที่ ${idx + 1} (เช่น Artwork ${idx + 1} / ระยะห่าง)`}
                          className="w-full bg-transparent text-center text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded print:placeholder:text-transparent"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Notes & Issuer Signature Area */}
        <div className="mt-6 border-t-2 border-slate-800 pt-4">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between print:flex-row print:items-end print:justify-between">
            {/* Left: Notes & Job Specifications */}
            <div className="min-w-0 flex-1">
              <label
                htmlFor="qt-notes"
                className="block font-display text-xs font-bold tracking-wide text-slate-800"
              >
                Notes &amp; Job Details
              </label>
              <textarea
                id="qt-notes"
                rows={4}
                value={quotation.notes}
                onChange={(e) => handleFieldChange('notes', e.target.value)}
                placeholder="ระบุหมายเหตุหรือรายละเอียดงานเพิ่มเติม เช่น ชนิดด้าย, ชนิดวีราเน่/โฟม, ระยะห่างตำแหน่งปัก, เงื่อนไขการส่งมอบ หรือระยะเวลาผลิต..."
                className="no-print mt-2 w-full rounded-lg border border-slate-300 bg-slate-50/50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              {/* Clean print-only representation of notes so no scrollbar or box clipping occurs */}
              <div className="hidden print:block mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-900">
                {quotation.notes || '-'}
              </div>
            </div>

            {/* Right: Issuer Name & Signature Box */}
            <div className="w-full shrink-0 sm:w-64 print:w-60">
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3 text-center print:border-none print:bg-transparent print:p-0">
                <p className="text-xs font-semibold text-slate-700">
                  Quoted By
                </p>

                {/* Signature Space */}
                <div className="mt-2 flex h-14 items-end justify-center border-b border-slate-800 pb-1">
                  <span className="no-print text-[10px] text-slate-400 select-none">
                    Signature
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-center gap-1 text-xs text-slate-900">
                  <span>(</span>
                  <input
                    id="qt-issuer"
                    type="text"
                    value={quotation.issuerName || ''}
                    onChange={(e) => handleFieldChange('issuerName', e.target.value)}
                    placeholder="ระบุชื่อผู้ออกใบเสนอราคา"
                    aria-label="ชื่อผู้ออกใบเสนอราคา"
                    className="no-print w-44 rounded border border-slate-200 bg-white px-2 py-1 text-center text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  <span className="hidden print:inline-block min-w-[140px] font-medium text-slate-900">
                    {quotation.issuerName?.trim() || '........................................'}
                  </span>
                  <span>)</span>
                </div>

                <p className="mt-1 text-[11px] text-slate-600">
                  Date: {quotation.dateText || '....../....../......'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Contact Database Modal */}
      <ContactDatabaseModal
        isOpen={isContactModalOpen}
        onClose={() => setIsContactModalOpen(false)}
        contacts={contacts}
        currentAttn={quotation.attn}
        onSelectContact={(contact) => handleFieldChange('attn', contact.name)}
        onAddContact={onAddContact}
        onUpdateContact={onUpdateContact}
        onDeleteContact={onDeleteContact}
        userEmail={userEmail}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
        isLoading={contactsLoading}
        errorMessage={contactsError}
      />
    </div>
  );
};
