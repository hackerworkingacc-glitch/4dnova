import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Share2,
  Copy,
  Check,
  X as CloseIcon,
  Download,
  Image as ImageIcon,
  Loader2,
  Send,
  BookmarkPlus
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';

export interface ShareMenuButtonProps {
  title: string;
  text: string;
  url?: string;
  captureRef?: React.RefObject<HTMLElement | null>;
  fileName?: string;
  variant?: 'card-light' | 'card-dark' | 'pill';
  className?: string;
  saveToNote?: {
    num: string;
    note?: string;
  };
}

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
  className = '',
  saveToNote
}) => {
  const { isZh, t, toPath } = useLanguage();
  const { createNote } = useNotes();
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'none' | 'info'; msg: string }>({
    kind: 'none',
    msg: ''
  });
  const [capturing, setCapturing] = useState(false);
  const [snapUrl, setSnapUrl] = useState<string | null>(null);
  const [snapBlob, setSnapBlob] = useState<Blob | null>(null);
  const [savedNotesMap, setSavedNotesMap] = useState<Record<string, string>>({});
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

  // Capture crisp 2x HD snapshot automatically whenever modal opens with captureRef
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

  const canShareNative = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const canShareImageFile = () => {
    const file = makePngFile();
    if (!file || !canShareNative()) return false;
    try {
      return typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    } catch {
      return false;
    }
  };

  const handleShareNative = async () => {
    if (!canShareNative()) return;
    const file = makePngFile();
    if (file && canShareImageFile()) {
      try {
        await navigator.share({
          files: [file],
          title
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.share({
        title,
        text,
        url: fullUrl
      });
    } catch {
      // User cancelled or OS declined
    }
  };

  const handleCopyImage = async () => {
    if (snapBlob) {
      const ok = await copyImageBlobSafe(snapBlob);
      if (ok) {
        flashMsg(
          t(
            'HD image copied! Paste directly into WhatsApp or WeChat.',
            '高清图片已复制！直接在 WhatsApp 或微信聊天框粘贴即可发送。'
          )
        );
        return;
      }
    }
    await copyTextSafe(combinedMessage);
    flashMsg(t('Text copied to clipboard!', '文字已复制到剪贴板！'));
  };

  const handleDownloadImage = () => {
    if (!snapUrl) return;
    const a = document.createElement('a');
    a.href = snapUrl;
    a.download = cleanFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    flashMsg(t('HD image saved to your device!', '高清图片已保存到相册/下载文件夹！'));
  };

  const handleCopyText = async () => {
    await copyTextSafe(combinedMessage);
    flashMsg(t('Copied to clipboard!', '已复制文字与链接！'));
  };

  const noteKey = saveToNote ? `${saveToNote.num}::${saveToNote.note || ''}` : '';
  const savedNoteId = noteKey ? savedNotesMap[noteKey] : undefined;

  const handleSaveNote = () => {
    if (!saveToNote) return;
    const id = createNote({ num: saveToNote.num, note: saveToNote.note || '' });
    setSavedNotesMap((prev) => ({ ...prev, [noteKey]: id }));
    flashMsg(t(`Saved ${saveToNote.num} to your 4D Notes!`, `已将 ${saveToNote.num} 保存至心水笔记！`));
  };

  const triggerCls =
    variant === 'card-dark'
      ? 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10 text-[#111827] ring-1 ring-black/15 transition hover:bg-black/20 active:scale-95'
      : variant === 'pill'
        ? 'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs font-bold whitespace-nowrap text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6] sm:text-sm'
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
        title={saveToNote ? t('Share or Save to Notes', '分享或保存到笔记') : t('Share / Save Image', '分享或保存图片')}
        aria-label={t(`Share ${title}`, `分享 ${title}`)}
        className={`${triggerCls} ${className}`}
      >
        <Share2 className={variant === 'pill' ? 'h-3.5 w-3.5 shrink-0 text-[#9A7020]' : 'h-4 w-4'} />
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
                  <div className="text-xs font-bold tracking-[0.12em] text-[#E6B958] uppercase">
                    {saveToNote
                      ? t('Share & Save', '分享与保存')
                      : captureRef
                        ? t('Share Snapshot', '分享图片与文字')
                        : t('Quick Share', '快捷分享')}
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

              <div className="space-y-3.5 p-4 sm:p-5">
                {/* HD Card Snapshot Preview & Direct Image Actions */}
                {captureRef && (
                  <div className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-[#F7F5F0] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6B5B3E]">
                        <ImageIcon className="h-3.5 w-3.5 text-[#C89B3C]" />
                        <span>{t('HD Snapshot', '高清截图')}</span>
                      </span>
                      {snapUrl && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                          PNG · 2× HD
                        </span>
                      )}
                    </div>

                    {capturing ? (
                      <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl bg-white/70 text-xs font-semibold text-[#6B7280]">
                        <Loader2 className="h-5 w-5 animate-spin text-[#C89B3C]" />
                        <span>{t('Generating HD Snapshot...', '正在生成高清图片...')}</span>
                      </div>
                    ) : snapUrl ? (
                      <div className="flex justify-center">
                        <img
                          src={snapUrl}
                          alt={`${title} snapshot`}
                          className="max-h-52 w-auto rounded-xl border border-[#E5DFD2] object-contain shadow-sm"
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl bg-white p-3 text-center text-xs text-[#6B7280]">
                        {t('Snapshot unavailable — copy or share text below', '暂无法生成截图，可下方直接复制或分享文字')}
                      </div>
                    )}

                    {snapUrl && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyImage()}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0F1218] px-3 text-xs font-bold text-[#F0CB75] shadow-xs transition hover:bg-[#1E2433] sm:text-sm"
                        >
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                          <span>{t('Copy Image', '复制图片')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadImage}
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-[#FBF5E6] px-3 text-xs font-bold text-[#4A3C22] transition hover:bg-[#F3E6C4] sm:text-sm"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" />
                          <span>{t('Save Image', '保存图片')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Feedback Toast */}
                {feedback.kind === 'info' && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-emerald-800">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{feedback.msg}</span>
                  </div>
                )}

                {/* Clean Zero-Login Action Stack */}
                <div className="space-y-2.5">
                  {saveToNote && (
                    savedNoteId ? (
                      <Link
                        to={toPath(`/notes?id=${savedNoteId}`)}
                        onClick={() => setOpen(false)}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100"
                      >
                        <Check className="h-4 w-4 shrink-0" />
                        <span>{t('Saved · View in 4D Notes', '已保存 · 去心水笔记查看')}</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSaveNote}
                        className="btn-tactile flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#C89B3C] bg-[#FBF5E6] px-4 text-sm font-extrabold text-[#4A3C22] transition hover:bg-[#F3E6C4]"
                      >
                        <BookmarkPlus className="h-4 w-4 shrink-0 text-[#9A7020]" />
                        <span>{t('Save to Notes', '保存到笔记')}</span>
                      </button>
                    )
                  )}

                  {canShareNative() && (
                    <button
                      type="button"
                      onClick={() => void handleShareNative()}
                      className="btn-tactile flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C89B3C] to-[#E6B958] px-4 text-sm font-extrabold text-[#0F1218] shadow-xs transition hover:brightness-105"
                    >
                      <Send className="h-4 w-4 shrink-0" />
                      <span>
                        {t(
                          'Share via Phone Apps (WhatsApp / WeChat)',
                          '调用手机应用分享（WhatsApp / 微信）'
                        )}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyText()}
                    className="btn-tactile flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-4 text-sm font-bold text-[#111827] transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]"
                  >
                    <Copy className="h-4 w-4 shrink-0 text-[#6B7280]" />
                    <span>{captureRef ? t('Copy Result Text', '复制文字内容') : t('Copy Text & Link', '复制文字与链接')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
