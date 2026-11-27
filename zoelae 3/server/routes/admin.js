'use strict';
// The owner's Stats page: how many people visit, sign up and use Zoelae. Totals only.
//
// Two parts live here:
//   countView(page)  middleware on the public page routes, counting views per page per day
//   router           GET /api/admin/stats, for accounts listed in ADMIN_EMAILS only
//
// Nothing here can show anyone's artworks, prices, clients or email address. Visitors are counted
// without cookies: a browser is recognised for one day by a hash of its address and user agent,
// salted with a value that lives only in this process's memory and changes every day. The hash is
// never written down, so a visitor can't be followed from one day to the next, or at all after a restart.
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db } = require('./../db');
const config = require('./../config');
const { clientIp, userAgent } = require('./../lib/requestInfo');

/* ============================== counting views ============================== */

// Link previews, crawlers, uptime monitors and test browsers aren't visitors.
const NOT_A_PERSON = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|monitor|uptime|pingdom|curl|wget|python|httpclient|okhttp|go-http|headless|lighthouse|node-fetch|undici|axios/i;

const bump = db.prepare(`INSERT INTO page_views (day, page, views, visitors) VALUES (@day, @page, 1, @fresh)
  ON CONFLICT(day, page) DO UPDATE SET views = views + 1, visitors = visitors + @fresh`);

let today = '';
let salt = null;
let seen = new Set();          // `${page}|${hash}` for today only

const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);

function freshToday(page, req) {
  const day = dayOf();
  if (day !== today) { today = day; salt = crypto.randomBytes(32); seen = new Set(); }
  const who = crypto.createHmac('sha256', salt).update(clientIp(req) + '|' + userAgent(req)).digest('base64url');
  const key = page + '|' + who;
  if (seen.has(key)) return 0;
  seen.add(key);
  return 1;
}

/** Counts a view of one public page. Never delays or breaks the page if counting fails. */
const countView = (page) => (req, _res, next) => {
  try {
    const ua = userAgent(req);
    const counted = req.method === 'GET' && ua && !NOT_A_PERSON.test(ua) && !config.isAdmin(req.user)
      && req.get('purpose') !== 'prefetch' && req.get('sec-purpose') !== 'prefetch';
    if (counted) {
      const day = dayOf();
      db.transaction(() => {
        bump.run({ day, page, fresh: freshToday(page, req) });
        bump.run({ day, page: 'all', fresh: freshToday('all', req) });
      })();
    }
  } catch { /* the page matters more than the count */ }
  next();
};

/* ============================== the figures ============================== */

const router = express.Router();

// Anyone who isn't an owner gets the same answer as for a page that doesn't exist.
router.use((req, res, next) => (config.isAdmin(req.user) ? next() : res.status(404).json({ error: 'not_found' })));

const one = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);

/** Every day from `since` to today, so the chart has no gaps where nothing happened. */
function daysFrom(since) {
  const out = [];
  const d = new Date(since + 'T00:00:00Z');
  const end = dayOf();
  while (dayOf(d) <= end) { out.push(dayOf(d)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

/** How much the uploads take up. Walking thousands of files is slow, so it is kept for ten minutes. */
let sizeCache = { at: 0, bytes: 0, files: 0 };
function uploadsSize() {
  if (Date.now() - sizeCache.at < 10 * 60 * 1000) return sizeCache;
  let bytes = 0, files = 0;
  const walk = (dir) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) { try { bytes += fs.statSync(full).size; files++; } catch { /* gone meanwhile */ } }
    }
  };
  walk(config.uploadsDir);
  sizeCache = { at: Date.now(), bytes, files };
  return sizeCache;
}

function fileSize(p) { try { return fs.statSync(p).size; } catch { return 0; } }

/** The disk the uploads live on (the host's volume): its size and what is left. */
function volume() {
  try {
    const s = fs.statfsSync(config.uploadsDir);
    return { totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize };
  } catch { return null; }
}

const PERIODS = new Set([7, 30, 90, 365]);
const TYPES = ['collector', 'artist', 'gallery'];

router.get('/stats', (req, res) => {
  const days = PERIODS.has(Number(req.query.days)) ? Number(req.query.days) : 30;
  const start = new Date(Date.now() - (days - 1) * 86400000);
  const since = dayOf(start);                         // first day shown, inclusive
  const sinceIso = since + 'T00:00:00.000Z';
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString();

  // accounts
  const byType = Object.fromEntries(all('SELECT COALESCE(account_type, \'unset\') AS t, COUNT(*) AS n FROM users GROUP BY t').map(r => [r.t, r.n]));
  const newByType = Object.fromEntries(all('SELECT COALESCE(account_type, \'unset\') AS t, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY t', sinceIso).map(r => [r.t, r.n]));
  const accountRows = TYPES.concat(byType.unset || newByType.unset ? ['unset'] : []).map(t => ({
    type: t, total: byType[t] || 0, new: newByType[t] || 0,
    active30: one('SELECT COUNT(*) AS n FROM users WHERE COALESCE(account_type, \'unset\') = ? AND COALESCE(last_seen_at, last_login_at) >= ?', t, ago(30)).n
  }));
  const activeSince = (n) => one('SELECT COUNT(*) AS n FROM users WHERE COALESCE(last_seen_at, last_login_at) >= ?', ago(n)).n;

  // works
  const sources = Object.fromEntries(all('SELECT COALESCE(source, \'earlier\') AS s, COUNT(*) AS n FROM artworks WHERE created_at >= ? GROUP BY s', sinceIso).map(r => [r.s, r.n]));
  const status = Object.fromEntries(all('SELECT status, COUNT(*) AS n FROM artworks GROUP BY status').map(r => [r.status, r.n]));

  // daily series
  const dayList = daysFrom(since);
  const daily = Object.fromEntries(dayList.map(d => [d, { day: d, visitors: 0, views: 0, signups: 0, works: 0 }]));
  for (const r of all('SELECT day, views, visitors FROM page_views WHERE page = \'all\' AND day >= ?', since)) {
    if (daily[r.day]) Object.assign(daily[r.day], { views: r.views, visitors: r.visitors });
  }
  for (const r of all('SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY day', sinceIso)) {
    if (daily[r.day]) daily[r.day].signups = r.n;
  }
  for (const r of all('SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM artworks WHERE created_at >= ? GROUP BY day', sinceIso)) {
    if (daily[r.day]) daily[r.day].works = r.n;
  }
  const series = dayList.map(d => daily[d]);

  const pages = all(`SELECT page, SUM(views) AS views, SUM(visitors) AS visitors FROM page_views
    WHERE day >= ? AND page <> 'all' GROUP BY page ORDER BY views DESC`, since);

  const uploads = uploadsSize();
  res.set('Cache-Control', 'no-store').json({
    generatedAt: new Date().toISOString(),
    days, since,
    period: {
      visits: series.reduce((s, d) => s + d.visitors, 0),
      pageViews: series.reduce((s, d) => s + d.views, 0),
      signups: series.reduce((s, d) => s + d.signups, 0),
      worksAdded: series.reduce((s, d) => s + d.works, 0),
      worksBySource: { form: sources.form || 0, folder: sources.folder || 0, sheet: sources.sheet || 0, cli: sources.cli || 0, earlier: sources.earlier || 0 },
      linksCreated: one('SELECT COUNT(*) AS n FROM shared_collections WHERE created_at >= ?', sinceIso).n,
      linkOpens: one('SELECT COUNT(*) AS n FROM shared_collection_access_log WHERE success = 1 AND accessed_at >= ?', sinceIso).n,
      wrongPasscodes: one('SELECT COUNT(*) AS n FROM shared_collection_access_log WHERE success = 0 AND accessed_at >= ?', sinceIso).n,
      clientEmails: one('SELECT COUNT(*) AS n FROM client_messages WHERE created_at >= ?', sinceIso).n,
      clientEmailsFailed: one('SELECT COUNT(*) AS n FROM client_messages WHERE created_at >= ? AND delivery = \'failed\'', sinceIso).n,
      passwordResets: one('SELECT COUNT(*) AS n FROM password_resets WHERE created_at >= ?', sinceIso).n,
      reports: one('SELECT COUNT(*) AS n FROM export_orders WHERE created_at >= ?', sinceIso).n
    },
    totals: {
      accounts: Object.values(byType).reduce((a, b) => a + b, 0),
      active7: activeSince(7),
      active30: activeSince(30),
      works: one('SELECT COUNT(*) AS n FROM artworks').n,
      waiting: one('SELECT COUNT(*) AS n FROM artworks WHERE needs_details = 1').n,
      inCollection: status.collection || 0, forSale: status.for_sale || 0, sold: status.sold || 0,
      images: one('SELECT COUNT(*) AS n FROM artwork_images').n,
      documents: one('SELECT COUNT(*) AS n FROM artwork_documents').n,
      sharedLinksLive: one(`SELECT COUNT(*) AS n FROM shared_collections WHERE revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > ?) AND (max_views IS NULL OR view_count < max_views)`, new Date().toISOString()).n,
      clients: one('SELECT COUNT(*) AS n FROM clients').n
    },
    accounts: accountRows,
    daily: series,
    pages,
    storage: {
      uploadsBytes: uploads.bytes, uploadsFiles: uploads.files,
      databaseBytes: fileSize(config.dbFile) + fileSize(config.dbFile + '-wal'),
      volume: volume()
    }
  });
});

module.exports = { router, countView };
