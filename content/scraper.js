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

  // Exact product identifiers give a far better cross-vendor match than a
  // text title. GTIN/UPC/EAN is universal; ASIN is Amazon-only (kept for
  // reference, not used for matching since other stores don't share it).
  const findIdentifiers = () => {
    let gtin = "";
    let asin = "";

    // 1. schema.org Product JSON-LD (most reliable when present).
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      let data;
      try {
        data = JSON.parse(s.textContent || "");
      } catch {
        continue;
      }
      const nodes = Array.isArray(data) ? data : data["@graph"] || [data];
      for (const n of nodes) {
        if (!n || typeof n !== "object") continue;
        gtin = gtin || n.gtin13 || n.gtin12 || n.gtin14 || n.gtin8 || n.gtin || "";
        if (gtin) break;
      }
      if (gtin) break;
    }

    // 2. microdata / meta.
    if (!gtin) {
      gtin =
        attr("[itemprop='gtin13']", "content") ||
        attr("[itemprop='gtin12']", "content") ||
        attr("[itemprop='gtin']", "content") ||
        text(document.querySelector("[itemprop='gtin13'],[itemprop='gtin12'],[itemprop='gtin']"));
    }

    // 3. Amazon ASIN from the URL or the page.
    const m = location.href.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/);
    asin = (m && m[1]) || attr("[data-asin]", "data-asin") || "";

    // 4. UPC/EAN/GTIN printed in a details table (last resort).
    if (!gtin) {
      const body = document.body ? document.body.innerText : "";
      const hit = body.match(/\b(?:UPC|EAN|GTIN)\b[:\s]*([0-9]{12,14})/i);
      if (hit) gtin = hit[1];
    }

    return { gtin: String(gtin || "").replace(/\D/g, ""), asin: asin || "" };
  };

  const ids = findIdentifiers();

  title = (title || "").replace(/\s+/g, " ").trim();
  const query = cleanQuery(title);

  if (!query) return { ok: false, site, url: location.href };

  return {
    ok: true,
    site,
    title,
    query,
    currentPrice: price || "",
    gtin: ids.gtin,
    asin: ids.asin,
    url: location.href,
  };
}

// Return value of the injected function (executeScript reads the last expression).
extractProduct();
