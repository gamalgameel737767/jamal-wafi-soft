(function (global) {
  const DB_NAME = "JAMAL_WAFI_SOFT_OFFLINE_DB";
  const DB_VERSION = 1;
  const STORE_NAME = "store_state";
  const MAIN_STORAGE_KEY = "JAMAL_WAFI_SOFT_V3_DATA";
  const GIFT_CONFIG_KEY = "smart_store_gift_cards_config_v1";

  const ALL_TWENTY_PAGES = [
    "index.html",
    "add-customer.html",
    "debts.html",
    "expenses-salaries.html",
    "giftcards-db.html",
    "giftcards.html",
    "inventory.html",
    "item-categories.html",
    "item-movements.html",
    "profits.html",
    "purchase-returns.html",
    "purchases.html",
    "receipt-vouchers.html",
    "sales-checkout.html",
    "sales-returns.html",
    "sales.html",
    "stock-analysis.html",
    "supplier-debts.html",
    "suppliers.html",
    "vouchers.html"
  ];

  const UNLIMITED_SCHEMA_TEMPLATE = {
    updatedAt: 0,
    unlimitedStorage: true,
    pages: ALL_TWENTY_PAGES.slice(),
    store: {
      name: "جمال الوافي سوفت",
      currency: "ريال",
      roundStep: 0
    },
    products: [],
    categories: [],
    customers: [],
    customerAccounts: [],
    suppliers: [],
    supplierAccounts: [],
    sales: [],
    salesReturns: [],
    purchases: [],
    purchaseReturns: [],
    damagedStockLogs: [],
    paymentVouchers: [],
    vouchers: [],
    expenses: [],
    salaries: [],
    receiptVouchers: [],
    giftCardModels: [],
    storeGiftSettings: { enabled: false, percent: 0 },
    whatsappQueue: []
  };

  function getCurrentPageName() {
    try {
      const path = (global.location && global.location.pathname) || "";
      const cleanPath = path.split("?")[0].split("#")[0];
      const parts = cleanPath.split("/").filter(Boolean);
      const last = parts.length ? parts[parts.length - 1] : "index.html";
      return ALL_TWENTY_PAGES.includes(last) ? last : "index.html";
    } catch (e) {
      return "index.html";
    }
  }

  function normalizeStateStructure(rawObj) {
    const base = JSON.parse(JSON.stringify(UNLIMITED_SCHEMA_TEMPLATE));
    const src = rawObj && typeof rawObj === "object" ? rawObj : {};

    const merged = {
      ...base,
      ...src,
      unlimitedStorage: true,
      pages: ALL_TWENTY_PAGES.slice(),
      currentPage: getCurrentPageName(),
      store: { ...base.store, ...(src.store || {}) },
      storeGiftSettings: { ...base.storeGiftSettings, ...(src.storeGiftSettings || {}) }
    };

    const arrayKeys = [
      "products",
      "categories",
      "customers",
      "customerAccounts",
      "suppliers",
      "supplierAccounts",
      "sales",
      "salesReturns",
      "purchases",
      "purchaseReturns",
      "damagedStockLogs",
      "paymentVouchers",
      "vouchers",
      "expenses",
      "salaries",
      "receiptVouchers",
      "giftCardModels",
      "whatsappQueue"
    ];

    arrayKeys.forEach((key) => {
      merged[key] = Array.isArray(src[key]) ? src[key] : [];
    });

    return merged;
  }

  function openIndexedDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in global)) {
        resolve(null);
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function writeToIndexedDb(stateObj) {
    try {
      const idb = await openIndexedDb();
      if (!idb) return;
      const tx = idb.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put({
        id: "main_database",
        data: stateObj,
        savedAt: Date.now()
      });
    } catch (e) {
      // استمرار العمل عبر localStorage في حال عدم توفر IndexedDB
    }
  }

  async function readFromIndexedDb() {
    try {
      const idb = await openIndexedDb();
      if (!idb) return null;
      return await new Promise((resolve) => {
        const tx = idb.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get("main_database");
        req.onsuccess = () => resolve(req.result ? req.result.data : null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  function readFromLocalStorage() {
    try {
      const raw = global.localStorage.getItem(MAIN_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeToLocalStorage(stateObj) {
    try {
      global.localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(stateObj));
    } catch (e) {
      // في حال امتلاء localStorage تبقى النسخة الكاملة في IndexedDB والذاكرة
    }
  }

  async function initLocalDatabase() {
    const localData = readFromLocalStorage();
    const idbData = await readFromIndexedDb();

    const localTime = Number(localData?.updatedAt || 0);
    const idbTime = Number(idbData?.updatedAt || 0);

    let chosen = null;
    if (idbData && idbTime >= localTime) {
      chosen = normalizeStateStructure(idbData);
      writeToLocalStorage(chosen);
    } else if (localData) {
      chosen = normalizeStateStructure(localData);
      await writeToIndexedDb(chosen);
    } else {
      chosen = normalizeStateStructure(UNLIMITED_SCHEMA_TEMPLATE);
      chosen.updatedAt = Date.now();
      writeToLocalStorage(chosen);
      await writeToIndexedDb(chosen);
    }

    if (Array.isArray(chosen.giftCardModels) && chosen.giftCardModels.length > 0) {
      try {
        const existingGift = global.localStorage.getItem(GIFT_CONFIG_KEY);
        if (!existingGift) {
          const mapObj = {};
          chosen.giftCardModels.forEach((m, idx) => {
            const key = m.modelIndex !== undefined ? Number(m.modelIndex) : idx;
            mapObj[key] = [Number(m.cardAmount || 0), Number(m.giftAmount || 0)];
          });
          global.localStorage.setItem(GIFT_CONFIG_KEY, JSON.stringify(mapObj));
        }
      } catch (e) {}
    }

    return chosen;
  }

  if ("serviceWorker" in navigator) {
    global.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    });
  }

  global.addEventListener("DOMContentLoaded", () => {
    initLocalDatabase();
  });

  global.JamalOfflineDB = {
    pages: ALL_TWENTY_PAGES.slice(),
    currentPage: getCurrentPageName,
    init: initLocalDatabase,
    save: async (stateObj) => {
      const normalized = normalizeStateStructure(stateObj);
      normalized.updatedAt = Date.now();
      writeToLocalStorage(normalized);
      await writeToIndexedDb(normalized);
      return normalized;
    }
  };
})(window);

