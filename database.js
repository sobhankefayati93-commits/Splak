(() => {
  const DB_NAME = "splack_local_database";
  const DB_VERSION = 1;
  let opening;

  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("chats")) {
          const store = db.createObjectStore("chats", { keyPath: "id", autoIncrement: true });
          store.createIndex("createdAt", "createdAt");
          store.createIndex("mode", "mode");
        }
        if (!db.objectStoreNames.contains("knowledge")) {
          const store = db.createObjectStore("knowledge", { keyPath: "id", autoIncrement: true });
          store.createIndex("category", "category");
          store.createIndex("updatedAt", "updatedAt");
        }
        if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("باز کردن پایگاه داده ناموفق بود."));
      request.onblocked = () => reject(new Error("پایگاه داده در تب دیگری در حال به‌روزرسانی است."));
    });
    return opening;
  }

  function transaction(storeName, mode, action) {
    return open().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result;
      try { result = action(store); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
      tx.onerror = () => reject(tx.error || new Error("خطای پایگاه داده."));
      tx.onabort = () => reject(tx.error || new Error("تراکنش پایگاه داده لغو شد."));
    }));
  }

  const api = {
    open,
    add: (store, value) => transaction(store, "readwrite", s => s.add(value)),
    put: (store, value) => transaction(store, "readwrite", s => s.put(value)),
    get: (store, key) => transaction(store, "readonly", s => s.get(key)),
    all: (store) => transaction(store, "readonly", s => s.getAll()),
    remove: (store, key) => transaction(store, "readwrite", s => s.delete(key)),
    clear: (store) => transaction(store, "readwrite", s => s.clear()),
    async exportAll() {
      const [chats, knowledge, settings] = await Promise.all([this.all("chats"), this.all("knowledge"), this.all("settings")]);
      return { app: "Splack", format: 1, exportedAt: new Date().toISOString(), chats, knowledge, settings };
    },
    async importAll(data) {
      if (!data || data.app !== "Splack" || !Array.isArray(data.knowledge)) {
        throw new Error("فایل پشتیبان معتبر اسپلک نیست.");
      }
      await this.clear("knowledge");
      for (const item of data.knowledge) {
        const { id, ...clean } = item;
        await this.add("knowledge", clean);
      }
      if (Array.isArray(data.chats)) {
        await this.clear("chats");
        for (const item of data.chats) {
          const { id, ...clean } = item;
          await this.add("chats", clean);
        }
      }
      if (Array.isArray(data.settings)) {
        await this.clear("settings");
        for (const item of data.settings) await this.put("settings", item);
      }
    }
  };

  window.SplackDB = api;
})();