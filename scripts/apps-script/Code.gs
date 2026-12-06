/**
 * 4DNova — Google Apps Script Live 4D Relay & Exact-Time Daily Archive Dispatcher
 * ==============================================================================
 * 100% FREE on Google Apps Script (no credit card, no server, no Cloudflare needed).
 *
 * Function 1 — Real-Time Live 4D Web App (`doGet`):
 *   - Deploy as Web App (Execute as: Me, Who has access: Anyone).
 *   - Uses 3-second CacheService so hundreds of simultaneous viewers share 1 upstream
 *     fetch every 3 seconds (staying far below Google's 20,000 UrlFetch/day free quota).
 *   - Supports:
 *       ?region=west&lang=en   (West Malaysia: Damacai, Magnum, SportsToto, GD Lotto, Nine Lotto)
 *       ?region=east&lang=en   (East Malaysia: Sandakan STC, Sabah 88, CashSweep)
 *       ?region=sg&lang=en     (Singapore Pools 4D & Toto)
 *       lang=zh                (Simplified Chinese labels)
 *
 * Function 2 — Exact-Time Daily Archive Trigger (`triggerDailyArchive`):
 *   - Add a Time-Driven Trigger in Apps Script: Day timer -> 8pm to 9pm (MYT).
 *   - Immediately fires GitHub Actions `workflow_dispatch` on your repo so the day's
 *     finalized draw results are appended to your 1985–present database & deployed
 *     within seconds (completely avoiding GitHub cron's 4-5 hour delay!).
 *
 * Setup Script Properties (Project Settings -> Script Properties):
 *   - GH_REPO           : hackerworkingacc-glitch/4dnova
 *   - GH_DISPATCH_TOKEN : GitHub Fine-Grained PAT with Actions (Read & Write) on `4dnova`
 */

var FEED_MAP = {
  west_en: 'https://www.4dmoon.com/feedwest.json',
  east_en: 'https://www.4dmoon.com/feedeast.json',
  sg_en: 'https://www.4dmoon.com/feedsg.json',
  west_zh: 'https://www.4dmoon.com/zh-cn/feedwest.json',
  east_zh: 'https://www.4dmoon.com/zh-cn/feedeast.json',
  sg_zh: 'https://www.4dmoon.com/zh-cn/feedsg.json'
};

/**
 * HTTP GET handler for 4DNova Frontend Live Polling
 * Example: https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec?region=west&lang=zh
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var region = (params.region || 'west').toLowerCase();
  var lang = (params.lang || 'en').toLowerCase() === 'zh' ? 'zh' : 'en';
  var key = region + '_' + lang;
  var upstreamUrl = FEED_MAP[key] || FEED_MAP.west_en;

  var cache = CacheService.getScriptCache();
  var cacheKey = 'live_v2_' + key;
  var cached = cache.get(cacheKey);
  if (cached) {
    return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
  }

  try {
    var resp = UrlFetchApp.fetch(upstreamUrl + '?_=' + Date.now(), {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; 4DNovaLive/2.0)' }
    });
    if (resp.getResponseCode() === 200) {
      var body = resp.getContentText('UTF-8');
      // Verify valid JSON before caching
      JSON.parse(body);
      // Cache 3 seconds during draw hours (18:50-20:45 MYT), 30 seconds off-hours
      var ttl = isLiveDrawWindowMYT() ? 3 : 30;
      cache.put(cacheKey, body, ttl);
      return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
    }
    return jsonError('Upstream returned HTTP ' + resp.getResponseCode());
  } catch (err) {
    return jsonError(String(err));
  }
}

function isLiveDrawWindowMYT() {
  var now = new Date();
  var myt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  var mins = myt.getUTCHours() * 60 + myt.getUTCMinutes();
  // 18:50 (1130) -> 20:45 (1245) MYT
  return mins >= 1130 && mins <= 1245;
}

function jsonError(msg) {
  return ContentService.createTextOutput(JSON.stringify({ error: msg })).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Exact-Time Daily Trigger:
 * Fires GitHub Actions `workflow_dispatch` (runs in <5 seconds, zero GitHub cron delay!)
 * Attach to a Google Apps Script Time-Driven Trigger:
 *   Triggers -> Add Trigger -> triggerDailyArchive -> Time-driven -> Day timer -> 8pm to 9pm
 */
function triggerDailyArchive() {
  var props = PropertiesService.getScriptProperties();
  var repo = props.getProperty('GH_REPO') || 'hackerworkingacc-glitch/4dnova';
  var token = props.getProperty('GH_DISPATCH_TOKEN');

  if (!token) {
    Logger.log('Missing Script Property GH_DISPATCH_TOKEN. Set it in Project Settings -> Script Properties.');
    return;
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

  Logger.log('GitHub workflow_dispatch HTTP ' + resp.getResponseCode() + ': ' + resp.getContentText());
}

/**
 * One-click helper to install the daily 8:00-9:00 PM MYT trigger automatically.
 * Select `installDailyTrigger` in Apps Script editor toolbar and click Run once.
 */
function installDailyTrigger() {
  // Remove any duplicate trigger first
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'triggerDailyArchive') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  // Fire every day around 20:10 MYT (Asia/Kuala_Lumpur)
  ScriptApp.newTrigger('triggerDailyArchive')
    .timeBased()
    .everyDays(1)
    .atHour(20)
    .nearMinute(15)
    .inTimezone('Asia/Kuala_Lumpur')
    .create();
  Logger.log('Installed daily 20:15 MYT trigger for triggerDailyArchive.');
}
