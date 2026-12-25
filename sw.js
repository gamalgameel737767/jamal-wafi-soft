const CACHE_NAME = "jamal-wafi-soft-offline-cache-v2";

const APP_SHELL_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./offline-db.js",
  "./add-customer.html",
  "./debts.html",
  "./expenses-salaries.html",
  "./giftcards-db.html",
  "./giftcards.html",
  "./inventory.html",
  "./item-categories.html",
  "./item-movements.html",
  "./profits.html",
  "./purchase-returns.html",
  "./purchases.html",
  "./receipt-vouchers.html",
  "./sales-checkout.html",
  "./sales-returns.html",
  "./sales.html",
  "./stock-analysis.html",
  "./supplier-debts.html",
  "./suppliers.html",
  "./vouchers.html"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        APP_SHELL_FILES.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") {
    return;
  }

  const url = new URL(req.url);

  // عدم اعتراض طلبات قاعدة البيانات السحابية حتى تبقى معالجة الأوفلاين والأونلاين داخل الصفحات
  if (url.hostname.includes("firebaseio.com")) {
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cachedResponse) => {
        const networkFetch = fetch(req)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200 && networkRes.type === "basic") {
              const copy = networkRes.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return networkRes;
          })
          .catch(() => null);

        if (cachedResponse) {
          networkFetch.catch(() => {});
          return cachedResponse;
        }

        return networkFetch.then(async (res) => {
          if (res) return res;
          if (req.mode === "navigate") {
            const cache = await caches.open(CACHE_NAME);
            return (
              (await cache.match("./sales-checkout.html")) ||
              (await cache.match("./sales.html")) ||
              (await cache.match("./index.html"))
            );
          }
          return new Response("", { status: 503, statusText: "Offline" });
        });
      })
    );
  }
});
