#!/usr/bin/env node
// Brothers Nation news fetcher.
// Reads feeds.json, pulls every RSS feed, finds a real photo for each story,
// and writes site/news.json.  Run:  node scripts/fetch-news.mjs
// Test the feed list only:          node scripts/fetch-news.mjs --test-feeds

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import * as cheerio from 'cheerio';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FEEDS_FILE = path.join(ROOT, 'feeds.json');
const OUT_FILE = path.join(ROOT, 'site', 'news.json');
const CACHE_FILE = path.join(ROOT, 'scripts', '.image-cache.json');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT = 10_000;
const CONCURRENCY = 6;
const PER_CAT = 12;
const MAX_AGE_H = { default: 48, orlando: 72 };
const MIN_STORIES = 20;
const TOP_COUNT = 8;
const CAT_ORDER = ['breaking', 'orlando', 'politics', 'world', 'money', 'viral', 'youtube', 'movies', 'celebs', 'tech', 'sports'];
const TEST_ONLY = process.argv.includes('--test-feeds');
const NOW = Date.now();

/* ---------- small helpers ---------- */

async function pool(list, limit, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) {
      const n = next++;
      try { out[n] = await fn(list[n], n); } catch (e) { out[n] = { error: e }; }
    }
  }));
  return out;
}

// Download text, giving up after 10 s and never reading more than maxBytes.
async function getText(url, { maxBytes = 12_000_000, accept = '*/*' } = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'en-US,en;q=0.9' },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  reader.cancel().catch(() => {});
  return Buffer.concat(chunks).toString('utf8');
}

const arr = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
const txt = v => {
  if (v == null) return '';
  if (Array.isArray(v)) return txt(v[0]);
  if (typeof v === 'object') return String(v['#text'] ?? '');
  return String(v);
};
const fixUrl = u => String(u || '').trim().replace(/&amp;/g, '&').replace(/&#0?38;/g, '&');

// Turn feed text (which may be HTML, or HTML that was escaped once) into plain text.
function plain(s) {
  s = String(s || '');
  for (let pass = 0; pass < 2; pass++) {
    if (!/&[a-z#0-9]+;|<\/?[a-z!]/i.test(s)) break;
    const $ = cheerio.load(s);
    $('script,style').remove();
    s = $.root().text();
  }
  return s.replace(/\s+/g, ' ').trim();
}
// Get real HTML out of a feed field so we can look for <img> tags in it.
function asHtml(s) {
  s = String(s || '');
  if (!s.includes('<') && s.includes('&lt;')) s = cheerio.load(s).root().text();
  return s;
}
function clip(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.\-–—]+$/, '') + '…';
}
const domainOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
function absUrl(u, base) {
  u = fixUrl(u);
  if (!u || u.startsWith('data:')) return '';
  try {
    const x = new URL(u, base || undefined);
    if (x.protocol === 'http:') x.protocol = 'https:';
    return x.protocol === 'https:' ? x.href : '';
  } catch { return ''; }
}

/* ---------- images ---------- */

const BAD_IMG = /(pixel|1x1|spacer|blank\.|placeholder|default[-_]?(image|thumb|share|og)|logo|favicon|sprite|avatar|gravatar|feedburner|doubleclick|scorecardresearch|\/ads?\/|[\/_-]icons?[\/_.-]|emoji|\.svg(\?|$)|\.gif(\?|$))/i;
const NOT_IMG = /\.(mp4|m3u8|mp3|m4a|mov|webm|pdf)(\?|$)/i;

function goodImage(u, w = 0, h = 0) {
  if (!u || BAD_IMG.test(u) || NOT_IMG.test(u)) return false;
  if ((w && w < 200) || (h && h < 120)) return false;
  // Sizes written into the address, like ".../thumbnail/60x60/...": skip the tiny ones.
  const m = u.match(/[\/_-](\d{2,4})x(\d{2,4})[\/_.-]/);
  if (m && (+m[1] < 200 || +m[2] < 120)) return false;
  return true;
}
// Some outlets put a tiny thumbnail in the feed but serve bigger sizes at the same address.
function upsize(u) {
  return u
    .replace(/(ichef\.bbci\.co\.uk\/ace\/standard\/)\d+\//, '$1800/')
    .replace(/(ichef\.bbci\.co\.uk\/news\/)\d+\//, '$1800/')
    // ...and CNBC hands out huge ones; ask for a phone-friendly size instead.
    .replace(/(image\.cnbcfm\.com\/.*[?&])w=1920&h=1080/, '$1w=960&h=540');
}

function feedImage(it, base) {
  const cands = [];
  const media = list => {
    for (const m of arr(list)) {
      if (!m || typeof m !== 'object') continue;
      const u = m['@_url'];
      const type = m['@_type'] || '', medium = m['@_medium'] || '';
      const isImg = type ? type.startsWith('image/') : (!medium || medium === 'image');
      if (u && isImg) cands.push({ u, w: +m['@_width'] || 0, h: +m['@_height'] || 0 });
      media(m['media:thumbnail']);
    }
  };
  media(it['media:content']);
  for (const g of arr(it['media:group'])) { media(g?.['media:content']); media(g?.['media:thumbnail']); }
  media(it['media:thumbnail']);
  for (const e of arr(it.enclosure)) {
    const u = e?.['@_url'], type = e?.['@_type'] || '';
    if (u && (type.startsWith('image/') || (!type && /\.(jpe?g|png|webp)(\?|$)/i.test(u)))) cands.push({ u, w: 0, h: 0 });
  }
  for (const l of arr(it.link)) {
    if (l && typeof l === 'object' && l['@_rel'] === 'enclosure' && String(l['@_type'] || '').startsWith('image/')) cands.push({ u: l['@_href'], w: 0, h: 0 });
  }
  if (typeof it.image === 'string') cands.push({ u: it.image, w: 0, h: 0 });

  const ok = cands.map(c => ({ ...c, u: absUrl(c.u, base) })).filter(c => goodImage(c.u, c.w, c.h));
  if (ok.length) {
    // Prefer the biggest one when sizes are known, but nothing gigantic.
    const sized = ok.filter(c => c.w).sort((a, b) => (a.w > 1600) - (b.w > 1600) || b.w - a.w);
    return upsize((sized[0] || ok[0]).u);
  }
  for (const field of ['content:encoded', 'content', 'description', 'summary']) {
    const html = asHtml(txt(it[field]));
    if (!html.includes('<img')) continue;
    const $ = cheerio.load(html);
    for (const el of $('img').toArray()) {
      const u = absUrl($(el).attr('src') || $(el).attr('data-src'), base);
      if (goodImage(u, +$(el).attr('width') || 0, +$(el).attr('height') || 0)) return upsize(u);
    }
  }
  return '';
}

async function pageImage(articleUrl) {
  const html = await getText(articleUrl, { maxBytes: 400_000, accept: 'text/html,application/xhtml+xml' });
  const $ = cheerio.load(html);
  const picks = [
    $('meta[property="og:image:secure_url"]').attr('content'),
    $('meta[property="og:image"]').attr('content'),
    $('meta[name="og:image"]').attr('content'),
    $('meta[name="twitter:image"]').attr('content'),
    $('meta[property="twitter:image"]').attr('content'),
    $('meta[name="twitter:image:src"]').attr('content'),
  ];
  for (const p of picks) {
    const u = absUrl(p, articleUrl);
    if (goodImage(u)) return u;
  }
  return '';
}

/* ---------- feeds ---------- */

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  processEntities: false,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: name => ['item', 'entry', 'link', 'enclosure', 'media:content', 'media:thumbnail', 'media:group'].includes(name),
});

function parseFeed(xml, feed, cat) {
  const doc = parser.parse(xml);
  const rss = doc.rss?.channel || doc['rdf:RDF'];
  const raw = rss ? arr(rss.item) : arr(doc.feed?.entry);
  const items = [];
  for (const it of raw) {
    let url = '';
    for (const l of arr(it.link)) {
      if (typeof l === 'string') { url = url || l; continue; }
      if (l?.['@_href'] && (!l['@_rel'] || l['@_rel'] === 'alternate')) url = url || l['@_href'];
      else if (l?.['#text']) url = url || l['#text'];
    }
    if (!url && /^https?:/.test(txt(it.guid))) url = txt(it.guid);
    url = absUrl(url);
    const headline = plain(txt(it.title));
    const when = Date.parse(txt(it.pubDate) || txt(it.published) || txt(it['dc:date']) || txt(it.updated) || '');
    if (!url || !headline || Number.isNaN(when)) continue;
    const body = txt(it.description) || txt(it.summary) || txt(it['content:encoded']) || txt(it.content);
    let summary = plain(body).replace(/\s*(The post .* appeared first on .*|Continue reading\W*|Read more\W*|\[…\]|\[\.\.\.\])\s*$/i, '');
    if (summary.toLowerCase() === headline.toLowerCase()) summary = '';
    items.push({
      cat,
      headline: clip(headline, 180),
      summary: clip(summary, 220),
      url,
      source: feed.name,
      publishedAt: new Date(Math.min(when, NOW)).toISOString(),
      image: feedImage(it, url),
      sourceLogo: `https://www.google.com/s2/favicons?domain=${domainOf(url)}&sz=64`,
      _fallback: !!feed.fallback,
    });
  }
  return items;
}

/* ---------- duplicates and "top" picks ---------- */

const STOP = new Set('a an the and or but of to in on for with at by from as is are was were be been it its this that these those after before over into about says say said will new his her their he she they you your not no how why what when who amid more than up out off has have had just can could would'.split(' '));
const tokens = s => new Set(s.toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w)));
function overlap(a, b) {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return { shared: n, jac: n / (a.size + b.size - n || 1) };
}
const urlKey = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, ''); } catch { return u; } };

function dedupe(items) {
  // Best copy first: has a photo, sits in a real section (not just "breaking"), newest.
  const ranked = [...items].sort((a, b) =>
    (!!b.image - !!a.image) || ((a.cat === 'breaking') - (b.cat === 'breaking')) || (Date.parse(b.publishedAt) - Date.parse(a.publishedAt)));
  const kept = [], seenUrl = new Set();
  for (const it of ranked) {
    const k = urlKey(it.url);
    if (seenUrl.has(k)) continue;
    it._tok = tokens(it.headline);
    const twin = kept.find(o => { const v = overlap(it._tok, o._tok); return v.jac >= 0.6 && v.shared >= 3; });
    if (twin) { twin._outlets.add(it.source); continue; }
    seenUrl.add(k);
    it._outlets = new Set([it.source]);
    kept.push(it);
  }
  // Count how many different outlets are covering roughly the same story.
  for (const a of kept) for (const b of kept) {
    if (a === b || a.source === b.source) continue;
    const v = overlap(a._tok, b._tok);
    if (v.shared >= 3 && v.jac >= 0.3) a._outlets.add(b.source);
  }
  return kept;
}

function pickPerCategory(items, cat, sourceCount) {
  // Feeds marked "fallback": true in feeds.json only fill a section when the main outlets run short.
  const list = items.filter(i => i.cat === cat).sort((a, b) => (a._fallback - b._fallback) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const cap = Math.ceil(PER_CAT / Math.max(sourceCount, 1)) + 1; // keeps one outlet from filling a section
  const used = {}, out = [], rest = [];
  for (const it of list) {
    if ((used[it.source] || 0) < cap) { used[it.source] = (used[it.source] || 0) + 1; out.push(it); } else rest.push(it);
  }
  return out.concat(rest).slice(0, PER_CAT + 6); // a few spares in case some lose out later
}

/* ---------- markets ---------- */

const fmt = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = p => (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(2) + '%';

async function yahooQuote(symbol, name, { money = false } = {}) {
  const j = JSON.parse(await getText(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`));
  const r = j.chart.result[0];
  const closes = r.indicators.quote[0].close.filter(x => x != null);
  const price = r.meta.regularMarketPrice ?? closes.at(-1);
  // Yesterday's close: the bar before the latest one.
  const prev = closes.length > 1 ? closes.at(-2) : r.meta.chartPreviousClose;
  const p = (price - prev) / prev * 100;
  const day = new Date(r.meta.regularMarketTime * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  return { name, value: (money ? '$' : '') + fmt(price), change: pct(p), dir: p >= 0 ? 'up' : 'down', note: day };
}
async function crypto() {
  const j = JSON.parse(await getText('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true'));
  return [['bitcoin', 'Bitcoin'], ['ethereum', 'Ethereum']].map(([id, name]) => {
    const p = j[id].usd_24h_change;
    return { name, value: '$' + fmt(j[id].usd, j[id].usd >= 1000 ? 0 : 2), change: pct(p), dir: p >= 0 ? 'up' : 'down', note: '24h' };
  });
}
async function markets(old) {
  const oldBy = Object.fromEntries((old || []).map(m => [m.name, m]));
  const jobs = [
    ['S&P 500', () => yahooQuote('^GSPC', 'S&P 500')],
    ['Dow', () => yahooQuote('^DJI', 'Dow')],
    ['Nasdaq', () => yahooQuote('^IXIC', 'Nasdaq')],
    ['Gold', () => yahooQuote('GC=F', 'Gold', { money: true })],
  ];
  const out = [];
  for (const [name, job] of jobs) {
    try { out.push(await job()); }
    catch (e) { console.log(`  market "${name}" failed (${e.message}) - keeping old value`); if (oldBy[name]) out.push(oldBy[name]); }
  }
  try { out.splice(3, 0, ...(await crypto())); }
  catch (e) {
    console.log(`  crypto prices failed (${e.message}) - keeping old values`);
    out.splice(3, 0, ...['Bitcoin', 'Ethereum'].map(n => oldBy[n]).filter(Boolean));
  }
  return out;
}

/* ---------- YouTube trending (optional, needs YOUTUBE_API_KEY) ---------- */

async function youtubeTrending() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return [];
  try {
    const j = JSON.parse(await getText(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=US&maxResults=8&key=${key}`));
    return (j.items || []).map(v => {
      const t = v.snippet.thumbnails || {};
      const views = Number(v.statistics?.viewCount || 0);
      const viewText = views >= 1e6 ? (views / 1e6).toFixed(1) + 'M views' : views >= 1e3 ? Math.round(views / 1e3) + 'K views' : views + ' views';
      return {
        cat: 'youtube', headline: clip(v.snippet.title, 180),
        summary: `Trending on YouTube · ${v.snippet.channelTitle} · ${viewText}`,
        url: 'https://www.youtube.com/watch?v=' + v.id, source: 'YouTube',
        publishedAt: v.snippet.publishedAt,
        image: (t.maxres || t.standard || t.high || t.medium || t.default || {}).url || '',
        sourceLogo: 'https://www.google.com/s2/favicons?domain=youtube.com&sz=64',
        trending: true,
      };
    });
  } catch (e) { console.log('  YouTube trending failed: ' + e.message.replace(key, '***')); return []; }
}

/* ---------- main ---------- */

const readJson = async (file, fallback) => { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; } };
const pad = (s, n) => String(s).padEnd(n);

async function main() {
  const feedsByCat = await readJson(FEEDS_FILE, null);
  if (!feedsByCat) throw new Error('feeds.json is missing or is not valid JSON');
  const jobs = Object.entries(feedsByCat).flatMap(([cat, list]) => list.map(feed => ({ cat, feed })));

  console.log(`Fetching ${jobs.length} feeds…`);
  const results = await pool(jobs, CONCURRENCY, async ({ cat, feed }) => parseFeed(await getText(feed.url, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }), feed, cat));

  let all = [];
  console.log('\n' + pad('FEED', 46) + pad('ITEMS', 7) + pad('FRESH', 7) + pad('PHOTO', 7) + 'NEWEST');
  jobs.forEach(({ cat, feed }, n) => {
    const r = results[n], label = pad(`${cat} / ${feed.name}`.slice(0, 44), 46);
    if (!Array.isArray(r)) { console.log(label + 'FAILED  ' + (r?.error?.message || 'unknown error') + '  ' + feed.url); return; }
    const maxAge = (MAX_AGE_H[cat] || MAX_AGE_H.default) * 3600e3;
    const fresh = r.filter(i => NOW - Date.parse(i.publishedAt) <= maxAge);
    const newest = r.length ? Math.round((NOW - Math.max(...r.map(i => Date.parse(i.publishedAt)))) / 3600e3) + 'h ago' : '-';
    console.log(label + pad(r.length, 7) + pad(fresh.length, 7) + pad(fresh.filter(i => i.image).length, 7) + newest + (fresh.length ? '' : '   <-- nothing recent'));
    all.push(...fresh);
  });
  if (TEST_ONLY) return;

  // Choose what will be shown.
  const unique = dedupe(all);
  let shown = [];
  for (const cat of Object.keys(feedsByCat)) {
    shown.push(...pickPerCategory(unique, cat, new Set(feedsByCat[cat].map(f => f.name)).size));
  }

  // Look up a photo on the article page for stories the feed gave no photo for.
  const cache = await readJson(CACHE_FILE, {});
  const need = shown.filter(i => !i.image);
  let looked = 0;
  await pool(need, CONCURRENCY, async it => {
    const hit = cache[it.url];
    if (hit) { it.image = hit.img; hit.t = NOW; return; }
    looked++;
    let img = '';
    try { img = await pageImage(it.url); } catch { /* leave empty: the app shows icon art */ }
    cache[it.url] = { img, t: NOW };
    it.image = img;
  });
  for (const k of Object.keys(cache)) if (NOW - cache[k].t > 7 * 864e5) delete cache[k]; // forget week-old entries
  console.log(`\nPhotos: ${need.length} stories had none in the feed; opened ${looked} article pages (${need.length - looked} from cache).`);

  // Final cut per category: stories with photos first get the slots, newest first on screen.
  const final = [];
  for (const cat of Object.keys(feedsByCat)) {
    const list = shown.filter(i => i.cat === cat);
    const keep = list.slice(0, PER_CAT);
    for (const spare of list.slice(PER_CAT)) {
      const worst = keep.findLastIndex(i => !i.image);
      if (spare.image && worst >= 0) keep[worst] = spare;
    }
    final.push(...keep.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)));
  }
  const yt = await youtubeTrending();
  if (yt.length) console.log(`YouTube trending: added ${yt.length} videos.`);
  final.push(...yt);

  // Top stories: covered by the most outlets, with a photo, newest.
  const score = i => (i._outlets?.size || 1) * 10 + (i.image ? 5 : 0) - (NOW - Date.parse(i.publishedAt)) / 3600e3 / 4;
  const perCat = {}, tops = [];
  // Looser match than dedupe (compares word stems) so the deck and ticker show each story once.
  const stems = i => i._stem || (i._stem = new Set([...(i._tok || tokens(i.headline))].map(w => w.slice(0, 6))));
  const sameStory = (a, b) => { const v = overlap(stems(a), stems(b)); return v.shared >= 2 && v.jac >= 0.1; };
  const candidates = final.filter(i => !i.trending && (!['youtube', 'viral', 'celebs'].includes(i.cat) || (i._outlets?.size || 1) > 2))
    .sort((a, b) => score(b) - score(a));
  for (const i of candidates) {
    if (tops.length >= TOP_COUNT) break;
    if ((perCat[i.cat] || 0) >= 3 || tops.some(t => sameStory(t, i))) continue; // one card per story, max 3 per section
    perCat[i.cat] = (perCat[i.cat] || 0) + 1;
    tops.push(i);
  }
  tops.forEach(i => { i.top = true; });

  const friendly = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';
  const items = final
    .sort((a, b) => CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat))
    .map(i => ({
      cat: i.cat, headline: i.headline, summary: i.summary, url: i.url, source: i.source,
      time: friendly(i.publishedAt), publishedAt: i.publishedAt,
      image: i.image || '', sourceLogo: i.sourceLogo, ...(i.top ? { top: true } : {}),
    }));

  const HARD_NEWS = ['breaking', 'orlando', 'politics', 'world', 'money', 'tech'];
  const tickerPool = [...tops, ...final.filter(i => !i.top && HARD_NEWS.includes(i.cat))].sort((a, b) => (!!b.top - !!a.top) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const tickerItems = [];
  for (const i of tickerPool) {
    if (tickerItems.length >= 12) break;
    if (!tickerItems.some(t => sameStory(t, i))) tickerItems.push(i);
  }
  const ticker = tickerItems.map(i => i.headline);

  const old = await readJson(OUT_FILE, {});
  console.log('\nMarkets…');
  const mk = await markets(old.markets);

  // Summary table.
  console.log('\n' + pad('SECTION', 12) + pad('STORIES', 9) + 'WITH REAL PHOTO');
  let total = 0, withImg = 0;
  for (const cat of CAT_ORDER) {
    const list = items.filter(i => i.cat === cat);
    if (!list.length) { console.log(pad(cat, 12) + pad(0, 9) + '-'); continue; }
    const n = list.filter(i => i.image).length;
    total += list.length; withImg += n;
    console.log(pad(cat, 12) + pad(list.length, 9) + `${n}  (${Math.round(n / list.length * 100)}%)`);
  }
  console.log(pad('TOTAL', 12) + pad(total, 9) + `${withImg}  (${total ? Math.round(withImg / total * 100) : 0}%)`);
  console.log(`Top stories: ${tops.length} · Ticker: ${ticker.length} · Markets: ${mk.length}`);

  await writeFile(CACHE_FILE, JSON.stringify(cache));
  if (items.length < MIN_STORIES) {
    console.log(`\nOnly ${items.length} stories found (need ${MIN_STORIES}). Keeping the old news.json as a safety net.`);
    return;
  }
  await writeFile(OUT_FILE, JSON.stringify({ updated: new Date().toISOString(), items, markets: mk, ticker }, null, 1));
  console.log(`\nWrote site/news.json with ${items.length} stories.`);
}

// Exit right away when done instead of waiting on idle connections.
main().then(() => process.exit(0)).catch(e => { console.error('Fetcher crashed: ' + (e.stack || e.message)); process.exit(1); });
