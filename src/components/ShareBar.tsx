import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Share2,
  Copy,
  Check,
  X as CloseIcon,
  Download,
  Image as ImageIcon,
  Loader2,
  Send
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface ShareMenuButtonProps {
  title: string;
  text: string;
  url?: string;
  captureRef?: React.RefObject<HTMLElement | null>;
  fileName?: string;
  variant?: 'card-light' | 'card-dark' | 'pill';
  className?: string;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.97.57 3.89 1.65 5.53L2 22l4.61-1.62A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm5.83 14.17c-.25.7-1.45 1.33-2.01 1.42-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5.01-4.38-5.16-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38h.59c.19 0 .44-.07.69.53.25.6.86 2.1.94 2.25.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.46.53-.15.15-.31.32-.13.62.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.08.13.08.73-.17 1.43Z" />
  </svg>
);

const WeChatIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M9.5 4C5.36 4 2 6.86 2 10.38c0 1.98 1.07 3.75 2.74 4.92l-.68 2.05 2.38-1.19c.96.3 2 .47 3.06.47.34 0 .67-.02 1-.06-.21-.59-.33-1.22-.33-1.88 0-3.36 3.16-6.08 7.06-6.08.28 0 .56.02.83.05C17.28 5.95 13.75 4 9.5 4Zm-2.63 5.1c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1Zm5.25 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1Z" />
    <path d="M16.25 9.8C12.8 9.8 10 12.14 10 15.03c0 2.89 2.8 5.23 6.25 5.23.86 0 1.68-.15 2.43-.42l1.98.99-.56-1.7c1.43-.97 2.35-2.44 2.35-4.1 0-2.89-2.8-5.23-6.2-5.23Zm-2.18 4.44c-.46 0-.83-.37-.83-.83s.37-.83.83-.83.83.37.83.83-.37.83-.83.83Zm4.36 0c-.46 0-.83-.37-.83-.83s.37-.83.83-.83.83.37.83.83-.37.83-.83.83Z" />
  </svg>
);

const TelegramIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.93 4.66c.24-1-.35-1.4-1.08-1.12L2.88 10.46c-1.22.49-1.21 1.17-.22 1.48l4.61 1.44 10.67-6.73c.5-.31.96-.14.59.19l-8.64 7.8-.32 4.78c.47 0 .68-.22.94-.47l2.26-2.2 4.71 3.48c.87.48 1.49.23 1.7-.8l3.08-14.54-.33-.23Z" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 21.5v-8.2h2.76l.41-3.2H13.5V8.05c0-.93.26-1.56 1.59-1.56h1.7V3.63c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25v2.35H7.4v3.2h2.78v8.2h3.32Z" />
  </svg>
);

const XIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.11l11.97 15.64Z" />
  </svg>
);

async function copyTextSafe(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
}

async function copyImageBlobSafe(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    }
  } catch {
    // Fallback handled by caller
  }
  return false;
}

async function renderBrandedCardSnapshot(
  el: HTMLElement,
  isZh: boolean
): Promise<{ blob: Blob; dataUrl: string }> {
  const { toCanvas } = await import('html-to-image');
  const cardCanvas = await toCanvas(el, {
    pixelRatio: 2,
    cacheBust: true,
    skipFonts: true,
    backgroundColor: '#FFFFFF',
    filter: (node) => {
      if (node instanceof HTMLElement && node.dataset?.shareIgnore === 'true') {
        return false;
      }
      return true;
    }
  });

  // Composite onto a sleek warm-parchment poster with 4DNova watermark footer
  const pad = 28;
  const footerH = 64;
  const out = document.createElement('canvas');
  out.width = cardCanvas.width + pad * 2;
  out.height = cardCanvas.height + pad * 2 + footerH;
  const ctx = out.getContext('2d');
  if (!ctx) {
    const fallbackUrl = cardCanvas.toDataURL('image/png');
    const fallbackBlob = await new Promise<Blob>((resolve, reject) =>
      cardCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
    );
    return { blob: fallbackBlob, dataUrl: fallbackUrl };
  }

  ctx.fillStyle = '#F7F5F0';
  ctx.fillRect(0, 0, out.width, out.height);

  // Subtle card drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 18, 24, 0.14)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.drawImage(cardCanvas, pad, pad);
  ctx.restore();

  // Branded watermark strip at bottom
  const footerY = cardCanvas.height + pad + 18;
  ctx.fillStyle = '#0F1218';
  ctx.beginPath();
  const r = 16;
  const fx = pad;
  const fw = cardCanvas.width;
  const fh = footerH - 8;
  ctx.moveTo(fx + r, footerY);
  ctx.lineTo(fx + fw - r, footerY);
  ctx.quadraticCurveTo(fx + fw, footerY, fx + fw, footerY + r);
  ctx.lineTo(fx + fw, footerY + fh - r);
  ctx.quadraticCurveTo(fx + fw, footerY + fh, fx + fw - r, footerY + fh);
  ctx.lineTo(fx + r, footerY + fh);
  ctx.quadraticCurveTo(fx, footerY + fh, fx, footerY + fh - r);
  ctx.lineTo(fx, footerY + r);
  ctx.quadraticCurveTo(fx, footerY, fx + r, footerY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#E6B958';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(isZh ? '✦ 4D星耀 · 实时开彩成绩' : '✦ 4DNova · Live 4D Results', fx + 22, footerY + fh / 2);

  ctx.fillStyle = '#D1D5DB';
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  const hostLabel =
    typeof window !== 'undefined' && window.location.host ? window.location.host : 'dresults-4f6ef.web.app';
  ctx.fillText(hostLabel, fx + fw - 22, footerY + fh / 2);

  const dataUrl = out.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
  );
  return { blob, dataUrl };
}

export const ShareMenuButton: React.FC<ShareMenuButtonProps> = ({
  title,
  text,
  url,
  captureRef,
  fileName,
  variant = 'card-light',
  className = ''
}) => {
  const { isZh, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'none' | 'info'; msg: string }>({
    kind: 'none',
    msg: ''
  });
  const [capturing, setCapturing] = useState(false);
  const [snapUrl, setSnapUrl] = useState<string | null>(null);
  const [snapBlob, setSnapBlob] = useState<Blob | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Capture crisp 2x HD snapshot automatically whenever modal opens on a draw card!
  useEffect(() => {
    if (!open || !captureRef?.current) return;
    let cancelled = false;
    setCapturing(true);
    setSnapUrl(null);
    setSnapBlob(null);
    renderBrandedCardSnapshot(captureRef.current, isZh)
      .then(({ blob, dataUrl }) => {
        if (cancelled) return;
        setSnapBlob(blob);
        setSnapUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setSnapBlob(null);
          setSnapUrl(null);
        }
      })
      .finally(() => {
        if (!cancelled) setCapturing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, captureRef, isZh]);

  const fullUrl =
    url || (typeof window !== 'undefined' ? window.location.href : 'https://dresults-4f6ef.web.app/');
  const combinedMessage = `${text}\n${fullUrl}`;
  const cleanFileName =
    (fileName || `4DNova-${title}`.replace(/[^a-zA-Z0-9\u4e00-\u9fff-_]+/g, '-').slice(0, 48)) +
    '.png';

  const flashMsg = (msg: string, durationMs = 3600) => {
    setFeedback({ kind: 'info', msg });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFeedback({ kind: 'none', msg: '' }), durationMs);
  };

  const makePngFile = () => (snapBlob ? new File([snapBlob], cleanFileName, { type: 'image/png' }) : null);

  const canShareImageFile = () => {
    const file = makePngFile();
    if (!file || typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
    try {
      return typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    } catch {
      return false;
    }
  };

  const handleShareImageNative = async (): Promise<boolean> => {
    const file = makePngFile();
    if (file && canShareImageFile()) {
      try {
        // Pass ONLY files + title (no wall of text!) so WhatsApp / WeChat / Telegram send the pure HD PNG image!
        await navigator.share({
          files: [file],
          title
        });
        return true;
      } catch (err) {
        // If user cancelled the native sheet, still treat as handled so we don't fall back to text spam!
        if (err instanceof Error && err.name === 'AbortError') return true;
        return false;
      }
    }
    return false;
  };

  const handleCopyImage = async () => {
    if (snapBlob) {
      const ok = await copyImageBlobSafe(snapBlob);
      if (ok) {
        flashMsg(
          t(
            'HD Snapshot Image copied! Press Ctrl+V in WeChat, WhatsApp or Telegram to send.',
            '高清成绩图已复制！直接在微信、WhatsApp 或 Telegram 聊天框粘贴（Ctrl+V）即可发图！'
          )
        );
        return;
      }
    }
    await copyTextSafe(combinedMessage);
    flashMsg(t('Result text copied to clipboard!', '成绩文字已复制到剪贴板！'));
  };

  const handleDownloadImage = () => {
    if (!snapUrl) return;
    const a = document.createElement('a');
    a.href = snapUrl;
    a.download = cleanFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    flashMsg(t('HD Snapshot saved! Send it directly in WeChat or WhatsApp.', '高清成绩图已保存！可直接在微信或 WhatsApp 相册发图。'));
  };

  const handleWeChat = async () => {
    // 1. Mobile (iOS / Android): OS share sheet sends the ACTUAL PNG IMAGE straight into WeChat!
    if (await handleShareImageNative()) return;

    // 2. Desktop PC (Windows / Mac): Copy the ACTUAL PNG IMAGE to clipboard so user just Ctrl+V in WeChat!
    if (snapBlob) {
      const copiedImg = await copyImageBlobSafe(snapBlob);
      if (copiedImg) {
        flashMsg(
          t(
            'HD Snapshot copied for WeChat! Open WeChat & press Ctrl+V to send the picture (WeChat blocks external web auto-launch).',
            '高清成绩图已复制！打开电脑微信按 Ctrl+V 即可直接发送图片（微信禁止外部网页直接唤起聊天窗口）。'
          ),
          5200
        );
        return;
      }
    }
    await copyTextSafe(combinedMessage);
    flashMsg(
      t(
        'Copied! Open WeChat and paste directly into any chat or group.',
        '已复制完整成绩！打开微信即可直接粘贴发给好友或群组。'
      ),
      4200
    );
  };

  const handleCopyText = async () => {
    await copyTextSafe(combinedMessage);
    flashMsg(t('Formatted result text copied!', '完整成绩文字已复制！'));
  };

  // Short clean 1-line link fallback when sharing via web URL on Desktop (no ugly wall of 23 numbers!)
  const shortLinkText = captureRef
    ? isZh
      ? `4D星耀 · ${title} 最新开彩成绩`
      : `4DNova · ${title} 4D Results`
    : text;

  const waHref = `https://wa.me/?text=${encodeURIComponent(`${shortLinkText}\n${fullUrl}`)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(fullUrl)}&text=${encodeURIComponent(shortLinkText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}&quote=${encodeURIComponent(shortLinkText)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shortLinkText)}&url=${encodeURIComponent(fullUrl)}`;

  const handlePlatformClick = async (
    e: React.MouseEvent,
    platform: 'whatsapp' | 'telegram' | 'facebook' | 'x',
    _fallbackUrl: string
  ) => {
    // On mobile (iOS / Android) when a snapshot image exists: send the PURE HD PNG IMAGE directly!
    if (captureRef && snapBlob && canShareImageFile()) {
      e.preventDefault();
      await handleShareImageNative();
      return;
    }
    // On Desktop PC when a snapshot image exists: let native <a target="_blank"> open synchronously (avoids popup blockers)
    // while copying the HD PNG image into clipboard in parallel.
    if (captureRef && snapBlob && (platform === 'whatsapp' || platform === 'telegram')) {
      void copyImageBlobSafe(snapBlob).then((copiedImg) => {
        if (copiedImg) {
          flashMsg(
            t(
              `HD Snapshot copied! Opening ${platform === 'whatsapp' ? 'WhatsApp' : 'Telegram'} — press Ctrl+V in any chat to send the image.`,
              `高清成绩图已复制！正在打开 ${platform === 'whatsapp' ? 'WhatsApp' : 'Telegram'}，聊天框按 Ctrl+V 即可直接发送图片！`
            ),
            5000
          );
        }
      });
    }
  };

  const triggerCls =
    variant === 'card-dark'
      ? 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10 text-[#111827] ring-1 ring-black/15 transition hover:bg-black/20 active:scale-95'
      : variant === 'pill'
        ? 'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs font-bold text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]'
        : 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-xs transition hover:bg-white/25 active:scale-95';

  return (
    <>
      <button
        type="button"
        data-share-ignore="true"
        onClick={(e) => {
          e.stopPropagation();
          setFeedback({ kind: 'none', msg: '' });
          setOpen(true);
        }}
        title={t('Share HD Snapshot / Result', '分享高清成绩图 / 文字')}
        aria-label={t(`Share ${title}`, `分享 ${title}`)}
        className={`${triggerCls} ${className}`}
      >
        <Share2 className={variant === 'pill' ? 'h-3.5 w-3.5 text-[#9A7020]' : 'h-4 w-4'} />
        {variant === 'pill' && <span>{t('Share', '分享')}</span>}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="max-h-[84dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E5DFD2] bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EFECE4] bg-[#0F1218] px-5 py-3.5 text-white">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold tracking-[0.14em] text-[#E6B958] uppercase">
                    {captureRef
                      ? t('HD Snapshot & Social Share', '高清成绩图 & 社交分享')
                      : t('Share To Social', '分享至社交平台')}
                  </div>
                  <h3 className="mt-0.5 truncate text-base font-extrabold">{title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('Close', '关闭')}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-gray-200 transition hover:bg-white/20 hover:text-white"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5">
                {/* HD Card Snapshot Preview & Direct Image Actions */}
                {captureRef && (
                  <div className="mb-4 overflow-hidden rounded-2xl border border-[#E5DFD2] bg-[#F7F5F0] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6B5B3E]">
                        <ImageIcon className="h-3.5 w-3.5 text-[#C89B3C]" />
                        <span>{t('HD Result Snapshot', '高清成绩海报截图')}</span>
                      </span>
                      {snapUrl && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          PNG · 2× HD
                        </span>
                      )}
                    </div>

                    {capturing ? (
                      <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl bg-white/70 text-xs font-semibold text-gray-500">
                        <Loader2 className="h-5 w-5 animate-spin text-[#C89B3C]" />
                        <span>{t('Generating HD Snapshot...', '正在生成高清成绩图...')}</span>
                      </div>
                    ) : snapUrl ? (
                      <div className="flex justify-center">
                        <img
                          src={snapUrl}
                          alt={`${title} snapshot`}
                          className="max-h-56 w-auto rounded-xl border border-[#E5DFD2] object-contain shadow-sm"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl bg-white p-3 text-center text-xs text-gray-400">
                        {t('Snapshot unavailable — share text below', '暂无法生成截图，可使用下方文字分享')}
                      </div>
                    )}

                    {/* Primary Snapshot Action Buttons */}
                    {snapUrl && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyImage()}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F1218] px-3 py-2.5 text-xs font-bold text-[#F0CB75] shadow-xs transition hover:bg-[#1E2433]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t('Copy Image', '复制高清图片')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadImage}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-[#FBF5E6] px-3 py-2.5 text-xs font-bold text-[#4A3C22] transition hover:bg-[#F3E6C4]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t('Save PNG', '保存成绩图')}</span>
                        </button>
                        {canShareImageFile() && (
                          <button
                            type="button"
                            onClick={() => void handleShareImageNative()}
                            className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#E6B958] px-4 py-2.5 text-xs font-extrabold text-[#0F1218] shadow-xs transition hover:brightness-105"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {t(
                                'Send Snapshot Directly (WeChat / WhatsApp / More)',
                                '直接发送高清图（微信 / WhatsApp / 更多应用）'
                              )}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Feedback Toast */}
                {feedback.kind === 'info' && (
                  <div className="mb-3.5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-emerald-800">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{feedback.msg}</span>
                  </div>
                )}

                {/* 6-Platform Share Grid */}
                <div className="mb-2 text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  {t('Share To Platform', '快捷分享平台')}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => void handlePlatformClick(e, 'whatsapp', waHref)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3 text-center transition hover:border-[#25D366]/60 hover:bg-[#ECFDF5]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xs">
                      <WhatsAppIcon />
                    </span>
                    <span className="text-[11px] font-bold text-[#111827]">WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleWeChat()}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3 text-center transition hover:border-[#07C160]/60 hover:bg-[#ECFDF5]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#07C160] text-white shadow-xs">
                      <WeChatIcon />
                    </span>
                    <span className="text-[11px] font-bold text-[#111827]">
                      {t('WeChat', '微信发图')}
                    </span>
                  </button>

                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => void handlePlatformClick(e, 'telegram', tgHref)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3 text-center transition hover:border-[#229ED9]/60 hover:bg-[#EFF8FF]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#229ED9] text-white shadow-xs">
                      <TelegramIcon />
                    </span>
                    <span className="text-[11px] font-bold text-[#111827]">Telegram</span>
                  </a>

                  <a
                    href={fbHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => void handlePlatformClick(e, 'facebook', fbHref)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3 text-center transition hover:border-[#1877F2]/60 hover:bg-[#EFF6FF]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-xs">
                      <FacebookIcon />
                    </span>
                    <span className="text-[11px] font-bold text-[#111827]">Facebook</span>
                  </a>

                  <a
                    href={xHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => void handlePlatformClick(e, 'x', xHref)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3 text-center transition hover:border-[#0F1218]/50 hover:bg-gray-100"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0F1218] text-white shadow-xs">
                      <XIcon />
                    </span>
                    <span className="text-[11px] font-bold text-[#111827]">X</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyText()}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3 text-center transition hover:border-[#C89B3C]/60 hover:bg-[#FBF5E6]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#4B5563] text-white shadow-xs">
                      <Copy className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-bold text-[#111827]">
                      {t('Copy Text', '复制文字')}
                    </span>
                  </button>
                </div>

                {/* Helpful WeChat note */}
                <p className="mt-3 text-center text-[10px] leading-relaxed text-gray-400">
                  {t(
                    'Tip: On mobile, tap "WeChat" or "Send Snapshot" to send the PNG directly. On PC, it copies the HD image — just press Ctrl+V in WeChat or WhatsApp.',
                    '提示：手机端点击「微信发图」或「直接发送高清图」可直接唤起系统分享发图；电脑端会自动复制高清图片，在微信/WhatsApp 按 Ctrl+V 即可发送。'
                  )}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
