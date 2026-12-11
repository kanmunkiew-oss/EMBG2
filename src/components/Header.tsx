import React from 'react';
import { FileSpreadsheet, FileText, Save } from 'lucide-react';

export type ActiveTab = 'calculator' | 'consumption' | 'quotation' | 'settings' | 'history';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onSaveOrder: () => void;
  onCreateQuotation: () => void;
  savedCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onSaveOrder,
  onCreateQuotation,
  savedCount,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('calculator')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          ระบบคำนวณต้นทุนงานปัก
        </button>

        {/* Zone 2: Clean Text Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="เมนูหลัก">
          <button
            type="button"
            onClick={() => onSelectTab('calculator')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
              activeTab === 'calculator'
                ? 'text-blue-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            คำนวณต้นทุนและราคาขาย
            {activeTab === 'calculator' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('consumption')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
              activeTab === 'consumption'
                ? 'text-blue-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            คำนวน Consumption
            {activeTab === 'consumption' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700" />
            )}
          </button>

          <button
            type="button"
            onClick={onCreateQuotation}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
              activeTab === 'quotation'
                ? 'text-blue-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ใบเสนอราคา
            {activeTab === 'quotation' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
              activeTab === 'settings'
                ? 'text-blue-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ตั้งค่าตัวแปรมาตรฐาน
            {activeTab === 'settings' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('history')}
            className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
              activeTab === 'history'
                ? 'text-blue-700'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ประวัติ ({savedCount})
            {activeTab === 'history' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700" />
            )}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onSaveOrder}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 active:bg-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>บันทึกใบคำนวณ</span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Strip */}
      <div className="flex md:hidden border-t border-slate-100 px-4 py-2 gap-4 overflow-x-auto">
        <button
          type="button"
          onClick={() => onSelectTab('calculator')}
          className={`text-xs font-medium py-1 whitespace-nowrap shrink-0 ${
            activeTab === 'calculator' ? 'text-blue-700 underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          คำนวณต้นทุน
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('consumption')}
          className={`inline-flex items-center gap-1 text-xs font-medium py-1 whitespace-nowrap shrink-0 ${
            activeTab === 'consumption' ? 'text-blue-700 underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Consumption</span>
        </button>
        <button
          type="button"
          onClick={onCreateQuotation}
          className={`inline-flex items-center gap-1 text-xs font-medium py-1 whitespace-nowrap shrink-0 ${
            activeTab === 'quotation' ? 'text-blue-700 underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span>ใบเสนอราคา</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          className={`text-xs font-medium py-1 whitespace-nowrap shrink-0 ${
            activeTab === 'settings' ? 'text-blue-700 underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          ตั้งค่ามาตรฐาน
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('history')}
          className={`text-xs font-medium py-1 whitespace-nowrap shrink-0 ${
            activeTab === 'history' ? 'text-blue-700 underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          ประวัติ ({savedCount})
        </button>
      </div>
    </header>
  );
};
