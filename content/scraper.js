// Price Scout — product extraction.
//
// This function is injected into the active tab by the popup via
// chrome.scripting.executeScript. It must be a self-contained function:
// no imports, no outside references. It returns a plain object describing
// the product currently on screen, or { ok: false } if nothing was found.
//
// Strategy: site-specific selectors first (most reliable), then a generic
// fallback built from Open Graph / schema.org metadata and the page <h1>.

function extractProduct() {
  const host = location.hostname.replace(/^www\./, "");

  const text = (el) => (el && el.textContent ? el.textContent.trim() : "");
  const attr = (sel, name) => {
    const el = document.querySelector(sel);
    return el ? el.getAttribute(name) : "";
  };
  const firstText = (selectors) => {
    for (const sel of selectors) {
      const t = text(document.querySelector(sel));
      if (t) return t;
    }
    return "";
  };

  // Pull a price string like "$229.99" out of arbitrary text.
  const parsePrice = (raw) => {
    if (!raw) return "";
    const m = String(raw).replace(/\s+/g, " ").match(/[$£€]\s?\d[\d,]*(?:\.\d{2})?/);
    return m ? m[0].replace(/\s/g, "") : "";
  };

  // Collapse a noisy product title into a cleaner search query.
  const cleanQuery = (title) =>
    title
      .replace(/\s+/g, " ")
      .replace(/[|–—].*$/, "")          // drop trailing " | Brand" tails
      .replace(/\([^)]*\)/g, " ")        // drop parentheticals
      .replace(/\b(with|w\/)\b.*$/i, "") // drop "with X, Y, Z" marketing tails
      .replace(/[,;].*$/, "")            // drop after first comma/semicolon
      .replace(/\s+/g, " ")
      .trim();

  let title = "";
  let price = "";
  let site = host;

  // ---- Site-specific extraction --------------------------------------
  if (host.includes("amazon.")) {
    site = "Amazon";
    title = firstText(["#productTitle", "#title"]);
    price =
      parsePrice(attr(".a-price .a-offscreen", "textContent")) ||
      parsePrice(text(document.querySelector(".a-price .a-offscreen"))) ||
      parsePrice(text(document.querySelector("#corePrice_feature_div .a-offscreen"))) ||
      parsePrice(text(document.querySelector("#price_inside_buybox")));
  } else if (host.includes("walmart.")) {
    site = "Walmart";
    title = firstText(["h1[itemprop='name']", "h1#main-title", "h1"]);
    price = parsePrice(text(document.querySelector("[itemprop='price'], span[data-testid='price-wrap']")));
  } else if (host.includes("bestbuy.")) {
    site = "Best Buy";
    title = firstText(["h1.heading-5", ".sku-title h1", "h1"]);
    price = parsePrice(text(document.querySelector(".priceView-hero-price span, .priceView-customer-price span")));
  } else if (host.includes("target.")) {
    site = "Target";
    title = firstText(["h1[data-test='product-title']", "h1"]);
    price = parsePrice(text(document.querySelector("[data-test='product-price']")));
  } else if (host.includes("ebay.")) {
    site = "eBay";
    title = firstText(["h1.x-item-title__mainTitle span", "h1#itemTitle", "h1"]);
    price = parsePrice(text(document.querySelector(".x-price-primary span, #prcIsum, #mm-saleDscPrc")));
  }

  // ---- Generic fallback ----------------------------------------------
  if (!title) {
    title =
      attr("meta[property='og:title']", "content") ||
      attr("meta[name='twitter:title']", "content") ||
      firstText(["h1"]) ||
      document.title;
  }
  if (!price) {
    price =
      parsePrice(attr("meta[property='product:price:amount']", "content")) ||
      parsePrice(attr("meta[property='og:price:amount']", "content")) ||
      parsePrice(text(document.querySelector("[itemprop='price']"))) ||
      parsePrice(attr("[itemprop='price']", "content"));
  }
  // Last resort: scan visible text near the title for a currency amount.
  if (!price) {
    const body = document.body ? document.body.innerText.slice(0, 4000) : "";
    price = parsePrice(body);
  }

  title = (title || "").replace(/\s+/g, " ").trim();
  const query = cleanQuery(title);

  if (!query) return { ok: false, site, url: location.href };

  return {
    ok: true,
    site,
    title,
    query,
    currentPrice: price || "",
    url: location.href,
  };
}

// Return value of the injected function (executeScript reads the last expression).
extractProduct();
