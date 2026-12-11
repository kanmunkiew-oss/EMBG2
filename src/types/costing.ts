export type OverheadMode = 'fixed' | 'dynamic';
export type LaborCalcMode = 'machine_cycle' | 'per_1k_fixed';
export type EmbroideryWorkType = 'direct' | 'patch' | 'laser';

export interface OrderInputs {
  id: string;
  orderName: string;
  sizeW: string;
  sizeH: string;
  sizeCm?: string;
  quantity: number;
  stitches: number;
  workType: EmbroideryWorkType;
  upperThreadYards: number;
  lowerThreadYards: number;
  backingYards: number;
  fusibleBackingYards?: number;
  foamYards: number;
}

export interface FanaticRateConfig {
  exchangeRate: number; // Default 32.5 THB/USD
  tier1Max: number; // 1700 & BELOW
  tier1Usd: number; // $0.120
  tier2Max: number; // 1701 - 2000
  tier2Usd: number; // $0.140
  tier3Max: number; // 2001 - 3000
  tier3Usd: number; // $0.210
  tier4RatePer1kUsd: number; // 3001 & ABOVE: (stitches / 1000) * $0.080
  patchAddonUsd: number; // +$0.012 per piece
}

export interface LaserRateConfig {
  dailyLabor8Hr: number; // ค่าแรงรายวัน 8 ชั่วโมง (บาท/วัน)
  dailyDepreciation: number; // ค่าเสื่อมเครื่องเลเซอร์ต่อวัน (บาท/วัน)
  output8Hr: number; // งานออก 8 ชั่วโมง (ชิ้น/วัน)
  markupPercent: number; // เผื่อกำไรเพิ่ม (%) default 0
}

export interface StandardRates {
  // หมวดที่ 1: ต้นทุนวัตถุดิบ (บาท/หลา)
  upperThreadRate: number;
  lowerThreadRate: number;
  backingRate: number;
  fusibleBackingRate?: number;
  foamRate: number;

  // หมวดที่ 2: ต้นทุนค่าแรงงานและสเปกเครื่องจักร
  laborCalcMode: LaborCalcMode;
  laborRatePer1kStitches: number;
  workersCount: number;
  dailyWagePerWorker: number;
  machineRpm: number;
  downtimePercent: number;
  manualTimeMinutes: number;
  machineHeads: number;
  workingMinutesPerDay: number;

  // หมวดที่ 3: ต้นทุนค่าใช้จ่ายในการผลิต (Overhead)
  overheadMode: OverheadMode;
  overheadPerPiece: number;
  electricityPerDay: number;
  machinePrice: number;
  depreciationYears: number;
  daysPerYear: number;
  includeDowntimeInDynamic: boolean;

  // หมวดที่ 4: ค่าโสหุ้ย (%)
  markupPercent: number;

  // เรทราคาขายลูกค้า (Fanatic)
  fanatic: FanaticRateConfig;

  // ตัวแปรราคางานเลเซอร์
  laser: LaserRateConfig;
}

export interface MaterialBreakdown {
  upperThreadPerPiece: number;
  lowerThreadPerPiece: number;
  backingPerPiece: number;
  fusibleBackingPerPiece: number;
  foamPerPiece: number;
  totalMaterialPerPiece: number;
  upperThreadTotal: number;
  lowerThreadTotal: number;
  backingTotal: number;
  fusibleBackingTotal: number;
  foamTotal: number;
  totalMaterialOrder: number;
}

export interface FanaticQuoteResult {
  activeTierKey: 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'laser' | 'none';
  activeTierLabel: string;
  directUsdPerPiece: number;
  directThbPerPiece: number;
  patchAddonUsdPerPiece: number;
  patchAddonThbPerPiece: number;
  totalUsdPerPiece: number;
  totalThbPerPiece: number;
  totalUsdOrder: number;
  totalThbOrder: number;
  grossProfitPerPieceThb: number;
  grossProfitTotalThb: number;
  grossMarginPct: number;
}

export interface CostBreakdown {
  quantity: number;
  stitches: number;
  material: MaterialBreakdown;
  laborPerPiece: number;
  laborTotalOrder: number;
  effectiveLaborPer1k: number;
  overheadPerPieceApplied: number;
  overheadTotalOrder: number;
  dynamicDailyCapacity: number;
  dailyTotalOverhead: number;
  dailyDepreciation: number;
  dailyLaborCost: number;
  subtotalPerPiece: number;
  subtotalOrder: number;
  markupPerPiece: number;
  markupTotalOrder: number;
  grandTotalOrder: number;
  grandTotalPerPiece: number;
  shares: {
    materialPct: number;
    laborPct: number;
    overheadPct: number;
    markupPct: number;
  };
  fanaticQuote: FanaticQuoteResult;
}

export interface OrderSummaryBreakdown {
  rowCount: number;
  totalPiecesSum: number;
  totalStitchesPerUnitSum: number;
  rows: Array<{
    item: OrderInputs;
    breakdown: CostBreakdown;
  }>;
  combined: CostBreakdown;
}

export interface SavedCalculation {
  id: string;
  createdAt: string;
  items: OrderInputs[];
  /** Legacy fallback for previously saved single-item records */
  inputs?: OrderInputs;
  ratesSnapshot: StandardRates;
  breakdown: CostBreakdown;
}

export interface OrderPreset {
  id: string;
  label: string;
  description: string;
  inputs: OrderInputs;
}

export interface QuotationColorEntry {
  id: string;
  itemMa: string;
  typePanton: string;
}

export interface QuotationItem {
  id: string;
  no: number;
  style: string;
  option: string;
  itemMa: string;
  typePanton: string;
  colors?: QuotationColorEntry[];
  sizeCm: string;
  stitches: number;
  usdPrice: number;
  thbPrice: number;
}

export interface QuotationImage {
  id: string;
  dataUrl: string;
  name: string;
  caption: string;
}

export interface QuotationData {
  dateText: string;
  attn: string;
  referenceCode: string;
  items: QuotationItem[];
  sampleImage?: QuotationImage | null;
  images: QuotationImage[];
  notes: string;
  issuerName?: string;
}

export interface QuotationMediaPayload {
  sampleImage: QuotationImage | null;
  images: QuotationImage[];
}

export interface SavedQuotation {
  id: string;
  savedAt: string;
  exchangeRate: number;
  totalUsd: number;
  totalThb: number;
  hasSampleImage: boolean;
  artworkImageCount: number;
  quotation: QuotationData;
}

export interface ContactInput {
  name: string;
  company: string;
  phone: string;
  note: string;
}

export interface ContactRecord extends ContactInput {
  id: string;
  ownerId: string;
}

export type ConsumptionCalcMode = 'by_size' | 'by_pieces' | 'by_yds';

export interface ConsumptionColorRow {
  id: string;
  colorName: string;
  threadMetersBase: number;
  coneMeters: number;
}

export interface ConsumptionRollSpec {
  rollWidthCm: number;
  rollLengthYards: number;
}

export interface ConsumptionRollSettings {
  stabilizer: ConsumptionRollSpec;
  fusibleInterlining: ConsumptionRollSpec;
  puffFoam: ConsumptionRollSpec;
}

export interface ConsumptionMaterialConfig {
  enabled: boolean;
  calcMode: ConsumptionCalcMode;
  pieceWidthCm?: number;
  pieceHeightCm?: number;
  rollWidthCm: number;
  rollLengthYards?: number;
  marginCm: number;
  allowRotate: boolean;
  manualPiecesPerYard: number;
  manualYdsPerPiece: number;
  extraPercent: number;
}

export interface ConsumptionItem {
  id: string;
  no: number;
  positionLabel: string;
  style: string;
  artworkName: string;
  artworkWidthCm: number;
  artworkHeightCm: number;
  artworkSizeText: string;
  graphicImage: QuotationImage | null;
  hasGraphicImage?: boolean;
  colors: ConsumptionColorRow[];
  threadExtraPercent: number;
  bobbinThreadMetersBase: number;
  bobbinExtraPercent: number;
  stabilizer: ConsumptionMaterialConfig;
  fusibleInterlining: ConsumptionMaterialConfig;
  puffFoam: ConsumptionMaterialConfig;
  orderQuantity: number;
}

export interface ConsumptionSheetData {
  docTitle: string;
  dateText: string;
  customerName: string;
  referenceCode: string;
  preparedBy: string;
  notes: string;
  items: ConsumptionItem[];
}

export interface SavedConsumption {
  id: string;
  savedAt: string;
  hasGraphicImages: boolean;
  graphicImageCount: number;
  sheet: ConsumptionSheetData;
}

export interface ConsumptionMaterialResult {
  enabled: boolean;
  basePiecesPerYard: number;
  finalPiecesPerYard: number;
  baseYdsPerPiece: number;
  finalYdsPerPiece: number;
  extraPercent: number;
  layoutLabel: string;
  totalOrderYards: number;
  rollLengthYards: number;
  piecesPerRoll: number;
  rollsNeeded: number;
}

export interface ConsumptionColorResult {
  id: string;
  colorName: string;
  baseMeters: number;
  finalMeters: number;
  coneMeters: number;
  totalOrderMeters: number;
  conesNeeded: number;
}

export interface ConsumptionRowResult {
  colorResults: ConsumptionColorResult[];
  totalThreadBaseMeters: number;
  totalThreadFinalMeters: number;
  totalThreadOrderMeters: number;
  totalThreadCones: number;
  bobbinBaseMeters: number;
  bobbinFinalMeters: number;
  bobbinOrderMeters: number;
  stabilizer: ConsumptionMaterialResult;
  fusibleInterlining: ConsumptionMaterialResult;
  puffFoam: ConsumptionMaterialResult;
}

