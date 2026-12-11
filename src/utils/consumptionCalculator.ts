import {
  ConsumptionColorResult,
  ConsumptionColorRow,
  ConsumptionItem,
  ConsumptionMaterialConfig,
  ConsumptionMaterialResult,
  ConsumptionRollSettings,
  ConsumptionRowResult,
  ConsumptionSheetData,
  OrderInputs,
} from '../types/costing';
import { formatQuotationDate } from './costCalculator';

export const YARD_IN_CM = 91.44;
export const METERS_TO_YARDS = 1.0936133;
const ROLL_SETTINGS_STORAGE_KEY = 'emb_consumption_roll_settings_v1';

export const DEFAULT_CONSUMPTION_ROLL_SETTINGS: ConsumptionRollSettings = {
  stabilizer: { rollWidthCm: 100, rollLengthYards: 100 },
  fusibleInterlining: { rollWidthCm: 100, rollLengthYards: 100 },
  puffFoam: { rollWidthCm: 100, rollLengthYards: 50 },
};

export function loadConsumptionRollSettings(): ConsumptionRollSettings {
  try {
    const raw = localStorage.getItem(ROLL_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_CONSUMPTION_ROLL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ConsumptionRollSettings>;
    const sanitizeSpec = (
      spec: Partial<{ rollWidthCm: number; rollLengthYards: number }> | undefined,
      fallback: { rollWidthCm: number; rollLengthYards: number }
    ) => ({
      rollWidthCm:
        typeof spec?.rollWidthCm === 'number' && Number.isFinite(spec.rollWidthCm) && spec.rollWidthCm > 0
          ? spec.rollWidthCm
          : fallback.rollWidthCm,
      rollLengthYards:
        typeof spec?.rollLengthYards === 'number' &&
        Number.isFinite(spec.rollLengthYards) &&
        spec.rollLengthYards > 0
          ? spec.rollLengthYards
          : fallback.rollLengthYards,
    });
    return {
      stabilizer: sanitizeSpec(parsed.stabilizer, DEFAULT_CONSUMPTION_ROLL_SETTINGS.stabilizer),
      fusibleInterlining: sanitizeSpec(
        parsed.fusibleInterlining,
        DEFAULT_CONSUMPTION_ROLL_SETTINGS.fusibleInterlining
      ),
      puffFoam: sanitizeSpec(parsed.puffFoam, DEFAULT_CONSUMPTION_ROLL_SETTINGS.puffFoam),
    };
  } catch {
    return DEFAULT_CONSUMPTION_ROLL_SETTINGS;
  }
}

export function saveConsumptionRollSettings(settings: ConsumptionRollSettings): void {
  try {
    localStorage.setItem(ROLL_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function createConsumptionColorRow(
  colorName = '',
  threadMetersBase = 0,
  coneMeters = 3000
): ConsumptionColorRow {
  return {
    id: `ccol-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    colorName,
    threadMetersBase,
    coneMeters,
  };
}

export function createDefaultMaterialConfig(
  overrides: Partial<ConsumptionMaterialConfig> = {}
): ConsumptionMaterialConfig {
  return {
    enabled: true,
    calcMode: 'by_size',
    pieceWidthCm: 0,
    pieceHeightCm: 0,
    rollWidthCm: 100,
    rollLengthYards: 100,
    marginCm: 0.5,
    allowRotate: true,
    manualPiecesPerYard: 0,
    manualYdsPerPiece: 0,
    extraPercent: 0,
    ...overrides,
  };
}

export function formatConsumptionArtworkSizeText(
  artworkName: string,
  widthCm: number,
  heightCm: number
): string {
  const prefix = artworkName.trim() ? `${artworkName.trim()} ` : '';
  const wStr = widthCm > 0 ? String(widthCm) : '0';
  const hStr = heightCm > 0 ? String(heightCm) : '0';
  return `${prefix}H${hStr}xW${wStr}`;
}

export function parseConsumptionArtworkSizeText(
  text: string
): { heightCm?: number; widthCm?: number } {
  const trimmed = text.trim();
  if (!trimmed) return {};

  const hThenW = trimmed.match(
    /H\s*=?\s*(\d+(?:\.\d+)?)\s*(?:cm)?\s*[x×*]\s*W\s*=?\s*(\d+(?:\.\d+)?)/i
  );
  if (hThenW) {
    return {
      heightCm: Math.max(0, parseFloat(hThenW[1]) || 0),
      widthCm: Math.max(0, parseFloat(hThenW[2]) || 0),
    };
  }

  const hxw = trimmed.match(
    /HxW\s*=?\s*(\d+(?:\.\d+)?)\s*(?:cm)?\s*[x×*]\s*(\d+(?:\.\d+)?)/i
  );
  if (hxw) {
    return {
      heightCm: Math.max(0, parseFloat(hxw[1]) || 0),
      widthCm: Math.max(0, parseFloat(hxw[2]) || 0),
    };
  }

  const wxh = trimmed.match(
    /WxH\s*=?\s*(\d+(?:\.\d+)?)\s*(?:cm)?\s*[x×*]\s*(\d+(?:\.\d+)?)/i
  );
  if (wxh) {
    return {
      widthCm: Math.max(0, parseFloat(wxh[1]) || 0),
      heightCm: Math.max(0, parseFloat(wxh[2]) || 0),
    };
  }

  const plainPair = trimmed.match(
    /(?:^|\s)(\d+(?:\.\d+)?)\s*(?:cm)?\s*[x×*]\s*(\d+(?:\.\d+)?)/i
  );
  if (plainPair) {
    return {
      heightCm: Math.max(0, parseFloat(plainPair[1]) || 0),
      widthCm: Math.max(0, parseFloat(plainPair[2]) || 0),
    };
  }

  return {};
}

export function suggestEmbPositionLabel(item: {
  no: number;
  artworkName?: string;
  stabilizer?: { enabled: boolean };
  fusibleInterlining?: { enabled: boolean };
  puffFoam?: { enabled: boolean };
}): string {
  const no = Math.max(1, Number(item.no) || 1);
  const hasFoam = Boolean(item.puffFoam?.enabled);
  const hasFusible = Boolean(item.fusibleInterlining?.enabled);
  const art = (item.artworkName || '').trim();
  const suffix = art ? ` (${art})` : '';

  if (hasFoam && hasFusible) {
    return `3D Puff & Fusible EMB No.${no}${suffix}`;
  }
  if (hasFoam) {
    return `3D Puff EMB No.${no}${suffix}`;
  }
  if (hasFusible) {
    return `Direct + Fusible EMB No.${no}${suffix}`;
  }
  return `${no > 1 ? `Consumtion No.${no}` : 'Consumtion'}${suffix}`;
}

export function getRecommendedEmbPositionOptions(item: ConsumptionItem): string[] {
  const no = Math.max(1, Number(item.no) || 1);
  const auto = suggestEmbPositionLabel(item);
  const presets = [
    auto,
    no > 1 ? `Consumtion No.${no}` : 'Consumtion',
    'Consumtion',
    `Direct + Fusible EMB No.${no}`,
    `3D Puff EMB No.${no}`,
    `Patch / Badge EMB No.${no}`,
    `Appliqué EMB No.${no}`,
    `Front Chest EMB No.${no}`,
    `Back EMB No.${no}`,
    `Sleeve EMB No.${no}`,
    `Cap Front EMB No.${no}`,
  ];
  return Array.from(new Set(presets));
}

export function createSampleConsumptionItem(
  rollSettings: ConsumptionRollSettings = loadConsumptionRollSettings()
): ConsumptionItem {
  const stabilizer = createDefaultMaterialConfig({
    enabled: true,
    calcMode: 'by_size',
    rollWidthCm: rollSettings.stabilizer.rollWidthCm,
    rollLengthYards: rollSettings.stabilizer.rollLengthYards,
    marginCm: 0.5,
    extraPercent: 0,
  });
  const fusibleInterlining = createDefaultMaterialConfig({
    enabled: true,
    calcMode: 'by_size',
    rollWidthCm: rollSettings.fusibleInterlining.rollWidthCm,
    rollLengthYards: rollSettings.fusibleInterlining.rollLengthYards,
    marginCm: 0.5,
    extraPercent: 0,
  });
  const puffFoam = createDefaultMaterialConfig({
    enabled: false,
    calcMode: 'by_size',
    rollWidthCm: rollSettings.puffFoam.rollWidthCm,
    rollLengthYards: rollSettings.puffFoam.rollLengthYards,
    marginCm: 0.5,
    extraPercent: 0,
  });

  return {
    id: 'cons-row-1',
    no: 1,
    positionLabel: 'Consumtion',
    style: '03AV-3VR / 03AV-V1A',
    artworkName: 'NFL',
    artworkWidthCm: 3.6973,
    artworkHeightCm: 5.08,
    artworkSizeText: 'NFL H5.08xW3.6973',
    graphicImage: null,
    hasGraphicImage: false,
    colors: [
      createConsumptionColorRow('10A WHITE - COATS#B1719 (TEX-18) - 3000m./Con', 29.78, 3000),
      createConsumptionColorRow('4LB GYM BLUE - COATS#43HTB DTM (TEX-18)-3000m./Con', 15.72, 3000),
      createConsumptionColorRow('65N UNIVERSITY RED - COATS#76KTB (TEX-18)-3000m./Con', 7.09, 3000),
    ],
    threadExtraPercent: 0,
    bobbinThreadMetersBase: 19.16,
    bobbinExtraPercent: 0,
    stabilizer,
    fusibleInterlining,
    puffFoam,
    orderQuantity: 1,
  };
}

export function createEmptyConsumptionItem(
  no: number,
  rollSettings: ConsumptionRollSettings = loadConsumptionRollSettings()
): ConsumptionItem {
  const stabilizer = createDefaultMaterialConfig({
    enabled: true,
    calcMode: 'by_size',
    rollWidthCm: rollSettings.stabilizer.rollWidthCm,
    rollLengthYards: rollSettings.stabilizer.rollLengthYards,
  });
  const fusibleInterlining = createDefaultMaterialConfig({
    enabled: false,
    calcMode: 'by_size',
    rollWidthCm: rollSettings.fusibleInterlining.rollWidthCm,
    rollLengthYards: rollSettings.fusibleInterlining.rollLengthYards,
  });
  const puffFoam = createDefaultMaterialConfig({
    enabled: false,
    calcMode: 'by_size',
    rollWidthCm: rollSettings.puffFoam.rollWidthCm,
    rollLengthYards: rollSettings.puffFoam.rollLengthYards,
  });
  return {
    id: `cons-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    no,
    positionLabel: '',
    style: '',
    artworkName: '',
    artworkWidthCm: 0,
    artworkHeightCm: 0,
    artworkSizeText: '',
    graphicImage: null,
    hasGraphicImage: false,
    colors: [createConsumptionColorRow('', 0, 3000)],
    threadExtraPercent: 0,
    bobbinThreadMetersBase: 0,
    bobbinExtraPercent: 0,
    stabilizer,
    fusibleInterlining,
    puffFoam,
    orderQuantity: 1,
  };
}

export function createInitialConsumptionSheet(
  preparedBy = '',
  rollSettings: ConsumptionRollSettings = loadConsumptionRollSettings()
): ConsumptionSheetData {
  return {
    docTitle: 'EMBROIDERY CONSUMPTION SHEET',
    dateText: formatQuotationDate(),
    customerName: '',
    referenceCode: '',
    preparedBy,
    notes: '',
    items: [createSampleConsumptionItem(rollSettings)],
  };
}

export function calculateMaterialConsumption(
  config: ConsumptionMaterialConfig,
  artworkWidthCm: number,
  artworkHeightCm: number,
  orderQuantity: number
): ConsumptionMaterialResult {
  const extraPercent = Math.max(0, Number(config.extraPercent) || 0);
  const rollLengthYards = Math.max(0, Number(config.rollLengthYards) || 100);
  if (!config.enabled) {
    return {
      enabled: false,
      basePiecesPerYard: 0,
      finalPiecesPerYard: 0,
      baseYdsPerPiece: 0,
      finalYdsPerPiece: 0,
      extraPercent,
      layoutLabel: 'ไม่ใช้',
      totalOrderYards: 0,
      rollLengthYards,
      piecesPerRoll: 0,
      rollsNeeded: 0,
    };
  }

  let basePiecesPerYard = 0;
  let baseYdsPerPiece = 0;
  let layoutLabel = '-';

  if (config.calcMode === 'by_size') {
    const matW = Number(config.pieceWidthCm) || 0;
    const matH = Number(config.pieceHeightCm) || 0;
    const w = Math.max(0, matW > 0 ? matW : Number(artworkWidthCm) || 0);
    const h = Math.max(0, matH > 0 ? matH : Number(artworkHeightCm) || 0);
    const rollW = Math.max(0, Number(config.rollWidthCm) || 0);
    const margin = Math.max(0, Number(config.marginCm) || 0);

    if (w > 0 && h > 0 && rollW > 0) {
      const effW = w + margin;
      const effH = h + margin;

      const colsA = Math.floor(rollW / effW);
      const rowsA = Math.floor(YARD_IN_CM / effH);
      const fitA = colsA * rowsA;

      let bestCols = colsA;
      let bestRows = rowsA;
      let bestFit = fitA;

      if (config.allowRotate) {
        const colsB = Math.floor(rollW / effH);
        const rowsB = Math.floor(YARD_IN_CM / effW);
        const fitB = colsB * rowsB;
        if (fitB > fitA) {
          bestCols = colsB;
          bestRows = rowsB;
          bestFit = fitB;
        }
      }

      basePiecesPerYard = bestFit;
      baseYdsPerPiece = bestFit > 0 ? 1 / bestFit : 0;
      layoutLabel =
        bestFit > 0
          ? `${bestCols}×${bestRows} แถว (หน้ากว้าง ${rollW} ซม.)`
          : 'ขนาดชิ้นงานใหญ่กว่าหน้ากว้าง';
    } else {
      layoutLabel = 'กรุณาระบุขนาด H × W (ซม.)';
    }
  } else if (config.calcMode === 'by_pieces') {
    const pcs = Math.max(0, Number(config.manualPiecesPerYard) || 0);
    basePiecesPerYard = pcs;
    baseYdsPerPiece = pcs > 0 ? 1 / pcs : 0;
    layoutLabel = 'คำนวณจากจำนวนตัว/หลา';
  } else {
    const yds = Math.max(0, Number(config.manualYdsPerPiece) || 0);
    baseYdsPerPiece = yds;
    basePiecesPerYard = yds > 0 ? 1 / yds : 0;
    layoutLabel = 'คำนวณจากค่า Ysd/pc โดยตรง';
  }

  const factor = 1 + extraPercent / 100;
  const finalYdsPerPiece = baseYdsPerPiece * factor;
  const finalPiecesPerYard = finalYdsPerPiece > 0 ? 1 / finalYdsPerPiece : 0;
  const qty = Math.max(0, Number(orderQuantity) || 0);
  const totalOrderYards = finalYdsPerPiece * qty;
  const piecesPerRoll = finalPiecesPerYard * rollLengthYards;
  const rollsNeeded = rollLengthYards > 0 ? totalOrderYards / rollLengthYards : 0;

  return {
    enabled: true,
    basePiecesPerYard,
    finalPiecesPerYard,
    baseYdsPerPiece,
    finalYdsPerPiece,
    extraPercent,
    layoutLabel,
    totalOrderYards,
    rollLengthYards,
    piecesPerRoll,
    rollsNeeded,
  };
}

export function calculateConsumptionRow(item: ConsumptionItem): ConsumptionRowResult {
  const threadExtra = Math.max(0, Number(item.threadExtraPercent) || 0);
  const bobbinExtra = Math.max(0, Number(item.bobbinExtraPercent) || 0);
  const qty = Math.max(0, Number(item.orderQuantity) || 0);
  const threadFactor = 1 + threadExtra / 100;
  const bobbinFactor = 1 + bobbinExtra / 100;

  const colorResults: ConsumptionColorResult[] = (item.colors || []).map((c) => {
    const baseMeters = Math.max(0, Number(c.threadMetersBase) || 0);
    const finalMeters = baseMeters * threadFactor;
    const coneMeters = Math.max(1, Number(c.coneMeters) || 3000);
    const totalOrderMeters = finalMeters * qty;
    return {
      id: c.id,
      colorName: c.colorName,
      baseMeters,
      finalMeters,
      coneMeters,
      totalOrderMeters,
      conesNeeded: totalOrderMeters > 0 ? totalOrderMeters / coneMeters : 0,
    };
  });

  const totalThreadBaseMeters = colorResults.reduce((sum, c) => sum + c.baseMeters, 0);
  const totalThreadFinalMeters = colorResults.reduce((sum, c) => sum + c.finalMeters, 0);
  const totalThreadOrderMeters = totalThreadFinalMeters * qty;
  const totalThreadCones = colorResults.reduce((sum, c) => sum + c.conesNeeded, 0);

  const bobbinBaseMeters = Math.max(0, Number(item.bobbinThreadMetersBase) || 0);
  const bobbinFinalMeters = bobbinBaseMeters * bobbinFactor;
  const bobbinOrderMeters = bobbinFinalMeters * qty;

  const stabilizer = calculateMaterialConsumption(
    item.stabilizer,
    item.artworkWidthCm,
    item.artworkHeightCm,
    qty
  );
  const fusibleInterlining = calculateMaterialConsumption(
    item.fusibleInterlining,
    item.artworkWidthCm,
    item.artworkHeightCm,
    qty
  );
  const puffFoam = calculateMaterialConsumption(
    item.puffFoam,
    item.artworkWidthCm,
    item.artworkHeightCm,
    qty
  );

  return {
    colorResults,
    totalThreadBaseMeters,
    totalThreadFinalMeters,
    totalThreadOrderMeters,
    totalThreadCones,
    bobbinBaseMeters,
    bobbinFinalMeters,
    bobbinOrderMeters,
    stabilizer,
    fusibleInterlining,
    puffFoam,
  };
}

export function formatPiecesPerYard(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '-';
  if (Math.abs(value - Math.round(value)) < 0.005) {
    return String(Math.round(value));
  }
  return value.toFixed(2).replace(/\.?0+$/, '');
}

export function formatYdsPerPiece(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '-';
  return value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '') || '0';
}

export function formatMeters(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '-';
  return value.toFixed(2);
}

export function convertConsumptionItemToOrderInput(item: ConsumptionItem): OrderInputs {
  const res = calculateConsumptionRow(item);
  return {
    id: `cons-ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderName: item.style.replace(/\n+/g, ' / ').trim() || item.artworkName || `Style #${item.no}`,
    sizeW: item.artworkWidthCm > 0 ? String(item.artworkWidthCm) : '',
    sizeH: item.artworkHeightCm > 0 ? String(item.artworkHeightCm) : '',
    quantity: Math.max(0, Number(item.orderQuantity) || 0),
    stitches: 0,
    workType: 'direct',
    upperThreadYards: Number((res.totalThreadFinalMeters * METERS_TO_YARDS).toFixed(3)),
    lowerThreadYards: Number((res.bobbinFinalMeters * METERS_TO_YARDS).toFixed(3)),
    backingYards: res.stabilizer.enabled ? Number(res.stabilizer.finalYdsPerPiece.toFixed(4)) : 0,
    fusibleBackingYards: res.fusibleInterlining.enabled
      ? Number(res.fusibleInterlining.finalYdsPerPiece.toFixed(4))
      : 0,
    foamYards: res.puffFoam.enabled ? Number(res.puffFoam.finalYdsPerPiece.toFixed(4)) : 0,
  };
}
