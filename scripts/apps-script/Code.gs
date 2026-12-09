/**
 * 4DNova — Google Apps Script Firestore Live Pusher + Smart Completion Auto-Archiver
 * ==================================================================================
 * Scorecast / Asiaboba Architecture — 100% FREE on Google Apps Script + Firebase Spark!
 *
 * Function 1 — Single-Poller Firestore Live Sync (`syncLiveToFirestore`):
 *   - Runs every 1 minute via Time-Driven Trigger (exits immediately outside 18:50–21:45 MYT).
 *   - During draw hours, polls upstream every 4 seconds for ~48s per cycle.
 *   - Computes MD5 hash of each region's payload; writes to Firestore `live_draws/{west|east|sg}`
 *     ONLY when a number actually changes!
 *   - All online viewers subscribe directly to Firestore via `onSnapshot()` WebSocket push (<300ms),
 *     so ZERO viewers hit Apps Script — completely eliminating Apps Script's 30-concurrency limit!
 *
 * Function 2 — Smart Completion-Triggered Archiver (`checkAndArchiveIfComplete`):
 *   - Runs every 5 minutes (active 19:45–23:00 MYT, auto-exits otherwise or once archived today).
 *   - Waits until EVERY operator drawing today (including late Damacai draws, Special Tuesdays,
 *     and daily Grand Dragon / Nine Lotto) has all 23/23 numbers finalized (`LS !== '1'`), then
 *     triggers GitHub Actions `workflow_dispatch` ONCE (with a 22:30 MYT safety fallback).
 *
 * Function 3 — Web App Fallback (`doGet`):
 *   - Kept active as an automatic fallback if Firestore is ever unavailable.
 *
 * Script Properties (Project Settings -> Script Properties):
 *   - GH_REPO           : hackerworkingacc-glitch/4dnova
 *   - GH_DISPATCH_TOKEN : GitHub Fine-Grained PAT (Actions: Read & Write on `4dnova`)
 *   - (Optional) FIREBASE_SA_EMAIL & FIREBASE_SA_PRIVATE_KEY if Apps Script runs under a
 *     different Google account from the Firebase project owner.
 */

var FIREBASE_PROJECT_ID = 'dresults-4f6ef';
var FIRESTORE_DOC_BASE =
  'https://firestore.googleapis.com/v1/projects/' +
  FIREBASE_PROJECT_ID +
  '/databases/(default)/documents/live_draws/';

var FEED_MAP = {
  west_en: 'https://www.4dmoon.com/feedwest.json',
  east_en: 'https://www.4dmoon.com/feedeast.json',
  sg_en: 'https://www.4dmoon.com/feedsg.json',
  west_zh: 'https://www.4dmoon.com/zh-cn/feedwest.json',
  east_zh: 'https://www.4dmoon.com/zh-cn/feedeast.json',
  sg_zh: 'https://www.4dmoon.com/zh-cn/feedsg.json'
};

var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Fallback HTTP GET handler for 4DNova Frontend
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var region = (params.region || 'west').toLowerCase();
  var lang = (params.lang || 'en').toLowerCase() === 'zh' ? 'zh' : 'en';
  var key = region + '_' + lang;

  var cache = CacheService.getScriptCache();
  var cacheKey = 'live_v4_' + key;
  var cached = cache.get(cacheKey);
  if (cached) {
    return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
  }

  try {
    var body = null;
    if (region === 'cambodia') {
      var cambObj = buildCambodiaLiveObject(lang);
      if (cambObj) body = JSON.stringify(cambObj);
    } else {
      var upstreamUrl = FEED_MAP[key] || FEED_MAP.west_en;
      body = fetchFeedText(upstreamUrl);
    }
    if (body) {
      var ttl = isLiveDrawWindowMYT() ? 3 : 30;
      cache.put(cacheKey, body, ttl);
      return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
    }
    return jsonError('Upstream unavailable');
  } catch (err) {
    return jsonError(String(err));
  }
}

function getMYTNow() {
  var now = new Date();
  return new Date(now.getTime() + 8 * 60 * 60 * 1000);
}

function isLiveDrawWindowMYT() {
  var myt = getMYTNow();
  var mins = myt.getUTCHours() * 60 + myt.getUTCMinutes();
  // 18:50 (1130) -> 21:45 (1305) MYT (covers early Cambodia + late Damacai draws)
  return mins >= 1130 && mins <= 1305;
}

function jsonError(msg) {
  return ContentService.createTextOutput(JSON.stringify({ error: msg })).setMimeType(
    ContentService.MimeType.JSON
  );
}

function fetchFeedText(url) {
  var resp = UrlFetchApp.fetch(url + '?_=' + Date.now(), {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; 4DNovaLive/3.0)' }
  });
  if (resp.getResponseCode() !== 200) return null;
  var body = resp.getContentText('UTF-8');
  JSON.parse(body); // ensure valid JSON
  return body;
}

function fetchFeedJson(url) {
  var text = fetchFeedText(url);
  return text ? JSON.parse(text) : null;
}

function fetchRawHtml(url) {
  try {
    var resp = UrlFetchApp.fetch(url + (url.indexOf('?') === -1 ? '?_=' : '&_=') + Date.now(), {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    if (resp.getResponseCode() !== 200) return null;
    return resp.getContentText('UTF-8');
  } catch (e) {
    return null;
  }
}

function formatIsoToFeedDD(isoDate) {
  // "2026-12-06" -> "(Sun) 06-Dec-2026"
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  var parts = isoDate.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var d = Number(parts[2]);
  var dt = new Date(Date.UTC(y, m - 1, d));
  var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var ddStr = (d < 10 ? '0' : '') + d;
  return '(' + days[dt.getUTCDay()] + ') ' + ddStr + '-' + MONTHS_SHORT[m - 1] + '-' + y;
}

function getTodayIsoMYT() {
  var myt = getMYTNow();
  var yyyy = myt.getUTCFullYear();
  var mm = myt.getUTCMonth() + 1;
  var dd = myt.getUTCDate();
  return yyyy + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
}

function extractTdCells(fragment) {
  var out = [];
  var re = /<td[^>]*>([\s\S]*?)<\/td>/gi;
  var m;
  while ((m = re.exec(fragment)) !== null) {
    var val = m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim();
    if (/^\d{4}$/.test(val) || /^-{2,4}$/.test(val)) {
      out.push(/^\d{4}$/.test(val) ? val : '----');
    }
  }
  return out;
}

/**
 * Parses PERDANA 4D or LUCKY HARI HARI card directly from cambodia.4dpredict.app live HTML.
 * Automatically sets LS='1' during live draws when today's draw has started and <23 valid numbers are drawn.
 */
function parse4dPredictLiveCard(html, marker) {
  if (!html) return null;
  var startIdx = html.indexOf(marker);
  if (startIdx === -1) return null;
  var endIdx = html.indexOf('More ', startIdx);
  var chunk = html.slice(startIdx, endIdx > startIdx ? endIdx : startIdx + 3200);

  var dateMatch = chunk.match(/(\d{4}-\d{2}-\d{2})/);
  var isoDate = dateMatch ? dateMatch[1] : '';
  var ddFormatted = formatIsoToFeedDD(isoDate);

  var trTopMatch = chunk.match(/<tr class="is-size-2[^"]*">([\s\S]*?)<\/tr>/i);
  var topCells = trTopMatch ? extractTdCells(trTopMatch[1]) : [];
  var p1 = topCells[0] || '----';
  var p2 = topCells[1] || '----';
  var p3 = topCells[2] || '----';

  var spIdx = chunk.indexOf('>SPECIAL<');
  var coIdx = chunk.indexOf('>CONSOLATION<');
  var spCells = spIdx !== -1 && coIdx > spIdx ? extractTdCells(chunk.slice(spIdx, coIdx)) : [];
  var coCells = coIdx !== -1 ? extractTdCells(chunk.slice(coIdx)) : [];

  var validTop = (isValid4D(p1) ? 1 : 0) + (isValid4D(p2) ? 1 : 0) + (isValid4D(p3) ? 1 : 0);
  var validSpec = 0;
  for (var i = 0; i < spCells.length && i < 13; i++) {
    if (isValid4D(spCells[i])) validSpec++;
  }
  var validCons = 0;
  for (var j = 0; j < coCells.length && j < 10; j++) {
    if (isValid4D(coCells[j])) validCons++;
  }

  var isToday = isoDate === getTodayIsoMYT();
  var totalValid = validTop + validSpec + validCons;
  var isDrawingLive = isToday && isLiveDrawWindowMYT() && totalValid < 23;

  var feed = {
    DD: ddFormatted,
    DN: '',
    LS: isDrawingLive ? '1' : '0',
    P1: p1,
    P2: p2,
    P3: p3
  };
  for (var si = 0; si < 13; si++) {
    feed['S' + (si + 1)] = spCells[si] || '----';
  }
  for (var ci = 0; ci < 10; ci++) {
    feed['C' + (ci + 1)] = coCells[ci] || '----';
  }
  return feed;
}

/**
 * Builds the unified 4-operator Cambodia Live Feed:
 *  - G: Grand Dragon 4D (from 4dmoon real-time feed)
 *  - N: Nine Lotto      (from 4dmoon real-time feed)
 *  - P: Perdana 4D      (from cambodia.4dpredict.app live page)
 *  - H: Lucky Hari Hari (from cambodia.4dpredict.app live page)
 */
function buildCambodiaLiveObject(lang, preloadedWestObj) {
  var westObj = preloadedWestObj || fetchFeedJson(lang === 'zh' ? FEED_MAP.west_zh : FEED_MAP.west_en) || {};
  var html = fetchRawHtml('https://cambodia.4dpredict.app/');
  var pFeed = parse4dPredictLiveCard(html, 'PERDANA 4D');
  var hFeed = parse4dPredictLiveCard(html, 'LUCKY HARI HARI');

  var out = {};
  if (westObj.G) out.G = westObj.G;
  if (westObj.N) out.N = westObj.N;
  if (pFeed) out.P = pFeed;
  if (hFeed) out.H = hFeed;

  return Object.keys(out).length > 0 ? out : null;
}

function md5Hex(str) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, str, Utilities.Charset.UTF_8);
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    out.push((b < 16 ? '0' : '') + b.toString(16));
  }
  return out.join('');
}

function detectRegionLive(parsed, region) {
  if (!parsed || typeof parsed !== 'object') return false;
  var regionKeys = {
    west: ['M', 'D', 'T'],
    east: ['K', 'B', 'W'],
    sg: ['S'],
    cambodia: ['G', 'N', 'P', 'H']
  };
  var keys = region && regionKeys[region] ? regionKeys[region] : Object.keys(parsed);
  for (var i = 0; i < keys.length; i++) {
    var item = parsed[keys[i]];
    if (item && item.LS === '1') return true;
  }
  return false;
}

/**
 * Obtains a Google OAuth2 Bearer token with Cloud Firestore (`datastore`) scope.
 * Uses native `ScriptApp.getOAuthToken()` (zero keys needed when owned by the Firebase project owner!),
 * or optional Service Account JWT if `FIREBASE_SA_EMAIL` + `FIREBASE_SA_PRIVATE_KEY` are configured.
 */
function getFirestoreAccessToken() {
  var props = PropertiesService.getScriptProperties();
  var saEmail = props.getProperty('FIREBASE_SA_EMAIL');
  var saKey = props.getProperty('FIREBASE_SA_PRIVATE_KEY');

  if (saEmail && saKey) {
    var cache = CacheService.getScriptCache();
    var cachedTok = cache.get('fs_sa_token');
    if (cachedTok) return cachedTok;

    var nowSec = Math.floor(Date.now() / 1000);
    var header = Utilities.base64EncodeWebSafe(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    var claim = Utilities.base64EncodeWebSafe(
      JSON.stringify({
        iss: saEmail,
        scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        exp: nowSec + 3600,
        iat: nowSec
      })
    );
    var unsigned = header + '.' + claim;
    var pem = saKey.replace(/\\n/g, '\n');
    var sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(unsigned, pem));
    var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
      method: 'post',
      muteHttpExceptions: true,
      payload: {
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: unsigned + '.' + sig
      }
    });
    var json = JSON.parse(resp.getContentText());
    if (json.access_token) {
      cache.put('fs_sa_token', json.access_token, 3000);
      return json.access_token;
    }
    throw new Error('SA OAuth failed: ' + resp.getContentText());
  }

  // Default: zero-key native Apps Script OAuth token (requires datastore scope in appsscript.json)
  return ScriptApp.getOAuthToken();
}

/**
 * Patches `live_draws/{region}` in Cloud Firestore via REST API.
 */
function writeLiveDocToFirestore(region, enBody, zhBody, isLive, hash) {
  var token = getFirestoreAccessToken();
  var url = FIRESTORE_DOC_BASE + region;
  var docPayload = {
    fields: {
      region: { stringValue: region },
      payloadEn: { stringValue: enBody },
      payloadZh: { stringValue: zhBody || enBody },
      updatedAt: { stringValue: new Date().toISOString() },
      hash: { stringValue: hash },
      isLive: { booleanValue: Boolean(isLive) }
    }
  };
  var resp = UrlFetchApp.fetch(url, {
    method: 'patch',
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(docPayload)
  });
  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    Logger.log('Firestore write error (' + region + ') HTTP ' + code + ': ' + resp.getContentText());
    return false;
  }
  return true;
}

/**
 * Syncs a single region to Firestore ONLY if its MD5 hash changed (or force=true).
 */
function syncRegionIfChanged(region, force, preloadedWestEn) {
  var enBody = null;
  var zhBody = null;
  if (region === 'cambodia') {
    var cambObj = buildCambodiaLiveObject('en', preloadedWestEn);
    if (!cambObj) return false;
    enBody = JSON.stringify(cambObj);
    zhBody = enBody;
  } else {
    enBody = fetchFeedText(FEED_MAP[region + '_en']);
    if (!enBody) return false;
  }
  var hash = md5Hex(enBody);
  var cache = CacheService.getScriptCache();
  var cacheKey = 'fs_hash_v4_' + region;
  if (!force && cache.get(cacheKey) === hash) {
    return false; // Zero changes -> zero Firestore writes!
  }
  if (!zhBody) {
    zhBody = fetchFeedText(FEED_MAP[region + '_zh']) || enBody;
  }
  var isLive = detectRegionLive(JSON.parse(enBody), region);
  var ok = writeLiveDocToFirestore(region, enBody, zhBody, isLive, hash);
  if (ok) {
    cache.put(cacheKey, hash, 21600); // remember hash for 6 hours
    Logger.log('Pushed live update to Firestore live_draws/' + region + ' (isLive=' + isLive + ')');
  }
  return ok;
}

/**
 * One-click manual sync: run this ONCE in the Apps Script editor to authorize Firestore
 * access and immediately push current West / East / Singapore / Cambodia draws into Firestore!
 */
function forceSyncAllRegionsToFirestore() {
  var regions = ['west', 'east', 'sg', 'cambodia'];
  for (var i = 0; i < regions.length; i++) {
    syncRegionIfChanged(regions[i], true);
  }
  Logger.log('Completed manual Firestore sync for west, east, sg, cambodia.');
}

/**
 * High-Frequency Single-Poller Live Engine (Triggered every 1 minute):
 * - Outside 18:50–21:45 MYT: returns immediately in <5ms (zero quota usage).
 * - Inside 18:50–21:45 MYT: polls every 4 seconds for ~48s, writing to Firestore ONLY
 *   when a new 4D number drops -> pushed in <300ms to all online browsers via onSnapshot!
 */
function syncLiveToFirestore() {
  if (!isLiveDrawWindowMYT()) return;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;

  try {
    var myt = getMYTNow();
    var dow = myt.getUTCDay(); // 0=Sun, 2=Tue, 3=Wed, 6=Sat
    var checkEastSg = dow === 0 || dow === 2 || dow === 3 || dow === 6;

    var started = Date.now();
    var maxRunMs = 48000; // stay safely under 1-minute trigger cadence

    while (Date.now() - started < maxRunMs) {
      try {
        var westRaw = fetchFeedText(FEED_MAP.west_en);
        var westObj = westRaw ? JSON.parse(westRaw) : null;
        if (westRaw) {
          // Push West MY if changed
          var wHash = md5Hex(westRaw);
          var cache = CacheService.getScriptCache();
          if (cache.get('fs_hash_v4_west') !== wHash) {
            var westZh = fetchFeedText(FEED_MAP.west_zh) || westRaw;
            var wLive = detectRegionLive(westObj, 'west');
            if (writeLiveDocToFirestore('west', westRaw, westZh, wLive, wHash)) {
              cache.put('fs_hash_v4_west', wHash, 21600);
            }
          }
        }
        // ALWAYS poll all 4 daily Cambodia operators (Grand Dragon, Nine Lotto, Perdana, Lucky Hari Hari)!
        syncRegionIfChanged('cambodia', false, westObj);
        if (checkEastSg) {
          syncRegionIfChanged('east', false);
          syncRegionIfChanged('sg', false);
        }
      } catch (err) {
        Logger.log('Live poll tick error: ' + err);
      }
      if (Date.now() - started >= maxRunMs) break;
      Utilities.sleep(4000);
    }
  } finally {
    lock.releaseLock();
  }
}

function isValid4D(v) {
  return typeof v === 'string' && /^\d{4}$/.test(v.trim());
}

/**
 * Checks whether a single operator's draw has ALL 23 winning 4D numbers finalized
 * (3 Top Prizes + 10 Special + 10 Consolation, and LS !== '1').
 */
function isOperatorComplete(op) {
  if (!op) return false;
  if (op.LS === '1') return false;
  if (!isValid4D(op.P1) || !isValid4D(op.P2) || !isValid4D(op.P3)) return false;

  var sCount = 0;
  for (var i = 1; i <= 13; i++) {
    if (isValid4D(op['S' + i])) sCount++;
  }
  var cCount = 0;
  for (var j = 1; j <= 10; j++) {
    if (isValid4D(op['C' + j])) cCount++;
  }
  return sCount >= 10 && cCount >= 10;
}

/**
 * Smart Completion-Triggered Archiver (Triggered every 5 minutes):
 * - Active 19:45–23:00 MYT only.
 * - Waits until EVERY operator drawing today finishes 23/23 numbers (including late Damacai),
 *   then fires GitHub Actions `workflow_dispatch` ONCE for the day (22:30 MYT safety fallback).
 */
function checkAndArchiveIfComplete() {
  var myt = getMYTNow();
  var mins = myt.getUTCHours() * 60 + myt.getUTCMinutes();
  if (mins < 1185 || mins > 1380) return;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;

  try {
    var yyyy = myt.getUTCFullYear();
    var mmNum = myt.getUTCMonth();
    var ddNum = myt.getUTCDate();
    var ddStr = (ddNum < 10 ? '0' : '') + ddNum;
    var isoToday = yyyy + '-' + (mmNum + 1 < 10 ? '0' : '') + (mmNum + 1) + '-' + ddStr;
    var ddToken = ddStr + '-' + MONTHS_SHORT[mmNum] + '-' + yyyy;
    var dow = myt.getUTCDay();

    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('LAST_ARCHIVED_DATE') === isoToday) {
      return;
    }

    var west = fetchFeedJson(FEED_MAP.west_en) || {};
    var east = fetchFeedJson(FEED_MAP.east_en) || {};
    var sg = fetchFeedJson(FEED_MAP.sg_en) || {};
    var camb = buildCambodiaLiveObject('en', west) || {};

    var allOps = {
      M: west.M,
      D: west.D,
      T: west.T,
      G: camb.G || west.G,
      N: camb.N || west.N,
      P: camb.P,
      H: camb.H,
      K: east.K,
      B: east.B,
      W: east.W,
      S: sg.S
    };

    var expected = { G: true, N: true, P: true, H: true };
    if (dow === 0 || dow === 3 || dow === 6) {
      expected.M = true;
      expected.D = true;
      expected.T = true;
      expected.K = true;
      expected.B = true;
      expected.W = true;
      expected.S = true;
    }
    var opKeys = Object.keys(allOps);
    for (var k = 0; k < opKeys.length; k++) {
      var code = opKeys[k];
      var opObj = allOps[code];
      if (opObj && typeof opObj.DD === 'string' && opObj.DD.indexOf(ddToken) !== -1) {
        expected[code] = true;
      }
    }

    var pending = [];
    var expectedCodes = Object.keys(expected);
    for (var eIdx = 0; eIdx < expectedCodes.length; eIdx++) {
      var c = expectedCodes[eIdx];
      var opData = allOps[c];
      var hasTodayDate = opData && typeof opData.DD === 'string' && opData.DD.indexOf(ddToken) !== -1;
      if (!hasTodayDate || !isOperatorComplete(opData)) {
        pending.push(c);
      }
    }

    var isSafetyFallbackTime = mins >= 1350; // 22:30 MYT safety fallback

    if (pending.length === 0 || isSafetyFallbackTime) {
      // Also do a final Firestore sync so all 3 live docs hold the finalized draw
      forceSyncAllRegionsToFirestore();
      Logger.log(
        'Triggering archive for ' +
          isoToday +
          (pending.length === 0
            ? ' (ALL operators 23/23 complete!)'
            : ' (22:30 safety fallback, pending: ' + pending.join(',') + ')')
      );
      var ok = triggerDailyArchive();
      if (ok) {
        props.setProperty('LAST_ARCHIVED_DATE', isoToday);
      }
    } else {
      Logger.log('Waiting for operators to finish today (' + isoToday + '): ' + pending.join(', '));
    }
  } finally {
    lock.releaseLock();
  }
}

function triggerDailyArchive() {
  var props = PropertiesService.getScriptProperties();
  var repo = props.getProperty('GH_REPO') || 'hackerworkingacc-glitch/4dnova';
  var token = props.getProperty('GH_DISPATCH_TOKEN');

  if (!token) {
    Logger.log('Missing Script Property GH_DISPATCH_TOKEN. Set it in Project Settings -> Script Properties.');
    return false;
  }

  var url = 'https://api.github.com/repos/' + repo + '/actions/workflows/auto-append-draws.yml/dispatches';
  var resp = UrlFetchApp.fetch(url, {
    method: 'post',
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'User-Agent': '4DNova-AppsScript-Dispatcher'
    },
    payload: JSON.stringify({ ref: 'main' })
  });

  var code = resp.getResponseCode();
  Logger.log('GitHub workflow_dispatch HTTP ' + code + ': ' + resp.getContentText());
  return code >= 200 && code < 300;
}

/**
 * Function 4 — Scheduled Notebook Draw Reminder Push (`processScheduledDrawReminders`):
 *   - Runs every 5 minutes, checks `draw_reminders` where `sent == false` and `remindAtMs <= now`.
 *   - Sends FCM Web Push HTTP v1 notification and marks `sent = true`.
 */
function processScheduledDrawReminders() {
  var token = getFirestoreAccessToken();
  var queryUrl =
    'https://firestore.googleapis.com/v1/projects/' +
    FIREBASE_PROJECT_ID +
    '/databases/(default)/documents:runQuery';

  var queryResp = UrlFetchApp.fetch(queryUrl, {
    method: 'post',
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'draw_reminders' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'sent' },
            op: 'EQUAL',
            value: { booleanValue: false }
          }
        },
        limit: 100
      }
    })
  });

  if (queryResp.getResponseCode() < 200 || queryResp.getResponseCode() >= 300) {
    Logger.log('draw_reminders query error: ' + queryResp.getContentText());
    return;
  }

  var rows = JSON.parse(queryResp.getContentText());
  if (!Array.isArray(rows) || rows.length === 0) return;

  var nowMs = Date.now();
  var staleCutoffMs = nowMs - 6 * 60 * 60 * 1000;
  var fcmUrl =
    'https://fcm.googleapis.com/v1/projects/' +
    FIREBASE_PROJECT_ID +
    '/messages:send';

  for (var i = 0; i < rows.length; i++) {
    var doc = rows[i].document;
    if (!doc || !doc.fields) continue;

    var f = doc.fields;
    var remindAtMs = Number(
      (f.remindAtMs && (f.remindAtMs.integerValue || f.remindAtMs.doubleValue)) || 0
    );
    if (!remindAtMs || remindAtMs > nowMs) continue;

    var fcmToken = (f.token && f.token.stringValue) || '';
    var noteId = (f.noteId && f.noteId.stringValue) || '';
    var noteNum = (f.noteNum && f.noteNum.stringValue) || '';
    var noteMemo = (f.noteMemo && f.noteMemo.stringValue) || '';
    var lang = (f.lang && f.lang.stringValue) || 'en';

    if (fcmToken && remindAtMs >= staleCutoffMs) {
      var isZh = lang === 'zh';
      var title = isZh
        ? '4D星耀 · 开彩前提醒'
        : '4DNova · Draw Day Reminder';
      var numPart = noteNum ? noteNum + ' ' : '';
      var body = isZh
        ? '今日开彩！记得查看你记下的 ' + numPart + (noteMemo ? '（' + noteMemo + '）' : '')
        : 'Draw day today! Check your note: ' + numPart + (noteMemo ? '(' + noteMemo + ')' : '');
      var targetUrl = (isZh ? '/zh-cn/notes' : '/notes') + (noteId ? '?id=' + encodeURIComponent(noteId) : '');

      var fcmResp = UrlFetchApp.fetch(fcmUrl, {
        method: 'post',
        muteHttpExceptions: true,
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        payload: JSON.stringify({
          message: {
            token: fcmToken,
            data: {
              title: title,
              body: body,
              url: targetUrl,
              tag: '4dnova-reminder-' + noteId
            },
            webpush: {
              headers: { Urgency: 'high' },
              fcm_options: { link: targetUrl }
            }
          }
        })
      });
      var fcmCode = fcmResp.getResponseCode();
      if (fcmCode >= 500) {
        Logger.log('FCM transient 5xx (' + fcmCode + '), will retry next run');
        continue;
      }
    }

    var patchUrl = 'https://firestore.googleapis.com/v1/' + doc.name + '?updateMask.fieldPaths=sent';
    UrlFetchApp.fetch(patchUrl, {
      method: 'patch',
      muteHttpExceptions: true,
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({
        fields: { sent: { booleanValue: true } }
      })
    });
  }
}

/**
 * ONE-CLICK SETUP:
 * Select `installAllTriggers` in the Apps Script toolbar and click Run ONCE!
 * It will:
 *   1. Immediately push current West / East / Singapore draws into Firestore `live_draws/*`
 *   2. Install the 1-minute Firestore Live Pusher (`syncLiveToFirestore`, active 18:50–21:45 MYT)
 *   3. Install the 5-minute Smart Completion Archiver (`checkAndArchiveIfComplete`, active 19:45–23:00 MYT)
 */
function installAllTriggers() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    var fn = triggers[i].getHandlerFunction();
    if (
      fn === 'triggerDailyArchive' ||
      fn === 'checkAndArchiveIfComplete' ||
      fn === 'syncLiveToFirestore' ||
      fn === 'processScheduledDrawReminders'
    ) {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  // 1. Live Firestore Pusher: every 1 minute (exits immediately outside 18:50-21:45 MYT)
  ScriptApp.newTrigger('syncLiveToFirestore').timeBased().everyMinutes(1).create();

  // 2. Smart Completion Archiver: every 5 minutes (exits immediately outside 19:45-23:00 MYT)
  ScriptApp.newTrigger('checkAndArchiveIfComplete').timeBased().everyMinutes(5).create();

  // 3. Scheduled Notebook Draw Reminder Pusher: every 5 minutes
  ScriptApp.newTrigger('processScheduledDrawReminders').timeBased().everyMinutes(5).create();

  // 3. Immediately seed current draws into Firestore right now
  forceSyncAllRegionsToFirestore();

  Logger.log('All 4DNova triggers installed & initial Firestore live_draws synced!');
}
