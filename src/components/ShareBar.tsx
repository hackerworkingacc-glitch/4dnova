import React, { useState } from 'react';
import { Share2, Copy, Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface ShareBarProps {
  title: string;
  text: string;
  url?: string;
  className?: string;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.97.57 3.89 1.65 5.53L2 22l4.61-1.62A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm5.83 14.17c-.25.7-1.45 1.33-2.01 1.42-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5.01-4.38-5.16-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38h.59c.19 0 .44-.07.69.53.25.6.86 2.1.94 2.25.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.46.53-.15.15-.31.32-.13.62.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.08.13.08.73-.17 1.43Z" />
  </svg>
);

const TelegramIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.93 4.66c.24-1-.35-1.4-1.08-1.12L2.88 10.46c-1.22.49-1.21 1.17-.22 1.48l4.61 1.44 10.67-6.73c.5-.31.96-.14.59.19l-8.64 7.8-.32 4.78c.47 0 .68-.22.94-.47l2.26-2.2 4.71 3.48c.87.48 1.49.23 1.7-.8l3.08-14.54-.33-.23Z" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 21.5v-8.2h2.76l.41-3.2H13.5V8.05c0-.93.26-1.56 1.59-1.56h1.7V3.63c-.29-.04-1.3-.13-2.48-.13-2.45 0-4.13 1.5-4.13 4.25v2.35H7.4v3.2h2.78v8.2h3.32Z" />
  </svg>
);

const XIcon: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.11l11.97 15.64Z" />
  </svg>
);

export const ShareBar: React.FC<ShareBarProps> = ({ title, text, url, className = '' }) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const getShareUrl = () => {
    if (url) return url;
    if (typeof window !== 'undefined') return window.location.href;
    return 'https://dresults-4f6ef.web.app/';
  };

  const fullUrl = getShareUrl();
  const combinedMessage = `${text}\n${fullUrl}`;

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(combinedMessage);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = combinedMessage;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: fullUrl });
        return;
      } catch {
        // User dismissed or unsupported context -> fall back to copy
      }
    }
    await copyToClipboard();
  };

  const waHref = `https://wa.me/?text=${encodeURIComponent(combinedMessage)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(fullUrl)}&text=${encodeURIComponent(text)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}&quote=${encodeURIComponent(text)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(fullUrl)}`;

  const btnBase =
    'inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-2xs transition active:scale-[0.98] whitespace-nowrap';

  return (
    <div
      className={`rounded-2xl border border-[#E5DFD2] bg-white px-3.5 py-2.5 shadow-[0_2px_12px_-4px_rgba(17,24,39,0.06)] ${className}`}
      aria-label={t('Share this page', '分享此页面')}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <span className="shrink-0 text-[11px] font-extrabold tracking-[0.12em] text-[#8C6218] uppercase">
          {t('Share', '一键分享')}
        </span>

        <div className="grid flex-1 grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className={`${btnBase} bg-[#2563EB] hover:bg-[#1D4ED8]`}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{t('Share', '分享')}</span>
          </button>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btnBase} bg-[#22C55E] hover:bg-[#16A34A]`}
          >
            <WhatsAppIcon className="h-4 w-4" />
            <span>WhatsApp</span>
          </a>

          <a
            href={tgHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btnBase} bg-[#229ED9] hover:bg-[#1B8BC0]`}
          >
            <TelegramIcon className="h-4 w-4" />
            <span>Telegram</span>
          </a>

          <a
            href={fbHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btnBase} bg-[#1877F2] hover:bg-[#1465D1]`}
          >
            <FacebookIcon className="h-4 w-4" />
            <span>Facebook</span>
          </a>

          <a
            href={xHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btnBase} bg-[#0F1218] hover:bg-[#232A3B]`}
          >
            <XIcon className="h-3.5 w-3.5" />
            <span>X</span>
          </a>

          <button
            type="button"
            onClick={() => void copyToClipboard()}
            className={`${btnBase} ${
              copied ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-[#4B5563] hover:bg-[#374151]'
            }`}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t('Copied!', '已复制') : t('Copy', '复制')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
