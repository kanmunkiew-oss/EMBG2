import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, X } from 'lucide-react';
import { OrderSummaryBreakdown, QuotationData, StandardRates } from '../types/costing';
import { createQuotationItemFromOrder, mergeExistingQuotationFields } from '../utils/costCalculator';
import { exportPdfFromPages, sanitizePdfFilename } from '../utils/pdfExporter';
import { PdfDocumentTemplate, PdfExportScope } from './PdfDocumentTemplate';

interface PdfExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation: QuotationData;
  onUpdateQuotation?: (next: QuotationData) => void;
  orderSummary: OrderSummaryBreakdown;
  rates: StandardRates;
  defaultScope?: PdfExportScope;
  sourceView: 'calculator' | 'quotation';
  onExportSuccess?: (filename: string) => void;
}

function buildDefaultFilename(scope: PdfExportScope, referenceCode: string, dateText: string): string {
  const prefix =
    scope === 'both'
      ? 'Quotation_CostSummary'
      : scope === 'quotation'
      ? 'Quotation'
      : 'CostSummary';
  const refPart = referenceCode.trim() ? `_${referenceCode.trim()}` : '';
  const datePart = dateText.trim() ? `_${dateText.trim()}` : '';
  return sanitizePdfFilename(`${prefix}${refPart}${datePart}`);
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  isOpen,
  onClose,
  quotation,
  onUpdateQuotation,
  orderSummary,
  rates,
  defaultScope = 'both',
  sourceView,
  onExportSuccess,
}) => {
  const [scope, setScope] = useState<PdfExportScope>(defaultScope);
  const [syncFromCalc, setSyncFromCalc] = useState<boolean>(sourceView === 'calculator');
  const [filename, setFilename] = useState<string>(() =>
    buildDefaultFilename(defaultScope, quotation.referenceCode, quotation.dateText)
  );
  const [filenameDirty, setFilenameDirty] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [previewScale, setPreviewScale] = useState(0.68);
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);

  const exportRootRef = useRef<HTMLDivElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewInnerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setScope(defaultScope);
    setSyncFromCalc(sourceView === 'calculator' && Boolean(onUpdateQuotation));
    setFilename(buildDefaultFilename(defaultScope, quotation.referenceCode, quotation.dateText));
    setFilenameDirty(false);
    setExportError(null);
  }, [isOpen, defaultScope, sourceView, quotation.referenceCode, quotation.dateText, onUpdateQuotation]);

  useEffect(() => {
    if (!isOpen || filenameDirty) return;
    setFilename(buildDefaultFilename(scope, quotation.referenceCode, quotation.dateText));
  }, [scope, quotation.referenceCode, quotation.dateText, isOpen, filenameDirty]);

  useEffect(() => {
    if (!isOpen) return;
    const updateScale = () => {
      const el = previewContainerRef.current;
      if (!el) return;
      const available = Math.max(320, el.clientWidth - 40);
      const nextScale = Math.min(0.84, available / 1120);
      setPreviewScale(nextScale);
      if (previewInnerRef.current) {
        setPreviewHeight(previewInnerRef.current.scrollHeight);
      }
    };
    updateScale();
    const raf = requestAnimationFrame(updateScale);
    window.addEventListener('resize', updateScale);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScale);
    };
  }, [isOpen, scope, syncFromCalc, quotation]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isExporting, onClose]);

  const effectiveQuotation = useMemo<QuotationData>(() => {
    if (!syncFromCalc) return quotation;
    const syncedItems = orderSummary.rows.map(({ item, breakdown }, idx) => {
      const existing = quotation.items[idx];
      const generated = createQuotationItemFromOrder(item, breakdown, idx + 1);
      return mergeExistingQuotationFields(generated, existing);
    });
    return {
      ...quotation,
      items: syncedItems,
    };
  }, [quotation, orderSummary, syncFromCalc]);

  const generatedAtText = useMemo(
    () =>
      new Date().toLocaleString('th-TH', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [isOpen]
  );

  if (!isOpen) return null;

  const handleDownloadPdf = async () => {
    if (!exportRootRef.current || isExporting) return;
    setIsExporting(true);
    setExportError(null);

    try {
      // Allow React/DOM layout to settle before canvas capture
      await new Promise((r) => setTimeout(r, 60));
      const finalName = sanitizePdfFilename(filename);
      await exportPdfFromPages(exportRootRef.current, finalName);
      onExportSuccess?.(finalName);
      onClose();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-export-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="pdf-export-modal-title"
                className="font-display text-base font-bold text-slate-900 sm:text-lg"
              >
                ส่งออกเอกสาร PDF (ใบเสนอราคา &amp; สรุปต้นทุน)
              </h2>
              <p className="text-xs text-slate-500">
                จัดหน้า A4 แนวนอนอัตโนมัติ พร้อมฟอนต์ภาษาไทยและรูปภาพครบถ้วน
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>กำลังสร้างไฟล์ PDF...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>ดาวน์โหลด PDF</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              aria-label="ปิดหน้าต่าง"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="border-b border-slate-200 bg-white px-5 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Scope Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">เนื้อหาในไฟล์ PDF:</span>
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setScope('both')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scope === 'both'
                      ? 'bg-white text-blue-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ใบเสนอราคา + สรุปต้นทุน
                </button>
                <button
                  type="button"
                  onClick={() => setScope('quotation')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scope === 'quotation'
                      ? 'bg-white text-blue-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เฉพาะใบเสนอราคา
                </button>
                <button
                  type="button"
                  onClick={() => setScope('cost_summary')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scope === 'cost_summary'
                      ? 'bg-white text-blue-700 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เฉพาะสรุปต้นทุน
                </button>
              </div>
            </div>

            {/* Filename Input */}
            <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
              <label htmlFor="pdf-filename" className="text-xs font-medium text-slate-600 shrink-0">
                ชื่อไฟล์:
              </label>
              <input
                id="pdf-filename"
                type="text"
                value={filename}
                onChange={(e) => {
                  setFilenameDirty(true);
                  setFilename(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Quick Header Metadata & Sync Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
            <div className="flex flex-wrap items-center gap-3">
              {onUpdateQuotation && (
                <>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="pdf-attn" className="text-xs font-medium text-slate-600">
                      Attn:
                    </label>
                    <input
                      id="pdf-attn"
                      type="text"
                      value={quotation.attn}
                      onChange={(e) =>
                        onUpdateQuotation({ ...quotation, attn: e.target.value })
                      }
                      placeholder="ชื่อผู้ติดต่อ / ลูกค้า"
                      className="w-44 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="pdf-ref" className="text-xs font-medium text-slate-600">
                      Ref / Style:
                    </label>
                    <input
                      id="pdf-ref"
                      type="text"
                      value={quotation.referenceCode}
                      onChange={(e) =>
                        onUpdateQuotation({ ...quotation, referenceCode: e.target.value })
                      }
                      placeholder="รหัส Order / Style"
                      className="w-40 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            {scope !== 'cost_summary' && onUpdateQuotation && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={syncFromCalc}
                  onChange={(e) => setSyncFromCalc(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>ใช้ข้อมูลรายการล่าสุดจากหน้าคำนวณ</span>
                {syncFromCalc && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                )}
              </label>
            )}
          </div>

          {exportError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {exportError}
            </div>
          )}
        </div>

        {/* Scaled Document Preview */}
        <div
          ref={previewContainerRef}
          className="flex-1 overflow-y-auto bg-slate-200/80 p-5"
        >
          <div className="mx-auto flex flex-col items-center">
            <div
              style={{
                width: `${1120 * previewScale}px`,
                height: previewHeight ? `${previewHeight * previewScale}px` : undefined,
                overflow: 'hidden',
              }}
            >
              <div
                ref={previewInnerRef}
                style={{
                  width: '1120px',
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <div className="space-y-5 [&>[data-pdf-page='true']]:shadow-lg [&>[data-pdf-page='true']]:ring-1 [&>[data-pdf-page='true']]:ring-slate-300">
                  <PdfDocumentTemplate
                    scope={scope}
                    quotation={effectiveQuotation}
                    orderSummary={orderSummary}
                    rates={rates}
                    generatedAtText={generatedAtText}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden 1:1 Unscaled Capture Target for Crisp PDF Export */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-20000px',
          top: 0,
          width: '1120px',
          pointerEvents: 'none',
          zIndex: -1,
        }}
      >
        <div ref={exportRootRef}>
          <PdfDocumentTemplate
            scope={scope}
            quotation={effectiveQuotation}
            orderSummary={orderSummary}
            rates={rates}
            generatedAtText={generatedAtText}
          />
        </div>
      </div>
    </div>
  );
};
