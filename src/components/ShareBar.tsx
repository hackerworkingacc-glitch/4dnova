import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Copy, Check, X as CloseIcon, Smartphone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface ShareMenuButtonProps {
  title: string;
  text: string;
  url?: string;
  /**
   * 'card-light' -> translucent white icon button for dark card headers (Damacai, Toto, SG, Sabah, etc.)
   * 'card-dark'  -> translucent dark icon button for bright yellow card headers (Magnum)
   * 'pill'       -> compact white pill button with label for toolbars (Past Results, History, Dictionary, AI Picks)
   */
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

export const ShareMenuButton: React.FC<ShareMenuButtonProps> = ({
  title,
  text,
  url,
  variant = 'card-light',
  className = ''
}) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<'none' | 'copied' | 'wechat'>('none');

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

  const handleCopy = async () => {
    await copyTextSafe(combinedMessage);
    setFeedback('copied');
    window.setTimeout(() => setFeedback('none'), 2400);
  };

  const handleWeChat = async () => {
    await copyTextSafe(combinedMessage);
    setFeedback('wechat');
    window.setTimeout(() => setFeedback('none'), 4000);
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: fullUrl });
        setOpen(false);
        return;
      } catch {
        // dismissed
      }
    }
    await handleCopy();
  };

  const waHref = `https://wa.me/?text=${encodeURIComponent(combinedMessage)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(fullUrl)}&text=${encodeURIComponent(text)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}&quote=${encodeURIComponent(text)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(fullUrl)}`;

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const triggerCls =
    variant === 'card-dark'
      ? 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10 text-[#111827] ring-1 ring-black/15 transition hover:bg-black/20 active:scale-95'
      : variant === 'pill'
        ? 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E5DFD2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111827] shadow-2xs transition hover:border-[#C89B3C] hover:bg-[#FBF5E6]'
        : 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-xs transition hover:bg-white/25 active:scale-95';

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setFeedback('none');
          setOpen(true);
        }}
        title={t('Share result', '分享成绩')}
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
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-md overflow-hidden rounded-3xl border border-[#E5DFD2] bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[#EFECE4] bg-[#0F1218] px-5 py-4 text-white">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold tracking-[0.14em] text-[#E6B958] uppercase">
                    {t('Share To Social', '分享至社交平台')}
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

              {/* Share Platform Grid (6 Platforms incl. WeChat) */}
              <div className="p-5">
                <div className="grid grid-cols-3 gap-2.5">
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3.5 text-center transition hover:border-[#25D366]/60 hover:bg-[#ECFDF5]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xs">
                      <WhatsAppIcon />
                    </span>
                    <span className="text-xs font-bold text-[#111827]">WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleWeChat()}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3.5 text-center transition hover:border-[#07C160]/60 hover:bg-[#ECFDF5]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#07C160] text-white shadow-xs">
                      <WeChatIcon />
                    </span>
                    <span className="text-xs font-bold text-[#111827]">
                      {t('WeChat', '微信')}
                    </span>
                  </button>

                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3.5 text-center transition hover:border-[#229ED9]/60 hover:bg-[#EFF8FF]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#229ED9] text-white shadow-xs">
                      <TelegramIcon />
                    </span>
                    <span className="text-xs font-bold text-[#111827]">Telegram</span>
                  </a>

                  <a
                    href={fbHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3.5 text-center transition hover:border-[#1877F2]/60 hover:bg-[#EFF6FF]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-xs">
                      <FacebookIcon />
                    </span>
                    <span className="text-xs font-bold text-[#111827]">Facebook</span>
                  </a>

                  <a
                    href={xHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3.5 text-center transition hover:border-[#0F1218]/50 hover:bg-gray-100"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0F1218] text-white shadow-xs">
                      <XIcon />
                    </span>
                    <span className="text-xs font-bold text-[#111827]">X</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] px-2 py-3.5 text-center transition hover:border-[#C89B3C]/60 hover:bg-[#FBF5E6]"
                  >
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs transition ${
                        feedback === 'copied' ? 'bg-emerald-600' : 'bg-[#4B5563]'
                      }`}
                    >
                      {feedback === 'copied' ? <Check className="h-5 w-5" /> : <Copy className="h-4 w-4" />}
                    </span>
                    <span className="text-xs font-bold text-[#111827]">
                      {feedback === 'copied' ? t('Copied!', '已复制') : t('Copy', '复制文字')}
                    </span>
                  </button>
                </div>

                {/* WeChat / Copy Toast */}
                {feedback !== 'none' && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      {feedback === 'wechat'
                        ? t(
                            'Copied! Open WeChat and paste directly into any chat or group.',
                            '已复制完整内容！打开微信即可直接粘贴发给好友或微信群。'
                          )
                        : t('Copied to clipboard!', '已复制到剪贴板！')}
                    </span>
                  </div>
                )}

                {/* Native OS Share Button (shows WeChat/WhatsApp/Messages natively on iOS & Android!) */}
                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F1218] px-4 py-2.5 text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433]"
                  >
                    <Smartphone className="h-4 w-4" />
                    <span>{t('More Apps (System Share)', '更多应用（系统分享菜单）')}</span>
                  </button>
                )}

                {/* Compact Preview of Shared Text */}
                <div className="mt-3.5 rounded-2xl border border-[#EFECE4] bg-[#FAF8F4] p-3">
                  <div className="mb-1 text-[10px] font-bold tracking-wider text-[#9A7020] uppercase">
                    {t('Message Preview', '分享内容预览')}
                  </div>
                  <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-gray-600">
                    {text}
                  </pre>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
