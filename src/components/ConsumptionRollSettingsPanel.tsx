import React from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { ConsumptionRollSettings, ConsumptionRollSpec } from '../types/costing';
import { DEFAULT_CONSUMPTION_ROLL_SETTINGS, YARD_IN_CM } from '../utils/consumptionCalculator';

export type RollMaterialKey = keyof ConsumptionRollSettings;

interface ConsumptionRollSettingsPanelProps {
  rollSettings: ConsumptionRollSettings;
  onChangeRollSettings: (next: ConsumptionRollSettings) => void;
  onResetDefaults?: () => void;
  onClose?: () => void;
}

const ROLL_ITEMS: Array<{
  key: RollMaterialKey;
  orderNo: string;
  titleTh: string;
  titleEn: string;
  widthPresets: number[];
  lengthPresets: number[];
}> = [
  {
    key: 'stabilizer',
    orderNo: '1.',
    titleTh: 'วีราเน่',
    titleEn: 'Stabilizer',
    widthPresets: [90, 100, 110, 150],
    lengthPresets: [25, 50, 100],
  },
  {
    key: 'fusibleInterlining',
    orderNo: '2.',
    titleTh: 'วีราเน่ฟิวส์',
    titleEn: 'Fusible Interlining',
    widthPresets: [90, 100, 110, 150],
    lengthPresets: [25, 50, 100],
  },
  {
    key: 'puffFoam',
    orderNo: '3.',
    titleTh: 'โฟมรองปัก',
    titleEn: '3D Puff Foam',
    widthPresets: [90, 100, 120, 150],
    lengthPresets: [25, 50, 100],
  },
];

export const ConsumptionRollSettingsPanel: React.FC<ConsumptionRollSettingsPanelProps> = ({
  rollSettings,
  onChangeRollSettings,
  onResetDefaults,
  onClose,
}) => {
  const handleSpecChange = (
    key: RollMaterialKey,
    patch: Partial<ConsumptionRollSpec>
  ) => {
    onChangeRollSettings({
      ...rollSettings,
      [key]: {
        ...rollSettings[key],
        ...patch,
      },
    });
  };

  const handleReset = () => {
    if (onResetDefaults) {
      onResetDefaults();
      return;
    }
    onChangeRollSettings(DEFAULT_CONSUMPTION_ROLL_SETTINGS);
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              ตั้งค่าขนาดม้วนวัตถุดิบ (หน้ากว้าง × ความยาวต่อม้วน)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              กำหนดค่าหน้ากว้าง (ซม.) และความยาวต่อม้วน (หลา) ของทั้ง 3 วัตถุดิบ — บันทึกและอัปเดตการคำนวณอัตโนมัติ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>คืนค่าเริ่มต้น</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ปิดเมนูตั้งค่า</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {ROLL_ITEMS.map(({ key, orderNo, titleTh, titleEn, widthPresets, lengthPresets }) => {
          const spec = rollSettings[key];
          const widthCm = Math.max(0, Number(spec.rollWidthCm) || 0);
          const lengthYards = Math.max(0, Number(spec.rollLengthYards) || 0);
          const lengthCm = lengthYards * YARD_IN_CM;
          const areaSqm = (widthCm / 100) * (lengthCm / 100);

          return (
            <div
              key={key}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
            >
              <div className="space-y-4">
                <div className="border-b border-slate-200 pb-2.5">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    {orderNo} {titleTh}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">{titleEn}</p>
                </div>

                {/* Roll Width */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`roll-width-${key}`}
                      className="text-xs font-semibold text-slate-700"
                    >
                      หน้ากว้างต่อม้วน (ซม.)
                    </label>
                    <div className="flex items-center gap-1">
                      {widthPresets.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleSpecChange(key, { rollWidthCm: w })}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                            widthCm === w
                              ? 'bg-blue-700 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id={`roll-width-${key}`}
                      type="number"
                      min="1"
                      step="0.5"
                      value={spec.rollWidthCm || ''}
                      onChange={(e) =>
                        handleSpecChange(key, {
                          rollWidthCm: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-14 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 text-xs text-slate-500">
                      ซม.
                    </span>
                  </div>
                </div>

                {/* Roll Length */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`roll-length-${key}`}
                      className="text-xs font-semibold text-slate-700"
                    >
                      ความยาวต่อม้วน (หลา)
                    </label>
                    <div className="flex items-center gap-1">
                      {lengthPresets.map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => handleSpecChange(key, { rollLengthYards: l })}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                            lengthYards === l
                              ? 'bg-blue-700 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {l} หลา
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id={`roll-length-${key}`}
                      type="number"
                      min="1"
                      step="1"
                      value={spec.rollLengthYards || ''}
                      onChange={(e) =>
                        handleSpecChange(key, {
                          rollLengthYards: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-14 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 text-xs text-slate-500">
                      หลา
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600 font-mono tabular-nums">
                1 ม้วน = {lengthYards} หลา ({Math.round(lengthCm).toLocaleString('th-TH')} ซม.) ·{' '}
                {areaSqm.toFixed(1)} ตร.ม.
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
