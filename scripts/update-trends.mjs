// Builds trends.json from fashion news feeds. No API keys, no AI, no npm packages.
// It counts how many recent articles mention each trend in the list below, ranks them,
// and keeps the top ones. If too few feeds answer, it falls back to the curated list.
//
// Run it:            node scripts/update-trends.mjs
// Test with files:   node scripts/update-trends.mjs --fixture test/sample-feed.xml

import { readFile, writeFile } from "node:fs/promises";

// ---- Settings you can edit ----------------------------------------------------------
const FEEDS = [
  { name: "Vogue", url: "https://www.vogue.com/feed/rss" },
  { name: "Harper's Bazaar", url: "https://www.harpersbazaar.com/rss/all.xml/" },
  { name: "Elle", url: "https://www.elle.com/rss/all.xml/" },
  { name: "Who What Wear", url: "https://www.whowhatwear.com/rss" },
  { name: "Fashionista", url: "https://fashionista.com/.rss/full/" },
  { name: "Refinery29", url: "https://www.refinery29.com/en-us/fashion/rss.xml" },
  { name: "Glamour", url: "https://www.glamour.com/feed/rss" },
  { name: "WWD", url: "https://wwd.com/feed/" }
];
const WINDOW_DAYS = 45;   // only count articles from this many days back
const MAX_TRENDS = 12;    // how many trends to keep
const MIN_MENTIONS = 2;   // a trend needs at least this many articles
const MIN_FEEDS_OK = 2;   // fewer working feeds than this = keep the curated list

// Each trend: words to look for in articles (also used to match pieces in your closet),
// and optional app colors it maps to. "weight" below 1 tones down very common words.
const VOCAB = [
  // Colors
  { id: "burgundy", name: "Burgundy and oxblood", words: ["burgundy", "oxblood", "bordeaux", "merlot", "wine red"], colors: ["Burgundy"] },
  { id: "brown", name: "Chocolate and espresso browns", words: ["chocolate brown", "brown", "espresso", "mocha", "chocolate"], colors: ["Brown"] },
  { id: "camel", name: "Camel", words: ["camel"], colors: ["Camel"] },
  { id: "butter", name: "Butter yellow", words: ["butter yellow", "pale yellow", "buttery yellow"], colors: ["Yellow"] },
  { id: "pistachio", name: "Pistachio and sage", words: ["pistachio", "sage green", "mint green"], colors: ["Pistachio"] },
  { id: "red", name: "Cherry red", words: ["cherry red", "tomato red", "lipstick red", "red coat", "red dress"], colors: ["Red"] },
  { id: "pink", name: "Pink", words: ["pink", "fuchsia", "hot pink", "baby pink"], colors: ["Pink"] },
  { id: "orange", name: "Orange and citrus", words: ["orange", "tangerine", "citrus"], colors: ["Orange"] },
  { id: "teal", name: "Teal and turquoise", words: ["teal", "turquoise", "aqua"], colors: ["Teal"] },
  { id: "lavender", name: "Lavender and lilac", words: ["lavender", "lilac"], colors: ["Lavender"] },
  { id: "navy", name: "Navy", words: ["navy"], colors: ["Navy"] },
  { id: "grey", name: "Grey and charcoal", words: ["grey", "gray", "charcoal"], colors: ["Grey"] },
  { id: "cream", name: "Winter white and cream", words: ["winter white", "cream", "ivory", "ecru"], colors: ["Cream", "White"] },
  { id: "olive", name: "Olive and khaki", words: ["olive", "khaki", "army green"], colors: ["Green"] },
  { id: "metallic", name: "Metallics", words: ["metallic", "silver", "chrome", "lamé", "lame"], colors: ["Silver", "Gold"] },
  // Materials
  { id: "suede", name: "Suede", words: ["suede"] },
  { id: "fur", name: "Faux fur and shearling", words: ["faux fur", "shearling", "fur coat", "teddy coat", "fur collar"] },
  { id: "lace", name: "Lace", words: ["lace"] },
  { id: "leather", name: "Leather", words: ["leather"], weight: 0.6 },
  { id: "velvet", name: "Velvet", words: ["velvet"] },
  { id: "tweed", name: "Tweed and bouclé", words: ["tweed", "bouclé", "boucle"] },
  { id: "knits", name: "Cozy knits", words: ["knit", "knitwear", "cashmere", "cardigan", "sweater", "mohair", "cable knit"] },
  { id: "sequins", name: "Sequins and sparkle", words: ["sequin", "sequins", "sequined", "sparkle", "embellished"] },
  { id: "sheer", name: "Sheer layers", words: ["sheer", "mesh", "organza", "tulle"] },
  { id: "satin", name: "Satin and silk", words: ["satin", "silk"] },
  { id: "denim", name: "Denim", words: ["denim", "jeans", "double denim"], weight: 0.6 },
  // Patterns
  { id: "plaid", name: "Plaid and checks", words: ["plaid", "tartan", "check", "checked", "houndstooth", "gingham"] },
  { id: "stripes", name: "Bold stripes", words: ["stripe", "stripes", "striped"] },
  { id: "animal", name: "Animal print", words: ["leopard", "animal print", "zebra", "snakeskin", "cow print"] },
  { id: "polka", name: "Polka dots", words: ["polka dot", "polka dots", "polka-dot"] },
  { id: "argyle", name: "Argyle", words: ["argyle"] },
  { id: "floral", name: "Florals", words: ["floral", "florals"] },
  // Pieces and shapes
  { id: "tailoring", name: "Slouchy tailoring", words: ["blazer", "tailoring", "tailored", "trouser suit", "trousers", "double-breasted"] },
  { id: "wideleg", name: "Wide and barrel-leg pants", words: ["barrel jeans", "barrel-leg", "horseshoe jeans", "wide-leg", "wide leg"] },
  { id: "skirts", name: "Maxi and midi skirts", words: ["maxi skirt", "midi skirt", "pencil skirt", "maxi skirts", "midi skirts"] },
  { id: "trench", name: "Trench coats", words: ["trench", "trench coat", "trench coats"] },
  { id: "bomber", name: "Bomber and aviator jackets", words: ["bomber", "bomber jacket", "aviator jacket"] },
  { id: "funnel", name: "Funnel and turtlenecks", words: ["funnel neck", "funnel-neck", "turtleneck", "mock neck"] },
  { id: "cape", name: "Capes and ponchos", words: ["cape", "capelet", "poncho"] },
  { id: "slip", name: "Slip dresses and skirts", words: ["slip dress", "slip skirt", "slip dresses"] },
  { id: "boots", name: "Tall and western boots", words: ["knee boots", "knee-high boots", "tall boots", "riding boots", "slouchy boots", "western boots", "cowboy boots"] },
  { id: "flats", name: "Ballet flats and Mary Janes", words: ["ballet flats", "ballet flat", "mary janes", "mary-janes", "mary jane"] },
  { id: "loafers", name: "Loafers", words: ["loafers", "loafer"] },
  { id: "kitten", name: "Kitten heels and slingbacks", words: ["kitten heels", "kitten heel", "slingbacks", "slingback"] },
  { id: "sneakers", name: "Retro sneakers", words: ["sneakers", "trainers"], weight: 0.6 },
  { id: "gloves", name: "Statement gloves", words: ["gloves", "opera gloves", "leather gloves"] },
  { id: "hats", name: "Hats and hoods", words: ["beanie", "balaclava", "trapper hat", "headscarf", "hats", "hat"] },
  { id: "scarves", name: "Big scarves", words: ["scarf", "scarves", "blanket scarf"] },
  // Styles
  { id: "western", name: "Refined western", words: ["western", "cowboy", "fringe"] },
  { id: "boho", name: "Boho", words: ["boho", "bohemian"] },
  { id: "preppy", name: "Preppy", words: ["preppy"] },
  { id: "gothic", name: "Gothic romance", words: ["goth", "gothic", "victorian"] },
  { id: "quiet", name: "Quiet luxury", words: ["quiet luxury", "old money"] },
  { id: "80s", name: "1980s power dressing", words: ["'80s", "1980s", "power shoulders", "shoulder pads"] },
  { id: "70s", name: "1970s", words: ["'70s", "1970s"] },
  { id: "90s", name: "1990s minimalism", words: ["'90s", "1990s", "minimalism", "minimalist"] },
  { id: "sporty", name: "Sporty", words: ["sporty", "athleisure", "track jacket", "track pants"] },
  { id: "layering", name: "Layering", words: ["layering", "layered"] }
];

// Only count articles that are about clothes and style.
const FASHION_HINT = /\b(trend|trends|trending|style|styling|outfit|outfits|wear|wearing|fashion|runway|collection|look|looks|season|fall|autumn|winter|spring|summer|wardrobe|closet|shop)\b/i;
// ---------------------------------------------------------------------------------------

const OUT = new URL("../trends.json", import.meta.url);

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;|&ndash;/g, "-")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}
function tag(block, names) {
  for (const n of names) {
    const m = block.match(new RegExp("<" + n + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + n + ">", "i"));
    if (m && m[1].trim()) return m[1];
  }
  return "";
}
function linkOf(block) {
  const href = block.match(/<link[^>]*\shref="([^"]+)"[^>]*\/?>(?![^<]*<\/link>)/i) || block.match(/<link[^>]*\shref="([^"]+)"/i);
  const text = tag(block, ["link"]);
  const raw = decode(text || (href ? href[1] : "") || tag(block, ["guid"]));
  return /^https:\/\//.test(raw) ? raw : "";
}
export function parseFeed(xml, source) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map((b) => {
    const title = decode(tag(b, ["title"]));
    const summary = decode(tag(b, ["description", "summary", "content:encoded", "content"])).slice(0, 1200);
    const dateRaw = decode(tag(b, ["pubDate", "published", "updated", "dc:date"]));
    const date = new Date(dateRaw);
    return { title, summary, url: linkOf(b), source, date: isNaN(date) ? null : date };
  }).filter((a) => a.title && a.url);
}

function wordRegex(w) {
  const e = w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(?<![a-z0-9])" + e + "(?![a-z0-9])", "i");
}
const MATCHERS = VOCAB.map((v) => ({ ...v, res: v.words.map(wordRegex) }));

export function rank(articles, previous) {
  const cutoff = Date.now() - WINDOW_DAYS * 86400000;
  const seen = new Set();
  const pool = articles.filter((a) => {
    if (a.date && a.date.getTime() < cutoff) return false;
    if (seen.has(a.url)) return false; seen.add(a.url);
    return FASHION_HINT.test(a.title + " " + a.summary);
  });
  // Compare with the last news-based run only; the curated starter list has no counts.
  const hasPrev = previous?.method === "news";
  const prev = new Map(hasPrev ? previous.trends.map((t) => [t.id, t.mentions || 0]) : []);
  const scored = MATCHERS.map((v) => {
    const hits = pool.filter((a) => v.res.some((re) => re.test(a.title + " " + a.summary)));
    // Articles that name the trend in the headline come first.
    hits.sort((a, b) => (v.res.some((re) => re.test(b.title)) - v.res.some((re) => re.test(a.title))) || ((b.date?.getTime() || 0) - (a.date?.getTime() || 0)));
    const sources = [...new Set(hits.map((h) => h.source))];
    return { v, hits, sources, score: hits.length * (v.weight || 1) + sources.length * 0.5 };
  }).filter((s) => s.hits.length >= MIN_MENTIONS).sort((a, b) => b.score - a.score).slice(0, MAX_TRENDS);

  return {
    scanned: pool.length,
    trends: scored.map(({ v, hits, sources }) => {
      const before = prev.get(v.id);
      const change = !hasPrev ? null : before === undefined ? "new" : hits.length > before * 1.25 ? "up" : hits.length < before * 0.75 ? "down" : "same";
      return {
        id: v.id, name: v.name,
        blurb: "Mentioned in " + hits.length + " recent article" + (hits.length === 1 ? "" : "s") + " from " + listOf(sources) + ".",
        colors: v.colors || [], words: v.words, mentions: hits.length, change,
        articles: hits.slice(0, 3).map((h) => ({ title: h.title.slice(0, 140), url: h.url, source: h.source, date: h.date ? h.date.toISOString().slice(0, 10) : null }))
      };
    })
  };
}
function listOf(names) {
  const n = names.slice(0, 3);
  const more = names.length - n.length;
  if (more > 0) return n.join(", ") + " and " + more + " more";
  return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0] || "";
}

async function fetchFeed(f) {
  const res = await fetch(f.url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ClosetConsoleTrends/1.0)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5" },
    redirect: "follow",
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return parseFeed(await res.text(), f.name);
}

async function main() {
  const fixtureIdx = process.argv.indexOf("--fixture");
  let previous = null;
  try { previous = JSON.parse(await readFile(OUT, "utf8")); } catch {}

  let articles = [], okFeeds = [];
  if (fixtureIdx > -1) {
    const file = process.argv[fixtureIdx + 1];
    articles = parseFeed(await readFile(file, "utf8"), "Sample feed");
    okFeeds = [{ name: "Sample feed", url: "https://example.com/feed" }];
    console.log("Fixture: " + articles.length + " articles from " + file);
  } else {
    const results = await Promise.allSettled(FEEDS.map(fetchFeed));
    results.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value.length) { articles.push(...r.value); okFeeds.push(FEEDS[i]); console.log("OK    " + FEEDS[i].name + ": " + r.value.length + " articles"); }
      else console.log("SKIP  " + FEEDS[i].name + ": " + (r.status === "rejected" ? r.reason.message : "no articles"));
    });
  }

  if (okFeeds.length < MIN_FEEDS_OK && fixtureIdx === -1) {
    console.log("Only " + okFeeds.length + " feed(s) answered. Keeping the existing trends.json.");
    return;
  }
  const { scanned, trends } = rank(articles, previous);
  if (trends.length < 4) {
    console.log("Only " + trends.length + " trends found in " + scanned + " articles. Keeping the existing trends.json.");
    return;
  }
  const out = {
    updated: new Date().toISOString(),
    method: "news",
    window_days: WINDOW_DAYS,
    articles_scanned: scanned,
    sources: okFeeds.map((f) => ({ name: f.name, url: new URL(f.url).origin })),
    trends
  };
  if (fixtureIdx > -1) { console.log(JSON.stringify(out, null, 2)); return; }
  await writeFile(OUT, JSON.stringify(out, null, 2) + "\n");
  console.log("Wrote " + trends.length + " trends from " + scanned + " articles.");
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
