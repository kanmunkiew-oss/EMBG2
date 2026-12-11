import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, X } from 'lucide-react';
import { ConsumptionItem, ConsumptionSheetData } from '../types/costing';
import {
  calculateConsumptionRow,
  formatConsumptionArtworkSizeText,
  formatMeters,
  formatPiecesPerYard,
  formatYdsPerPiece,
} from '../utils/consumptionCalculator';
import { exportPdfFromPages, sanitizePdfFilename } from '../utils/pdfExporter';

interface ConsumptionPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  sheet: ConsumptionSheetData;
  onExportSuccess?: (filename: string) => void;
}

function buildDefaultFilename(referenceCode: string, dateText: string): string {
  const refPart = referenceCode.trim() ? `_${referenceCode.trim()}` : '';
  const datePart = dateText.trim() ? `_${dateText.trim()}` : '';
  return sanitizePdfFilename(`Consumption${refPart}${datePart}`);
}

function chunkConsumptionItems(items: ConsumptionItem[], maxLinesPerPage: number): ConsumptionItem[][] {
  if (items.length === 0) return [[]];
  const chunks: ConsumptionItem[][] = [];
  let current: ConsumptionItem[] = [];
  let lines = 0;

  for (const item of items) {
    const itemLines = Math.max(3, item.colors?.length || 1);
    if (current.length > 0 && lines + itemLines > maxLinesPerPage) {
      chunks.push(current);
      current = [item];
      lines = itemLines;
    } else {
      current.push(item);
      lines += itemLines;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

const ConsumptionPdfTemplate: React.FC<{
  sheet: ConsumptionSheetData;
  generatedAtText: string;
}> = ({ sheet, generatedAtText }) => {
  const chunks = chunkConsumptionItems(sheet.items || [], 12);
  const totalPages = chunks.length;

  return (
    <>
      {chunks.map((pageItems, pageIdx) => {
        const isLastPage = pageIdx === chunks.length - 1;
        return (
          <div
            key={`cons-page-${pageIdx}`}
            data-pdf-page="true"
            style={{
              width: '1120px',
              height: '792px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              padding: '24px 30px 18px 30px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              overflow: 'hidden',
              fontFamily: '"IBM Plex Sans Thai", "Anuphan", sans-serif',
            }}
          >
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {/* Header Bar */}
              <div
                style={{
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: '1.5px solid #0f172a',
                  padding: '8px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ fontSize: '16px', fontWeight: 700, letterSpacing: '0.04em' }}>
                  {sheet.docTitle || 'EMBROIDERY CONSUMPTION SHEET'}
                </div>
                <div style={{ fontSize: '11.5px', fontFamily: '"IBM Plex Mono", monospace' }}>
                  Date: {sheet.dateText || '-'}
                  {sheet.referenceCode ? ` · Ref: ${sheet.referenceCode}` : ''}
                </div>
              </div>

              {/* Meta Row */}
              <div
                style={{
                  marginTop: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '11.5px',
                  color: '#1e293b',
                }}
              >
                <div>
                  <span style={{ fontWeight: 700, color: '#475569' }}>Customer: </span>
                  <span style={{ fontWeight: 600 }}>{sheet.customerName || '-'}</span>
                </div>
                <div>
                  <span style={{ fontWeight: 700, color: '#475569' }}>Prepared By: </span>
                  <span style={{ fontWeight: 600 }}>{sheet.preparedBy || '-'}</span>
                </div>
              </div>

              {/* Consumption Table */}
              <table
                style={{
                  width: '100%',
                  marginTop: '8px',
                  borderCollapse: 'collapse',
                  border: '1.5px solid #1e293b',
                  fontSize: '10.5px',
                  tableLayout: 'fixed',
                }}
              >
                <thead>
                  <tr>
                    <th
                      colSpan={3}
                      style={{
                        border: '1px solid #1e293b',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        padding: '4px 6px',
                        textAlign: 'center',
                        fontSize: '10px',
                      }}
                    >
                      Order &amp; Style
                    </th>
                    <th
                      colSpan={7}
                      style={{
                        border: '1px solid #1e293b',
                        backgroundColor: '#FFFF00',
                        color: '#020617',
                        padding: '4px 6px',
                        textAlign: 'center',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      {pageItems[0]?.positionLabel?.trim() || 'Consumtion'}
                    </th>
                  </tr>
                  <tr>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#0f172a', color: '#ffffff', padding: '5px 3px', width: '32px' }}>
                      No.
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#0f172a', color: '#ffffff', padding: '5px 6px', width: '124px' }}>
                      Style
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#0f172a', color: '#ffffff', padding: '5px 4px', width: '96px' }}>
                      Artwork Size
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 4px', width: '88px' }}>
                      Graphic / รูปงานปัก
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 6px' }}>
                      Color EMB
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 4px', width: '78px' }}>
                      <div>Thread (m/pc)</div>
                      <div style={{ fontSize: '9px', fontWeight: 400, color: '#334155' }}>(ไหมบน)</div>
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 4px', width: '76px' }}>
                      <div>Bobbin (m/pc)</div>
                      <div style={{ fontSize: '9px', fontWeight: 400, color: '#334155' }}>(ไหมล่าง)</div>
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 4px', width: '90px' }}>
                      <div>Stabilizer (yd/pc)</div>
                      <div style={{ fontSize: '9px', fontWeight: 400, color: '#334155' }}>(1. วีราเน่)</div>
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 4px', width: '94px' }}>
                      <div>Fusible (yd/pc)</div>
                      <div style={{ fontSize: '9px', fontWeight: 400, color: '#334155' }}>(2. วีราเน่ฟิวส์)</div>
                    </th>
                    <th style={{ border: '1px solid #1e293b', backgroundColor: '#FFFF00', color: '#020617', padding: '5px 4px', width: '90px' }}>
                      <div>3D Foam (yd/pc)</div>
                      <div style={{ fontSize: '9px', fontWeight: 400, color: '#334155' }}>(3. โฟมรองปัก)</div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        style={{
                          border: '1px solid #1e293b',
                          padding: '16px',
                          textAlign: 'center',
                          color: '#64748b',
                        }}
                      >
                        -
                      </td>
                    </tr>
                  ) : (
                    pageItems.map((item) => {
                      const res = calculateConsumptionRow(item);
                      return (
                        <tr key={item.id} style={{ backgroundColor: '#ffffff' }}>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 3px',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              fontFamily: '"IBM Plex Mono", monospace',
                              fontWeight: 600,
                            }}
                          >
                            {item.no}
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 6px',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              fontWeight: 600,
                              lineHeight: 1.4,
                              wordBreak: 'break-word',
                            }}
                          >
                            {item.style ? item.style.replace(/\n+/g, ' / ') : '-'}
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 4px',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              fontFamily: '"IBM Plex Mono", monospace',
                              fontSize: '10px',
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                            }}
                          >
                            {item.artworkSizeText ||
                              (item.artworkWidthCm > 0 || item.artworkHeightCm > 0
                                ? formatConsumptionArtworkSizeText(
                                    item.artworkName,
                                    item.artworkWidthCm,
                                    item.artworkHeightCm
                                  )
                                : '-')}
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '4px',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                            }}
                          >
                            {item.graphicImage?.dataUrl ? (
                              <img
                                src={item.graphicImage.dataUrl}
                                alt={item.style || 'Graphic EMB'}
                                style={{
                                  maxHeight: '64px',
                                  maxWidth: '78px',
                                  objectFit: 'contain',
                                  margin: '0 auto',
                                  display: 'block',
                                }}
                              />
                            ) : (
                              <span style={{ color: '#94a3b8' }}>-</span>
                            )}
                          </td>
                          <td
                            colSpan={2}
                            style={{
                              border: '1px solid #1e293b',
                              padding: 0,
                              verticalAlign: 'top',
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                              {res.colorResults.map((cRes, cIdx) => (
                                <div
                                  key={cRes.id}
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 78px',
                                    borderBottom: '1px solid #cbd5e1',
                                  }}
                                >
                                  <div
                                    style={{
                                      borderRight: '1px solid #1e293b',
                                      padding: '4px 6px',
                                      textAlign: 'left',
                                      wordBreak: 'break-word',
                                    }}
                                  >
                                    {cRes.colorName || `Color ${cIdx + 1}`}
                                  </div>
                                  <div
                                    style={{
                                      padding: '4px 4px',
                                      textAlign: 'center',
                                      fontFamily: '"IBM Plex Mono", monospace',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {formatMeters(cRes.finalMeters)}
                                    {item.threadExtraPercent > 0 && (
                                      <div style={{ fontSize: '8.5px', color: '#1d4ed8' }}>
                                        (+{item.threadExtraPercent}%)
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 78px',
                                  backgroundColor: '#f8fafc',
                                  fontWeight: 700,
                                }}
                              >
                                <div
                                  style={{
                                    borderRight: '1px solid #1e293b',
                                    padding: '3px 6px',
                                    textAlign: 'right',
                                    fontSize: '9.5px',
                                    color: '#475569',
                                  }}
                                >
                                  Total Thread / pc
                                </div>
                                <div
                                  style={{
                                    padding: '3px 4px',
                                    textAlign: 'center',
                                    fontFamily: '"IBM Plex Mono", monospace',
                                    fontSize: '10px',
                                  }}
                                >
                                  {formatMeters(res.totalThreadFinalMeters)} m
                                </div>
                              </div>
                            </div>
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 4px',
                              textAlign: 'center',
                              fontFamily: '"IBM Plex Mono", monospace',
                              fontWeight: 600,
                            }}
                          >
                            <div>{formatMeters(res.bobbinFinalMeters)}</div>
                            {item.bobbinExtraPercent > 0 && res.bobbinFinalMeters > 0 && (
                              <div style={{ fontSize: '8.5px', color: '#1d4ed8' }}>
                                (+{item.bobbinExtraPercent}%)
                              </div>
                            )}
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 4px',
                              textAlign: 'center',
                              fontFamily: '"IBM Plex Mono", monospace',
                            }}
                          >
                            {res.stabilizer.enabled ? (
                              <>
                                <div style={{ fontWeight: 700 }}>
                                  {formatYdsPerPiece(res.stabilizer.finalYdsPerPiece)}
                                </div>
                                <div style={{ fontSize: '8.5px', color: '#047857', whiteSpace: 'nowrap' }}>
                                  1yd={formatPiecesPerYard(res.stabilizer.finalPiecesPerYard)}pcs
                                </div>
                                {res.stabilizer.extraPercent > 0 && (
                                  <div style={{ fontSize: '8px', color: '#1d4ed8' }}>
                                    (+{res.stabilizer.extraPercent}%)
                                  </div>
                                )}
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 4px',
                              textAlign: 'center',
                              fontFamily: '"IBM Plex Mono", monospace',
                            }}
                          >
                            {res.fusibleInterlining.enabled ? (
                              <>
                                <div style={{ fontWeight: 700 }}>
                                  {formatYdsPerPiece(res.fusibleInterlining.finalYdsPerPiece)}
                                </div>
                                <div style={{ fontSize: '8.5px', color: '#047857', whiteSpace: 'nowrap' }}>
                                  1yd=
                                  {formatPiecesPerYard(res.fusibleInterlining.finalPiecesPerYard)}
                                  pcs
                                </div>
                                {res.fusibleInterlining.extraPercent > 0 && (
                                  <div style={{ fontSize: '8px', color: '#1d4ed8' }}>
                                    (+{res.fusibleInterlining.extraPercent}%)
                                  </div>
                                )}
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td
                            style={{
                              border: '1px solid #1e293b',
                              padding: '5px 4px',
                              textAlign: 'center',
                              fontFamily: '"IBM Plex Mono", monospace',
                            }}
                          >
                            {res.puffFoam.enabled ? (
                              <>
                                <div style={{ fontWeight: 700 }}>
                                  {formatYdsPerPiece(res.puffFoam.finalYdsPerPiece)}
                                </div>
                                <div style={{ fontSize: '8.5px', color: '#047857', whiteSpace: 'nowrap' }}>
                                  1yd={formatPiecesPerYard(res.puffFoam.finalPiecesPerYard)}pcs
                                </div>
                                {res.puffFoam.extraPercent > 0 && (
                                  <div style={{ fontSize: '8px', color: '#1d4ed8' }}>
                                    (+{res.puffFoam.extraPercent}%)
                                  </div>
                                )}
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {/* Notes on Last Page */}
              {isLastPage && sheet.notes?.trim() && (
                <div
                  style={{
                    marginTop: '14px',
                    border: '1px solid #1e293b',
                    padding: '10px 12px',
                    backgroundColor: '#ffffff',
                    fontSize: '10.5px',
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: '4px' }}>Notes / หมายเหตุ</div>
                  <div style={{ whiteSpace: 'pre-wrap', color: '#334155', lineHeight: 1.45 }}>
                    {sheet.notes.trim()}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                marginTop: '10px',
                paddingTop: '8px',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '10px',
                color: '#64748b',
              }}
            >
              <span>{sheet.docTitle || 'EMBROIDERY CONSUMPTION SHEET'}</span>
              <span>พิมพ์เมื่อ {generatedAtText}</span>
              <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontWeight: 600 }}>
                หน้า {pageIdx + 1} / {totalPages}
              </span>
            </div>
          </div>
        );
      })}
    </>
  );
};

export const ConsumptionPdfModal: React.FC<ConsumptionPdfModalProps> = ({
  isOpen,
  onClose,
  sheet,
  onExportSuccess,
}) => {
  const [filename, setFilename] = useState<string>(() =>
    buildDefaultFilename(sheet.referenceCode, sheet.dateText)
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
    setFilename(buildDefaultFilename(sheet.referenceCode, sheet.dateText));
    setFilenameDirty(false);
    setExportError(null);
  }, [isOpen, sheet.referenceCode, sheet.dateText]);

  useEffect(() => {
    if (!isOpen || filenameDirty) return;
    setFilename(buildDefaultFilename(sheet.referenceCode, sheet.dateText));
  }, [sheet.referenceCode, sheet.dateText, isOpen, filenameDirty]);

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
  }, [isOpen, sheet]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isExporting, onClose]);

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
      aria-labelledby="consumption-pdf-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="consumption-pdf-title"
                className="font-display text-base font-bold text-slate-900 sm:text-lg"
              >
                ส่งออกเอกสาร Consumption PDF
              </h2>
              <p className="text-xs text-slate-500">
                จัดหน้า A4 แนวนอนพร้อมตารางสีด้าย รูปภาพ Graphic EMB และสรุปจำนวนตัวต่อ 1 หลา
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:opacity-60 sm:text-sm"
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
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Filename Bar */}
        <div className="border-b border-slate-200 bg-white px-5 py-3">
          <div className="flex items-center gap-2 max-w-md">
            <label htmlFor="cons-pdf-filename" className="text-xs font-medium text-slate-600 shrink-0">
              ชื่อไฟล์ PDF:
            </label>
            <input
              id="cons-pdf-filename"
              type="text"
              value={filename}
              onChange={(e) => {
                setFilenameDirty(true);
                setFilename(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          {exportError && (
            <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {exportError}
            </div>
          )}
        </div>

        {/* Preview */}
        <div ref={previewContainerRef} className="flex-1 overflow-y-auto bg-slate-200/80 p-5">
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
                  <ConsumptionPdfTemplate sheet={sheet} generatedAtText={generatedAtText} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden Capture Target */}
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
          <ConsumptionPdfTemplate sheet={sheet} generatedAtText={generatedAtText} />
        </div>
      </div>
    </div>
  );
};
