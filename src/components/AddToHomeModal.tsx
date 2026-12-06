import React, { useState, useEffect } from 'react';
import {
  X,
  Smartphone,
  Share,
  PlusSquare,
  MoreVertical,
  Download,
  CheckCircle2,
  Compass,
  Chrome
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AddToHomeModalProps {
  open: boolean;
  onClose: () => void;
}

const NovaMiniAppIcon: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => (
  <div
    className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-[#1C2230] to-[#0B0E14] ring-1 ring-[#C89B3C]/60 shadow-md ${
      size === 'sm' ? 'h-9 w-9' : 'h-12 w-12'
    }`}
  >
    <svg viewBox="0 0 36 36" className={size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'} fill="none">
      <defs>
        <linearGradient id="atohGold" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBE6A2" />
          <stop offset="50%" stopColor="#C89B3C" />
          <stop offset="100%" stopColor="#9A6E1C" />
        </linearGradient>
      </defs>
      <path d="M18 2L21.9 14.1L34 18L21.9 21.9L18 34L14.1 21.9L2 18L14.1 14.1L18 2Z" fill="url(#atohGold)" />
      <circle cx="18" cy="18" r="2.8" fill="#0F1218" />
    </svg>
  </div>
);

export const AddToHomeModal: React.FC<AddToHomeModalProps> = ({ open, onClose }) => {
  const { t } = useLanguage();
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (!open) return null;

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setDeferredPrompt(null);
  };

  const host = typeof window !== 'undefined' ? window.location.host : 'dresults-4f6ef.web.app';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#C89B3C]/25 bg-[#0F1218] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-[#E6B958]" />
            <h3 className="text-base font-bold">
              {t('Install 4DNova App to Home Screen', '将 4DNova 添加到手机主屏幕')}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Platform Toggle + Optional Native 1-Click Install */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD2] bg-[#F7F5F0] px-5 py-3">
          <div className="inline-flex rounded-full border border-[#E5DFD2] bg-white p-1">
            <button
              onClick={() => setPlatform('ios')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                platform === 'ios' ? 'bg-[#0F1218] text-[#E6B958]' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>iPhone / Safari (iOS)</span>
            </button>
            <button
              onClick={() => setPlatform('android')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                platform === 'android' ? 'bg-[#0F1218] text-[#E6B958]' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Chrome className="h-3.5 w-3.5" />
              <span>Android / Chrome</span>
            </button>
          </div>

          {deferredPrompt && !installed && (
            <button
              onClick={() => void handleNativeInstall()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C89B3C] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#B38629]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('Install Now', '立即一键安装')}</span>
            </button>
          )}
          {installed && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#10B981]">
              <CheckCircle2 className="h-4 w-4" />
              {t('Installed!', '已安装成功！')}
            </span>
          )}
        </div>

        {/* Original 4DNova Interactive Visual Walkthrough */}
        <div className="overflow-y-auto p-5 space-y-5">
          <p className="text-sm text-[#4B5563]">
            {platform === 'ios'
              ? t(
                  'Add 4DNova to your iPhone Home Screen via Safari for instant full-screen live 4D results with zero app-store download.',
                  '在 Safari 浏览器中将 4DNova 添加到 iPhone 主屏幕，无需下载应用商店即可一键全屏查看实时万字成绩。'
                )
              : t(
                  'Install 4DNova on Android Chrome for an app-like experience, faster draw loading, and one-tap home screen access.',
                  '在 Android Chrome 浏览器中安装 4DNova，享受原生 App 般流畅体验与桌面一键直达。'
                )}
          </p>

          {platform === 'ios' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* iOS Step 1 */}
              <div className="flex flex-col rounded-2xl border border-[#E5DFD2] bg-[#FAF8F4] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1218] text-xs font-bold text-[#E6B958]">
                    1
                  </span>
                  <span className="text-xs font-bold text-[#111827]">{t('Tap Share in Safari', '点击底部分享图标')}</span>
                </div>
                <div className="mt-2 flex flex-1 flex-col justify-between overflow-hidden rounded-xl border border-[#E5DFD2] bg-white p-3">
                  <div className="rounded-lg bg-[#0F1218] px-2.5 py-2 text-center">
                    <span className="text-xs font-extrabold text-[#E6B958]">4D</span>
                    <span className="text-xs font-extrabold text-white">Nova</span>
                  </div>
                  <div className="my-3 rounded-md bg-[#F7F5F0] px-2 py-1 text-center font-mono-num text-[10px] text-gray-500 truncate">
                    {host}
                  </div>
                  <div className="flex items-center justify-around border-t border-[#EFECE4] pt-2 text-gray-400">
                    <span className="text-xs">‹</span>
                    <span className="text-xs">›</span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBF5E6] text-[#9A7020] ring-2 ring-[#C89B3C]">
                      <Share className="h-4 w-4" />
                    </span>
                    <span className="text-xs">☐</span>
                  </div>
                </div>
              </div>

              {/* iOS Step 2 */}
              <div className="flex flex-col rounded-2xl border border-[#E5DFD2] bg-[#FAF8F4] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1218] text-xs font-bold text-[#E6B958]">
                    2
                  </span>
                  <span className="text-xs font-bold text-[#111827]">{t('Add to Home Screen', '选择添加到主屏幕')}</span>
                </div>
                <div className="mt-2 flex flex-1 flex-col justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white p-3">
                  <div className="rounded-lg bg-[#F7F5F0] px-3 py-1.5 text-[11px] text-gray-400">
                    {t('Copy Link', '拷贝链接')}
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-[#FBF5E6] px-3 py-2 text-xs font-bold text-[#4A3C22] ring-2 ring-[#C89B3C]">
                    <span>{t('Add to Home Screen', '添加到主屏幕')}</span>
                    <PlusSquare className="h-4 w-4 text-[#9A7020]" />
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] px-3 py-1.5 text-[11px] text-gray-400">
                    {t('Add Bookmark', '添加书签')}
                  </div>
                </div>
              </div>

              {/* iOS Step 3 */}
              <div className="flex flex-col rounded-2xl border border-[#E5DFD2] bg-[#FAF8F4] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1218] text-xs font-bold text-[#E6B958]">
                    3
                  </span>
                  <span className="text-xs font-bold text-[#111827]">{t('Tap "Add" to Finish', '点击右上角“添加”')}</span>
                </div>
                <div className="mt-2 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white p-3 text-center">
                  <NovaMiniAppIcon />
                  <div className="text-xs font-extrabold text-[#111827]">4DNova</div>
                  <div className="font-mono-num text-[10px] text-gray-400 truncate max-w-full">{host}</div>
                  <span className="mt-1 rounded-full bg-[#0F1218] px-3 py-1 text-[10px] font-bold text-[#E6B958]">
                    {t('Ready on Home Screen', '已就绪')}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Android Step 1 */}
              <div className="flex flex-col rounded-2xl border border-[#E5DFD2] bg-[#FAF8F4] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1218] text-xs font-bold text-[#E6B958]">
                    1
                  </span>
                  <span className="text-xs font-bold text-[#111827]">{t('Open Chrome Menu', '点击右上角菜单')}</span>
                </div>
                <div className="mt-2 flex flex-1 flex-col justify-between rounded-xl border border-[#E5DFD2] bg-white p-3">
                  <div className="flex items-center justify-between rounded-lg bg-[#F7F5F0] px-2.5 py-1.5">
                    <span className="font-mono-num text-[10px] text-gray-600 truncate">{host}</span>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FBF5E6] text-[#9A7020] ring-2 ring-[#C89B3C]">
                      <MoreVertical className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-3 rounded-lg bg-[#0F1218] px-3 py-3 text-center">
                    <span className="text-xs font-extrabold text-[#E6B958]">4D</span>
                    <span className="text-xs font-extrabold text-white">Nova</span>
                  </div>
                </div>
              </div>

              {/* Android Step 2 */}
              <div className="flex flex-col rounded-2xl border border-[#E5DFD2] bg-[#FAF8F4] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1218] text-xs font-bold text-[#E6B958]">
                    2
                  </span>
                  <span className="text-xs font-bold text-[#111827]">{t('Tap Install App', '点击安装应用')}</span>
                </div>
                <div className="mt-2 flex flex-1 flex-col justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white p-3">
                  <div className="rounded-lg bg-[#F7F5F0] px-3 py-1.5 text-[11px] text-gray-400">
                    {t('Share...', '分享...')}
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-[#FBF5E6] px-3 py-2 text-xs font-bold text-[#4A3C22] ring-2 ring-[#C89B3C]">
                    <span>{t('Add to Home screen', '添加到主屏幕')}</span>
                    <Download className="h-4 w-4 text-[#9A7020]" />
                  </div>
                  <div className="rounded-lg bg-[#F7F5F0] px-3 py-1.5 text-[11px] text-gray-400">
                    {t('Desktop site', '桌面版网站')}
                  </div>
                </div>
              </div>

              {/* Android Step 3 */}
              <div className="flex flex-col rounded-2xl border border-[#E5DFD2] bg-[#FAF8F4] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F1218] text-xs font-bold text-[#E6B958]">
                    3
                  </span>
                  <span className="text-xs font-bold text-[#111827]">{t('Confirm Install', '确认添加即可')}</span>
                </div>
                <div className="mt-2 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white p-3 text-center">
                  <NovaMiniAppIcon />
                  <div className="text-xs font-extrabold text-[#111827]">4DNova</div>
                  <div className="text-[10px] text-gray-500">{t('One-tap live 4D access', '桌面一键看开彩')}</div>
                  <span className="mt-1 rounded-full bg-[#C89B3C] px-3 py-1 text-[10px] font-bold text-white">
                    {t('Add / Install', '添加 / 安装')}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[#E5DFD2] bg-[#FAF8F4] px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg bg-[#0F1218] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#1E2430]"
          >
            {t('Done', '完成')}
          </button>
        </div>
      </div>
    </div>
  );
};
