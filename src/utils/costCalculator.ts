import {
  CostBreakdown,
  EmbroideryWorkType,
  FanaticQuoteResult,
  FanaticRateConfig,
  LaserRateConfig,
  OrderInputs,
  OrderPreset,
  OrderSummaryBreakdown,
  QuotationColorEntry,
  QuotationItem,
  StandardRates,
} from '../types/costing';

export const DEFAULT_FANATIC_RATES: FanaticRateConfig = {
  exchangeRate: 32.5,
  tier1Max: 1700,
  tier1Usd: 0.12,
  tier2Max: 2000,
  tier2Usd: 0.14,
  tier3Max: 3000,
  tier3Usd: 0.21,
  tier4RatePer1kUsd: 0.08,
  patchAddonUsd: 0.012,
};

export const DEFAULT_LASER_RATES: LaserRateConfig = {
  dailyLabor8Hr: 340,
  dailyDepreciation: 95.89,
  output8Hr: 1000,
  markupPercent: 0,
};

export const DEFAULT_STANDARD_RATES: StandardRates = {
  // หมวดที่ 1: วัตถุดิบ
  upperThreadRate: 0.04,
  lowerThreadRate: 0.008,
  backingRate: 10,
  fusibleBackingRate: 15,
  foamRate: 21.45,

  // หมวดที่ 2: ค่าแรงงานและสเปกเครื่องจักร
  laborCalcMode: 'machine_cycle',
  laborRatePer1kStitches: 0.2196,
  workersCount: 2,
  dailyWagePerWorker: 340,
  machineRpm: 500,
  downtimePercent: 30,
  manualTimeMinutes: 10,
  machineHeads: 20,
  workingMinutesPerDay: 480,

  // หมวดที่ 3: ค่าใช้จ่ายในการผลิต (Overhead)
  overheadMode: 'dynamic',
  overheadPerPiece: 2.286,
  electricityPerDay: 80,
  machinePrice: 1000000,
  depreciationYears: 10,
  daysPerYear: 365,
  includeDowntimeInDynamic: true,

  // หมวดที่ 4: ค่าโสหุ้ย
  markupPercent: 25,

  // เรทราคาขายลูกค้า Fanatic
  fanatic: DEFAULT_FANATIC_RATES,

  // งานเลเซอร์
  laser: DEFAULT_LASER_RATES,
};

export const DEFAULT_ORDER_INPUTS: OrderInputs = {
  id: 'row-1',
  orderName: 'ตัวอย่าง Fanatic (ปัก Direct 4,189 ฝีเข็ม)',
  sizeW: '8.0',
  sizeH: '5.5',
  quantity: 0,
  stitches: 4189,
  workType: 'direct',
  upperThreadYards: 26,
  lowerThreadYards: 9,
  backingYards: 0.05,
  fusibleBackingYards: 0,
  foamYards: 0,
};

export const ORDER_PRESETS: OrderPreset[] = [
  {
    id: 'fanatic-4189',
    label: 'Fanatic Direct 4,189 ฝีเข็ม',
    description: '100 ชิ้น · $0.335 (10.891 บ.)',
    inputs: {
      id: 'preset-fanatic-4189',
      orderName: 'ตัวอย่าง Fanatic (ปัก Direct 4,189 ฝีเข็ม)',
      sizeW: '8.0',
      sizeH: '5.5',
      quantity: 100,
      stitches: 4189,
      workType: 'direct',
      upperThreadYards: 26,
      lowerThreadYards: 9,
      backingYards: 0.05,
      foamYards: 0,
    },
  },
  {
    id: 'fanatic-patch-1600',
    label: 'Fanatic Patch 1,600 ฝีเข็ม',
    description: '200 ชิ้น · อาร์ม +$0.012',
    inputs: {
      id: 'preset-fanatic-patch',
      orderName: 'Fanatic งานอาร์ม Patch (1,600 ฝีเข็ม)',
      sizeW: '6.5',
      sizeH: '3.0',
      quantity: 200,
      stitches: 1600,
      workType: 'patch',
      upperThreadYards: 10,
      lowerThreadYards: 3.5,
      backingYards: 0.04,
      foamYards: 0,
    },
  },
  {
    id: 'laser-cut',
    label: 'งานเลเซอร์ (Laser)',
    description: '100 ชิ้น · คิดจากค่าแรง+ค่าเสื่อมเลเซอร์',
    inputs: {
      id: 'preset-laser-cut',
      orderName: 'Laser Inner hole H11 x W5 mm',
      sizeW: '0.5',
      sizeH: '1.1',
      quantity: 100,
      stitches: 0,
      workType: 'laser',
      upperThreadYards: 0,
      lowerThreadYards: 0,
      backingYards: 0,
      foamYards: 0,
    },
  },
  {
    id: 'standard-20k',
    label: 'ปักมาตรฐาน 20,000 ฝีเข็ม',
    description: '100 ชิ้น · งานใหญ่',
    inputs: {
      id: 'preset-standard-20k',
      orderName: 'งานปักมาตรฐานโรงงาน (20,000 ฝีเข็ม)',
      sizeW: '14.0',
      sizeH: '12.0',
      quantity: 100,
      stitches: 20000,
      workType: 'direct',
      upperThreadYards: 120,
      lowerThreadYards: 40,
      backingYards: 0.1,
      foamYards: 0,
    },
  },
];

export function calculateLaserUnitCost(laser: LaserRateConfig): number {
  const safeOutput = Math.max(1, laser.output8Hr);
  const dailyTotal = Math.max(0, laser.dailyLabor8Hr) + Math.max(0, laser.dailyDepreciation);
  return dailyTotal / safeOutput;
}

export function calculateLaserSellingPriceThb(laser: LaserRateConfig): number {
  const baseUnitCost = calculateLaserUnitCost(laser);
  return baseUnitCost * (1 + Math.max(0, laser.markupPercent || 0) / 100);
}

export function calculateDailyCapacity(
  stitches: number,
  rates: StandardRates,
  includeDowntimeAndManual: boolean
): number {
  const safeStitches = Math.max(0, stitches);
  const safeRpm = Math.max(1, rates.machineRpm);
  const safeHeads = Math.max(1, rates.machineHeads);
  const safeWorkMin = Math.max(1, rates.workingMinutesPerDay);

  if (safeStitches === 0) {
    return 0;
  }

  const pureEmbroideryMin = safeStitches / safeRpm;
  const cycleMinutes = includeDowntimeAndManual
    ? pureEmbroideryMin * (1 + Math.max(0, rates.downtimePercent) / 100) +
      Math.max(0, rates.manualTimeMinutes)
    : pureEmbroideryMin;

  if (cycleMinutes <= 0) return 0;
  return (safeWorkMin / cycleMinutes) * safeHeads;
}

export function calculateDepreciationPerDay(rates: StandardRates): number {
  const years = Math.max(1, rates.depreciationYears);
  const days = Math.max(1, rates.daysPerYear);
  return Math.max(0, rates.machinePrice) / years / days;
}

export function calculateFanaticQuote(
  stitches: number,
  quantity: number,
  workType: EmbroideryWorkType,
  fanatic: FanaticRateConfig,
  productionCostPerPiece: number,
  productionCostTotal: number,
  laserConfig?: LaserRateConfig
): FanaticQuoteResult {
  const safeStitches = Math.max(0, stitches);
  const safeQty = Math.max(0, quantity);
  const fx = Math.max(0, fanatic.exchangeRate);

  if (workType === 'laser') {
    const laser = laserConfig || DEFAULT_LASER_RATES;
    const totalThbPerPiece = calculateLaserSellingPriceThb(laser);
    const totalUsdPerPiece = fx > 0 ? totalThbPerPiece / fx : 0;
    const totalUsdOrder = totalUsdPerPiece * safeQty;
    const totalThbOrder = totalThbPerPiece * safeQty;
    const grossProfitPerPieceThb = totalThbPerPiece - productionCostPerPiece;
    const grossProfitTotalThb = totalThbOrder - productionCostTotal;
    const grossMarginPct =
      totalThbPerPiece > 0 ? (grossProfitPerPieceThb / totalThbPerPiece) * 100 : 0;

    return {
      activeTierKey: 'laser',
      activeTierLabel: `งานเลเซอร์ (${formatNumber(laser.output8Hr)} ชิ้น/8 ชม.)`,
      directUsdPerPiece: totalUsdPerPiece,
      directThbPerPiece: totalThbPerPiece,
      patchAddonUsdPerPiece: 0,
      patchAddonThbPerPiece: 0,
      totalUsdPerPiece,
      totalThbPerPiece,
      totalUsdOrder,
      totalThbOrder,
      grossProfitPerPieceThb,
      grossProfitTotalThb,
      grossMarginPct,
    };
  }

  let activeTierKey: FanaticQuoteResult['activeTierKey'] = 'none';
  let activeTierLabel = 'ยังไม่ระบุฝีเข็ม';
  let directUsdPerPiece = 0;

  if (safeStitches > 0) {
    if (safeStitches <= fanatic.tier1Max) {
      activeTierKey = 'tier1';
      activeTierLabel = `${formatNumber(fanatic.tier1Max)} & BELOW`;
      directUsdPerPiece = fanatic.tier1Usd;
    } else if (safeStitches <= fanatic.tier2Max) {
      activeTierKey = 'tier2';
      activeTierLabel = `${formatNumber(fanatic.tier1Max + 1)} - ${formatNumber(fanatic.tier2Max)}`;
      directUsdPerPiece = fanatic.tier2Usd;
    } else if (safeStitches <= fanatic.tier3Max) {
      activeTierKey = 'tier3';
      activeTierLabel = `${formatNumber(fanatic.tier2Max + 1)} - ${formatNumber(fanatic.tier3Max)}`;
      directUsdPerPiece = fanatic.tier3Usd;
    } else {
      activeTierKey = 'tier4';
      activeTierLabel = `${formatNumber(fanatic.tier3Max + 1)} & ABOVE (1,000 × $${fanatic.tier4RatePer1kUsd.toFixed(2)})`;
      directUsdPerPiece = (safeStitches / 1000) * fanatic.tier4RatePer1kUsd;
    }
  }

  const directThbPerPiece = directUsdPerPiece * fx;
  const patchAddonUsdPerPiece = workType === 'patch' && safeStitches > 0 ? fanatic.patchAddonUsd : 0;
  const patchAddonThbPerPiece = patchAddonUsdPerPiece * fx;

  const totalUsdPerPiece = directUsdPerPiece + patchAddonUsdPerPiece;
  const totalThbPerPiece = totalUsdPerPiece * fx;
  const totalUsdOrder = totalUsdPerPiece * safeQty;
  const totalThbOrder = totalThbPerPiece * safeQty;

  const grossProfitPerPieceThb = totalThbPerPiece - productionCostPerPiece;
  const grossProfitTotalThb = totalThbOrder - productionCostTotal;
  const grossMarginPct =
    totalThbPerPiece > 0 ? (grossProfitPerPieceThb / totalThbPerPiece) * 100 : 0;

  return {
    activeTierKey,
    activeTierLabel,
    directUsdPerPiece,
    directThbPerPiece,
    patchAddonUsdPerPiece,
    patchAddonThbPerPiece,
    totalUsdPerPiece,
    totalThbPerPiece,
    totalUsdOrder,
    totalThbOrder,
    grossProfitPerPieceThb,
    grossProfitTotalThb,
    grossMarginPct,
  };
}

export function calculateEmbroideryCost(inputs: OrderInputs, rates: StandardRates): CostBreakdown {
  const quantity = Math.max(0, Number.isFinite(inputs.quantity) ? inputs.quantity : 0);
  const stitches = Math.max(0, Number.isFinite(inputs.stitches) ? inputs.stitches : 0);
  const workType: EmbroideryWorkType = inputs.workType || 'direct';
  const laser = rates.laser || DEFAULT_LASER_RATES;

  const isLaser = workType === 'laser';
  const upperYards = isLaser ? 0 : Math.max(0, inputs.upperThreadYards || 0);
  const lowerYards = isLaser ? 0 : Math.max(0, inputs.lowerThreadYards || 0);
  const backingYards = isLaser ? 0 : Math.max(0, inputs.backingYards || 0);
  const fusibleBackingYards = isLaser ? 0 : Math.max(0, inputs.fusibleBackingYards || 0);
  const foamYards = isLaser ? 0 : Math.max(0, inputs.foamYards || 0);

  // หมวดที่ 1: ต้นทุนวัตถุดิบ (ต่อชิ้น และ ทั้งออเดอร์)
  const upperThreadPerPiece = upperYards * Math.max(0, rates.upperThreadRate);
  const lowerThreadPerPiece = lowerYards * Math.max(0, rates.lowerThreadRate);
  const backingPerPiece = backingYards * Math.max(0, rates.backingRate);
  const fusibleBackingPerPiece =
    fusibleBackingYards * Math.max(0, rates.fusibleBackingRate ?? DEFAULT_STANDARD_RATES.fusibleBackingRate ?? 0);
  const foamPerPiece = foamYards * Math.max(0, rates.foamRate);
  const totalMaterialPerPiece =
    upperThreadPerPiece + lowerThreadPerPiece + backingPerPiece + fusibleBackingPerPiece + foamPerPiece;

  const upperThreadTotal = upperThreadPerPiece * quantity;
  const lowerThreadTotal = lowerThreadPerPiece * quantity;
  const backingTotal = backingPerPiece * quantity;
  const fusibleBackingTotal = fusibleBackingPerPiece * quantity;
  const foamTotal = foamPerPiece * quantity;
  const totalMaterialOrder = totalMaterialPerPiece * quantity;

  const dailyLaborCost =
    workType === 'laser'
      ? Math.max(0, laser.dailyLabor8Hr)
      : Math.max(0, rates.workersCount) * Math.max(0, rates.dailyWagePerWorker);

  const dynamicDailyCapacity =
    workType === 'laser'
      ? Math.max(1, laser.output8Hr)
      : calculateDailyCapacity(stitches, rates, rates.includeDowntimeInDynamic);

  // หมวดที่ 2: ต้นทุนค่าแรงงาน
  let laborPerPiece = 0;
  if (workType === 'laser') {
    laborPerPiece = dynamicDailyCapacity > 0 ? dailyLaborCost / dynamicDailyCapacity : 0;
  } else if (rates.laborCalcMode === 'machine_cycle') {
    laborPerPiece = dynamicDailyCapacity > 0 ? dailyLaborCost / dynamicDailyCapacity : 0;
  } else {
    laborPerPiece = (stitches / 1000) * Math.max(0, rates.laborRatePer1kStitches);
  }
  const laborTotalOrder = laborPerPiece * quantity;
  const effectiveLaborPer1k = stitches > 0 ? (laborPerPiece / stitches) * 1000 : 0;

  // หมวดที่ 3: ต้นทุนค่าใช้จ่ายในการผลิต (Overhead)
  const dailyDepreciation =
    workType === 'laser' ? Math.max(0, laser.dailyDepreciation) : calculateDepreciationPerDay(rates);
  const dailyTotalOverhead =
    workType === 'laser'
      ? dailyDepreciation
      : Math.max(0, rates.electricityPerDay) + dailyDepreciation;

  let overheadPerPieceApplied = Math.max(0, rates.overheadPerPiece);
  if (workType === 'laser') {
    overheadPerPieceApplied = dynamicDailyCapacity > 0 ? dailyDepreciation / dynamicDailyCapacity : 0;
  } else if (rates.overheadMode === 'dynamic') {
    overheadPerPieceApplied = dynamicDailyCapacity > 0 ? dailyTotalOverhead / dynamicDailyCapacity : 0;
  }
  const overheadTotalOrder = overheadPerPieceApplied * quantity;

  // ผลรวมหมวด 1 + 2 + 3
  const subtotalPerPiece = totalMaterialPerPiece + laborPerPiece + overheadPerPieceApplied;
  const subtotalOrder = totalMaterialOrder + laborTotalOrder + overheadTotalOrder;

  // หมวดที่ 4: ค่าโสหุ้ย (สำหรับงานเลเซอร์ตามสูตรฐาน ราคาต่อชิ้น = (ค่าแรง+ค่าเสื่อม)/งานออก8ชม. ไม่บวกซ้ำ 25% เว้นแต่ตั้งค่าไว้)
  const effectiveMarkupPct = workType === 'laser' ? 0 : Math.max(0, rates.markupPercent);
  const markupMultiplier = effectiveMarkupPct / 100;
  const markupPerPiece = subtotalPerPiece * markupMultiplier;
  const markupTotalOrder = subtotalOrder * markupMultiplier;

  // ต้นทุนการผลิตทั้งหมด และ ต้นทุนต่อชิ้น
  const grandTotalOrder = subtotalOrder * (1 + markupMultiplier);
  const grandTotalPerPiece =
    quantity > 0 ? grandTotalOrder / quantity : subtotalPerPiece * (1 + markupMultiplier);

  const shareDenominator = grandTotalOrder > 0 ? grandTotalOrder : grandTotalPerPiece > 0 ? grandTotalPerPiece : 0;
  const materialPct =
    shareDenominator > 0
      ? ((grandTotalOrder > 0 ? totalMaterialOrder : totalMaterialPerPiece) / shareDenominator) * 100
      : 0;
  const laborPct =
    shareDenominator > 0
      ? ((grandTotalOrder > 0 ? laborTotalOrder : laborPerPiece) / shareDenominator) * 100
      : 0;
  const overheadPct =
    shareDenominator > 0
      ? ((grandTotalOrder > 0 ? overheadTotalOrder : overheadPerPieceApplied) / shareDenominator) * 100
      : 0;
  const markupPct =
    shareDenominator > 0
      ? ((grandTotalOrder > 0 ? markupTotalOrder : markupPerPiece) / shareDenominator) * 100
      : 0;

  const fanaticQuote = calculateFanaticQuote(
    stitches,
    quantity,
    workType,
    rates.fanatic || DEFAULT_FANATIC_RATES,
    grandTotalPerPiece,
    grandTotalOrder,
    laser
  );

  return {
    quantity,
    stitches,
    material: {
      upperThreadPerPiece,
      lowerThreadPerPiece,
      backingPerPiece,
      fusibleBackingPerPiece,
      foamPerPiece,
      totalMaterialPerPiece,
      upperThreadTotal,
      lowerThreadTotal,
      backingTotal,
      fusibleBackingTotal,
      foamTotal,
      totalMaterialOrder,
    },
    laborPerPiece,
    laborTotalOrder,
    effectiveLaborPer1k,
    overheadPerPieceApplied,
    overheadTotalOrder,
    dynamicDailyCapacity,
    dailyTotalOverhead,
    dailyDepreciation,
    dailyLaborCost,
    subtotalPerPiece,
    subtotalOrder,
    markupPerPiece,
    markupTotalOrder,
    grandTotalOrder,
    grandTotalPerPiece,
    shares: {
      materialPct,
      laborPct,
      overheadPct,
      markupPct,
    },
    fanaticQuote,
  };
}

export function calculateMultiRowOrderCost(
  items: OrderInputs[],
  rates: StandardRates
): OrderSummaryBreakdown {
  const safeItems = items.length > 0 ? items : [DEFAULT_ORDER_INPUTS];
  const rows = safeItems.map((item) => ({
    item,
    breakdown: calculateEmbroideryCost(item, rates),
  }));

  if (rows.length === 1) {
    return {
      rowCount: 1,
      totalPiecesSum: rows[0].breakdown.quantity,
      totalStitchesPerUnitSum: rows[0].breakdown.stitches,
      rows,
      combined: rows[0].breakdown,
    };
  }

  let totalPiecesSum = 0;
  let totalStitchesPerUnitSum = 0;

  let upperThreadTotal = 0;
  let lowerThreadTotal = 0;
  let backingTotal = 0;
  let fusibleBackingTotal = 0;
  let foamTotal = 0;
  let totalMaterialOrder = 0;
  let laborTotalOrder = 0;
  let overheadTotalOrder = 0;
  let subtotalOrder = 0;
  let markupTotalOrder = 0;
  let grandTotalOrder = 0;

  let upperThreadPerPieceSum = 0;
  let lowerThreadPerPieceSum = 0;
  let backingPerPieceSum = 0;
  let fusibleBackingPerPieceSum = 0;
  let foamPerPieceSum = 0;
  let totalMaterialPerPieceSum = 0;
  let laborPerPieceSum = 0;
  let overheadPerPieceSum = 0;
  let subtotalPerPieceSum = 0;
  let markupPerPieceSum = 0;
  let grandTotalPerPieceSum = 0;

  let totalUsdPerPieceSum = 0;
  let totalThbPerPieceSum = 0;
  let totalUsdOrderSum = 0;
  let totalThbOrderSum = 0;

  for (const { breakdown } of rows) {
    totalPiecesSum += breakdown.quantity;
    totalStitchesPerUnitSum += breakdown.stitches;

    upperThreadTotal += breakdown.material.upperThreadTotal;
    lowerThreadTotal += breakdown.material.lowerThreadTotal;
    backingTotal += breakdown.material.backingTotal;
    fusibleBackingTotal += breakdown.material.fusibleBackingTotal || 0;
    foamTotal += breakdown.material.foamTotal;
    totalMaterialOrder += breakdown.material.totalMaterialOrder;
    laborTotalOrder += breakdown.laborTotalOrder;
    overheadTotalOrder += breakdown.overheadTotalOrder;
    subtotalOrder += breakdown.subtotalOrder;
    markupTotalOrder += breakdown.markupTotalOrder;
    grandTotalOrder += breakdown.grandTotalOrder;

    upperThreadPerPieceSum += breakdown.material.upperThreadPerPiece;
    lowerThreadPerPieceSum += breakdown.material.lowerThreadPerPiece;
    backingPerPieceSum += breakdown.material.backingPerPiece;
    fusibleBackingPerPieceSum += breakdown.material.fusibleBackingPerPiece || 0;
    foamPerPieceSum += breakdown.material.foamPerPiece;
    totalMaterialPerPieceSum += breakdown.material.totalMaterialPerPiece;
    laborPerPieceSum += breakdown.laborPerPiece;
    overheadPerPieceSum += breakdown.overheadPerPieceApplied;
    subtotalPerPieceSum += breakdown.subtotalPerPiece;
    markupPerPieceSum += breakdown.markupPerPiece;
    grandTotalPerPieceSum += breakdown.grandTotalPerPiece;

    totalUsdPerPieceSum += breakdown.fanaticQuote.totalUsdPerPiece;
    totalThbPerPieceSum += breakdown.fanaticQuote.totalThbPerPiece;
    totalUsdOrderSum += breakdown.fanaticQuote.totalUsdOrder;
    totalThbOrderSum += breakdown.fanaticQuote.totalThbOrder;
  }

  const shareDenominator =
    grandTotalOrder > 0 ? grandTotalOrder : grandTotalPerPieceSum > 0 ? grandTotalPerPieceSum : 0;
  const grossProfitPerPieceThb = totalThbPerPieceSum - grandTotalPerPieceSum;
  const grossProfitTotalThb = totalThbOrderSum - grandTotalOrder;
  const grossMarginPct =
    totalThbOrderSum > 0
      ? (grossProfitTotalThb / totalThbOrderSum) * 100
      : totalThbPerPieceSum > 0
      ? (grossProfitPerPieceThb / totalThbPerPieceSum) * 100
      : 0;

  const first = rows[0].breakdown;

  const combined: CostBreakdown = {
    quantity: totalPiecesSum,
    stitches: totalStitchesPerUnitSum,
    material: {
      upperThreadPerPiece: upperThreadPerPieceSum,
      lowerThreadPerPiece: lowerThreadPerPieceSum,
      backingPerPiece: backingPerPieceSum,
      fusibleBackingPerPiece: fusibleBackingPerPieceSum,
      foamPerPiece: foamPerPieceSum,
      totalMaterialPerPiece: totalMaterialPerPieceSum,
      upperThreadTotal,
      lowerThreadTotal,
      backingTotal,
      fusibleBackingTotal,
      foamTotal,
      totalMaterialOrder,
    },
    laborPerPiece: laborPerPieceSum,
    laborTotalOrder,
    effectiveLaborPer1k:
      totalStitchesPerUnitSum > 0 ? (laborPerPieceSum / totalStitchesPerUnitSum) * 1000 : 0,
    overheadPerPieceApplied: overheadPerPieceSum,
    overheadTotalOrder,
    dynamicDailyCapacity: first.dynamicDailyCapacity,
    dailyTotalOverhead: first.dailyTotalOverhead,
    dailyDepreciation: first.dailyDepreciation,
    dailyLaborCost: first.dailyLaborCost,
    subtotalPerPiece: subtotalPerPieceSum,
    subtotalOrder,
    markupPerPiece: markupPerPieceSum,
    markupTotalOrder,
    grandTotalOrder,
    grandTotalPerPiece: grandTotalPerPieceSum,
    shares: {
      materialPct:
        shareDenominator > 0
          ? ((grandTotalOrder > 0 ? totalMaterialOrder : totalMaterialPerPieceSum) / shareDenominator) * 100
          : 0,
      laborPct:
        shareDenominator > 0
          ? ((grandTotalOrder > 0 ? laborTotalOrder : laborPerPieceSum) / shareDenominator) * 100
          : 0,
      overheadPct:
        shareDenominator > 0
          ? ((grandTotalOrder > 0 ? overheadTotalOrder : overheadPerPieceSum) / shareDenominator) * 100
          : 0,
      markupPct:
        shareDenominator > 0
          ? ((grandTotalOrder > 0 ? markupTotalOrder : markupPerPieceSum) / shareDenominator) * 100
          : 0,
    },
    fanaticQuote: {
      activeTierKey: 'none',
      activeTierLabel: `รวม ${rows.length} แถว`,
      directUsdPerPiece: totalUsdPerPieceSum,
      directThbPerPiece: totalThbPerPieceSum,
      patchAddonUsdPerPiece: 0,
      patchAddonThbPerPiece: 0,
      totalUsdPerPiece: totalUsdPerPieceSum,
      totalThbPerPiece: totalThbPerPieceSum,
      totalUsdOrder: totalUsdOrderSum,
      totalThbOrder: totalThbOrderSum,
      grossProfitPerPieceThb,
      grossProfitTotalThb,
      grossMarginPct,
    },
  };

  return {
    rowCount: rows.length,
    totalPiecesSum,
    totalStitchesPerUnitSum,
    rows,
    combined,
  };
}

export function formatCurrency(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString('th-TH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('th-TH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatQuotationDate(date = new Date()): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatSizeWxH(item: Pick<OrderInputs, 'sizeW' | 'sizeH' | 'sizeCm'>): string {
  const w = (item.sizeW || '').trim();
  const h = (item.sizeH || '').trim();
  if (w && h) return `W${w} x H${h}`;
  if (w) return `W${w}`;
  if (h) return `H${h}`;
  return (item.sizeCm || '').trim() || '-';
}

export function formatQuotationSizeHxW(item: Pick<OrderInputs, 'sizeW' | 'sizeH' | 'sizeCm'>): string {
  const w = (item.sizeW || '').trim();
  const h = (item.sizeH || '').trim();
  if (h && w) return `H${h} x W${w}`;
  if (h) return `H${h}`;
  if (w) return `W${w}`;
  return (item.sizeCm || '').trim() || '-';
}

export function getWorkTypeLabel(workType: EmbroideryWorkType): string {
  if (workType === 'laser') return 'งานเลเซอร์';
  if (workType === 'patch') return 'ปัก Patch';
  return 'ปัก Direct';
}

export function formatWorkTypeWithName(
  workType: EmbroideryWorkType,
  orderName?: string,
  fallbackName?: string
): string {
  const typeLabel = getWorkTypeLabel(workType);
  const cleanName = (orderName || '').trim() || (fallbackName || '').trim();
  return cleanName ? `${typeLabel} - ${cleanName}` : typeLabel;
}

export function createQuotationColorEntry(
  itemMa = '',
  typePanton = ''
): QuotationColorEntry {
  return {
    id: `clr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    itemMa,
    typePanton,
  };
}

export function getQuotationItemColors(item: QuotationItem): QuotationColorEntry[] {
  if (item.colors && item.colors.length > 0) {
    return item.colors;
  }
  const maLines = (item.itemMa || '').split(/\r?\n/);
  const pantonLines = (item.typePanton || '').split(/\r?\n/);
  const count = Math.max(1, maLines.length, pantonLines.length);
  return Array.from({ length: count }, (_, idx) => ({
    id: `${item.id}-clr-${idx}`,
    itemMa: maLines[idx] ?? (idx === 0 ? '-' : ''),
    typePanton: pantonLines[idx] ?? (idx === 0 ? '-' : ''),
  }));
}

export function mergeExistingQuotationFields(
  generated: QuotationItem,
  existing?: QuotationItem
): QuotationItem {
  if (!existing) return generated;
  const preservedColors =
    existing.colors && existing.colors.length > 0
      ? existing.colors.map((c) => ({ ...c }))
      : getQuotationItemColors(existing);

  return {
    ...generated,
    id: existing.id,
    itemMa: existing.itemMa || '-',
    typePanton: existing.typePanton || '-',
    colors: preservedColors,
  };
}

export function createQuotationItemFromOrder(
  inputs: OrderInputs,
  breakdown: CostBreakdown,
  no = 1
): QuotationItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    no,
    style: `Artwork ${no}`,
    option: formatWorkTypeWithName(inputs.workType || 'direct', inputs.orderName),
    itemMa: '-',
    typePanton: '-',
    colors: [createQuotationColorEntry('-', '-')],
    sizeCm: formatQuotationSizeHxW(inputs),
    stitches: inputs.workType === 'laser' ? 0 : breakdown.stitches,
    usdPrice: Number(breakdown.fanaticQuote.totalUsdPerPiece.toFixed(3)),
    thbPrice: Number(breakdown.fanaticQuote.totalThbPerPiece.toFixed(2)),
  };
}
