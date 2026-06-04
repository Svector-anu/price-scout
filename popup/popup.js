// Price Scout — popup controller.
//
// Flow:
//   1. Inject content/scraper.js into the active tab to read the product.
//   2. POST the product query to the local proxy (/compare).
//   3. Render a ranked list of vendor prices, cheapest first.

// Cross-browser: Firefox exposes promise-based `browser.*`; Chrome/Edge MV3
// expose promise-based `chrome.*`. This alias works in all three.
const ext = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = {
  proxyUrl: "https://price-scout-proxy.price-scout-anu.workers.dev",
  country: "us",
  newOnly: false,
  majorOnly: true,
};

const els = {
  state: document.getElementById("state"),
  results: document.getElementById("results"),
  product: document.getElementById("product"),
  productName: document.getElementById("product-name"),
  productSite: document.getElementById("product-site"),
  productPrice: document.getElementById("product-price"),
  refresh: document.getElementById("refresh"),
  settings: document.getElementById("settings"),
  settingsLink: document.getElementById("settings-link"),
  proxyUrl: document.getElementById("proxy-url"),
  country: document.getElementById("country"),
  newOnly: document.getElementById("new-only"),
  majorOnly: document.getElementById("major-only"),
  saveSettings: document.getElementById("save-settings"),
};

let settings = { ...DEFAULTS };

async function loadSettings() {
  const stored = await ext.storage.sync.get(DEFAULTS);
  settings = { ...DEFAULTS, ...stored };
  els.proxyUrl.value = settings.proxyUrl;
  els.country.value = settings.country;
  els.newOnly.checked = !!settings.newOnly;
  els.majorOnly.checked = !!settings.majorOnly;
}

function showState(message, isError = false) {
  els.results.innerHTML = "";
  const div = document.createElement("div");
  div.className = "state" + (isError ? " error" : "");
  div.textContent = message;
  els.results.appendChild(div);
}

function showLoading(message) {
  els.results.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "state";
  const spin = document.createElement("div");
  spin.className = "spinner";
  const txt = document.createElement("div");
  txt.textContent = message;
  wrap.append(spin, txt);
  els.results.appendChild(wrap);
}

async function getActiveTab() {
  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function scrapeProduct(tabId) {
  const [result] = await ext.scripting.executeScript({
    target: { tabId },
    files: ["/content/scraper.js"],
  });
  return result && result.result ? result.result : { ok: false };
}

function renderProduct(product) {
  els.product.classList.remove("hidden");
  els.productName.textContent = product.title || product.query;
  els.productSite.textContent = "On " + product.site;
  els.productPrice.textContent = product.currentPrice
    ? "Here: " + product.currentPrice
    : "";
}

function renderResults(items, currentValue) {
  els.results.innerHTML = "";
  if (!items.length) {
    showState("No matching listings found for this item.");
    return;
  }
  items.forEach((item, i) => {
    const a = document.createElement("a");
    a.className = "row" + (i === 0 ? " best" : "");
    a.href = item.link;
    a.target = "_blank";
    a.rel = "noopener noreferrer";

    const img = document.createElement("img");
    img.className = "thumb" + (item.imageUrl ? "" : " placeholder");
    if (item.imageUrl) img.src = item.imageUrl;
    img.alt = "";
    img.referrerPolicy = "no-referrer";

    const main = document.createElement("div");
    main.className = "row-main";

    const merchant = document.createElement("div");
    merchant.className = "row-merchant";
    merchant.textContent = item.source || "Unknown seller";
    if (i === 0) {
      const tag = document.createElement("span");
      tag.className = "tag-best";
      tag.textContent = "LOWEST";
      merchant.appendChild(tag);
    }

    if (item.condition === "used") {
      const used = document.createElement("span");
      used.className = "tag-used";
      used.textContent = "USED";
      merchant.appendChild(used);
    }

    const title = document.createElement("div");
    title.className = "row-title";
    title.textContent = item.title || "";

    main.append(merchant, title);
    if (item.rating) {
      const rating = document.createElement("div");
      rating.className = "row-rating";
      rating.textContent =
        "★ " + item.rating + (item.ratingCount ? ` (${item.ratingCount})` : "");
      main.appendChild(rating);
    }

    const price = document.createElement("div");
    price.className = "row-price";
    price.textContent = item.price || "—";

    a.append(img, main, price);
    els.results.appendChild(a);
  });
}

async function run() {
  els.product.classList.add("hidden");
  showLoading("Reading this page…");

  const tab = await getActiveTab();
  if (!tab || !tab.id || /^(chrome|edge|about|chrome-extension):/.test(tab.url || "")) {
    showState("Open a product page on a store, then click the icon.");
    return;
  }

  let product;
  try {
    product = await scrapeProduct(tab.id);
  } catch (e) {
    showState("Couldn't read this page (the site may block injection).", true);
    return;
  }

  if (!product.ok) {
    showState("Couldn't find a product on this page.", true);
    return;
  }

  renderProduct(product);
  showLoading("Comparing prices across vendors…");

  const base = settings.proxyUrl.replace(/\/+$/, "");
  let data;
  try {
    const res = await fetch(`${base}/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        q: product.query,
        gl: settings.country,
        gtin: product.gtin || "",
        newOnly: settings.newOnly,
        majorOnly: settings.majorOnly,
      }),
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`Proxy ${res.status}: ${msg.slice(0, 120)}`);
    }
    data = await res.json();
  } catch (e) {
    showState(
      `Couldn't reach the price service at ${base}. Check your connection, or set a different Proxy URL in Settings.`,
      true
    );
    return;
  }

  renderResults(data.items || [], product.currentValue);
}

// ---- Settings panel --------------------------------------------------
els.settingsLink.addEventListener("click", (e) => {
  e.preventDefault();
  els.settings.classList.toggle("hidden");
});

els.saveSettings.addEventListener("click", async () => {
  settings.proxyUrl = els.proxyUrl.value.trim() || DEFAULTS.proxyUrl;
  settings.country = (els.country.value.trim() || DEFAULTS.country).toLowerCase();
  settings.newOnly = els.newOnly.checked;
  settings.majorOnly = els.majorOnly.checked;
  await ext.storage.sync.set(settings);
  els.settings.classList.add("hidden");
  run();
});

els.refresh.addEventListener("click", run);

// ---- Boot ------------------------------------------------------------
(async () => {
  await loadSettings();
  run();
})();
