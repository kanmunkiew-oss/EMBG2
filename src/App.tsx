import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { ActiveTab, Header } from './components/Header';
import { ConsumptionCalculator } from './components/ConsumptionCalculator';
import { ConsumptionPdfModal } from './components/ConsumptionPdfModal';
import { OrderCalculator } from './components/OrderCalculator';
import { PdfExportScope } from './components/PdfDocumentTemplate';
import { PdfExportModal } from './components/PdfExportModal';
import { QuotationView } from './components/QuotationView';
import { SavedHistory, HistorySubTab } from './components/SavedHistory';
import { StandardSettings } from './components/StandardSettings';
import { auth, googleProvider } from './firebase';
import {
  createContactInFirestore,
  deleteContactInFirestore,
  subscribeContacts,
  updateContactInFirestore,
} from './services/contactsService';
import {
  clearCalculationsInFirestore,
  clearConsumptionsInFirestore,
  clearQuotationsInFirestore,
  deleteCalculationFromFirestore,
  deleteConsumptionFromFirestore,
  deleteQuotationFromFirestore,
  importLocalCalculationsToFirestore,
  importLocalConsumptionsToFirestore,
  importLocalQuotationsToFirestore,
  sanitizeConsumptionRollSettings,
  sanitizeStandardRates,
  saveAppStandardSettingsToFirestore,
  saveCalculationToFirestore,
  saveConsumptionToFirestore,
  saveQuotationToFirestore,
  saveUserSettingsToFirestore,
  subscribeAppStandardSettings,
  subscribeCalculations,
  subscribeConsumptions,
  subscribeQuotations,
  subscribeUserSettings,
} from './services/costingCloudService';
import {
  clearConsumptionMediaInIdb,
  clearLocalConsumptionsInIdb,
  deleteConsumptionMediaFromIdb,
  deleteLocalConsumptionFromIdb,
  extractConsumptionMediaMap,
  getAllLocalConsumptionsFromIdb,
  hydrateSavedConsumptionWithMedia,
  saveConsumptionMediaToIdb,
  saveLocalConsumptionToIdb,
  stripMediaFromConsumptionSheet,
} from './services/consumptionStorageService';
import {
  clearLocalQuotationsInIdb,
  clearQuotationMediaInIdb,
  deleteLocalQuotationFromIdb,
  deleteQuotationMediaFromIdb,
  getAllLocalQuotationsFromIdb,
  hydrateSavedQuotationWithMedia,
  saveLocalQuotationToIdb,
  saveQuotationMediaToIdb,
  stripMediaFromQuotation,
} from './services/quotationStorageService';
import {
  ConsumptionItem,
  ConsumptionRollSettings,
  ConsumptionSheetData,
  ContactInput,
  ContactRecord,
  OrderInputs,
  QuotationData,
  SavedCalculation,
  SavedConsumption,
  SavedQuotation,
  StandardRates,
} from './types/costing';
import {
  convertConsumptionItemToOrderInput,
  createInitialConsumptionSheet,
  DEFAULT_CONSUMPTION_ROLL_SETTINGS,
  loadConsumptionRollSettings,
  saveConsumptionRollSettings,
} from './utils/consumptionCalculator';
import {
  calculateMultiRowOrderCost,
  createQuotationColorEntry,
  createQuotationItemFromOrder,
  DEFAULT_FANATIC_RATES,
  DEFAULT_LASER_RATES,
  DEFAULT_ORDER_INPUTS,
  DEFAULT_STANDARD_RATES,
  formatQuotationDate,
  mergeExistingQuotationFields,
} from './utils/costCalculator';

const RATES_STORAGE_KEY = 'embroidery_cost_standard_rates_v3';
const SETTINGS_META_STORAGE_KEY = 'embroidery_standard_settings_meta_v1';
const HISTORY_STORAGE_KEY = 'embroidery_cost_saved_history_v2';
const CONTACTS_STORAGE_KEY = 'embroidery_contacts_local_v1';
const QUOTATION_ISSUER_STORAGE_KEY = 'embroidery_quotation_issuer_v1';

function loadStoredSettingsUpdatedAtMs(): number {
  try {
    const raw = localStorage.getItem(SETTINGS_META_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { updatedAtMs?: number };
      if (
        typeof parsed?.updatedAtMs === 'number' &&
        Number.isFinite(parsed.updatedAtMs) &&
        parsed.updatedAtMs >= 0
      ) {
        return parsed.updatedAtMs;
      }
    }
    if (localStorage.getItem(RATES_STORAGE_KEY)) {
      return 1;
    }
    return 0;
  } catch {
    return 0;
  }
}

function saveStoredSettingsUpdatedAtMs(updatedAtMs: number): void {
  try {
    localStorage.setItem(
      SETTINGS_META_STORAGE_KEY,
      JSON.stringify({ updatedAtMs: Math.max(0, Math.round(updatedAtMs)) })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function buildSettingsPayloadKey(
  rates: StandardRates,
  rollSettings: ConsumptionRollSettings
): string {
  return JSON.stringify({
    rates: sanitizeStandardRates(rates),
    rollSettings: sanitizeConsumptionRollSettings(rollSettings),
  });
}

function loadStoredIssuerName(): string {
  try {
    return localStorage.getItem(QUOTATION_ISSUER_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function loadStoredRates(): StandardRates {
  try {
    const raw = localStorage.getItem(RATES_STORAGE_KEY);
    if (!raw) return DEFAULT_STANDARD_RATES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STANDARD_RATES,
      ...parsed,
      fanatic: {
        ...DEFAULT_FANATIC_RATES,
        ...(parsed?.fanatic || {}),
      },
      laser: {
        ...DEFAULT_LASER_RATES,
        ...(parsed?.laser || {}),
      },
    };
  } catch {
    return DEFAULT_STANDARD_RATES;
  }
}

function loadStoredHistory(): SavedCalculation[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredLocalContacts(): ContactRecord[] {
  try {
    const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [orderItems, setOrderItems] = useState<OrderInputs[]>([DEFAULT_ORDER_INPUTS]);
  const [rates, setRates] = useState<StandardRates>(loadStoredRates);
  const [savedHistory, setSavedHistory] = useState<SavedCalculation[]>(loadStoredHistory);
  const [notice, setNotice] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localContacts, setLocalContacts] = useState<ContactRecord[]>(loadStoredLocalContacts);
  const [cloudContacts, setCloudContacts] = useState<ContactRecord[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);

  const [historySubTab, setHistorySubTab] = useState<HistorySubTab>('calculations');
  const [cloudHistory, setCloudHistory] = useState<SavedCalculation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [isImportingLocalHistory, setIsImportingLocalHistory] = useState(false);

  const [localQuotations, setLocalQuotations] = useState<SavedQuotation[]>([]);
  const [cloudQuotations, setCloudQuotations] = useState<SavedQuotation[]>([]);
  const [quotationsLoading, setQuotationsLoading] = useState(false);
  const [quotationsError, setQuotationsError] = useState<string | null>(null);
  const [isSavingQuotation, setIsSavingQuotation] = useState(false);
  const [isImportingLocalQuotations, setIsImportingLocalQuotations] = useState(false);

  const [rollSettings, setRollSettings] = useState<ConsumptionRollSettings>(
    loadConsumptionRollSettings
  );
  const [consumptionSheet, setConsumptionSheet] = useState<ConsumptionSheetData>(() =>
    createInitialConsumptionSheet(loadStoredIssuerName(), loadConsumptionRollSettings())
  );
  const [localConsumptions, setLocalConsumptions] = useState<SavedConsumption[]>([]);
  const [cloudConsumptions, setCloudConsumptions] = useState<SavedConsumption[]>([]);
  const [consumptionsLoading, setConsumptionsLoading] = useState(false);
  const [consumptionsError, setConsumptionsError] = useState<string | null>(null);
  const [isSavingConsumption, setIsSavingConsumption] = useState(false);
  const [isImportingLocalConsumptions, setIsImportingLocalConsumptions] = useState(false);

  const [hasCloudSettings, setHasCloudSettings] = useState(false);
  const [isSavingCloudSettings, setIsSavingCloudSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsUpdatedAtMs, setSettingsUpdatedAtMs] = useState<number>(
    loadStoredSettingsUpdatedAtMs
  );
  const [cloudSettingsUpdatedAtMs, setCloudSettingsUpdatedAtMs] = useState<number>(0);

  const ratesRef = useRef(rates);
  ratesRef.current = rates;
  const rollSettingsRef = useRef(rollSettings);
  rollSettingsRef.current = rollSettings;
  const localUpdatedAtMsRef = useRef<number>(settingsUpdatedAtMs);
  localUpdatedAtMsRef.current = settingsUpdatedAtMs;
  const cloudUpdatedAtMsRef = useRef<number>(0);
  const hasUserCloudSettingsDocRef = useRef(false);
  const hasAppCloudSettingsDocRef = useRef(false);
  const settingsCloudReadyRef = useRef(false);
  const lastCloudPayloadJsonRef = useRef<string | null>(null);
  const settingsDebounceTimerRef = useRef<number | null>(null);

  const [pdfModalConfig, setPdfModalConfig] = useState<{
    isOpen: boolean;
    source: 'calculator' | 'quotation';
    defaultScope: PdfExportScope;
    quotationOverride?: QuotationData | null;
  }>({
    isOpen: false,
    source: 'calculator',
    defaultScope: 'both',
    quotationOverride: null,
  });

  const [consumptionPdfModal, setConsumptionPdfModal] = useState<{
    isOpen: boolean;
    sheetOverride?: ConsumptionSheetData | null;
  }>({
    isOpen: false,
    sheetOverride: null,
  });

  const orderSummary = useMemo(
    () => calculateMultiRowOrderCost(orderItems, rates),
    [orderItems, rates]
  );

  const [quotation, setQuotation] = useState<QuotationData>(() => {
    const initialSummary = calculateMultiRowOrderCost([DEFAULT_ORDER_INPUTS], DEFAULT_STANDARD_RATES);
    return {
      dateText: formatQuotationDate(),
      attn: '',
      referenceCode: '',
      items: initialSummary.rows.map(({ item, breakdown }, idx) =>
        createQuotationItemFromOrder(item, breakdown, idx + 1)
      ),
      sampleImage: null,
      images: [],
      notes: '',
      issuerName: loadStoredIssuerName(),
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(QUOTATION_ISSUER_STORAGE_KEY, quotation.issuerName || '');
    } catch {
      // Ignore storage quota errors
    }
  }, [quotation.issuerName]);

  useEffect(() => {
    try {
      localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(rates));
    } catch {
      // Ignore storage quota errors
    }
  }, [rates]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(savedHistory));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(localContacts));
    } catch {
      // Ignore storage quota errors
    }
  }, [localContacts]);

  useEffect(() => {
    void getAllLocalQuotationsFromIdb().then((list) => {
      setLocalQuotations(list);
    });
    void getAllLocalConsumptionsFromIdb().then((list) => {
      setLocalConsumptions(list);
    });
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudContacts([]);
        setContactsLoading(false);
        setContactsError(null);
        setCloudHistory([]);
        setHistoryLoading(false);
        setHistoryError(null);
        setCloudQuotations([]);
        setQuotationsLoading(false);
        setQuotationsError(null);
        setCloudConsumptions([]);
        setConsumptionsLoading(false);
        setConsumptionsError(null);
        setHasCloudSettings(hasAppCloudSettingsDocRef.current);
        setSettingsError(null);
        setIsSavingCloudSettings(false);
        hasUserCloudSettingsDocRef.current = false;
        settingsCloudReadyRef.current = false;
        lastCloudPayloadJsonRef.current = null;
        if (settingsDebounceTimerRef.current !== null) {
          window.clearTimeout(settingsDebounceTimerRef.current);
          settingsDebounceTimerRef.current = null;
        }
      }
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid || null;

  useEffect(() => {
    if (!authReady || !uid) return;
    setContactsLoading(true);
    setContactsError(null);
    const unsub = subscribeContacts(
      uid,
      (records) => {
        setCloudContacts(records);
        setContactsLoading(false);
      },
      (err) => {
        setContactsError(err.message);
        setContactsLoading(false);
      }
    );
    return unsub;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setHistoryLoading(true);
    setHistoryError(null);
    const unsub = subscribeCalculations(
      uid,
      (records) => {
        setCloudHistory(records);
        setHistoryLoading(false);
      },
      (err) => {
        setHistoryError(err.message);
        setHistoryLoading(false);
      }
    );
    return unsub;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setQuotationsLoading(true);
    setQuotationsError(null);
    const unsub = subscribeQuotations(
      uid,
      (records) => {
        setCloudQuotations(records);
        setQuotationsLoading(false);
      },
      (err) => {
        setQuotationsError(err.message);
        setQuotationsLoading(false);
      }
    );
    return unsub;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) return;
    setConsumptionsLoading(true);
    setConsumptionsError(null);
    const unsub = subscribeConsumptions(
      uid,
      (records) => {
        setCloudConsumptions(records);
        setConsumptionsLoading(false);
      },
      (err) => {
        setConsumptionsError(err.message);
        setConsumptionsLoading(false);
      }
    );
    return unsub;
  }, [authReady, uid]);

  const applyRollSettingsOnly = (next: ConsumptionRollSettings) => {
    const clean = sanitizeConsumptionRollSettings(next);
    rollSettingsRef.current = clean;
    setRollSettings(clean);
    saveConsumptionRollSettings(clean);
    setConsumptionSheet((prev) => ({
      ...prev,
      items: prev.items.map((it) => ({
        ...it,
        stabilizer: {
          ...it.stabilizer,
          rollWidthCm: clean.stabilizer.rollWidthCm,
          rollLengthYards: clean.stabilizer.rollLengthYards,
        },
        fusibleInterlining: {
          ...it.fusibleInterlining,
          rollWidthCm: clean.fusibleInterlining.rollWidthCm,
          rollLengthYards: clean.fusibleInterlining.rollLengthYards,
        },
        puffFoam: {
          ...it.puffFoam,
          rollWidthCm: clean.puffFoam.rollWidthCm,
          rollLengthYards: clean.puffFoam.rollLengthYards,
        },
      })),
    }));
  };

  const applyCloudBundleIfNewer = (
    bundle: {
      rates: StandardRates;
      rollSettings?: ConsumptionRollSettings;
      updatedAtMs: number;
    },
    source: 'app' | 'user'
  ) => {
    const incomingMs = bundle.updatedAtMs > 0 ? bundle.updatedAtMs : 1;
    if (incomingMs > cloudUpdatedAtMsRef.current) {
      cloudUpdatedAtMsRef.current = incomingMs;
      setCloudSettingsUpdatedAtMs(incomingMs);
    }

    const currentLocalMs = localUpdatedAtMsRef.current;
    const shouldApplyFromCloud =
      currentLocalMs === 0 || incomingMs > currentLocalMs;

    if (shouldApplyFromCloud) {
      const cleanRates = sanitizeStandardRates(bundle.rates);
      const nextRoll = bundle.rollSettings
        ? sanitizeConsumptionRollSettings(bundle.rollSettings)
        : rollSettingsRef.current;

      ratesRef.current = cleanRates;
      setRates(cleanRates);
      try {
        localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(cleanRates));
      } catch {
        // Ignore storage quota errors
      }

      if (bundle.rollSettings) {
        applyRollSettingsOnly(nextRoll);
      }

      localUpdatedAtMsRef.current = incomingMs;
      setSettingsUpdatedAtMs(incomingMs);
      saveStoredSettingsUpdatedAtMs(incomingMs);
      lastCloudPayloadJsonRef.current = buildSettingsPayloadKey(cleanRates, nextRoll);
    } else if (source === 'user' && hasAppCloudSettingsDocRef.current) {
      // Local edits are newer than cloud; leave lastCloudPayloadJsonRef unset so auto-sync pushes them.
      lastCloudPayloadJsonRef.current = null;
    }
  };

  // Real-time listener on shared appSettings/standard (works even when NOT logged in)
  useEffect(() => {
    if (!authReady) return;
    const unsub = subscribeAppStandardSettings(
      (bundle) => {
        if (bundle !== null) {
          hasAppCloudSettingsDocRef.current = true;
          setHasCloudSettings(true);
          applyCloudBundleIfNewer(bundle, 'app');
        } else {
          hasAppCloudSettingsDocRef.current = false;
          if (!hasUserCloudSettingsDocRef.current) {
            setHasCloudSettings(false);
          }
        }
      },
      (err) => {
        setSettingsError(err.message);
      }
    );
    return unsub;
  }, [authReady]);

  // Real-time listener on per-user settings when signed in
  useEffect(() => {
    if (!authReady || !uid) return;
    settingsCloudReadyRef.current = false;
    hasUserCloudSettingsDocRef.current = false;
    setSettingsError(null);

    const unsub = subscribeUserSettings(
      uid,
      (bundle) => {
        if (bundle !== null) {
          hasUserCloudSettingsDocRef.current = true;
          setHasCloudSettings(true);
          applyCloudBundleIfNewer(bundle, 'user');
        } else {
          hasUserCloudSettingsDocRef.current = false;
          if (!hasAppCloudSettingsDocRef.current) {
            setHasCloudSettings(false);
          }
        }
        settingsCloudReadyRef.current = true;
        // If shared app doc doesn't exist yet or local timestamp is newer, ensure auto-save syncs
        if (
          !hasAppCloudSettingsDocRef.current ||
          localUpdatedAtMsRef.current > cloudUpdatedAtMsRef.current
        ) {
          lastCloudPayloadJsonRef.current = null;
        }
      },
      (err) => {
        setSettingsError(err.message);
      }
    );

    return unsub;
  }, [authReady, uid]);

  const persistSettingsToCloudNow = async (
    targetUid: string,
    targetRates: StandardRates,
    targetRoll: ConsumptionRollSettings,
    targetUpdatedAtMs: number
  ) => {
    const cleanRates = sanitizeStandardRates(targetRates);
    const cleanRoll = sanitizeConsumptionRollSettings(targetRoll);
    const cleanJson = buildSettingsPayloadKey(cleanRates, cleanRoll);
    const stamp = targetUpdatedAtMs > 0 ? targetUpdatedAtMs : Date.now();

    setIsSavingCloudSettings(true);
    setSettingsError(null);
    try {
      await Promise.all([
        saveUserSettingsToFirestore(
          targetUid,
          cleanRates,
          cleanRoll,
          stamp,
          hasUserCloudSettingsDocRef.current
        ),
        saveAppStandardSettingsToFirestore(
          targetUid,
          cleanRates,
          cleanRoll,
          stamp,
          hasAppCloudSettingsDocRef.current
        ),
      ]);
      hasUserCloudSettingsDocRef.current = true;
      hasAppCloudSettingsDocRef.current = true;
      setHasCloudSettings(true);
      lastCloudPayloadJsonRef.current = cleanJson;
      if (stamp > cloudUpdatedAtMsRef.current) {
        cloudUpdatedAtMsRef.current = stamp;
        setCloudSettingsUpdatedAtMs(stamp);
      }
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกค่ามาตรฐานลง Cloud ได้');
    } finally {
      setIsSavingCloudSettings(false);
    }
  };

  // Real-time auto-save to Firestore whenever rates or rollSettings change while logged in
  useEffect(() => {
    if (!authReady || !uid || !settingsCloudReadyRef.current) return;
    const hasPendingLocalTimestamp = localUpdatedAtMsRef.current > cloudUpdatedAtMsRef.current;
    const missingCloudDoc =
      !hasUserCloudSettingsDocRef.current || !hasAppCloudSettingsDocRef.current;

    if (!hasPendingLocalTimestamp && !missingCloudDoc) {
      return;
    }

    const cleanJson = buildSettingsPayloadKey(ratesRef.current, rollSettingsRef.current);
    if (cleanJson === lastCloudPayloadJsonRef.current && !missingCloudDoc) {
      return;
    }

    if (settingsDebounceTimerRef.current !== null) {
      window.clearTimeout(settingsDebounceTimerRef.current);
    }

    settingsDebounceTimerRef.current = window.setTimeout(() => {
      settingsDebounceTimerRef.current = null;
      void persistSettingsToCloudNow(
        uid,
        ratesRef.current,
        rollSettingsRef.current,
        localUpdatedAtMsRef.current || Date.now()
      );
    }, 450);

    return () => {
      if (settingsDebounceTimerRef.current !== null) {
        window.clearTimeout(settingsDebounceTimerRef.current);
        settingsDebounceTimerRef.current = null;
      }
    };
  }, [rates, rollSettings, settingsUpdatedAtMs, authReady, uid]);

  // Flush pending cloud settings save if user leaves/hides tab immediately after editing
  useEffect(() => {
    if (!authReady || !uid) return;
    const flushPending = () => {
      if (settingsDebounceTimerRef.current !== null) {
        window.clearTimeout(settingsDebounceTimerRef.current);
        settingsDebounceTimerRef.current = null;
        void persistSettingsToCloudNow(
          uid,
          ratesRef.current,
          rollSettingsRef.current,
          localUpdatedAtMsRef.current || Date.now()
        );
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authReady, uid]);

  const activeContacts = firebaseUser ? cloudContacts : localContacts;
  const activeHistory = firebaseUser ? cloudHistory : savedHistory;
  const activeQuotations = firebaseUser ? cloudQuotations : localQuotations;
  const activeConsumptions = firebaseUser ? cloudConsumptions : localConsumptions;

  const handleSignInGoogle = async () => {
    setContactsError(null);
    setSettingsError(null);
    setHistoryError(null);
    setQuotationsError(null);
    setConsumptionsError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showNotice('เชื่อมต่อฐานข้อมูล Google Cloud แล้ว');
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      const host = window.location.hostname;
      const isNetlifyDeployUrl = host.endsWith('.netlify.app') && host.includes('--');
      const mainHost = isNetlifyDeployUrl ? host.split('--').pop() : host;
      const msg =
        code === 'auth/unauthorized-domain'
          ? isNetlifyDeployUrl
            ? `ลิงก์ ${host} เป็นลิงก์ชั่วคราวของ deploy นี้ จึงล็อกอิน Google ไม่ได้ — กรุณาเปิดเว็บที่ https://${mainHost} แทน (และตรวจว่าได้เพิ่ม ${mainHost} ใน Firebase Console › Authentication › Settings › Authorized domains แล้ว)`
            : `โดเมน ${host} ยังไม่ได้รับอนุญาตใน Firebase — เพิ่มโดเมนนี้ที่ Firebase Console › Authentication › Settings › Authorized domains แล้วลองใหม่`
          : err instanceof Error
            ? err.message
            : 'ไม่สามารถเข้าสู่ระบบ Google ได้';
      setContactsError(msg);
      setSettingsError(msg);
      setHistoryError(msg);
      setQuotationsError(msg);
      setConsumptionsError(msg);
    }
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
    showNotice('ออกจากระบบฐานข้อมูล Cloud แล้ว');
  };

  const handleSaveSettingsToCloud = async () => {
    if (!firebaseUser) return;
    if (settingsDebounceTimerRef.current !== null) {
      window.clearTimeout(settingsDebounceTimerRef.current);
      settingsDebounceTimerRef.current = null;
    }
    const now = localUpdatedAtMsRef.current || Date.now();
    await persistSettingsToCloudNow(firebaseUser.uid, rates, rollSettings, now);
    showNotice('บันทึกตัวแปรมาตรฐานลงฐานข้อมูล Cloud แล้ว');
  };

  const handleAddContact = async (input: ContactInput) => {
    if (firebaseUser) {
      await createContactInFirestore(firebaseUser.uid, input);
      showNotice(`บันทึกผู้ติดต่อ "${input.name.trim()}" ลง Cloud แล้ว`);
      return;
    }
    const newRecord: ContactRecord = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: 'local',
      name: input.name.trim().slice(0, 120),
      company: (input.company || '').trim().slice(0, 120),
      phone: (input.phone || '').trim().slice(0, 40),
      note: (input.note || '').trim().slice(0, 300),
    };
    setLocalContacts((prev) =>
      [...prev, newRecord].sort((a, b) => a.name.localeCompare(b.name, 'th'))
    );
    showNotice(`บันทึกผู้ติดต่อ "${newRecord.name}" แล้ว`);
  };

  const handleUpdateContact = async (id: string, input: ContactInput) => {
    if (firebaseUser) {
      await updateContactInFirestore(id, input);
      showNotice('อัปเดตข้อมูลผู้ติดต่อแล้ว');
      return;
    }
    setLocalContacts((prev) =>
      prev
        .map((c) =>
          c.id === id
            ? {
                ...c,
                name: input.name.trim().slice(0, 120),
                company: (input.company || '').trim().slice(0, 120),
                phone: (input.phone || '').trim().slice(0, 40),
                note: (input.note || '').trim().slice(0, 300),
              }
            : c
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'th'))
    );
    showNotice('อัปเดตข้อมูลผู้ติดต่อแล้ว');
  };

  const handleDeleteContact = async (id: string) => {
    if (firebaseUser) {
      await deleteContactInFirestore(id);
      showNotice('ลบรายชื่อผู้ติดต่อแล้ว');
      return;
    }
    setLocalContacts((prev) => prev.filter((c) => c.id !== id));
    showNotice('ลบรายชื่อผู้ติดต่อแล้ว');
  };

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? null : current));
    }, 2600);
  };

  const handleOpenQuotation = (syncRows = true) => {
    setQuotation((prev) => {
      const shouldSync = syncRows || prev.items.length <= orderSummary.rows.length;
      if (!shouldSync) return prev;
      const syncedItems = orderSummary.rows.map(({ item, breakdown }, idx) => {
        const existing = prev.items[idx];
        const generated = createQuotationItemFromOrder(item, breakdown, idx + 1);
        return mergeExistingQuotationFields(generated, existing);
      });
      return {
        ...prev,
        items: syncedItems,
      };
    });
    setActiveTab('quotation');
  };

  const handleSaveOrder = async () => {
    const entry: SavedCalculation = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      items: orderItems.map((it) => ({ ...it })),
      ratesSnapshot: {
        ...rates,
        fanatic: { ...rates.fanatic },
        laser: { ...rates.laser },
      },
      breakdown: orderSummary.combined,
    };

    if (firebaseUser) {
      setHistoryError(null);
      try {
        await saveCalculationToFirestore(firebaseUser.uid, entry);
        showNotice('บันทึกใบคำนวณลงฐานข้อมูล Cloud แล้ว');
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกใบคำนวณลง Cloud ได้');
        showNotice('เกิดข้อผิดพลาดในการบันทึกใบคำนวณลง Cloud');
      }
      return;
    }

    setSavedHistory((prev) => [entry, ...prev]);
    showNotice('บันทึกใบคำนวณลงในประวัติแล้ว');
  };

  const handleLoadItem = (item: SavedCalculation) => {
    const loadedRows =
      item.items && item.items.length > 0
        ? item.items.map((row, idx) => ({
            ...DEFAULT_ORDER_INPUTS,
            ...row,
            sizeW: row.sizeW ?? '',
            sizeH: row.sizeH ?? '',
            id: row.id || `row-${Date.now()}-${idx}`,
          }))
        : item.inputs
        ? [
            {
              ...DEFAULT_ORDER_INPUTS,
              ...item.inputs,
              sizeW: item.inputs.sizeW ?? '',
              sizeH: item.inputs.sizeH ?? '',
              id: `row-${Date.now()}`,
            },
          ]
        : [DEFAULT_ORDER_INPUTS];

    setOrderItems(loadedRows);
    setRates({
      ...DEFAULT_STANDARD_RATES,
      ...item.ratesSnapshot,
      fanatic: {
        ...DEFAULT_FANATIC_RATES,
        ...(item.ratesSnapshot?.fanatic || {}),
      },
      laser: {
        ...DEFAULT_LASER_RATES,
        ...(item.ratesSnapshot?.laser || {}),
      },
    });
    setActiveTab('calculator');
    showNotice(`โหลดข้อมูล "${loadedRows[0]?.orderName || 'รายการที่บันทึก'}" แล้ว`);
  };

  const handleDeleteItem = async (id: string) => {
    if (firebaseUser) {
      setHistoryError(null);
      try {
        await deleteCalculationFromFirestore(id);
        showNotice('ลบใบคำนวณออกจาก Cloud แล้ว');
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'ไม่สามารถลบใบคำนวณได้');
      }
      return;
    }
    setSavedHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = async () => {
    if (firebaseUser) {
      setHistoryError(null);
      try {
        await clearCalculationsInFirestore(cloudHistory.map((item) => item.id));
        showNotice('ล้างประวัติการคำนวณบน Cloud ทั้งหมดแล้ว');
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'ไม่สามารถล้างประวัติได้');
      }
      return;
    }
    setSavedHistory([]);
    showNotice('ล้างประวัติการคำนวณทั้งหมดแล้ว');
  };

  const handleImportLocalHistoryToCloud = async () => {
    if (!firebaseUser || savedHistory.length === 0) return;
    setIsImportingLocalHistory(true);
    setHistoryError(null);
    try {
      const count = await importLocalCalculationsToFirestore(firebaseUser.uid, savedHistory);
      setSavedHistory([]);
      showNotice(`นำเข้าประวัติ ${count} รายการขึ้น Cloud แล้ว`);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'ไม่สามารถนำเข้าประวัติจากเครื่องได้');
    } finally {
      setIsImportingLocalHistory(false);
    }
  };

  const handleClearQuotation = () => {
    const rememberedIssuer = quotation.issuerName || loadStoredIssuerName();
    setQuotation({
      dateText: formatQuotationDate(),
      attn: '',
      referenceCode: '',
      items: [],
      sampleImage: null,
      images: [],
      notes: '',
      issuerName: rememberedIssuer,
    });
    showNotice('เคลียร์ข้อมูลใบเสนอราคาแล้ว พร้อมเริ่มใบใหม่');
  };

  const handleSaveQuotation = async () => {
    if (isSavingQuotation) return;
    setIsSavingQuotation(true);
    setQuotationsError(null);

    const totalUsd = quotation.items.reduce((acc, it) => acc + (Number(it.usdPrice) || 0), 0);
    const totalThb = quotation.items.reduce((acc, it) => acc + (Number(it.thbPrice) || 0), 0);
    const savedAt = new Date().toISOString();

    const baseEntry: SavedQuotation = {
      id: `qt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      savedAt,
      exchangeRate: rates.fanatic.exchangeRate,
      totalUsd,
      totalThb,
      hasSampleImage: Boolean(quotation.sampleImage),
      artworkImageCount: quotation.images.length,
      quotation: {
        ...quotation,
        items: quotation.items.map((it) => ({
          ...it,
          colors: it.colors ? it.colors.map((c) => ({ ...c })) : undefined,
        })),
        sampleImage: quotation.sampleImage ? { ...quotation.sampleImage } : null,
        images: quotation.images.map((img) => ({ ...img })),
      },
    };

    try {
      if (firebaseUser) {
        const qtId = await saveQuotationToFirestore(firebaseUser.uid, baseEntry);
        await saveQuotationMediaToIdb(qtId, quotation.sampleImage, quotation.images);
        showNotice('บันทึกใบเสนอราคาและรูปภาพที่แนบแล้ว');
      } else {
        await saveLocalQuotationToIdb(baseEntry);
        const metadataOnly: SavedQuotation = {
          ...baseEntry,
          quotation: stripMediaFromQuotation(baseEntry.quotation),
        };
        setLocalQuotations((prev) => [metadataOnly, ...prev]);
        showNotice('บันทึกใบเสนอราคาและรูปภาพลงเครื่องแล้ว');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถบันทึกใบเสนอราคาได้';
      setQuotationsError(msg);
      showNotice('เกิดข้อผิดพลาดในการบันทึกใบเสนอราคา');
    } finally {
      setIsSavingQuotation(false);
    }
  };

  const hydrateEntryWithNotice = async (entry: SavedQuotation): Promise<QuotationData> => {
    const hydrated = await hydrateSavedQuotationWithMedia(entry);
    const missingSample = entry.hasSampleImage && !hydrated.sampleImage;
    const missingArtwork = entry.artworkImageCount > 0 && hydrated.images.length === 0;
    if (missingSample || missingArtwork) {
      showNotice('โหลดใบเสนอราคาแล้ว (รูปภาพที่แนบถูกเก็บบนเบราว์เซอร์เครื่องที่บันทึก)');
    }
    return hydrated;
  };

  const handleLoadSavedQuotation = async (entry: SavedQuotation) => {
    const hydrated = await hydrateEntryWithNotice(entry);
    setQuotation(hydrated);
    setActiveTab('quotation');
    if (!(entry.hasSampleImage && !hydrated.sampleImage) && !(entry.artworkImageCount > 0 && hydrated.images.length === 0)) {
      showNotice(`เปิดใบเสนอราคา "${entry.quotation.referenceCode || entry.quotation.attn || entry.quotation.dateText}" แล้ว`);
    }
  };

  const handlePrintSavedQuotation = async (entry: SavedQuotation) => {
    const hydrated = await hydrateEntryWithNotice(entry);
    setQuotation(hydrated);
    setActiveTab('quotation');
    window.setTimeout(() => {
      window.print();
    }, 240);
  };

  const handleExportSavedQuotationPdf = async (entry: SavedQuotation) => {
    const hydrated = await hydrateEntryWithNotice(entry);
    setPdfModalConfig({
      isOpen: true,
      source: 'quotation',
      defaultScope: 'quotation',
      quotationOverride: hydrated,
    });
  };

  const handleDeleteSavedQuotation = async (id: string) => {
    if (firebaseUser) {
      setQuotationsError(null);
      try {
        await deleteQuotationFromFirestore(id);
        await deleteQuotationMediaFromIdb(id);
        showNotice('ลบใบเสนอราคาออกจาก Cloud แล้ว');
      } catch (err) {
        setQuotationsError(err instanceof Error ? err.message : 'ไม่สามารถลบใบเสนอราคาได้');
      }
      return;
    }
    await deleteLocalQuotationFromIdb(id);
    setLocalQuotations((prev) => prev.filter((q) => q.id !== id));
    showNotice('ลบใบเสนอราคาแล้ว');
  };

  const handleClearAllSavedQuotations = async () => {
    if (firebaseUser) {
      setQuotationsError(null);
      try {
        const ids = cloudQuotations.map((q) => q.id);
        await clearQuotationsInFirestore(ids);
        await clearQuotationMediaInIdb(ids);
        showNotice('ล้างประวัติใบเสนอราคาบน Cloud ทั้งหมดแล้ว');
      } catch (err) {
        setQuotationsError(err instanceof Error ? err.message : 'ไม่สามารถล้างประวัติใบเสนอราคาได้');
      }
      return;
    }
    await clearLocalQuotationsInIdb();
    setLocalQuotations([]);
    showNotice('ล้างประวัติใบเสนอราคาทั้งหมดแล้ว');
  };

  const handleImportLocalQuotationsToCloud = async () => {
    if (!firebaseUser || localQuotations.length === 0) return;
    setIsImportingLocalQuotations(true);
    setQuotationsError(null);
    try {
      const count = await importLocalQuotationsToFirestore(firebaseUser.uid, localQuotations);
      await clearLocalQuotationsInIdb();
      setLocalQuotations([]);
      showNotice(`นำเข้าใบเสนอราคา ${count} รายการขึ้น Cloud แล้ว`);
    } catch (err) {
      setQuotationsError(
        err instanceof Error ? err.message : 'ไม่สามารถนำเข้าใบเสนอราคาจากเครื่องได้'
      );
    } finally {
      setIsImportingLocalQuotations(false);
    }
  };

  const handleUpdateRates = (next: StandardRates) => {
    const now = Date.now();
    ratesRef.current = next;
    localUpdatedAtMsRef.current = now;
    setRates(next);
    setSettingsUpdatedAtMs(now);
    saveStoredSettingsUpdatedAtMs(now);
    try {
      localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleUpdateRollSettings = (next: ConsumptionRollSettings) => {
    const now = Date.now();
    localUpdatedAtMsRef.current = now;
    setSettingsUpdatedAtMs(now);
    saveStoredSettingsUpdatedAtMs(now);
    applyRollSettingsOnly(next);
  };

  const handleClearConsumption = () => {
    const rememberedName = consumptionSheet.preparedBy || loadStoredIssuerName();
    setConsumptionSheet({
      ...createInitialConsumptionSheet(rememberedName, rollSettings),
      items: [],
    });
    showNotice('เคลียร์ข้อมูล Consumption แล้ว พร้อมเริ่มรายการใหม่');
  };

  const handleSaveConsumption = async () => {
    if (isSavingConsumption || consumptionSheet.items.length === 0) return;
    setIsSavingConsumption(true);
    setConsumptionsError(null);

    const savedAt = new Date().toISOString();
    const mediaMap = extractConsumptionMediaMap(consumptionSheet);
    const graphicImageCount = Object.keys(mediaMap).length;
    const baseEntry: SavedConsumption = {
      id: `cons_local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      savedAt,
      hasGraphicImages: graphicImageCount > 0,
      graphicImageCount,
      sheet: {
        ...consumptionSheet,
        items: consumptionSheet.items.map((it) => ({ ...it })),
      },
    };

    try {
      if (firebaseUser) {
        const cloudId = await saveConsumptionToFirestore(firebaseUser.uid, baseEntry);
        if (graphicImageCount > 0) {
          await saveConsumptionMediaToIdb(cloudId, mediaMap);
        }
        showNotice('บันทึกใบคำนวณ Consumption ลงฐานข้อมูล Cloud แล้ว');
      } else {
        await saveLocalConsumptionToIdb(baseEntry);
        const storedEntry: SavedConsumption = {
          ...baseEntry,
          sheet: stripMediaFromConsumptionSheet(baseEntry.sheet),
        };
        setLocalConsumptions((prev) => [storedEntry, ...prev]);
        showNotice('บันทึกใบคำนวณ Consumption และรูปภาพลงในเครื่องแล้ว');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถบันทึก Consumption ได้';
      setConsumptionsError(msg);
      showNotice('เกิดข้อผิดพลาดในการบันทึก Consumption');
    } finally {
      setIsSavingConsumption(false);
    }
  };

  const hydrateConsumptionWithNotice = async (
    entry: SavedConsumption
  ): Promise<ConsumptionSheetData> => {
    const hydrated = await hydrateSavedConsumptionWithMedia(entry);
    const loadedCount = hydrated.items.filter((it) => Boolean(it.graphicImage)).length;
    if (entry.hasGraphicImages && loadedCount === 0) {
      showNotice('โหลดข้อมูล Consumption แล้ว (รูปภาพที่แนบถูกเก็บบนเครื่องที่บันทึก)');
    }
    return hydrated;
  };

  const handleLoadSavedConsumption = async (entry: SavedConsumption) => {
    const hydrated = await hydrateConsumptionWithNotice(entry);
    setConsumptionSheet(hydrated);
    setActiveTab('consumption');
    showNotice(`เปิดใบคำนวณ Consumption "${entry.sheet.referenceCode || entry.sheet.customerName || entry.sheet.dateText}" แล้ว`);
  };

  const handlePrintSavedConsumption = async (entry: SavedConsumption) => {
    const hydrated = await hydrateConsumptionWithNotice(entry);
    setConsumptionSheet(hydrated);
    setActiveTab('consumption');
    window.setTimeout(() => {
      window.print();
    }, 240);
  };

  const handleExportSavedConsumptionPdf = async (entry: SavedConsumption) => {
    const hydrated = await hydrateConsumptionWithNotice(entry);
    setConsumptionPdfModal({
      isOpen: true,
      sheetOverride: hydrated,
    });
  };

  const handleDeleteSavedConsumption = async (id: string) => {
    if (firebaseUser) {
      setConsumptionsError(null);
      try {
        await deleteConsumptionFromFirestore(id);
        await deleteConsumptionMediaFromIdb(id);
        showNotice('ลบใบคำนวณ Consumption ออกจาก Cloud แล้ว');
      } catch (err) {
        setConsumptionsError(
          err instanceof Error ? err.message : 'ไม่สามารถลบใบคำนวณ Consumption ได้'
        );
      }
      return;
    }
    await deleteLocalConsumptionFromIdb(id);
    setLocalConsumptions((prev) => prev.filter((c) => c.id !== id));
    showNotice('ลบใบคำนวณ Consumption แล้ว');
  };

  const handleClearAllSavedConsumptions = async () => {
    if (firebaseUser) {
      setConsumptionsError(null);
      try {
        const ids = cloudConsumptions.map((c) => c.id);
        await clearConsumptionsInFirestore(ids);
        await clearConsumptionMediaInIdb(ids);
        showNotice('ล้างประวัติ Consumption บน Cloud ทั้งหมดแล้ว');
      } catch (err) {
        setConsumptionsError(
          err instanceof Error ? err.message : 'ไม่สามารถล้างประวัติ Consumption ได้'
        );
      }
      return;
    }
    await clearLocalConsumptionsInIdb();
    setLocalConsumptions([]);
    showNotice('ล้างประวัติ Consumption ทั้งหมดแล้ว');
  };

  const handleImportLocalConsumptionsToCloud = async () => {
    if (!firebaseUser || localConsumptions.length === 0) return;
    setIsImportingLocalConsumptions(true);
    setConsumptionsError(null);
    try {
      const count = await importLocalConsumptionsToFirestore(
        firebaseUser.uid,
        localConsumptions
      );
      await clearLocalConsumptionsInIdb();
      setLocalConsumptions([]);
      showNotice(`นำเข้าใบคำนวณ Consumption ${count} รายการขึ้น Cloud แล้ว`);
    } catch (err) {
      setConsumptionsError(
        err instanceof Error ? err.message : 'ไม่สามารถนำเข้า Consumption จากเครื่องได้'
      );
    } finally {
      setIsImportingLocalConsumptions(false);
    }
  };

  const handleSendConsumptionToCostCalculator = (items: ConsumptionItem[]) => {
    if (items.length === 0) return;
    const converted = items.map(convertConsumptionItemToOrderInput);
    setOrderItems(converted);
    setActiveTab('calculator');
    showNotice(`นำข้อมูล Consumption (${converted.length} รายการ) เข้าหน้าคำนวณต้นทุนแล้ว`);
  };

  const handleResetOrder = () => {
    setOrderItems([
      {
        id: `row-${Date.now()}`,
        orderName: '',
        sizeW: '',
        sizeH: '',
        quantity: 0,
        stitches: 0,
        workType: 'direct',
        upperThreadYards: 0,
        lowerThreadYards: 0,
        backingYards: 0,
        fusibleBackingYards: 0,
        foamYards: 0,
      },
    ]);
  };

  const handleResetDefaults = () => {
    handleUpdateRates(DEFAULT_STANDARD_RATES);
    showNotice('คืนค่าตัวแปรมาตรฐานเริ่มต้นทั้งหมดแล้ว');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onSaveOrder={() => void handleSaveOrder()}
        onCreateQuotation={() => setActiveTab('quotation')}
        savedCount={activeHistory.length + activeConsumptions.length + activeQuotations.length}
      />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-40 rounded-lg border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {notice}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {activeTab === 'calculator' && (
          <OrderCalculator
            items={orderItems}
            rates={rates}
            summary={orderSummary}
            onUpdateItems={setOrderItems}
            onUpdateRates={handleUpdateRates}
            onResetOrder={handleResetOrder}
            onOpenSettings={() => setActiveTab('settings')}
            onOpenQuotation={() => handleOpenQuotation(true)}
            onExportPdf={() =>
              setPdfModalConfig({
                isOpen: true,
                source: 'calculator',
                defaultScope: 'both',
                quotationOverride: null,
              })
            }
          />
        )}

        {activeTab === 'consumption' && (
          <ConsumptionCalculator
            sheet={consumptionSheet}
            onUpdateSheet={setConsumptionSheet}
            rollSettings={rollSettings}
            onUpdateRollSettings={handleUpdateRollSettings}
            onResetRollSettings={() => handleUpdateRollSettings(DEFAULT_CONSUMPTION_ROLL_SETTINGS)}
            onSaveConsumption={handleSaveConsumption}
            onClearConsumption={handleClearConsumption}
            onExportPdf={() =>
              setConsumptionPdfModal({
                isOpen: true,
                sheetOverride: null,
              })
            }
            onOpenHistory={() => {
              setHistorySubTab('consumptions');
              setActiveTab('history');
            }}
            onSendToCostCalculator={handleSendConsumptionToCostCalculator}
            savedCount={activeConsumptions.length}
            isSaving={isSavingConsumption}
          />
        )}

        {activeTab === 'quotation' && (
          <QuotationView
            quotation={quotation}
            onUpdateQuotation={setQuotation}
            orderSummary={orderSummary}
            rates={rates}
            onBackToCalculator={() => setActiveTab('calculator')}
            onExportPdf={() =>
              setPdfModalConfig({
                isOpen: true,
                source: 'quotation',
                defaultScope: 'both',
                quotationOverride: null,
              })
            }
            contacts={activeContacts}
            contactsLoading={contactsLoading}
            contactsError={contactsError}
            userEmail={firebaseUser?.email || null}
            onSignIn={handleSignInGoogle}
            onSignOut={handleSignOutGoogle}
            onAddContact={handleAddContact}
            onUpdateContact={handleUpdateContact}
            onDeleteContact={handleDeleteContact}
            onSaveQuotation={handleSaveQuotation}
            onClearQuotation={handleClearQuotation}
            onOpenQuotationHistory={() => {
              setHistorySubTab('quotations');
              setActiveTab('history');
            }}
            savedQuotationCount={activeQuotations.length}
            isSavingQuotation={isSavingQuotation}
          />
        )}

        {activeTab === 'settings' && (
          <StandardSettings
            rates={rates}
            onUpdateRates={handleUpdateRates}
            onResetDefaults={handleResetDefaults}
            onBackToCalculator={() => setActiveTab('calculator')}
            rollSettings={rollSettings}
            onUpdateRollSettings={handleUpdateRollSettings}
            onResetRollSettings={() => handleUpdateRollSettings(DEFAULT_CONSUMPTION_ROLL_SETTINGS)}
            userEmail={firebaseUser?.email || null}
            onSignIn={handleSignInGoogle}
            onSignOut={handleSignOutGoogle}
            onSaveToCloud={handleSaveSettingsToCloud}
            isSavingCloud={isSavingCloudSettings}
            hasCloudSettings={hasCloudSettings}
            cloudError={settingsError}
            lastUpdatedAtMs={settingsUpdatedAtMs}
            cloudUpdatedAtMs={cloudSettingsUpdatedAtMs}
          />
        )}

        {activeTab === 'history' && (
          <SavedHistory
            activeSubTab={historySubTab}
            onSelectSubTab={setHistorySubTab}
            items={activeHistory}
            onLoadItem={handleLoadItem}
            onDeleteItem={(id) => void handleDeleteItem(id)}
            onClearAll={() => void handleClearHistory()}
            onGoToCalculator={() => setActiveTab('calculator')}
            quotations={activeQuotations}
            onLoadQuotation={handleLoadSavedQuotation}
            onPrintQuotation={handlePrintSavedQuotation}
            onExportQuotationPdf={handleExportSavedQuotationPdf}
            onDeleteQuotation={handleDeleteSavedQuotation}
            onClearAllQuotations={handleClearAllSavedQuotations}
            onGoToQuotation={() => setActiveTab('quotation')}
            userEmail={firebaseUser?.email || null}
            onSignIn={handleSignInGoogle}
            onSignOut={handleSignOutGoogle}
            isLoading={historyLoading}
            errorMessage={historyError}
            localHistoryCount={savedHistory.length}
            onImportLocalToCloud={handleImportLocalHistoryToCloud}
            isImportingLocal={isImportingLocalHistory}
            quotationsLoading={quotationsLoading}
            quotationsError={quotationsError}
            localQuotationCount={localQuotations.length}
            onImportLocalQuotationsToCloud={handleImportLocalQuotationsToCloud}
            isImportingLocalQuotations={isImportingLocalQuotations}
            consumptions={activeConsumptions}
            onLoadConsumption={handleLoadSavedConsumption}
            onPrintConsumption={handlePrintSavedConsumption}
            onExportConsumptionPdf={handleExportSavedConsumptionPdf}
            onDeleteConsumption={handleDeleteSavedConsumption}
            onClearAllConsumptions={handleClearAllSavedConsumptions}
            onGoToConsumption={() => setActiveTab('consumption')}
            consumptionsLoading={consumptionsLoading}
            consumptionsError={consumptionsError}
            localConsumptionCount={localConsumptions.length}
            onImportLocalConsumptionsToCloud={handleImportLocalConsumptionsToCloud}
            isImportingLocalConsumptions={isImportingLocalConsumptions}
          />
        )}
      </main>

      <PdfExportModal
        isOpen={pdfModalConfig.isOpen}
        onClose={() => setPdfModalConfig((prev) => ({ ...prev, isOpen: false, quotationOverride: null }))}
        quotation={pdfModalConfig.quotationOverride || quotation}
        onUpdateQuotation={pdfModalConfig.quotationOverride ? undefined : setQuotation}
        orderSummary={orderSummary}
        rates={rates}
        defaultScope={pdfModalConfig.defaultScope}
        sourceView={pdfModalConfig.source}
        onExportSuccess={(exportedName) => showNotice(`ส่งออกไฟล์ "${exportedName}" แล้ว`)}
      />

      <ConsumptionPdfModal
        isOpen={consumptionPdfModal.isOpen}
        onClose={() => setConsumptionPdfModal({ isOpen: false, sheetOverride: null })}
        sheet={consumptionPdfModal.sheetOverride || consumptionSheet}
        onExportSuccess={(exportedName) => showNotice(`ส่งออกไฟล์ "${exportedName}" แล้ว`)}
      />
    </div>
  );
}
