/**
 * 4DNova — Google Apps Script Live 4D Relay & Smart Completion Auto-Archiver
 * ==========================================================================
 * 100% FREE on Google Apps Script (no credit card, no server, no Cloudflare needed).
 *
 * Function 1 — Real-Time Live 4D Web App (`doGet`):
 *   - Deploy as Web App (Execute as: Me, Who has access: Anyone).
 *   - Uses 3-second CacheService during draw window (18:50–21:30 MYT) so viewers
 *     share 1 upstream fetch every 3 seconds.
 *   - Supports:
 *       ?region=west&lang=en   (West Malaysia: Damacai, Magnum, SportsToto, GD Lotto, Nine Lotto)
 *       ?region=east&lang=en   (East Malaysia: Sandakan STC, Sabah 88, CashSweep)
 *       ?region=sg&lang=en     (Singapore Pools 4D & Toto)
 *       lang=zh                (Simplified Chinese labels)
 *
 * Function 2 — Smart Completion-Triggered Archiver (`checkAndArchiveIfComplete`):
 *   - Runs every 5 minutes (auto-exits in <5ms outside 19:45–23:00 MYT or once today is archived).
 *   - Checks whether EVERY operator drawing today (including late Damacai draws, Wed/Sat/Sun
 *     full slate, Special Draw Tuesdays, and daily Grand Dragon & Nine Lotto) has finished
 *     all 23/23 winning numbers (`LS !== '1'`, P1..P3 + 10 Special + 10 Consolation).
 *   - The moment all draws for today are complete (OR at the 22:30 MYT safety fallback),
 *     it immediately dispatches GitHub Actions `workflow_dispatch` ONCE for the day!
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

var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * HTTP GET handler for 4DNova Frontend Live Polling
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
      JSON.parse(body); // validate JSON
      // Cache 3s during live draw window (18:50–21:30 MYT), 30s off-hours
      var ttl = isLiveDrawWindowMYT() ? 3 : 30;
      cache.put(cacheKey, body, ttl);
      return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
    }
    return jsonError('Upstream returned HTTP ' + resp.getResponseCode());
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
  // 18:50 (1130) -> 21:30 (1290) MYT (covers late Damacai draws too!)
  return mins >= 1130 && mins <= 1290;
}

function jsonError(msg) {
  return ContentService.createTextOutput(JSON.stringify({ error: msg })).setMimeType(
    ContentService.MimeType.JSON
  );
}

function isValid4D(v) {
  return typeof v === 'string' && /^\d{4}$/.test(v.trim());
}

/**
 * Checks whether a single operator's draw object has ALL 23 winning 4D numbers finalized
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

function fetchFeedJson(url) {
  var resp = UrlFetchApp.fetch(url + '?_=' + Date.now(), {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; 4DNovaArchiver/2.0)' }
  });
  if (resp.getResponseCode() !== 200) return null;
  return JSON.parse(resp.getContentText('UTF-8'));
}

/**
 * Smart Completion-Triggered Archiver:
 * Attach to a 5-minute time-driven trigger via `installSmartArchiveTrigger()`.
 * - Outside 19:45–23:00 MYT: exits immediately (<5ms, zero UrlFetch calls).
 * - Already archived today: exits immediately.
 * - Between 19:45–22:29 MYT: waits until EVERY operator drawing today has all 23/23 numbers finalized.
 * - At >= 22:30 MYT: safety fallback archives whatever completed today so nothing is ever missed.
 */
function checkAndArchiveIfComplete() {
  var myt = getMYTNow();
  var mins = myt.getUTCHours() * 60 + myt.getUTCMinutes();
  // Active window: 19:45 (1185) to 23:00 (1380) MYT
  if (mins < 1185 || mins > 1380) return;

  var yyyy = myt.getUTCFullYear();
  var mmNum = myt.getUTCMonth();
  var ddNum = myt.getUTCDate();
  var ddStr = (ddNum < 10 ? '0' : '') + ddNum;
  var isoToday = yyyy + '-' + (mmNum + 1 < 10 ? '0' : '') + (mmNum + 1) + '-' + ddStr;
  var ddToken = ddStr + '-' + MONTHS_SHORT[mmNum] + '-' + yyyy; // e.g. "06-Dec-2026"
  var dow = myt.getUTCDay(); // 0=Sun, 2=Tue, 3=Wed, 6=Sat

  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('LAST_ARCHIVED_DATE') === isoToday) {
    return; // Already archived today!
  }

  var west = fetchFeedJson(FEED_MAP.west_en) || {};
  var east = fetchFeedJson(FEED_MAP.east_en) || {};
  var sg = fetchFeedJson(FEED_MAP.sg_en) || {};

  var allOps = {
    M: west.M,
    D: west.D,
    T: west.T,
    G: west.G,
    N: west.N,
    K: east.K,
    B: east.B,
    W: east.W,
    S: sg.S
  };

  // Determine which operators are expected to draw today:
  // - Daily draws (every day): G (Grand Dragon), N (Nine Lotto)
  // - Regular draw days (Wed=3, Sat=6, Sun=0): M, D, T, K, B, W, S
  // - Special Draw Tuesdays (or any bonus draw): include any operator whose DD already matches today!
  var expected = { G: true, N: true };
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
    Logger.log(
      'Triggering archive for ' +
        isoToday +
        (pending.length === 0 ? ' (ALL operators 23/23 complete!)' : ' (22:30 safety fallback, pending: ' + pending.join(',') + ')')
    );
    var ok = triggerDailyArchive();
    if (ok) {
      props.setProperty('LAST_ARCHIVED_DATE', isoToday);
    }
  } else {
    Logger.log('Waiting for operators to finish today (' + isoToday + '): ' + pending.join(', '));
  }
}

/**
 * Fires GitHub Actions `workflow_dispatch` immediately (runs in <5s, zero GitHub cron delay!)
 */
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
 * One-click helper: installs the smart 5-minute completion detector trigger
 * (and removes any old fixed-time triggers).
 * Select `installSmartArchiveTrigger` in the Apps Script toolbar and click Run once!
 */
function installSmartArchiveTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    var fn = triggers[i].getHandlerFunction();
    if (fn === 'triggerDailyArchive' || fn === 'checkAndArchiveIfComplete') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('checkAndArchiveIfComplete')
    .timeBased()
    .everyMinutes(5)
    .create();
  Logger.log('Installed smart 5-minute completion-triggered archiver (active 19:45-23:00 MYT, auto-archives once all draws complete).');
}
