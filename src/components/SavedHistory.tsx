import React, { useState } from 'react';
import {
  ArrowUpRight,
  Calculator,
  CloudUpload,
  FileDown,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Printer,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { SavedCalculation, SavedConsumption, SavedQuotation } from '../types/costing';
import { calculateConsumptionRow, formatMeters, formatYdsPerPiece } from '../utils/consumptionCalculator';
import { formatCurrency, formatNumber } from '../utils/costCalculator';

export type HistorySubTab = 'calculations' | 'consumptions' | 'quotations';

interface SavedHistoryProps {
  activeSubTab: HistorySubTab;
  onSelectSubTab: (tab: HistorySubTab) => void;
  items: SavedCalculation[];
  onLoadItem: (item: SavedCalculation) => void;
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
  onGoToCalculator: () => void;
  quotations: SavedQuotation[];
  onLoadQuotation: (entry: SavedQuotation) => Promise<void> | void;
  onPrintQuotation: (entry: SavedQuotation) => Promise<void> | void;
  onExportQuotationPdf: (entry: SavedQuotation) => Promise<void> | void;
  onDeleteQuotation: (id: string) => Promise<void> | void;
  onClearAllQuotations: () => Promise<void> | void;
  onGoToQuotation: () => void;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  isLoading: boolean;
  errorMessage: string | null;
  localHistoryCount: number;
  onImportLocalToCloud: () => Promise<void>;
  isImportingLocal: boolean;
  quotationsLoading: boolean;
  quotationsError: string | null;
  localQuotationCount: number;
  onImportLocalQuotationsToCloud: () => Promise<void>;
  isImportingLocalQuotations: boolean;
  consumptions: SavedConsumption[];
  onLoadConsumption: (entry: SavedConsumption) => Promise<void> | void;
  onPrintConsumption: (entry: SavedConsumption) => Promise<void> | void;
  onExportConsumptionPdf: (entry: SavedConsumption) => Promise<void> | void;
  onDeleteConsumption: (id: string) => Promise<void> | void;
  onClearAllConsumptions: () => Promise<void> | void;
  onGoToConsumption: () => void;
  consumptionsLoading: boolean;
  consumptionsError: string | null;
  localConsumptionCount: number;
  onImportLocalConsumptionsToCloud: () => Promise<void>;
  isImportingLocalConsumptions: boolean;
}

export const SavedHistory: React.FC<SavedHistoryProps> = ({
  activeSubTab,
  onSelectSubTab,
  items,
  onLoadItem,
  onDeleteItem,
  onClearAll,
  onGoToCalculator,
  quotations,
  onLoadQuotation,
  onPrintQuotation,
  onExportQuotationPdf,
  onDeleteQuotation,
  onClearAllQuotations,
  onGoToQuotation,
  userEmail,
  onSignIn,
  onSignOut,
  isLoading,
  errorMessage,
  localHistoryCount,
  onImportLocalToCloud,
  isImportingLocal,
  quotationsLoading,
  quotationsError,
  localQuotationCount,
  onImportLocalQuotationsToCloud,
  isImportingLocalQuotations,
  consumptions,
  onLoadConsumption,
  onPrintConsumption,
  onExportConsumptionPdf,
  onDeleteConsumption,
  onClearAllConsumptions,
  onGoToConsumption,
  consumptionsLoading,
  consumptionsError,
  localConsumptionCount,
  onImportLocalConsumptionsToCloud,
  isImportingLocalConsumptions,
}) => {
  const [query, setQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const getOrderTitle = (item: SavedCalculation) => {
    const rowList =
      item.items && item.items.length > 0 ? item.items : item.inputs ? [item.inputs] : [];
    if (rowList.length === 0) return 'ไม่ระบุชื่อออเดอร์';
    const first = rowList[0].orderName || 'ไม่ระบุชื่อออเดอร์';
    return rowList.length > 1 ? `${first} (+${rowList.length - 1} แถว)` : first;
  };

  const getWorkSubtitle = (item: SavedCalculation) => {
    const rowList =
      item.items && item.items.length > 0 ? item.items : item.inputs ? [item.inputs] : [];
    if (rowList.length === 0) return '';
    if (rowList.length > 1) return `${rowList.length} รายการงาน`;
    if (rowList[0].workType === 'laser') return 'งานเลเซอร์';
    return rowList[0].workType === 'patch' ? 'ปัก Patch' : 'ปัก Direct';
  };

  const normalizedQuery = query.trim().toLowerCase();

  const filteredCalculations = items.filter((item) =>
    getOrderTitle(item).toLowerCase().includes(normalizedQuery)
  );

  const filteredQuotations = quotations.filter((entry) => {
    if (!normalizedQuery) return true;
    const q = entry.quotation;
    const itemText = q.items.map((it) => `${it.style} ${it.option}`).join(' ');
    const haystack = `${q.referenceCode} ${q.attn} ${q.dateText} ${q.issuerName || ''} ${itemText}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const filteredConsumptions = consumptions.filter((entry) => {
    if (!normalizedQuery) return true;
    const s = entry.sheet;
    const itemText = s.items.map((it) => `${it.style} ${it.artworkSizeText}`).join(' ');
    const haystack = `${s.referenceCode} ${s.customerName} ${s.dateText} ${s.preparedBy || ''} ${itemText}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const activeListCount =
    activeSubTab === 'calculations'
      ? items.length
      : activeSubTab === 'consumptions'
      ? consumptions.length
      : quotations.length;
  const combinedError =
    activeSubTab === 'calculations'
      ? errorMessage
      : activeSubTab === 'consumptions'
      ? consumptionsError || errorMessage
      : quotationsError || errorMessage;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            ประวัติการคำนวณ Consumption และใบเสนอราคา
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            ดูรายการคำนวณต้นทุน ใบคำนวณ Consumption และใบเสนอราคาพร้อมรูปภาพประกอบที่บันทึกไว้
          </p>
        </div>

        {activeListCount > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  activeSubTab === 'calculations'
                    ? 'ค้นหาชื่องาน...'
                    : activeSubTab === 'consumptions'
                    ? 'ค้นหา Style / ลูกค้า / Ref...'
                    : 'ค้นหา Ref / Attn / ชื่องาน...'
                }
                className="rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            {confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (activeSubTab === 'calculations') {
                      onClearAll();
                    } else if (activeSubTab === 'consumptions') {
                      void onClearAllConsumptions();
                    } else {
                      void onClearAllQuotations();
                    }
                    setConfirmClearAll(false);
                  }}
                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
                >
                  ยืนยันล้างทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                {activeSubTab === 'calculations'
                  ? 'ล้างประวัติใบคำนวณ'
                  : activeSubTab === 'consumptions'
                  ? 'ล้างประวัติ Consumption'
                  : 'ล้างประวัติใบเสนอราคา'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              onSelectSubTab('calculations');
              setConfirmClearAll(false);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              activeSubTab === 'calculations'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>ประวัติใบคำนวณต้นทุน ({items.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectSubTab('consumptions');
              setConfirmClearAll(false);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              activeSubTab === 'consumptions'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>ประวัติ Consumption ({consumptions.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectSubTab('quotations');
              setConfirmClearAll(false);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              activeSubTab === 'quotations'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>ประวัติใบเสนอราคา ({quotations.length})</span>
          </button>
        </div>
      </div>

      {/* Cloud Database Account Strip */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {userEmail ? (
            <>
              <div className="flex items-center gap-2 text-slate-700">
                <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  เชื่อมต่อฐานข้อมูล Cloud แล้ว: <strong className="text-slate-900">{userEmail}</strong>
                  {(activeSubTab === 'quotations' || activeSubTab === 'consumptions') && (
                    <span className="ml-1.5 text-slate-500">
                      (ข้อมูลซิงค์ Cloud · รูปภาพประกอบเก็บในเครื่องนี้อัตโนมัติ)
                    </span>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeSubTab === 'calculations' && localHistoryCount > 0 && (
                  <button
                    type="button"
                    onClick={onImportLocalToCloud}
                    disabled={isImportingLocal}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isImportingLocal
                        ? 'กำลังนำเข้า...'
                        : `นำเข้าใบคำนวณจากเครื่องนี้ (${localHistoryCount})`}
                    </span>
                  </button>
                )}
                {activeSubTab === 'consumptions' && localConsumptionCount > 0 && (
                  <button
                    type="button"
                    onClick={onImportLocalConsumptionsToCloud}
                    disabled={isImportingLocalConsumptions}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isImportingLocalConsumptions
                        ? 'กำลังนำเข้า...'
                        : `นำเข้า Consumption จากเครื่องนี้ (${localConsumptionCount})`}
                    </span>
                  </button>
                )}
                {activeSubTab === 'quotations' && localQuotationCount > 0 && (
                  <button
                    type="button"
                    onClick={onImportLocalQuotationsToCloud}
                    disabled={isImportingLocalQuotations}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isImportingLocalQuotations
                        ? 'กำลังนำเข้า...'
                        : `นำเข้าใบเสนอราคาจากเครื่องนี้ (${localQuotationCount})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ออกจากระบบ</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-slate-600">
                กำลังบันทึกในเครื่องเบราว์เซอร์ (รวมรูปภาพที่แนบในใบเสนอราคา) — เข้าสู่ระบบ Google เพื่อซิงค์ข้อมูลข้ามอุปกรณ์
              </span>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เข้าสู่ระบบ Google (Cloud DB)</span>
              </button>
            </>
          )}
        </div>
        {combinedError && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {combinedError}
          </p>
        )}
      </div>

      {/* Tab Content */}
      {activeSubTab === 'calculations' ? (
        isLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
            กำลังโหลดประวัติใบคำนวณจาก Cloud...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900">
              ยังไม่มีใบคำนวณที่บันทึกไว้
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              เมื่อคุณคำนวณต้นทุนออเดอร์เสร็จแล้ว สามารถกดปุ่ม "บันทึกใบคำนวณ" ด้านบนเพื่อเก็บไว้เปรียบเทียบหรือเปิดกลับมาแก้ไขภายหลังได้
            </p>
            <button
              type="button"
              onClick={onGoToCalculator}
              className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              กลับไปหน้าคำนวณต้นทุน
            </button>
          </div>
        ) : filteredCalculations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-sm text-slate-600">ไม่พบรายการที่ตรงกับคำค้น "{query}"</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">วันที่บันทึก</th>
                    <th className="px-3 py-3">ชื่องาน / ออเดอร์</th>
                    <th className="px-3 py-3 text-right">จำนวน · ฝีเข็ม</th>
                    <th className="px-3 py-3 text-right">ขาย (Fanatic)</th>
                    <th className="px-3 py-3 text-right">ต้นทุนรวม</th>
                    <th className="px-3 py-3 text-right">กำไร/ชุด</th>
                    <th className="py-3 pl-3 pr-5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCalculations.map((item) => {
                    const fq = item.breakdown.fanaticQuote;
                    const marginPositive = fq ? fq.grossProfitPerPieceThb >= 0 : true;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {new Date(item.createdAt).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-900">
                          <div className="max-w-xs truncate">{getOrderTitle(item)}</div>
                          <div className="text-xs font-normal text-slate-500">
                            {getWorkSubtitle(item)}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatNumber(item.breakdown.quantity)} ชิ้น ·{' '}
                          {formatNumber(item.breakdown.stitches)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                          {fq ? `${formatCurrency(fq.totalThbPerPiece, 3)} บ.` : '-'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(item.breakdown.grandTotalOrder)} บ.
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            marginPositive ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {fq
                            ? `${marginPositive ? '+' : ''}${formatCurrency(
                                fq.grossProfitPerPieceThb
                              )} บ. (${fq.grossMarginPct.toFixed(0)}%)`
                            : '-'}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onLoadItem(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <span>โหลดข้อมูล</span>
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              aria-label="ลบรายการ"
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : activeSubTab === 'consumptions' ? (
        consumptionsLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
            กำลังโหลดประวัติ Consumption...
          </div>
        ) : consumptions.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900">
              ยังไม่มีใบคำนวณ Consumption ที่บันทึกไว้
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
              เมื่อคำนวณไหมบน ไหมล่าง วีราเน่ วีราเน่ฟิวส์ และโฟมรองปักเสร็จแล้ว กดปุ่ม &ldquo;บันทึก Consumption&rdquo; เพื่อเก็บไว้ดูย้อนหลังและส่งออก PDF
            </p>
            <button
              type="button"
              onClick={onGoToConsumption}
              className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              ไปที่หน้าคำนวน Consumption
            </button>
          </div>
        ) : filteredConsumptions.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-sm text-slate-600">ไม่พบรายการ Consumption ที่ตรงกับคำค้น &ldquo;{query}&rdquo;</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">วันที่บันทึก / วันที่เอกสาร</th>
                    <th className="px-3 py-3">ลูกค้า · Ref / Style</th>
                    <th className="px-3 py-3 text-right">ไหมบน / ไหมล่าง (m/pc)</th>
                    <th className="px-3 py-3 text-right">วัสดุแผ่น (Ysd/pc)</th>
                    <th className="py-3 pl-3 pr-5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConsumptions.map((entry) => {
                    const s = entry.sheet;
                    const first = s.items[0];
                    const firstRes = first ? calculateConsumptionRow(first) : null;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                          <div className="font-mono text-xs text-slate-700 tabular-nums">
                            {new Date(entry.savedAt).toLocaleString('th-TH', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            วันที่เอกสาร: {s.dateText || '-'}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-slate-900">
                            {s.customerName?.trim() || first?.style?.replace(/\n+/g, ' / ') || 'ไม่ระบุ Style'}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="font-mono">Ref: {s.referenceCode?.trim() || '-'}</span>
                            <span>· {s.items.length} รายการ</span>
                            {entry.graphicImageCount > 0 && (
                              <span>· รูป {entry.graphicImageCount} รูป</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {firstRes ? (
                            <>
                              <div className="font-semibold text-slate-900">
                                บน: {formatMeters(firstRes.totalThreadFinalMeters)} m
                              </div>
                              <div className="text-slate-500">
                                ล่าง: {formatMeters(firstRes.bobbinFinalMeters)} m
                              </div>
                            </>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {firstRes ? (
                            <div className="space-y-0.5 text-slate-700">
                              <div>วีราเน่: {firstRes.stabilizer.enabled ? formatYdsPerPiece(firstRes.stabilizer.finalYdsPerPiece) : '-'}</div>
                              <div>ฟิวส์: {firstRes.fusibleInterlining.enabled ? formatYdsPerPiece(firstRes.fusibleInterlining.finalYdsPerPiece) : '-'} · โฟม: {firstRes.puffFoam.enabled ? formatYdsPerPiece(firstRes.puffFoam.finalYdsPerPiece) : '-'}</div>
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void onLoadConsumption(entry)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <span>เปิดดู</span>
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onPrintConsumption(entry)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>พิมพ์</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void onExportConsumptionPdf(entry)}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                            >
                              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteConsumption(entry.id)}
                              aria-label="ลบใบคำนวณ Consumption"
                              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : quotationsLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
          กำลังโหลดประวัติใบเสนอราคา...
        </div>
      ) : quotations.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <h2 className="font-display text-base font-semibold text-slate-900">
            ยังไม่มีใบเสนอราคาที่บันทึกไว้
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            เมื่อจัดทำใบเสนอราคาและแนบรูปภาพเรียบร้อยแล้ว กดปุ่ม "บันทึกใบเสนอราคา" เพื่อเก็บไว้ดูย้อนหลังและพิมพ์ซ้ำได้ทันที
          </p>
          <button
            type="button"
            onClick={onGoToQuotation}
            className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            ไปที่หน้าออกใบเสนอราคา
          </button>
        </div>
      ) : filteredQuotations.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm text-slate-600">ไม่พบใบเสนอราคาที่ตรงกับคำค้น "{query}"</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">วันที่บันทึก / วันที่เอกสาร</th>
                  <th className="px-3 py-3">ลูกค้า (Attn) · Ref / Style</th>
                  <th className="px-3 py-3">รายการงาน</th>
                  <th className="px-3 py-3">รูปภาพที่แนบ</th>
                  <th className="px-3 py-3 text-right">ยอดรวม (USD / บาท)</th>
                  <th className="py-3 pl-3 pr-5 text-right">ดูย้อนหลัง / พิมพ์</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQuotations.map((entry) => {
                  const q = entry.quotation;
                  const firstOption =
                    q.items[0]?.option || q.items[0]?.style || 'ไม่ระบุรายละเอียด';
                  const totalAttachments =
                    (entry.hasSampleImage ? 1 : 0) + (entry.artworkImageCount || 0);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-700 tabular-nums">
                          {new Date(entry.savedAt).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          วันที่ใบเสนอราคา: {q.dateText || '-'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">
                          {q.attn?.trim() || 'ไม่ระบุผู้ติดต่อ'}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span className="font-mono">
                            Ref: {q.referenceCode?.trim() || '-'}
                          </span>
                          {q.issuerName?.trim() && (
                            <span>· ผู้ออก: {q.issuerName.trim()}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="max-w-xs truncate font-medium text-slate-900">
                          {firstOption}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {q.items.length} รายการ
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {totalAttachments > 0 ? (
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            <ImageIcon className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                            <span>
                              {entry.hasSampleImage ? 'รูปเสื้อ' : ''}
                              {entry.hasSampleImage && entry.artworkImageCount > 0 ? ' + ' : ''}
                              {entry.artworkImageCount > 0
                                ? `Artwork ${entry.artworkImageCount} รูป`
                                : ''}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">ไม่มีรูปแนบ</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-blue-700">
                          ${entry.totalUsd.toFixed(entry.totalUsd % 1 === 0 ? 2 : 3)}
                        </div>
                        <div className="text-xs text-slate-700">
                          {formatCurrency(entry.totalThb, 2)} บ.
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void onLoadQuotation(entry)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <span>เปิดดู</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onPrintQuotation(entry)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>พิมพ์</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onExportQuotationPdf(entry)}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                          >
                            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteQuotation(entry.id)}
                            aria-label="ลบใบเสนอราคา"
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
