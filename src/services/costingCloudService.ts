import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  ConsumptionCalcMode,
  ConsumptionColorRow,
  ConsumptionItem,
  ConsumptionMaterialConfig,
  ConsumptionRollSettings,
  ConsumptionSheetData,
  CostBreakdown,
  EmbroideryWorkType,
  FanaticQuoteResult,
  OrderInputs,
  QuotationColorEntry,
  QuotationData,
  QuotationItem,
  SavedCalculation,
  SavedConsumption,
  SavedQuotation,
  StandardRates,
} from '../types/costing';
import {
  createConsumptionColorRow,
  createDefaultMaterialConfig,
  createEmptyConsumptionItem,
  DEFAULT_CONSUMPTION_ROLL_SETTINGS,
} from '../utils/consumptionCalculator';
import {
  createQuotationColorEntry,
  DEFAULT_FANATIC_RATES,
  DEFAULT_LASER_RATES,
  DEFAULT_ORDER_INPUTS,
  DEFAULT_STANDARD_RATES,
  formatQuotationDate,
  getQuotationItemColors,
} from '../utils/costCalculator';
import { handleFirestoreError, OperationType } from './contactsService';
import {
  getConsumptionMediaFromIdb,
  saveConsumptionMediaToIdb,
} from './consumptionStorageService';
import {
  getQuotationMediaFromIdb,
  saveQuotationMediaToIdb,
} from './quotationStorageService';

const USER_SETTINGS_COLLECTION = 'userSettings';
const APP_SETTINGS_COLLECTION = 'appSettings';
const APP_STANDARD_DOC_ID = 'standard';
const CALCULATIONS_COLLECTION = 'calculations';
const QUOTATIONS_COLLECTION = 'quotations';
const CONSUMPTIONS_COLLECTION = 'consumptions';

function safeNonNegative(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, num);
}

function safeNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function sanitizeStandardRates(rates: StandardRates): StandardRates {
  const fanatic = rates?.fanatic || DEFAULT_FANATIC_RATES;
  const laser = rates?.laser || DEFAULT_LASER_RATES;

  return {
    upperThreadRate: safeNonNegative(rates?.upperThreadRate, DEFAULT_STANDARD_RATES.upperThreadRate),
    lowerThreadRate: safeNonNegative(rates?.lowerThreadRate, DEFAULT_STANDARD_RATES.lowerThreadRate),
    backingRate: safeNonNegative(rates?.backingRate, DEFAULT_STANDARD_RATES.backingRate),
    fusibleBackingRate: safeNonNegative(
      rates?.fusibleBackingRate,
      DEFAULT_STANDARD_RATES.fusibleBackingRate ?? 15
    ),
    foamRate: safeNonNegative(rates?.foamRate, DEFAULT_STANDARD_RATES.foamRate),
    laborCalcMode: rates?.laborCalcMode === 'per_1k_fixed' ? 'per_1k_fixed' : 'machine_cycle',
    laborRatePer1kStitches: safeNonNegative(
      rates?.laborRatePer1kStitches,
      DEFAULT_STANDARD_RATES.laborRatePer1kStitches
    ),
    workersCount: safeNonNegative(rates?.workersCount, DEFAULT_STANDARD_RATES.workersCount),
    dailyWagePerWorker: safeNonNegative(
      rates?.dailyWagePerWorker,
      DEFAULT_STANDARD_RATES.dailyWagePerWorker
    ),
    machineRpm: safeNonNegative(rates?.machineRpm, DEFAULT_STANDARD_RATES.machineRpm),
    downtimePercent: safeNonNegative(rates?.downtimePercent, DEFAULT_STANDARD_RATES.downtimePercent),
    manualTimeMinutes: safeNonNegative(
      rates?.manualTimeMinutes,
      DEFAULT_STANDARD_RATES.manualTimeMinutes
    ),
    machineHeads: safeNonNegative(rates?.machineHeads, DEFAULT_STANDARD_RATES.machineHeads),
    workingMinutesPerDay: safeNonNegative(
      rates?.workingMinutesPerDay,
      DEFAULT_STANDARD_RATES.workingMinutesPerDay
    ),
    overheadMode: rates?.overheadMode === 'fixed' ? 'fixed' : 'dynamic',
    overheadPerPiece: safeNonNegative(
      rates?.overheadPerPiece,
      DEFAULT_STANDARD_RATES.overheadPerPiece
    ),
    electricityPerDay: safeNonNegative(
      rates?.electricityPerDay,
      DEFAULT_STANDARD_RATES.electricityPerDay
    ),
    machinePrice: safeNonNegative(rates?.machinePrice, DEFAULT_STANDARD_RATES.machinePrice),
    depreciationYears: Math.max(
      1,
      safeNonNegative(rates?.depreciationYears, DEFAULT_STANDARD_RATES.depreciationYears)
    ),
    daysPerYear: Math.max(
      1,
      safeNonNegative(rates?.daysPerYear, DEFAULT_STANDARD_RATES.daysPerYear)
    ),
    includeDowntimeInDynamic: Boolean(rates?.includeDowntimeInDynamic),
    markupPercent: safeNonNegative(rates?.markupPercent, DEFAULT_STANDARD_RATES.markupPercent),
    fanatic: {
      exchangeRate: safeNonNegative(fanatic.exchangeRate, DEFAULT_FANATIC_RATES.exchangeRate),
      tier1Max: safeNonNegative(fanatic.tier1Max, DEFAULT_FANATIC_RATES.tier1Max),
      tier1Usd: safeNonNegative(fanatic.tier1Usd, DEFAULT_FANATIC_RATES.tier1Usd),
      tier2Max: safeNonNegative(fanatic.tier2Max, DEFAULT_FANATIC_RATES.tier2Max),
      tier2Usd: safeNonNegative(fanatic.tier2Usd, DEFAULT_FANATIC_RATES.tier2Usd),
      tier3Max: safeNonNegative(fanatic.tier3Max, DEFAULT_FANATIC_RATES.tier3Max),
      tier3Usd: safeNonNegative(fanatic.tier3Usd, DEFAULT_FANATIC_RATES.tier3Usd),
      tier4RatePer1kUsd: safeNonNegative(
        fanatic.tier4RatePer1kUsd,
        DEFAULT_FANATIC_RATES.tier4RatePer1kUsd
      ),
      patchAddonUsd: safeNonNegative(fanatic.patchAddonUsd, DEFAULT_FANATIC_RATES.patchAddonUsd),
    },
    laser: {
      dailyLabor8Hr: safeNonNegative(laser.dailyLabor8Hr, DEFAULT_LASER_RATES.dailyLabor8Hr),
      dailyDepreciation: safeNonNegative(
        laser.dailyDepreciation,
        DEFAULT_LASER_RATES.dailyDepreciation
      ),
      output8Hr: Math.max(1, safeNonNegative(laser.output8Hr, DEFAULT_LASER_RATES.output8Hr)),
      markupPercent: safeNonNegative(laser.markupPercent, DEFAULT_LASER_RATES.markupPercent),
    },
  };
}

export function sanitizeConsumptionRollSettings(
  settings?: Partial<ConsumptionRollSettings> | null
): ConsumptionRollSettings {
  const cleanSpec = (
    spec: Partial<{ rollWidthCm: number; rollLengthYards: number }> | undefined,
    fallback: { rollWidthCm: number; rollLengthYards: number }
  ) => {
    const w = typeof spec?.rollWidthCm === 'number' ? spec.rollWidthCm : Number(spec?.rollWidthCm);
    const l =
      typeof spec?.rollLengthYards === 'number'
        ? spec.rollLengthYards
        : Number(spec?.rollLengthYards);
    return {
      rollWidthCm: Number.isFinite(w) && w > 0 ? w : fallback.rollWidthCm,
      rollLengthYards: Number.isFinite(l) && l > 0 ? l : fallback.rollLengthYards,
    };
  };

  return {
    stabilizer: cleanSpec(settings?.stabilizer, DEFAULT_CONSUMPTION_ROLL_SETTINGS.stabilizer),
    fusibleInterlining: cleanSpec(
      settings?.fusibleInterlining,
      DEFAULT_CONSUMPTION_ROLL_SETTINGS.fusibleInterlining
    ),
    puffFoam: cleanSpec(settings?.puffFoam, DEFAULT_CONSUMPTION_ROLL_SETTINGS.puffFoam),
  };
}

function sanitizeWorkType(wt: unknown): EmbroideryWorkType {
  if (wt === 'patch' || wt === 'laser') return wt;
  return 'direct';
}

function sanitizeOrderInput(row: OrderInputs, idx: number): OrderInputs {
  const cleanId = String(row?.id || `row-${idx + 1}`).trim().slice(0, 128) || `row-${idx + 1}`;
  const clean: OrderInputs = {
    id: cleanId,
    orderName: String(row?.orderName ?? '').slice(0, 200),
    sizeW: String(row?.sizeW ?? '').slice(0, 40),
    sizeH: String(row?.sizeH ?? '').slice(0, 40),
    quantity: safeNonNegative(row?.quantity, 0),
    stitches: safeNonNegative(row?.stitches, 0),
    workType: sanitizeWorkType(row?.workType),
    upperThreadYards: safeNonNegative(row?.upperThreadYards, 0),
    lowerThreadYards: safeNonNegative(row?.lowerThreadYards, 0),
    backingYards: safeNonNegative(row?.backingYards, 0),
    fusibleBackingYards: safeNonNegative(row?.fusibleBackingYards, 0),
    foamYards: safeNonNegative(row?.foamYards, 0),
  };

  if (typeof row?.sizeCm === 'string' && row.sizeCm.length > 0) {
    clean.sizeCm = row.sizeCm.slice(0, 40);
  }

  return clean;
}

function sanitizeTierKey(key: unknown): FanaticQuoteResult['activeTierKey'] {
  if (
    key === 'tier1' ||
    key === 'tier2' ||
    key === 'tier3' ||
    key === 'tier4' ||
    key === 'laser' ||
    key === 'none'
  ) {
    return key;
  }
  return 'none';
}

function sanitizeCostBreakdown(b: CostBreakdown): CostBreakdown {
  const m = b?.material;
  const s = b?.shares;
  const fq = b?.fanaticQuote;

  return {
    quantity: safeNumber(b?.quantity, 0),
    stitches: safeNumber(b?.stitches, 0),
    material: {
      upperThreadPerPiece: safeNumber(m?.upperThreadPerPiece, 0),
      lowerThreadPerPiece: safeNumber(m?.lowerThreadPerPiece, 0),
      backingPerPiece: safeNumber(m?.backingPerPiece, 0),
      fusibleBackingPerPiece: safeNumber(m?.fusibleBackingPerPiece, 0),
      foamPerPiece: safeNumber(m?.foamPerPiece, 0),
      totalMaterialPerPiece: safeNumber(m?.totalMaterialPerPiece, 0),
      upperThreadTotal: safeNumber(m?.upperThreadTotal, 0),
      lowerThreadTotal: safeNumber(m?.lowerThreadTotal, 0),
      backingTotal: safeNumber(m?.backingTotal, 0),
      fusibleBackingTotal: safeNumber(m?.fusibleBackingTotal, 0),
      foamTotal: safeNumber(m?.foamTotal, 0),
      totalMaterialOrder: safeNumber(m?.totalMaterialOrder, 0),
    },
    laborPerPiece: safeNumber(b?.laborPerPiece, 0),
    laborTotalOrder: safeNumber(b?.laborTotalOrder, 0),
    effectiveLaborPer1k: safeNumber(b?.effectiveLaborPer1k, 0),
    overheadPerPieceApplied: safeNumber(b?.overheadPerPieceApplied, 0),
    overheadTotalOrder: safeNumber(b?.overheadTotalOrder, 0),
    dynamicDailyCapacity: safeNumber(b?.dynamicDailyCapacity, 0),
    dailyTotalOverhead: safeNumber(b?.dailyTotalOverhead, 0),
    dailyDepreciation: safeNumber(b?.dailyDepreciation, 0),
    dailyLaborCost: safeNumber(b?.dailyLaborCost, 0),
    subtotalPerPiece: safeNumber(b?.subtotalPerPiece, 0),
    subtotalOrder: safeNumber(b?.subtotalOrder, 0),
    markupPerPiece: safeNumber(b?.markupPerPiece, 0),
    markupTotalOrder: safeNumber(b?.markupTotalOrder, 0),
    grandTotalOrder: safeNumber(b?.grandTotalOrder, 0),
    grandTotalPerPiece: safeNumber(b?.grandTotalPerPiece, 0),
    shares: {
      materialPct: safeNumber(s?.materialPct, 0),
      laborPct: safeNumber(s?.laborPct, 0),
      overheadPct: safeNumber(s?.overheadPct, 0),
      markupPct: safeNumber(s?.markupPct, 0),
    },
    fanaticQuote: {
      activeTierKey: sanitizeTierKey(fq?.activeTierKey),
      activeTierLabel: String(fq?.activeTierLabel ?? '').slice(0, 120),
      directUsdPerPiece: safeNumber(fq?.directUsdPerPiece, 0),
      directThbPerPiece: safeNumber(fq?.directThbPerPiece, 0),
      patchAddonUsdPerPiece: safeNumber(fq?.patchAddonUsdPerPiece, 0),
      patchAddonThbPerPiece: safeNumber(fq?.patchAddonThbPerPiece, 0),
      totalUsdPerPiece: safeNumber(fq?.totalUsdPerPiece, 0),
      totalThbPerPiece: safeNumber(fq?.totalThbPerPiece, 0),
      totalUsdOrder: safeNumber(fq?.totalUsdOrder, 0),
      totalThbOrder: safeNumber(fq?.totalThbOrder, 0),
      grossProfitPerPieceThb: safeNumber(fq?.grossProfitPerPieceThb, 0),
      grossProfitTotalThb: safeNumber(fq?.grossProfitTotalThb, 0),
      grossMarginPct: safeNumber(fq?.grossMarginPct, 0),
    },
  };
}

function buildCalculationPayload(uid: string, entry: SavedCalculation) {
  const rawItems =
    entry.items && entry.items.length > 0
      ? entry.items
      : entry.inputs
      ? [entry.inputs]
      : [DEFAULT_ORDER_INPUTS];

  const items = rawItems.slice(0, 50).map((row, idx) => sanitizeOrderInput(row, idx));
  const createdAtIso = String(entry.createdAt || new Date().toISOString())
    .trim()
    .slice(0, 40) || new Date().toISOString();

  return {
    ownerId: uid,
    createdAtIso,
    items,
    ratesSnapshot: sanitizeStandardRates(entry.ratesSnapshot),
    breakdown: sanitizeCostBreakdown(entry.breakdown),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export interface CloudStandardSettingsBundle {
  rates: StandardRates;
  rollSettings?: ConsumptionRollSettings;
  updatedAtMs: number;
}

function extractUpdatedAtMs(data: Record<string, unknown> | undefined): number {
  const clientMs = data?.updatedAtMs;
  if (typeof clientMs === 'number' && Number.isFinite(clientMs) && clientMs >= 0) {
    return clientMs;
  }
  const ts = data?.updatedAt as { toMillis?: () => number } | undefined;
  if (ts && typeof ts.toMillis === 'function') {
    const ms = ts.toMillis();
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  return 0;
}

export function subscribeUserSettings(
  uid: string,
  onData: (bundle: CloudStandardSettingsBundle | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `${USER_SETTINGS_COLLECTION}/${uid}`;
  const docRef = doc(db, USER_SETTINGS_COLLECTION, uid);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data();
      const rawRates = (data?.rates || {}) as StandardRates;
      const rollSettings = data?.rollSettings
        ? sanitizeConsumptionRollSettings(data.rollSettings as Partial<ConsumptionRollSettings>)
        : undefined;
      onData({
        rates: sanitizeStandardRates(rawRates),
        rollSettings,
        updatedAtMs: extractUpdatedAtMs(data),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveUserSettingsToFirestore(
  uid: string,
  rates: StandardRates,
  rollSettings: ConsumptionRollSettings,
  updatedAtMs: number,
  existsInCloud: boolean
): Promise<void> {
  const path = `${USER_SETTINGS_COLLECTION}/${uid}`;
  const docRef = doc(db, USER_SETTINGS_COLLECTION, uid);
  const cleanRates = sanitizeStandardRates(rates);
  const cleanRoll = sanitizeConsumptionRollSettings(rollSettings);
  const safeUpdatedAtMs = Math.max(0, Math.round(Number(updatedAtMs) || Date.now()));

  if (existsInCloud) {
    try {
      await updateDoc(docRef, {
        rates: cleanRates,
        rollSettings: cleanRoll,
        updatedAtMs: safeUpdatedAtMs,
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'not-found') {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        rates: cleanRates,
        rollSettings: cleanRoll,
        updatedAtMs: safeUpdatedAtMs,
        updatedAt: serverTimestamp(),
      });
      return;
    }
  } catch {
    // Proceed to create attempt if doc does not exist
  }

  try {
    await setDoc(docRef, {
      ownerId: uid,
      rates: cleanRates,
      rollSettings: cleanRoll,
      updatedAtMs: safeUpdatedAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAppStandardSettings(
  onData: (bundle: CloudStandardSettingsBundle | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `${APP_SETTINGS_COLLECTION}/${APP_STANDARD_DOC_ID}`;
  const docRef = doc(db, APP_SETTINGS_COLLECTION, APP_STANDARD_DOC_ID);

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data();
      const rawRates = (data?.rates || {}) as StandardRates;
      const rollSettings = data?.rollSettings
        ? sanitizeConsumptionRollSettings(data.rollSettings as Partial<ConsumptionRollSettings>)
        : undefined;
      onData({
        rates: sanitizeStandardRates(rawRates),
        rollSettings,
        updatedAtMs: extractUpdatedAtMs(data),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveAppStandardSettingsToFirestore(
  uid: string,
  rates: StandardRates,
  rollSettings: ConsumptionRollSettings,
  updatedAtMs: number,
  existsInCloud: boolean
): Promise<void> {
  const path = `${APP_SETTINGS_COLLECTION}/${APP_STANDARD_DOC_ID}`;
  const docRef = doc(db, APP_SETTINGS_COLLECTION, APP_STANDARD_DOC_ID);
  const cleanRates = sanitizeStandardRates(rates);
  const cleanRoll = sanitizeConsumptionRollSettings(rollSettings);
  const safeUpdatedAtMs = Math.max(0, Math.round(Number(updatedAtMs) || Date.now()));

  if (existsInCloud) {
    try {
      await updateDoc(docRef, {
        updatedByUid: uid,
        updatedAtMs: safeUpdatedAtMs,
        rates: cleanRates,
        rollSettings: cleanRoll,
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'not-found') {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        updatedByUid: uid,
        updatedAtMs: safeUpdatedAtMs,
        rates: cleanRates,
        rollSettings: cleanRoll,
        updatedAt: serverTimestamp(),
      });
      return;
    }
  } catch {
    // Proceed to create attempt if doc does not exist
  }

  try {
    await setDoc(docRef, {
      settingKey: APP_STANDARD_DOC_ID,
      updatedByUid: uid,
      updatedAtMs: safeUpdatedAtMs,
      rates: cleanRates,
      rollSettings: cleanRoll,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeCalculations(
  uid: string,
  onData: (items: SavedCalculation[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, CALCULATIONS_COLLECTION),
    where('ownerId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: SavedCalculation[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const fallbackIso =
          typeof data?.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        const createdAt =
          typeof data?.createdAtIso === 'string' && data.createdAtIso
            ? data.createdAtIso
            : fallbackIso;

        const rawItems = Array.isArray(data?.items)
          ? (data.items as OrderInputs[])
          : [DEFAULT_ORDER_INPUTS];

        return {
          id: docSnap.id,
          createdAt,
          items: rawItems.map((row, idx) => sanitizeOrderInput(row, idx)),
          ratesSnapshot: sanitizeStandardRates((data?.ratesSnapshot || {}) as StandardRates),
          breakdown: sanitizeCostBreakdown((data?.breakdown || {}) as CostBreakdown),
        };
      });

      records.sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });

      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CALCULATIONS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCalculationToFirestore(
  uid: string,
  entry: SavedCalculation
): Promise<string> {
  const calcId = `calc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${CALCULATIONS_COLLECTION}/${calcId}`;
  const payload = buildCalculationPayload(uid, entry);

  try {
    await setDoc(doc(db, CALCULATIONS_COLLECTION, calcId), payload);
    return calcId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCalculationFromFirestore(calcId: string): Promise<void> {
  const path = `${CALCULATIONS_COLLECTION}/${calcId}`;
  try {
    await deleteDoc(doc(db, CALCULATIONS_COLLECTION, calcId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCalculationsInFirestore(calcIds: string[]): Promise<void> {
  if (calcIds.length === 0) return;
  try {
    const chunkSize = 100;
    for (let i = 0; i < calcIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = calcIds.slice(i, i + chunkSize);
      for (const id of chunk) {
        batch.delete(doc(db, CALCULATIONS_COLLECTION, id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, CALCULATIONS_COLLECTION);
  }
}

export async function importLocalCalculationsToFirestore(
  uid: string,
  localItems: SavedCalculation[]
): Promise<number> {
  if (localItems.length === 0) return 0;
  const toImport = localItems.slice(0, 50);
  const stamp = Date.now();
  let importedCount = 0;

  const chunkSize = 5;
  for (let start = 0; start < toImport.length; start += chunkSize) {
    const chunk = toImport.slice(start, start + chunkSize);
    await Promise.all(
      chunk.map(async (item, offset) => {
        const idx = start + offset;
        const calcId = `calc_imp_${stamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const path = `${CALCULATIONS_COLLECTION}/${calcId}`;
        const payload = buildCalculationPayload(uid, item);
        try {
          await setDoc(doc(db, CALCULATIONS_COLLECTION, calcId), payload);
          importedCount += 1;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      })
    );
  }

  return importedCount;
}

function sanitizeQuotationColor(c: QuotationColorEntry, itemIdx: number, colorIdx: number): QuotationColorEntry {
  return {
    id: String(c?.id || `clr-${itemIdx + 1}-${colorIdx + 1}`).trim().slice(0, 128) || `clr-${itemIdx + 1}-${colorIdx + 1}`,
    itemMa: String(c?.itemMa ?? '').slice(0, 120),
    typePanton: String(c?.typePanton ?? '').slice(0, 120),
  };
}

function sanitizeQuotationItem(item: QuotationItem, idx: number): QuotationItem {
  const rawColors = getQuotationItemColors(item).slice(0, 30);
  const colors = (rawColors.length > 0 ? rawColors : [createQuotationColorEntry('-', '-')]).map((c, cIdx) =>
    sanitizeQuotationColor(c, idx, cIdx)
  );
  const cleanId = String(item?.id || `qrow-${idx + 1}`).trim().slice(0, 128) || `qrow-${idx + 1}`;
  return {
    id: cleanId,
    no: safeNonNegative(item?.no, idx + 1),
    style: String(item?.style ?? '').slice(0, 120),
    option: String(item?.option ?? '').slice(0, 1000),
    itemMa: colors.map((c) => c.itemMa).join('\n').slice(0, 500),
    typePanton: colors.map((c) => c.typePanton).join('\n').slice(0, 500),
    colors,
    sizeCm: String(item?.sizeCm ?? '-').slice(0, 60),
    stitches: safeNonNegative(item?.stitches, 0),
    usdPrice: safeNonNegative(item?.usdPrice, 0),
    thbPrice: safeNonNegative(item?.thbPrice, 0),
  };
}

function createFallbackQuotationItem(): QuotationItem {
  return {
    id: `qrow-${Date.now()}`,
    no: 1,
    style: '',
    option: '-',
    itemMa: '-',
    typePanton: '-',
    colors: [createQuotationColorEntry('-', '-')],
    sizeCm: '-',
    stitches: 0,
    usdPrice: 0,
    thbPrice: 0,
  };
}

function buildQuotationPayload(uid: string, entry: SavedQuotation, includeCreatedAt: boolean) {
  const q = entry.quotation;
  const rawItems = q.items && q.items.length > 0 ? q.items : [createFallbackQuotationItem()];
  const items = rawItems.slice(0, 50).map((row, idx) => sanitizeQuotationItem(row, idx));
  const totalUsd = items.reduce((acc, it) => acc + safeNonNegative(it.usdPrice, 0), 0);
  const totalThb = items.reduce((acc, it) => acc + safeNonNegative(it.thbPrice, 0), 0);
  const savedAtIso =
    String(entry.savedAt || new Date().toISOString()).trim().slice(0, 40) || new Date().toISOString();

  const base = {
    ownerId: uid,
    savedAtIso,
    dateText: String(q.dateText || formatQuotationDate()).slice(0, 60),
    attn: String(q.attn ?? '').slice(0, 120),
    referenceCode: String(q.referenceCode ?? '').slice(0, 120),
    notes: String(q.notes ?? '').slice(0, 2000),
    issuerName: String(q.issuerName ?? '').slice(0, 120),
    exchangeRate: safeNonNegative(entry.exchangeRate, DEFAULT_FANATIC_RATES.exchangeRate),
    totalUsd: safeNonNegative(totalUsd, 0),
    totalThb: safeNonNegative(totalThb, 0),
    hasSampleImage: Boolean(entry.hasSampleImage || q.sampleImage),
    artworkImageCount: Math.min(
      50,
      Math.max(0, Math.round(Number(entry.artworkImageCount ?? q.images?.length ?? 0) || 0))
    ),
    items,
    updatedAt: serverTimestamp(),
  };

  if (includeCreatedAt) {
    return {
      ...base,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export function subscribeQuotations(
  uid: string,
  onData: (items: SavedQuotation[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, QUOTATIONS_COLLECTION),
    where('ownerId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: SavedQuotation[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const fallbackIso =
          typeof data?.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        const savedAt =
          typeof data?.savedAtIso === 'string' && data.savedAtIso ? data.savedAtIso : fallbackIso;

        const rawItems = Array.isArray(data?.items)
          ? (data.items as QuotationItem[])
          : [createFallbackQuotationItem()];
        const items = rawItems.map((row, idx) => sanitizeQuotationItem(row, idx));

        const quotation: QuotationData = {
          dateText: String(data?.dateText || formatQuotationDate()),
          attn: String(data?.attn || ''),
          referenceCode: String(data?.referenceCode || ''),
          items,
          sampleImage: null,
          images: [],
          notes: String(data?.notes || ''),
          issuerName: String(data?.issuerName || ''),
        };

        return {
          id: docSnap.id,
          savedAt,
          exchangeRate: safeNonNegative(data?.exchangeRate, DEFAULT_FANATIC_RATES.exchangeRate),
          totalUsd: safeNonNegative(data?.totalUsd, 0),
          totalThb: safeNonNegative(data?.totalThb, 0),
          hasSampleImage: Boolean(data?.hasSampleImage),
          artworkImageCount: safeNonNegative(data?.artworkImageCount, 0),
          quotation,
        };
      });

      records.sort((a, b) => {
        const ta = new Date(a.savedAt).getTime();
        const tb = new Date(b.savedAt).getTime();
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });

      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, QUOTATIONS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveQuotationToFirestore(
  uid: string,
  entry: SavedQuotation
): Promise<string> {
  const qtId = `qt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${QUOTATIONS_COLLECTION}/${qtId}`;
  const payload = buildQuotationPayload(uid, entry, true);

  try {
    await setDoc(doc(db, QUOTATIONS_COLLECTION, qtId), payload);
    return qtId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuotationInFirestore(
  uid: string,
  quotationId: string,
  entry: SavedQuotation
): Promise<void> {
  const path = `${QUOTATIONS_COLLECTION}/${quotationId}`;
  const payload = buildQuotationPayload(uid, entry, false);

  try {
    await updateDoc(doc(db, QUOTATIONS_COLLECTION, quotationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuotationFromFirestore(quotationId: string): Promise<void> {
  const path = `${QUOTATIONS_COLLECTION}/${quotationId}`;
  try {
    await deleteDoc(doc(db, QUOTATIONS_COLLECTION, quotationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearQuotationsInFirestore(quotationIds: string[]): Promise<void> {
  if (quotationIds.length === 0) return;
  try {
    const chunkSize = 100;
    for (let i = 0; i < quotationIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = quotationIds.slice(i, i + chunkSize);
      for (const id of chunk) {
        batch.delete(doc(db, QUOTATIONS_COLLECTION, id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, QUOTATIONS_COLLECTION);
  }
}

export async function importLocalQuotationsToFirestore(
  uid: string,
  localItems: SavedQuotation[]
): Promise<number> {
  if (localItems.length === 0) return 0;
  const toImport = localItems.slice(0, 50);
  const stamp = Date.now();
  let importedCount = 0;

  const chunkSize = 5;
  for (let start = 0; start < toImport.length; start += chunkSize) {
    const chunk = toImport.slice(start, start + chunkSize);
    await Promise.all(
      chunk.map(async (item, offset) => {
        const idx = start + offset;
        const qtId = `qt_imp_${stamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const path = `${QUOTATIONS_COLLECTION}/${qtId}`;
        const media = await getQuotationMediaFromIdb(item.id);
        const mergedItem: SavedQuotation = {
          ...item,
          hasSampleImage: Boolean(media.sampleImage || item.hasSampleImage),
          artworkImageCount: media.images.length || item.artworkImageCount,
        };
        const payload = buildQuotationPayload(uid, mergedItem, true);
        try {
          await setDoc(doc(db, QUOTATIONS_COLLECTION, qtId), payload);
          await saveQuotationMediaToIdb(qtId, media.sampleImage, media.images);
          importedCount += 1;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      })
    );
  }

  return importedCount;
}

function sanitizeCalcMode(mode: unknown): ConsumptionCalcMode {
  if (mode === 'by_pieces' || mode === 'by_yds') return mode;
  return 'by_size';
}

function sanitizeConsumptionMaterialConfig(
  cfg: Partial<ConsumptionMaterialConfig> | undefined
): ConsumptionMaterialConfig {
  const def = createDefaultMaterialConfig();
  return {
    enabled: Boolean(cfg?.enabled),
    calcMode: sanitizeCalcMode(cfg?.calcMode),
    pieceWidthCm: safeNonNegative(cfg?.pieceWidthCm, 0),
    pieceHeightCm: safeNonNegative(cfg?.pieceHeightCm, 0),
    rollWidthCm: safeNonNegative(cfg?.rollWidthCm, def.rollWidthCm),
    rollLengthYards: safeNonNegative(cfg?.rollLengthYards, def.rollLengthYards ?? 100),
    marginCm: safeNonNegative(cfg?.marginCm, def.marginCm),
    allowRotate: cfg?.allowRotate === undefined ? true : Boolean(cfg.allowRotate),
    manualPiecesPerYard: safeNonNegative(cfg?.manualPiecesPerYard, 0),
    manualYdsPerPiece: safeNonNegative(cfg?.manualYdsPerPiece, 0),
    extraPercent: safeNonNegative(cfg?.extraPercent, 0),
  };
}

function sanitizeConsumptionColorRow(
  c: Partial<ConsumptionColorRow> | undefined,
  itemIdx: number,
  colorIdx: number
): ConsumptionColorRow {
  const cleanId =
    String(c?.id || `ccol-${itemIdx + 1}-${colorIdx + 1}`)
      .trim()
      .slice(0, 128) || `ccol-${itemIdx + 1}-${colorIdx + 1}`;
  return {
    id: cleanId,
    colorName: String(c?.colorName ?? '').slice(0, 200),
    threadMetersBase: safeNonNegative(c?.threadMetersBase, 0),
    coneMeters: Math.max(1, safeNonNegative(c?.coneMeters, 3000)),
  };
}

function sanitizeConsumptionItemForFirestore(item: ConsumptionItem, idx: number) {
  const cleanId = String(item?.id || `cons-row-${idx + 1}`).trim().slice(0, 128) || `cons-row-${idx + 1}`;
  const rawColors = Array.isArray(item?.colors) ? item.colors.slice(0, 40) : [];
  const colors = (
    rawColors.length > 0 ? rawColors : [createConsumptionColorRow('', 0, 3000)]
  ).map((c, cIdx) => sanitizeConsumptionColorRow(c, idx, cIdx));

  const no = safeNonNegative(item?.no, idx + 1);
  const artworkName = String(item?.artworkName ?? '').slice(0, 120);
  const stabilizer = sanitizeConsumptionMaterialConfig(item?.stabilizer);
  const fusibleInterlining = sanitizeConsumptionMaterialConfig(item?.fusibleInterlining);
  const puffFoam = sanitizeConsumptionMaterialConfig(item?.puffFoam);

  return {
    id: cleanId,
    no,
    positionLabel: String(item?.positionLabel ?? '').slice(0, 120),
    style: String(item?.style ?? '').slice(0, 200),
    artworkName,
    artworkWidthCm: safeNonNegative(item?.artworkWidthCm, 0),
    artworkHeightCm: safeNonNegative(item?.artworkHeightCm, 0),
    artworkSizeText: String(item?.artworkSizeText ?? '').slice(0, 200),
    hasGraphicImage: Boolean(item?.graphicImage || item?.hasGraphicImage),
    colors,
    threadExtraPercent: safeNonNegative(item?.threadExtraPercent, 0),
    bobbinThreadMetersBase: safeNonNegative(item?.bobbinThreadMetersBase, 0),
    bobbinExtraPercent: safeNonNegative(item?.bobbinExtraPercent, 0),
    stabilizer,
    fusibleInterlining,
    puffFoam,
    orderQuantity: safeNonNegative(item?.orderQuantity, 0),
  };
}

function buildConsumptionPayload(uid: string, entry: SavedConsumption) {
  const s = entry.sheet;
  const rawItems = s.items && s.items.length > 0 ? s.items : [createEmptyConsumptionItem(1)];
  const items = rawItems.slice(0, 50).map((row, idx) => sanitizeConsumptionItemForFirestore(row, idx));
  const graphicImageCount = items.filter((it) => it.hasGraphicImage).length;
  const savedAtIso =
    String(entry.savedAt || new Date().toISOString()).trim().slice(0, 40) || new Date().toISOString();

  return {
    ownerId: uid,
    savedAtIso,
    docTitle: String(s.docTitle || 'EMBROIDERY CONSUMPTION SHEET').slice(0, 120),
    dateText: String(s.dateText || formatQuotationDate()).slice(0, 60),
    customerName: String(s.customerName ?? '').slice(0, 120),
    referenceCode: String(s.referenceCode ?? '').slice(0, 120),
    preparedBy: String(s.preparedBy ?? '').slice(0, 120),
    notes: String(s.notes ?? '').slice(0, 2000),
    hasGraphicImages: graphicImageCount > 0 || Boolean(entry.hasGraphicImages),
    graphicImageCount: Math.min(50, Math.max(0, graphicImageCount || entry.graphicImageCount || 0)),
    items,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function subscribeConsumptions(
  uid: string,
  onData: (items: SavedConsumption[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, CONSUMPTIONS_COLLECTION),
    where('ownerId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: SavedConsumption[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const fallbackIso =
          typeof data?.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        const savedAt =
          typeof data?.savedAtIso === 'string' && data.savedAtIso ? data.savedAtIso : fallbackIso;

        const rawItems = Array.isArray(data?.items)
          ? (data.items as ConsumptionItem[])
          : [createEmptyConsumptionItem(1)];

        const items: ConsumptionItem[] = rawItems.map((row, idx) => ({
          ...sanitizeConsumptionItemForFirestore(row, idx),
          graphicImage: null,
        }));

        const sheet: ConsumptionSheetData = {
          docTitle: String(data?.docTitle || 'EMBROIDERY CONSUMPTION SHEET'),
          dateText: String(data?.dateText || formatQuotationDate()),
          customerName: String(data?.customerName || ''),
          referenceCode: String(data?.referenceCode || ''),
          preparedBy: String(data?.preparedBy || ''),
          notes: String(data?.notes || ''),
          items,
        };

        return {
          id: docSnap.id,
          savedAt,
          hasGraphicImages: Boolean(data?.hasGraphicImages),
          graphicImageCount: safeNonNegative(data?.graphicImageCount, 0),
          sheet,
        };
      });

      records.sort((a, b) => {
        const ta = new Date(a.savedAt).getTime();
        const tb = new Date(b.savedAt).getTime();
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });

      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CONSUMPTIONS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveConsumptionToFirestore(
  uid: string,
  entry: SavedConsumption
): Promise<string> {
  const consId = `cons_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${CONSUMPTIONS_COLLECTION}/${consId}`;
  const payload = buildConsumptionPayload(uid, entry);

  try {
    await setDoc(doc(db, CONSUMPTIONS_COLLECTION, consId), payload);
    return consId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteConsumptionFromFirestore(consumptionId: string): Promise<void> {
  const path = `${CONSUMPTIONS_COLLECTION}/${consumptionId}`;
  try {
    await deleteDoc(doc(db, CONSUMPTIONS_COLLECTION, consumptionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearConsumptionsInFirestore(consumptionIds: string[]): Promise<void> {
  if (consumptionIds.length === 0) return;
  try {
    const chunkSize = 100;
    for (let i = 0; i < consumptionIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = consumptionIds.slice(i, i + chunkSize);
      for (const id of chunk) {
        batch.delete(doc(db, CONSUMPTIONS_COLLECTION, id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, CONSUMPTIONS_COLLECTION);
  }
}

export async function importLocalConsumptionsToFirestore(
  uid: string,
  localItems: SavedConsumption[]
): Promise<number> {
  if (localItems.length === 0) return 0;
  const toImport = localItems.slice(0, 50);
  const stamp = Date.now();
  let importedCount = 0;

  const chunkSize = 5;
  for (let start = 0; start < toImport.length; start += chunkSize) {
    const chunk = toImport.slice(start, start + chunkSize);
    await Promise.all(
      chunk.map(async (item, offset) => {
        const idx = start + offset;
        const consId = `cons_imp_${stamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        const path = `${CONSUMPTIONS_COLLECTION}/${consId}`;
        const mediaMap = await getConsumptionMediaFromIdb(item.id);
        const graphicCount = Object.keys(mediaMap).length;
        const mergedItem: SavedConsumption = {
          ...item,
          hasGraphicImages: graphicCount > 0 || item.hasGraphicImages,
          graphicImageCount: graphicCount || item.graphicImageCount,
          sheet: {
            ...item.sheet,
            items: (item.sheet.items || []).map((row) => ({
              ...row,
              hasGraphicImage: Boolean(mediaMap[row.id] || row.hasGraphicImage),
            })),
          },
        };
        const payload = buildConsumptionPayload(uid, mergedItem);
        try {
          await setDoc(doc(db, CONSUMPTIONS_COLLECTION, consId), payload);
          if (graphicCount > 0) {
            await saveConsumptionMediaToIdb(consId, mediaMap);
          }
          importedCount += 1;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      })
    );
  }

  return importedCount;
}
