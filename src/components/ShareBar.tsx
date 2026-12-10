import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Share2,
  Copy,
  Check,
  X as CloseIcon,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';

export interface ShareMenuButtonProps {
  title: string;
  text: string;
  url?: string;
  variant?: 'card-light' | 'card-dark' | 'pill';
  className?: string;
  saveToNote?: {
    num: string;
    note?: string;
  };
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.97.57 3.89 1.65 5.53L2 22l4.61-1.62A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm5.83 14.17c-.25.7-1.45 1.33-2.01 1.42-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5.01-4.38-5.16-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38h.59c.19 0 .44-.07.69.53.25.6.86 2.1.94 2.25.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.46.53-.15.15-.31.32-.13.62.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.08.13.08.73-.17 1.43Z" />
  </svg>
);

const WeChatIcon: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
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

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 21.5v-8.2h2.76l.41-3.2H13.5V8.05c0-.93.26-1.56 1.59-1.56h1.7V3.63c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25v2.35H7.4v3.2h2.78v8.2h3.32Z" />
  </svg>
);

const XIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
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

export const ShareMenuButton: React.FC<ShareMenuButtonProps> = ({
  title,
  text,
  url,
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
  const [savedNotesMap, setSavedNotesMap] = useState<Record<string, string>>({});
  const [urlCopied, setUrlCopied] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const socialRowRef = useRef<HTMLDivElement>(null);
  const flashTimerRef = useRef<number | null>(null);
  const urlCopiedTimerRef = useRef<number | null>(null);

  const syncScrollArrows = () => {
    const el = socialRowRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(syncScrollArrows);
    window.addEventListener('resize', syncScrollArrows);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncScrollArrows);
    };
  }, [open, saveToNote]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (urlCopiedTimerRef.current) window.clearTimeout(urlCopiedTimerRef.current);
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

  const fullUrl =
    url || (typeof window !== 'undefined' ? window.location.href : 'https://dresults-4f6ef.web.app/');
  const combinedMessage = `${text}\n${fullUrl}`;

  const flashMsg = (msg: string, durationMs = 3800) => {
    setFeedback({ kind: 'info', msg });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFeedback({ kind: 'none', msg: '' }), durationMs);
  };

  const canShareNative = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleShareNative = async (): Promise<boolean> => {
    if (!canShareNative()) return false;
    try {
      await navigator.share({
        title,
        text: shareSummaryText,
        url: fullUrl
      });
      return true;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return true;
      return false;
    }
  };

  const handleWeChat = async () => {
    if (await handleShareNative()) return;
    await copyTextSafe(combinedMessage);
    flashMsg(
      t(
        'Content copied! Open WeChat and paste into any chat or group.',
        '内容已复制！打开微信直接粘贴发给好友或群组即可。'
      ),
      4200
    );
  };

  const handleCopyText = async () => {
    await copyTextSafe(combinedMessage);
    flashMsg(t('Full text & link copied!', '完整文字与链接已复制！'));
  };

  const handleCopyUrl = async () => {
    await copyTextSafe(fullUrl);
    setUrlCopied(true);
    if (urlCopiedTimerRef.current) window.clearTimeout(urlCopiedTimerRef.current);
    urlCopiedTimerRef.current = window.setTimeout(() => setUrlCopied(false), 2000);
    flashMsg(t('Link copied to clipboard!', '链接已复制到剪贴板！'), 2400);
  };

  const isMobileTouch =
    typeof window !== 'undefined' &&
    (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));

  // Keep link share concise (first line or brand title) so WhatsApp/Telegram shows the full 23-number OG card cleanly
  const firstLine = (text || '').split('\n')[0].trim();
  const shareSummaryText = firstLine || (isZh ? `4D星耀 · ${title}` : `4DNova · ${title}`);

  const waPayload = `${shareSummaryText}\n\n${fullUrl}`;
  const waHref = isMobileTouch
    ? `whatsapp://send?text=${encodeURIComponent(waPayload)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(waPayload)}`;
  const tgHref = isMobileTouch
    ? `tg://msg_url?url=${encodeURIComponent(fullUrl)}&text=${encodeURIComponent(shareSummaryText)}`
    : `https://t.me/share/url?url=${encodeURIComponent(fullUrl)}&text=${encodeURIComponent(shareSummaryText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}&quote=${encodeURIComponent(shareSummaryText)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareSummaryText)}&url=${encodeURIComponent(fullUrl)}`;

  const handlePlatformClick = (platform: 'whatsapp' | 'telegram' | 'facebook' | 'x') => {
    if (!isMobileTouch && (platform === 'whatsapp' || platform === 'telegram')) {
      void copyTextSafe(combinedMessage);
    }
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
        onClick={(e) => {
          e.stopPropagation();
          setFeedback({ kind: 'none', msg: '' });
          setOpen(true);
        }}
        title={saveToNote ? t('Share or Save to Notes', '分享或保存到笔记') : t('Share', '分享')}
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
              className="max-h-[86dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E5DFD2] bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EFECE4] bg-[#0F1218] px-5 py-3.5 text-white">
                <div className="min-w-0">
                  <div className="text-xs font-bold tracking-[0.12em] text-[#E6B958] uppercase">
                    {saveToNote ? t('Share & Save to Notes', '分享与保存到笔记') : t('Share', '分享')}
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

              <div className="space-y-4 p-4 sm:p-5">
                {/* Feedback Toast */}
                {feedback.kind === 'info' && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed font-semibold text-emerald-800">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{feedback.msg}</span>
                  </div>
                )}

                {/* YouTube-style Clean Horizontal Circular Social Icons Row */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-sm font-bold text-[#111827]">
                      {t('Share', '分享')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText()}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#9A7020] hover:underline"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t('Copy Result Text', '复制文字内容')}</span>
                    </button>
                  </div>

                  <div className="relative">
                    <div
                      ref={socialRowRef}
                      onScroll={syncScrollArrows}
                      className="flex items-start gap-4 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {saveToNote && (
                        savedNoteId ? (
                          <Link
                            to={toPath(`/notes?id=${savedNoteId}`)}
                            onClick={() => setOpen(false)}
                            className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                          >
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#059669] text-white shadow-sm">
                              <Check className="h-6 w-6" />
                            </span>
                            <span className="text-xs font-semibold whitespace-nowrap text-emerald-700">
                              {t('Saved ↗', '已存·查看')}
                            </span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSaveNote}
                            className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                          >
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FBF5E6] text-[#9A7020] ring-1 ring-[#C89B3C]/60 shadow-sm">
                              <BookmarkPlus className="h-6 w-6" />
                            </span>
                            <span className="text-xs font-medium whitespace-nowrap text-[#111827]">
                              {t('Notes', '存笔记')}
                            </span>
                          </button>
                        )
                      )}

                      <a
                        href={waHref}
                        target={isMobileTouch ? undefined : '_blank'}
                        rel={isMobileTouch ? undefined : 'noopener noreferrer'}
                        onClick={() => handlePlatformClick('whatsapp')}
                        className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-sm">
                          <WhatsAppIcon />
                        </span>
                        <span className="text-xs font-medium text-[#111827]">WhatsApp</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => void handleWeChat()}
                        className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#07C160] text-white shadow-sm">
                          <WeChatIcon />
                        </span>
                        <span className="text-xs font-medium text-[#111827]">{t('WeChat', '微信')}</span>
                      </button>

                      <a
                        href={fbHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handlePlatformClick('facebook')}
                        className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-sm">
                          <FacebookIcon />
                        </span>
                        <span className="text-xs font-medium text-[#111827]">Facebook</span>
                      </a>

                      <a
                        href={xHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handlePlatformClick('x')}
                        className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0F1218] text-white shadow-sm">
                          <XIcon />
                        </span>
                        <span className="text-xs font-medium text-[#111827]">X</span>
                      </a>

                      <a
                        href={tgHref}
                        target={isMobileTouch ? undefined : '_blank'}
                        rel={isMobileTouch ? undefined : 'noopener noreferrer'}
                        onClick={() => handlePlatformClick('telegram')}
                        className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#229ED9] text-white shadow-sm">
                          <TelegramIcon />
                        </span>
                        <span className="text-xs font-medium text-[#111827]">Telegram</span>
                      </a>

                      {canShareNative() && (
                        <button
                          type="button"
                          onClick={() => void handleShareNative()}
                          className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-90 active:scale-95"
                        >
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F1EDE4] text-[#111827] ring-1 ring-[#E5DFD2] shadow-sm">
                            <Share2 className="h-5 w-5" />
                          </span>
                          <span className="text-xs font-medium text-[#111827]">{t('More', '更多')}</span>
                        </button>
                      )}
                    </div>

                    {canScrollLeft && (
                      <button
                        type="button"
                        onClick={() => {
                          socialRowRef.current?.scrollBy({ left: -160, behavior: 'smooth' });
                        }}
                        aria-label={t('Scroll left', '向左滚动')}
                        className="absolute top-2.5 left-0 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5DFD2] bg-white/95 text-[#374151] shadow-md transition hover:bg-[#FAF8F4]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                    )}

                    {canScrollRight && (
                      <button
                        type="button"
                        onClick={() => {
                          socialRowRef.current?.scrollBy({ left: 160, behavior: 'smooth' });
                        }}
                        aria-label={t('Scroll right', '查看更多分享平台')}
                        className="absolute top-2.5 right-0 flex h-8 w-8 items-center justify-center rounded-full border border-[#E5DFD2] bg-white/95 text-[#374151] shadow-md transition hover:bg-[#FAF8F4]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* YouTube-style Link Copy Box */}
                <div className="flex items-center gap-2 rounded-full border border-[#E5DFD2] bg-[#FAF8F4] py-1.5 pr-1.5 pl-4">
                  <input
                    type="text"
                    readOnly
                    value={fullUrl}
                    aria-label={t('Share link', '分享链接')}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#374151] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="shrink-0 rounded-full bg-[#0F1218] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#1E2433] sm:text-sm"
                  >
                    {urlCopied ? t('Copied', '已复制') : t('Copy', '复制')}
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
