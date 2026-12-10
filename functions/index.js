const admin = require('firebase-admin');
const { onRequest } = require('firebase-functions/v2/https');
const {
  BASE_URL,
  OP_META,
  parseIsoDate,
  formatDisplayDate,
  fetchOperatorResult,
  fetchDictPreview,
  fetchHistoryPreview
} = require('./ogData');
const {
  renderOperatorOgJpg,
  renderDictOgJpg,
  renderHistoryOgJpg
} = require('./ogRenderer');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

function escHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildOgHtml({ lang, title, description, canonicalUrl, imageUrl, redirectUrl }) {
  const safeRedirect = JSON.stringify(redirectUrl);
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(description)}" />
  <meta property="og:site_name" content="4DNova · 星耀万字" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(description)}" />
  <meta property="og:url" content="${escHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escHtml(imageUrl)}" />
  <meta property="og:image:secure_url" content="${escHtml(imageUrl)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(title)}" />
  <meta name="twitter:description" content="${escHtml(description)}" />
  <meta name="twitter:image" content="${escHtml(imageUrl)}" />
  <script>window.location.replace(${safeRedirect});</script>
  <noscript><meta http-equiv="refresh" content="0;url=${escHtml(redirectUrl)}" /></noscript>
</head>
<body style="font-family:system-ui,sans-serif;background:#F7F5F0;color:#111827;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
  <div style="text-align:center;max-width:420px;">
    <p style="font-weight:700;font-size:16px;margin-bottom:12px;">${escHtml(title)}</p>
    <a href="${escHtml(redirectUrl)}" style="display:inline-block;padding:10px 20px;border-radius:12px;background:#0F1218;color:#F0CB75;text-decoration:none;font-weight:700;">
      ${lang === 'zh' ? '前往 4D星耀 查看详情 →' : 'Open on 4DNova →'}
    </a>
  </div>
</body>
</html>`;
}

/**
 * Single lightweight HTTP Cloud Function strictly dedicated to `/s/**` & `/zh-cn/s/**`
 * dynamic Open Graph previews for WhatsApp / Telegram / Facebook sharing.
 * Protected by strict maxInstances=3 and Hosting CDN Cache-Control headers.
 */
exports.shareOg = onRequest(
  {
    region: 'asia-southeast1',
    memory: '512MiB',
    maxInstances: 3,
    concurrency: 80,
    timeoutSeconds: 15
  },
  async (req, res) => {
    try {
      const rawPath = (req.path || '/').replace(/\/+$/, '');
      const isZhPrefix = rawPath.startsWith('/zh-cn/s');
      const stripped = rawPath.replace(/^\/zh-cn\/s/, '').replace(/^\/s/, '') || '/';
      const langParam = String(req.query.lang || '').toLowerCase();
      const isZh = langParam === 'zh' || (langParam !== 'en' && isZhPrefix);
      const langPrefix = isZh ? 'zh-cn/' : '';
      const langKey = isZh ? 'zh' : 'en';

      // 1. Dynamic OG Image endpoints:
      // /s/img/op/:op/:isoDate/:ver.jpg
      const imgOpMatch = stripped.match(/^\/img\/op\/([A-Za-z])(?:\/([^/]+))?(?:\/([^/]+))?\.jpg$/);
      if (imgOpMatch) {
        const opCode = imgOpMatch[1].toUpperCase();
        if (!OP_META[opCode]) {
          res.redirect(302, `${BASE_URL}/images/og-preview.jpg`);
          return;
        }
        const isoDate = parseIsoDate(imgOpMatch[2]) || '';
        const result = await fetchOperatorResult(db, opCode, isoDate);
        const buf = await renderOperatorOgJpg({
          opCode,
          meta: result.meta,
          draw: result.draw,
          isZh
        });
        res.set('Content-Type', 'image/jpeg');
        res.set('Cache-Control', 'public, max-age=180, s-maxage=3600');
        res.status(200).send(buf);
        return;
      }

      // /s/img/dict/:num.jpg
      const imgDictMatch = stripped.match(/^\/img\/dict\/(\d{4})\.jpg$/);
      if (imgDictMatch) {
        const num = imgDictMatch[1];
        const [dictRes, stats] = await Promise.all([
          fetchDictPreview(num, true),
          fetchHistoryPreview(num)
        ]);
        const buf = await renderDictOgJpg({ num, items: dictRes.items, stats, isZh });
        res.set('Content-Type', 'image/jpeg');
        res.set('Cache-Control', 'public, max-age=600, s-maxage=86400');
        res.status(200).send(buf);
        return;
      }

      // /s/img/hist/:num.jpg
      const imgHistMatch = stripped.match(/^\/img\/hist\/(\d{4})\.jpg$/);
      if (imgHistMatch) {
        const num = imgHistMatch[1];
        const stats = await fetchHistoryPreview(num);
        const buf = await renderHistoryOgJpg({ num, stats, isZh });
        res.set('Content-Type', 'image/jpeg');
        res.set('Cache-Control', 'public, max-age=300, s-maxage=3600');
        res.status(200).send(buf);
        return;
      }

      // 2. HTML Share Page endpoints (crawlers read OG tags + image; humans redirect instantly):
      // /s/op/:op/:isoDate/:ver
      const pageOpMatch = stripped.match(/^\/op\/([A-Za-z])(?:\/([^/]+))?(?:\/([^/]+))?$/);
      if (pageOpMatch) {
        const opCode = pageOpMatch[1].toUpperCase();
        if (OP_META[opCode]) {
          const isoDate = parseIsoDate(pageOpMatch[2]) || '';
          const ver = pageOpMatch[3] || 'latest';
          const result = await fetchOperatorResult(db, opCode, isoDate);
          const { meta, draw, isCurrentLiveDate } = result;

          const opName = isZh ? meta.labelZh : meta.labelEn;
          const dateLabel = formatDisplayDate(draw.DD || isoDate, isZh);
          const title = isZh
            ? `${opName} (${dateLabel}) · 首奖 ${draw.P1} | 二奖 ${draw.P2} | 三奖 ${draw.P3}`
            : `${opName} (${dateLabel}) · 1st ${draw.P1} | 2nd ${draw.P2} | 3rd ${draw.P3}`;

          const validSpec = (draw.specials || []).filter((v) => /^\d{3,4}$/.test(v));
          const validCons = (draw.consolations || []).filter((v) => /^\d{3,4}$/.test(v));
          const specText = validSpec.length > 0 ? `${isZh ? '特别奖' : 'Special'}: ${validSpec.join(' ')}` : '';
          const consText = validCons.length > 0 ? `${isZh ? '安慰奖' : 'Consolation'}: ${validCons.join(' ')}` : '';
          const extras = [specText, consText].filter(Boolean).join(' · ');
          const description = isZh
            ? `${opName} ${dateLabel}${draw.DN ? ` ${draw.DN}` : ''}。${extras ? extras + '。' : '点击查看全部 23 组中奖号码。'}`
            : `${opName} ${dateLabel}${draw.DN ? ` ${draw.DN}` : ''}. ${extras || 'Tap to view all 23 winning numbers on 4DNova.'}`;

          const dateSeg = draw.DD || isoDate || 'latest';
          const imageUrl = `${BASE_URL}/s/img/op/${opCode}/${dateSeg}/${encodeURIComponent(ver)}.jpg?lang=${langKey}`;
          const canonicalUrl = `${BASE_URL}/${langPrefix}s/op/${opCode}/${dateSeg}/${encodeURIComponent(ver)}`;
          const redirectUrl = isCurrentLiveDate
            ? `${BASE_URL}/${langPrefix}${meta.regionPath}`
            : `${BASE_URL}/${langPrefix}past-results/${dateSeg}`;

          res.set('Content-Type', 'text/html; charset=utf-8');
          res.set('Cache-Control', 'public, max-age=120, s-maxage=300');
          res.status(200).send(
            buildOgHtml({ lang: langKey, title, description, canonicalUrl, imageUrl, redirectUrl })
          );
          return;
        }
      }

      // /s/dict/:num
      const pageDictMatch = stripped.match(/^\/dict\/(\d{4})$/);
      if (pageDictMatch) {
        const num = pageDictMatch[1];
        const { items } = await fetchDictPreview(num, false);
        const topMeaning = items
          .map((it) => `${isZh ? it.zh : it.en}: ${isZh ? it.meaningZh : it.meaningEn}`)
          .slice(0, 2)
          .join(' | ');
        const title = isZh
          ? `${num} 万字图解 · ${topMeaning || '4D星耀万字图大全'}`
          : `4D Dictionary · ${num}${topMeaning ? ` — ${topMeaning}` : ''}`;
        const description = isZh
          ? `查看 ${num} 在万能、多多、大马彩及大伯公 3D 的手绘万字图解与 42 年历史记录。`
          : `Illustrated 4D dream & number meanings for ${num} across Magnum, SportsToto, Damacai & TPK 3D.`;

        const imageUrl = `${BASE_URL}/s/img/dict/${num}.jpg?lang=${langKey}`;
        const canonicalUrl = `${BASE_URL}/${langPrefix}s/dict/${num}`;
        const redirectUrl = `${BASE_URL}/${langPrefix}4d-dictionary?q=${num}`;

        res.set('Content-Type', 'text/html; charset=utf-8');
        res.set('Cache-Control', 'public, max-age=300, s-maxage=3600');
        res.status(200).send(
          buildOgHtml({ lang: langKey, title, description, canonicalUrl, imageUrl, redirectUrl })
        );
        return;
      }

      // /s/hist/:num
      const pageHistMatch = stripped.match(/^\/hist\/(\d{4})$/);
      if (pageHistMatch) {
        const num = pageHistMatch[1];
        const stats = await fetchHistoryPreview(num);
        const title = isZh
          ? `${num} 4D 历年统计 · 正字 ${stats ? stats.straightTotal : 0} 次 | 前三 ${stats ? stats.straightTop3 : 0} 次`
          : `4D History · ${num} — ${stats ? stats.straightTotal : 0} Straight Hits | ${stats ? stats.straightTop3 : 0} Top 3`;
        const description = isZh
          ? `1985–2026 年 42 年万字大数据统计：正字中奖 ${stats ? stats.straightTotal : 0} 次，包字/跳字 ${stats ? stats.boxTotal : 0} 次，最近开出 ${stats ? stats.lastDate : '—'}。`
          : `1985–2026 42-year archive for ${num}: ${stats ? stats.straightTotal : 0} straight hits, ${stats ? stats.boxTotal : 0} box hits, last seen ${stats ? stats.lastDate : '—'}.`;

        const imageUrl = `${BASE_URL}/s/img/hist/${num}.jpg?lang=${langKey}`;
        const canonicalUrl = `${BASE_URL}/${langPrefix}s/hist/${num}`;
        const redirectUrl = `${BASE_URL}/${langPrefix}4d-history/${num}`;

        res.set('Content-Type', 'text/html; charset=utf-8');
        res.set('Cache-Control', 'public, max-age=180, s-maxage=1800');
        res.status(200).send(
          buildOgHtml({ lang: langKey, title, description, canonicalUrl, imageUrl, redirectUrl })
        );
        return;
      }

      res.redirect(302, `${BASE_URL}/${langPrefix}`);
    } catch (err) {
      console.error('shareOg error:', err);
      res.redirect(302, BASE_URL);
    }
  }
);
