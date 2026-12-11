import React from 'react';
import { CloudUpload, LogIn, LogOut, RotateCcw, UserCheck } from 'lucide-react';
import {
  ConsumptionRollSettings,
  FanaticRateConfig,
  LaserRateConfig,
  StandardRates,
} from '../types/costing';
import {
  calculateDepreciationPerDay,
  calculateLaserSellingPriceThb,
  calculateLaserUnitCost,
  DEFAULT_LASER_RATES,
  formatCurrency,
  formatNumber,
} from '../utils/costCalculator';
import { ConsumptionRollSettingsPanel } from './ConsumptionRollSettingsPanel';

interface StandardSettingsProps {
  rates: StandardRates;
  onUpdateRates: (next: StandardRates) => void;
  onResetDefaults: () => void;
  onBackToCalculator: () => void;
  rollSettings?: ConsumptionRollSettings;
  onUpdateRollSettings?: (next: ConsumptionRollSettings) => void;
  onResetRollSettings?: () => void;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveToCloud: () => Promise<void>;
  isSavingCloud: boolean;
  hasCloudSettings: boolean;
  cloudError: string | null;
  lastUpdatedAtMs?: number;
  cloudUpdatedAtMs?: number;
}

interface SettingInputProps {
  id: string;
  label: string;
  unit: string;
  value: number;
  step?: string;
  min?: number;
  onChange: (val: number) => void;
}

const SettingInput: React.FC<SettingInputProps> = ({
  id,
  label,
  unit,
  value,
  step = 'any',
  min = 0,
  onChange,
}) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
      {label}
    </label>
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
        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-20 font-mono text-sm font-medium text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
      />
      <span className="pointer-events-none absolute right-3 text-xs text-slate-500">
        {unit}
      </span>
    </div>
  </div>
);

export const StandardSettings: React.FC<StandardSettingsProps> = ({
  rates,
  onUpdateRates,
  onResetDefaults,
  onBackToCalculator,
  rollSettings,
  onUpdateRollSettings,
  onResetRollSettings,
  userEmail,
  onSignIn,
  onSignOut,
  onSaveToCloud,
  isSavingCloud,
  hasCloudSettings,
  cloudError,
  lastUpdatedAtMs = 0,
  cloudUpdatedAtMs = 0,
}) => {
  const update = <K extends keyof StandardRates>(key: K, value: StandardRates[K]) => {
    onUpdateRates({ ...rates, [key]: value });
  };

  const updateFanatic = <K extends keyof FanaticRateConfig>(key: K, value: number) => {
    onUpdateRates({
      ...rates,
      fanatic: { ...rates.fanatic, [key]: value },
    });
  };

  const laserRates = rates.laser || DEFAULT_LASER_RATES;

  const updateLaser = <K extends keyof LaserRateConfig>(key: K, value: number) => {
    onUpdateRates({
      ...rates,
      laser: { ...laserRates, [key]: value },
    });
  };

  const dailyLaborCost = rates.workersCount * rates.dailyWagePerWorker;
  const dailyDepreciation = calculateDepreciationPerDay(rates);
  const dailyOverheadTotal = rates.electricityPerDay + dailyDepreciation;
  const laserUnitCost = calculateLaserUnitCost(laserRates);
  const laserSellingPriceThb = calculateLaserSellingPriceThb(laserRates);
  const laserSellingPriceUsd =
    rates.fanatic.exchangeRate > 0 ? laserSellingPriceThb / rates.fanatic.exchangeRate : 0;

  const formattedLastUpdated =
    lastUpdatedAtMs > 0
      ? new Date(lastUpdatedAtMs).toLocaleString('th-TH', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : null;
  const hasNewerLocalEdits = lastUpdatedAtMs > (cloudUpdatedAtMs || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            ตั้งค่าตัวแปรมาตรฐานและเรทลูกค้า Fanatic
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            ปรับแก้ต้นทุนวัตถุดิบ ค่าแรง สเปกเครื่องจักร ค่าเสื่อมราคา และเรทราคาขายลูกค้า
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>คืนค่ามาตรฐานเริ่มต้น</span>
          </button>
          <button
            type="button"
            onClick={onBackToCalculator}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            กลับไปคำนวณออเดอร์
          </button>
        </div>
      </div>

      {/* Cloud Database Sync Strip */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {userEmail ? (
            <>
              <div className="flex items-start gap-2 text-slate-700">
                <UserCheck className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <div>
                    <span>เชื่อมต่อฐานข้อมูล Cloud แบบ Real-time แล้ว: </span>
                    <strong className="text-slate-900">{userEmail}</strong>
                    {!hasCloudSettings && (
                      <span className="ml-1.5 text-slate-500">
                        (ยังไม่มีชุดตัวแปรบน Cloud — ระบบจะซิงค์อัตโนมัติเมื่อมีการแก้ไข)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isSavingCloud
                      ? 'กำลังอัปเดตตัวแปรมาตรฐานและขนาดม้วนลงฐานข้อมูล...'
                      : 'ทุกการปรับแก้จะอัปเดตลงฐานข้อมูลแบบ Real-time อัตโนมัติ'}
                    {formattedLastUpdated && ` · อัปเดตล่าสุด ${formattedLastUpdated}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onSaveToCloud}
                  disabled={isSavingCloud}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isSavingCloud ? 'กำลังอัปเดต...' : 'บันทึกลง Cloud'}</span>
                </button>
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
              <div className="space-y-0.5 text-slate-600">
                <div className="font-medium text-slate-800">
                  รับค่ามาตรฐานล่าสุดจากฐานข้อมูลแบบ Real-time
                  {formattedLastUpdated && (
                    <span className="ml-1.5 font-normal text-slate-500">
                      (อัปเดตล่าสุด {formattedLastUpdated})
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {hasNewerLocalEdits
                    ? 'ค่าที่ปรับแก้ล่าสุดถูกบันทึกไว้ในเครื่องตามเวลาล่าสุดแล้ว แม้ไม่ได้เข้าสู่ระบบ (เข้าสู่ระบบ Google เพื่อส่งขึ้น Cloud)'
                    : 'ค่าที่ปรับแก้ในหน้านี้จะคงอยู่ตามเวลาล่าสุดที่แก้ไขแม้ไม่ได้เข้าสู่ระบบ และซิงค์อัปเดตขึ้น Cloud เมื่อเข้าสู่ระบบ Google'}
                </div>
              </div>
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
        {cloudError && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {cloudError}
          </p>
        )}
      </div>

      {/* Fanatic Customer Rate Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            ตารางเรทราคางานปักลูกค้า Fanatic (USD / THB)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            ตั้งค่าอัตราแลกเปลี่ยนและราคาต่อชิ้นตามช่วงฝีเข็ม (Direct และ Patch)
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <SettingInput
            id="fanatic-fx"
            label="อัตราแลกเปลี่ยน (1$)"
            unit="บาท"
            step="0.1"
            value={rates.fanatic.exchangeRate}
            onChange={(v) => updateFanatic('exchangeRate', v)}
          />
          <SettingInput
            id="fanatic-tier1-usd"
            label={`≤ ${formatNumber(rates.fanatic.tier1Max)} ฝีเข็ม`}
            unit="USD"
            step="0.005"
            value={rates.fanatic.tier1Usd}
            onChange={(v) => updateFanatic('tier1Usd', v)}
          />
          <SettingInput
            id="fanatic-tier2-usd"
            label={`${formatNumber(rates.fanatic.tier1Max + 1)}–${formatNumber(rates.fanatic.tier2Max)} ฝีเข็ม`}
            unit="USD"
            step="0.005"
            value={rates.fanatic.tier2Usd}
            onChange={(v) => updateFanatic('tier2Usd', v)}
          />
          <SettingInput
            id="fanatic-tier3-usd"
            label={`${formatNumber(rates.fanatic.tier2Max + 1)}–${formatNumber(rates.fanatic.tier3Max)} ฝีเข็ม`}
            unit="USD"
            step="0.005"
            value={rates.fanatic.tier3Usd}
            onChange={(v) => updateFanatic('tier3Usd', v)}
          />
          <SettingInput
            id="fanatic-tier4-usd"
            label={`≥ ${formatNumber(rates.fanatic.tier3Max + 1)} (ต่อ 1,000)`}
            unit="USD/1k"
            step="0.005"
            value={rates.fanatic.tier4RatePer1kUsd}
            onChange={(v) => updateFanatic('tier4RatePer1kUsd', v)}
          />
          <SettingInput
            id="fanatic-patch-usd"
            label="บวกเพิ่มงาน Patch"
            unit="USD/ชิ้น"
            step="0.001"
            value={rates.fanatic.patchAddonUsd}
            onChange={(v) => updateFanatic('patchAddonUsd', v)}
          />
          <SettingInput
            id="fanatic-tier1-max"
            label="เพดานช่วงที่ 1"
            unit="ฝีเข็ม"
            step="100"
            value={rates.fanatic.tier1Max}
            onChange={(v) => updateFanatic('tier1Max', Math.round(v))}
          />
          <SettingInput
            id="fanatic-tier2-max"
            label="เพดานช่วงที่ 2"
            unit="ฝีเข็ม"
            step="100"
            value={rates.fanatic.tier2Max}
            onChange={(v) => updateFanatic('tier2Max', Math.round(v))}
          />
          <SettingInput
            id="fanatic-tier3-max"
            label="เพดานช่วงที่ 3"
            unit="ฝีเข็ม"
            step="100"
            value={rates.fanatic.tier3Max}
            onChange={(v) => updateFanatic('tier3Max', Math.round(v))}
          />
        </div>
      </section>

      {/* Laser Rate Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            ตั้งค่าตัวแปรราคางานเลเซอร์ (Laser)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            คำนวณตามสูตร: ราคาต่อชิ้น = (ค่าแรงรายวัน 8 ชั่วโมง + ค่าเสื่อมเครื่องเลเซอร์) ÷ งานออก 8 ชั่วโมง
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SettingInput
            id="laser-daily-labor"
            label="ค่าแรงรายวัน (8 ชั่วโมง)"
            unit="บาท/วัน"
            step="1"
            value={laserRates.dailyLabor8Hr}
            onChange={(v) => updateLaser('dailyLabor8Hr', v)}
          />
          <SettingInput
            id="laser-daily-dep"
            label="ค่าเสื่อมเครื่องเลเซอร์"
            unit="บาท/วัน"
            step="0.01"
            value={laserRates.dailyDepreciation}
            onChange={(v) => updateLaser('dailyDepreciation', v)}
          />
          <SettingInput
            id="laser-output-8hr"
            label="งานออก 8 ชั่วโมง"
            unit="ชิ้น/8 ชม."
            step="1"
            min={1}
            value={laserRates.output8Hr}
            onChange={(v) => updateLaser('output8Hr', Math.max(1, v))}
          />
          <SettingInput
            id="laser-markup-pct"
            label="เผื่อกำไรเพิ่ม (ถ้ามี)"
            unit="%"
            step="1"
            value={laserRates.markupPercent}
            onChange={(v) => updateLaser('markupPercent', v)}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
          <div>
            <span>สูตร: (</span>
            <span className="font-mono font-medium text-slate-900">
              {formatCurrency(laserRates.dailyLabor8Hr)}
            </span>
            <span> + </span>
            <span className="font-mono font-medium text-slate-900">
              {formatCurrency(laserRates.dailyDepreciation)}
            </span>
            <span>) ÷ </span>
            <span className="font-mono font-medium text-slate-900">
              {formatNumber(laserRates.output8Hr)} ชิ้น
            </span>
            <span> = ต้นทุนฐาน </span>
            <strong className="font-mono text-slate-900">{formatCurrency(laserUnitCost, 4)} บ./ชิ้น</strong>
          </div>
          <div>
            <span>ราคาขายสุทธิต่อชิ้น: </span>
            <strong className="font-mono text-blue-700">
              {formatCurrency(laserSellingPriceThb, 4)} บาท (${laserSellingPriceUsd.toFixed(4)})
            </strong>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Category 1: Material Rates */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              หมวดที่ 1: อัตราต้นทุนวัตถุดิบ
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ราคาต่อความยาว 1 หลา สำหรับคำนวณตามปริมาณที่ใช้จริงต่อชิ้น
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SettingInput
              id="rate-upper"
              label="ไหมบน"
              unit="บาท/หลา"
              step="0.001"
              value={rates.upperThreadRate}
              onChange={(v) => update('upperThreadRate', v)}
            />
            <SettingInput
              id="rate-lower"
              label="ไหมล่าง"
              unit="บาท/หลา"
              step="0.001"
              value={rates.lowerThreadRate}
              onChange={(v) => update('lowerThreadRate', v)}
            />
            <SettingInput
              id="rate-backing"
              label="วีราเน่"
              unit="บาท/หลา"
              step="0.1"
              value={rates.backingRate}
              onChange={(v) => update('backingRate', v)}
            />
            <SettingInput
              id="rate-fusible-backing"
              label="วีราเน่ฟิวส์"
              unit="บาท/หลา"
              step="0.1"
              value={rates.fusibleBackingRate ?? 15}
              onChange={(v) => update('fusibleBackingRate', v)}
            />
            <SettingInput
              id="rate-foam"
              label="โฟมรองปัก"
              unit="บาท/หลา"
              step="0.05"
              value={rates.foamRate}
              onChange={(v) => update('foamRate', v)}
            />
          </div>
        </section>

        {/* Category 4: Markup / Contingency */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              หมวดที่ 4: ค่าโสหุ้ย (Markup / Contingency)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              บวกเพิ่มจากผลรวมต้นทุนหมวดที่ 1, 2 และ 3 (ค่าเริ่มต้น +25% หรือคูณ 1.25)
            </p>
          </div>

          <div className="mt-4 space-y-4">
            <SettingInput
              id="rate-markup"
              label="อัตราค่าโสหุ้ย"
              unit="%"
              step="0.5"
              value={rates.markupPercent}
              onChange={(v) => update('markupPercent', v)}
            />
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
              <span>ตัวคูณสูตรหลัก: </span>
              <span className="font-mono font-semibold text-slate-900">
                × {(1 + rates.markupPercent / 100).toFixed(4)}
              </span>
              <span aria-hidden="true"> · </span>
              <span>
                ต้นทุนทั้งหมด = (วัตถุดิบ + ค่าแรง + ค่าใช้จ่ายผลิต) × {(1 + rates.markupPercent / 100).toFixed(2)}
              </span>
            </div>
          </div>
        </section>

        {/* Category 2: Labor Rate & Machine Specs (No Benchmark Spec Field) */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              หมวดที่ 2: ต้นทุนค่าแรงงานและสเปกเครื่องจักร
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              คำนวณค่าแรงตามรอบผลิตจริงจากจำนวนฝีเข็มของออเดอร์ หรือกำหนดอัตราคงที่ต่อ 1,000 ฝีเข็ม
            </p>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => update('laborCalcMode', 'machine_cycle')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  rates.laborCalcMode === 'machine_cycle'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                คำนวณตามรอบเครื่องจักรจริง
              </button>
              <button
                type="button"
                onClick={() => update('laborCalcMode', 'per_1k_fixed')}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  rates.laborCalcMode === 'per_1k_fixed'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                อัตราคงที่ต่อ 1,000 ฝีเข็ม
              </button>
            </div>

            {rates.laborCalcMode === 'per_1k_fixed' && (
              <SettingInput
                id="rate-labor-1k"
                label="อัตราค่าแรงต่อ 1,000 ฝีเข็ม"
                unit="บ./1,000"
                step="0.0001"
                value={rates.laborRatePer1kStitches}
                onChange={(v) => update('laborRatePer1kStitches', v)}
              />
            )}

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-semibold text-slate-700">
                ค่าแรงพนักงานและสเปกเครื่องปัก
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SettingInput
                  id="workers-count"
                  label="จำนวนพนักงานควบคุมเครื่อง"
                  unit="คน"
                  step="1"
                  value={rates.workersCount}
                  onChange={(v) => update('workersCount', v)}
                />
                <SettingInput
                  id="daily-wage"
                  label="ค่าแรงพนักงานต่อคน"
                  unit="บาท/วัน"
                  step="1"
                  value={rates.dailyWagePerWorker}
                  onChange={(v) => update('dailyWagePerWorker', v)}
                />
                <SettingInput
                  id="machine-rpm"
                  label="ความเร็วรอบเครื่องปัก"
                  unit="ฝีเข็ม/นาที"
                  step="10"
                  value={rates.machineRpm}
                  onChange={(v) => update('machineRpm', v)}
                />
                <SettingInput
                  id="downtime-pct"
                  label="เผื่อเครื่องหยุด (ด้ายขาด/เปลี่ยนสี)"
                  unit="%"
                  step="1"
                  value={rates.downtimePercent}
                  onChange={(v) => update('downtimePercent', v)}
                />
                <SettingInput
                  id="manual-time"
                  label="เวลางานมือต่อรอบ (ขึ้นสะดึง)"
                  unit="นาที"
                  step="1"
                  value={rates.manualTimeMinutes}
                  onChange={(v) => update('manualTimeMinutes', v)}
                />
                <SettingInput
                  id="machine-heads"
                  label="จำนวนหัวปักของเครื่อง"
                  unit="หัว"
                  step="1"
                  value={rates.machineHeads}
                  onChange={(v) => update('machineHeads', v)}
                />
                <SettingInput
                  id="work-minutes"
                  label="เวลาทำงานต่อวัน"
                  unit="นาที/วัน"
                  step="30"
                  value={rates.workingMinutesPerDay}
                  onChange={(v) => update('workingMinutesPerDay', v)}
                />
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
                <span>ค่าแรงพนักงานรวมต่อวัน: </span>
                <strong className="font-mono text-slate-900">{formatCurrency(dailyLaborCost)} บาท/วัน</strong>
                <span aria-hidden="true"> · </span>
                <span>เครื่องจักร {rates.machineHeads} หัว · ทำงาน {rates.workingMinutesPerDay} นาที/วัน</span>
              </div>
            </div>
          </div>
        </section>

        {/* Category 3: Production Overhead */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              หมวดที่ 3: ค่าใช้จ่ายในการผลิต (Overhead)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ค่าไฟและค่าเสื่อมราคาเครื่องจักร เฉลี่ยต่อชิ้นตามกำลังการผลิต
            </p>
          </div>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SettingInput
                id="electricity-day"
                label="ค่าไฟฟ้าเฉลี่ย"
                unit="บาท/วัน"
                step="1"
                value={rates.electricityPerDay}
                onChange={(v) => update('electricityPerDay', v)}
              />
              <SettingInput
                id="machine-price"
                label="ราคาเครื่องจักร"
                unit="บาท"
                step="10000"
                value={rates.machinePrice}
                onChange={(v) => update('machinePrice', v)}
              />
              <SettingInput
                id="depreciation-years"
                label="อายุการใช้งานเครื่อง"
                unit="ปี"
                step="1"
                min={1}
                value={rates.depreciationYears}
                onChange={(v) => update('depreciationYears', v)}
              />
              <SettingInput
                id="days-per-year"
                label="จำนวนวันคิดค่าเสื่อมต่อปี"
                unit="วัน/ปี"
                step="1"
                min={1}
                value={rates.daysPerYear}
                onChange={(v) => update('daysPerYear', v)}
              />
            </div>

            <div className="border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
              <span>ค่าเสื่อมราคาเครื่องจักร: </span>
              <strong className="font-mono text-slate-900">{formatCurrency(dailyDepreciation)} บ./วัน</strong>
              <span aria-hidden="true"> · </span>
              <span>รวมค่าใช้จ่ายต่อวัน: </span>
              <strong className="font-mono text-slate-900">{formatCurrency(dailyOverheadTotal)} บ./วัน</strong>
            </div>

            {/* Mode Selector */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-700">
                วิธีคำนวณค่าใช้จ่ายเฉลี่ยต่อชิ้น
              </p>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => update('overheadMode', 'dynamic')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    rates.overheadMode === 'dynamic'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  คำนวณตามฝีเข็มของออเดอร์
                </button>
                <button
                  type="button"
                  onClick={() => update('overheadMode', 'fixed')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    rates.overheadMode === 'fixed'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  อัตราคงที่ต่อชิ้น
                </button>
              </div>

              {rates.overheadMode === 'fixed' ? (
                <SettingInput
                  id="overhead-per-piece"
                  label="ค่าใช้จ่ายเฉลี่ยต่อชิ้น"
                  unit="บาท/ตัว"
                  step="0.0001"
                  value={rates.overheadPerPiece}
                  onChange={(v) => update('overheadPerPiece', v)}
                />
              ) : (
                <div className="space-y-2 text-xs text-slate-600">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rates.includeDowntimeInDynamic}
                      onChange={(e) => update('includeDowntimeInDynamic', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>
                      รวมเผื่อเครื่องหยุด ({rates.downtimePercent}%) และเวลางานมือ ({rates.manualTimeMinutes} นาที) ในเวลาต่อรอบ
                    </span>
                  </label>
                  <p className="text-slate-500">
                    ระบบจะคำนวณกำลังการผลิตจริงต่อวันจากเวลาทำงาน {rates.workingMinutesPerDay} นาที หารด้วยเวลาต่อรอบของออเดอร์ × {rates.machineHeads} หัวปัก
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {rollSettings && onUpdateRollSettings && (
        <ConsumptionRollSettingsPanel
          rollSettings={rollSettings}
          onChangeRollSettings={onUpdateRollSettings}
          onResetDefaults={onResetRollSettings}
        />
      )}
    </div>
  );
};
