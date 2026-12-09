import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  ArrowRight,
  ChevronLeft,
  Smartphone,
  RefreshCw,
  FolderSearch
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';
import { formatRestoreToken } from '../utils/vaultCrypto';
import { decodeQrFromImageFile, generateQrDataUrl } from '../utils/qrRecovery';

export type BackupModalMode = 'prompt' | 'guide' | 'restore';

interface NotebookBackupModalProps {
  open: boolean;
  initialMode?: BackupModalMode;
  onClose: () => void;
}

export const NotebookBackupModal: React.FC<NotebookBackupModalProps> = ({
  open,
  initialMode = 'prompt',
  onClose
}) => {
  const { t, toPath } = useLanguage();
  const {
    meta,
    ensureVaultCreated,
    markBackupAcked,
    restoreFromToken,
    linkGoogle,
    unlinkGoogle
  } = useNotes();

  const [mode, setMode] = useState<BackupModalMode>(initialMode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [vaultToken, setVaultToken] = useState<string>('');
  const [loadingCard, setLoadingCard] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setStatusMsg(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || mode !== 'guide') return;
    let active = true;
    setLoadingCard(true);
    setStatusMsg(null);

    (async () => {
      try {
        const creds = await ensureVaultCreated();
        if (!active) return;
        const token = formatRestoreToken(creds.vaultId, creds.vaultKeyB64);
        const restoreUrl = `${window.location.origin}${toPath('/notes')}#restore=${token}`;
        const qr = await generateQrDataUrl(restoreUrl);
        if (!active) return;
        setVaultToken(token);
        setQrDataUrl(qr);
      } catch {
        if (active) {
          setStatusMsg({
            type: 'err',
            text: t(
              'Unable to reach cloud backup right now. Please check your internet connection and try again.',
              '暂时无法连接云端备份，请检查网络后再试（本机笔记已安全保存）。'
            )
          });
        }
      } finally {
        if (active) setLoadingCard(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open, mode, ensureVaultCreated, toPath, t]);

  if (!open) return null;

  const handleSaveCard = async () => {
    if (!cardRef.current || savingImage) return;
    setSavingImage(true);
    setStatusMsg(null);
    try {
      const { toBlob } = await import('html-to-image');
      const blob = await toBlob(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        skipFonts: true,
        backgroundColor: '#FFFFFF'
      });
      if (!blob) throw new Error('Image export returned empty');

      const fileName = '4dnova-notes-recovery-card.png';
      const file = new File([blob], fileName, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: t('4DNova 4D Notebook Recovery Card', '星耀万字 · 4D笔记本恢复卡')
          });
        } catch (shareErr: unknown) {
          if ((shareErr as { name?: string })?.name === 'AbortError') {
            setSavingImage(false);
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }

      await markBackupAcked();
      setStatusMsg({
        type: 'ok',
        text: t(
          'Saved! Future notes will auto-sync — you never need to save a second card.',
          '已保存！以后新写的笔记都会自动同步，无需再存第二张图。'
        )
      });
    } catch {
      setStatusMsg({
        type: 'err',
        text: t(
          'Could not save automatically. You can take a screenshot of the card above, then tap "I already took a screenshot".',
          '自动保存失败时，请直接用手机截屏这张二维码图，再点下方“我已自己截图保存”。'
        )
      });
    } finally {
      setSavingImage(false);
    }
  };

  const handleAckScreenshot = async () => {
    await markBackupAcked();
    onClose();
  };

  const handleCopyCode = async () => {
    if (!vaultToken) return;
    try {
      await navigator.clipboard.writeText(vaultToken);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleAlbumFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoring(true);
    setStatusMsg(null);
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setStatusMsg({
          type: 'err',
          text: t(
            'No recovery QR found in this photo. Please select your 4DNova Recovery Card photo or paste your code below.',
            '未能在这张图片里找到恢复二维码，请确认选对了恢复卡图片，或在下方粘贴备用恢复码。'
          )
        });
        return;
      }
      const count = await restoreFromToken(decoded);
      setStatusMsg({
        type: 'ok',
        text: t(
          `Restored ${count} notes! Future updates will stay synced.`,
          `已成功找回 ${count} 条笔记，并恢复自动同步。`
        )
      });
    } catch (err: unknown) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error && err.message
            ? err.message
            : t('Failed to restore notes.', '恢复笔记失败，请检查恢复卡。')
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleManualRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    setRestoring(true);
    setStatusMsg(null);
    try {
      const count = await restoreFromToken(manualInput);
      setManualInput('');
      setStatusMsg({
        type: 'ok',
        text: t(
          `Restored ${count} notes! Future updates will stay synced.`,
          `已成功找回 ${count} 条笔记，并恢复自动同步。`
        )
      });
    } catch (err: unknown) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error && err.message
            ? err.message
            : t('Invalid recovery code.', '无效的恢复代码，请检查后重试。')
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleGoogleConnect = async () => {
    setGoogleBusy(true);
    setStatusMsg(null);
    try {
      await linkGoogle();
      setStatusMsg({
        type: 'ok',
        text: t('Google account linked! Your notes are safely backed up.', '已绑定 Google 账号！笔记已安全同步到云端。')
      });
    } catch {
      setStatusMsg({
        type: 'err',
        text: t(
          'Google sign-in was cancelled or unavailable. You can choose "Other" to save a Recovery Card instead.',
          'Google 登录已取消或暂不可用，你可以选择「其他方式」保存恢复卡，一样不会丢。'
        )
      });
    } finally {
      setGoogleBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E5DFD2] bg-[#F7F5F0] p-4 shadow-2xl sm:p-5">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            {mode === 'guide' && (
              <button
                type="button"
                onClick={() => {
                  setMode('prompt');
                  setStatusMsg(null);
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E5DFD2] bg-white text-[#374151] hover:text-[#111827]"
                aria-label={t('Back', '返回')}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <ShieldCheck className="h-5 w-5 text-[#9A7020]" />
            <h2 className="text-base font-extrabold text-[#111827]">
              {mode === 'prompt'
                ? t('Keep Your Notes Safe', '保存笔记，防止丢失')
                : mode === 'guide'
                  ? t('Save Without Google (3 Easy Steps)', '免账号防丢 · 手把手 3 步指南')
                  : t('Restore Old Notes', '找回旧笔记')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#E5DFD2] bg-white text-[#6B7280] hover:text-[#111827]"
            aria-label={t('Close', '关闭')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {statusMsg && (
          <div
            className={`mb-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium sm:text-sm ${
              statusMsg.type === 'ok'
                ? 'border-[#C89B3C]/50 bg-[#FBF5E6] text-[#4A3C22]'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {statusMsg.type === 'ok' ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7020]" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Mode 1: Calm 3-Option Prompt after saving first note */}
        {mode === 'prompt' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#E5DFD2] bg-white p-4 text-xs leading-relaxed text-[#374151] sm:text-sm">
              {t(
                'Your first note is saved on this phone! To make sure you never lose your numbers if you clear your browser or switch phones, pick one option:',
                '你的第一条心水笔记已保存！为了防止以后换手机或清理手机缓存把记录弄丢，建议选一种方式备份：'
              )}
            </div>

            {meta.google ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C89B3C]/40 bg-[#FBF5E6] px-3.5 py-3 text-xs">
                <span className="truncate font-bold text-[#4A3C22]">
                  {t('Linked:', '已绑定：')} {meta.google.email || t('Google Account', 'Google 账号')}
                </span>
                <button
                  type="button"
                  onClick={() => void unlinkGoogle()}
                  className="shrink-0 font-bold text-red-700 hover:underline"
                >
                  {t('Disconnect', '解除绑定')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleConnect()}
                disabled={googleBusy}
                className="flex h-11 w-full items-center justify-between rounded-xl bg-[#0F1218] px-4 text-sm font-bold text-[#F0CB75] transition hover:bg-[#1E2433] disabled:opacity-50"
              >
                <span>
                  {googleBusy
                    ? t('Connecting Google...', '正在连接 Google...')
                    : t('Sign in with Google', '用 Google 账号一键保存')}
                </span>
                {googleBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMode('guide')}
              className="flex w-full items-center justify-between rounded-xl border border-[#C89B3C] bg-white px-4 py-3 text-left transition hover:bg-[#FBF5E6]/60"
            >
              <div>
                <div className="text-sm font-extrabold text-[#111827]">
                  {t('Other (No Google Account)', '其他方式（没有 Google 账号点这里）')}
                </div>
                <div className="mt-0.5 text-xs text-[#6B7280]">
                  {t(
                    'Step-by-step picture guide to save a 1-time QR card',
                    '图文手把手教程：存一张恢复卡到相册即可'
                  )}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#9A7020]" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-full items-center justify-center rounded-xl border border-[#E5DFD2] bg-white text-xs font-bold text-[#4B5563] transition hover:bg-[#FAF8F4] sm:text-sm"
            >
              {t('Maybe Later', '以后再说')}
            </button>
          </div>
        )}

        {/* Mode 2: Illustrated Step-by-Step Guide (Other / No Google) */}
        {mode === 'guide' && (
          <div className="space-y-3.5">
            {/* Step 1: Save Card */}
            <div className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5 sm:p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F1218] text-xs font-extrabold text-[#F0CB75]">
                  1
                </span>
                <div className="text-sm font-extrabold text-[#111827]">
                  {t('Save this card to your phone album once', '第 1 步：把这张恢复卡存进手机相册（只需存一次）')}
                </div>
              </div>

              <div
                ref={cardRef}
                className="my-2.5 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] p-3.5 text-center"
              >
                <div className="text-xs font-bold tracking-wider text-[#9A7020] uppercase">
                  4DNova · 星耀万字
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-[#111827]">
                  {t('Personal 4D Notebook Recovery Card', '我的心水笔记 · 专属恢复卡')}
                </div>

                <div className="my-3 flex items-center justify-center">
                  {loadingCard ? (
                    <div className="flex h-40 w-40 items-center justify-center rounded-xl border border-[#E5DFD2] bg-white">
                      <Loader2 className="h-6 w-6 animate-spin text-[#C89B3C]" />
                    </div>
                  ) : qrDataUrl ? (
                    <div className="rounded-xl border border-[#E5DFD2] bg-white p-2">
                      <img
                        src={qrDataUrl}
                        alt={t('Notebook Recovery QR', '笔记本恢复二维码')}
                        className="h-40 w-40 object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex h-40 w-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#E5DFD2] bg-white px-3 text-center text-xs text-[#6B7280]">
                      <AlertCircle className="h-6 w-6 text-[#C89B3C]" />
                      <span>{t('QR unavailable offline', '暂未连接到云端')}</span>
                    </div>
                  )}
                </div>

                <p className="rounded-lg bg-white px-2.5 py-2 text-xs leading-relaxed font-medium text-[#374151]">
                  {t(
                    'Keep this photo safe. Do not share it with others.',
                    '请将此图留在手机相册里，请勿转发给其他人。'
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSaveCard}
                disabled={loadingCard || savingImage || !qrDataUrl}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F1218] px-4 text-sm font-bold text-[#F0CB75] transition hover:bg-[#1E2433] disabled:opacity-50"
              >
                {savingImage ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{t('Save Card to Phone Album', '一键保存恢复卡到相册')}</span>
              </button>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleAckScreenshot}
                  className="text-xs font-semibold text-[#4B5563] underline-offset-2 hover:text-[#111827] hover:underline"
                >
                  {t(
                    'I already took a screenshot',
                    '我已自己截屏保存'
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  disabled={!vaultToken}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#374151] hover:bg-[#F1EDE4]"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{t('Copied', '已复制')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t('Copy Code', '复制备用码')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Step 2: Visual reassurance — no repeated saving */}
            <div className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C89B3C] text-xs font-extrabold text-white">
                  2
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-[#111827]">
                    {t('Future notes sync automatically', '第 2 步：以后记新号码自动同步，不用重存图')}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-[#374151]">
                    <span className="flex items-center gap-1.5">
                      <Smartphone className="h-4 w-4 text-[#9A7020]" />
                      <span>{t('Write / Edit Notes', '随时增改笔记')}</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#9A7020]" />
                    <span className="flex items-center gap-1.5">
                      <RefreshCw className="h-4 w-4 text-emerald-700" />
                      <span>{t('Same Card Works Always', '同一张图永久有效')}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3: How to restore later */}
            <div className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F1EDE4] text-xs font-extrabold text-[#4A3C22]">
                  3
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-[#111827]">
                    {t('Switching phones later?', '第 3 步：日后换新手机怎么找回？')}
                  </div>
                  <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-[#4B5563]">
                    <FolderSearch className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7020]" />
                    <span>
                      {t(
                        'Scroll to the bottom of the Notes page, tap "Restore from Recovery QR", and pick this photo from your album.',
                        '拉到「心水笔记」页面最下方，点击找回旧笔记链接并从相册选中这张图，全部号码 1 秒还原。'
                      )}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mode 3: Restore from Album QR (Opened from bottom "Forgot Password"-style link) */}
        {mode === 'restore' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-dashed border-[#C89B3C] bg-white p-4 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleAlbumFile(e)}
                className="hidden"
              />
              <ImagePlus className="mx-auto mb-2 h-8 w-8 text-[#C89B3C]" />
              <p className="mb-3 text-xs leading-relaxed text-[#4B5563] sm:text-sm">
                {t(
                  'Pick the Recovery Card photo saved in your phone album to restore all notes.',
                  '从手机相册选择之前保存的「星耀万字恢复卡」照片，即可直接恢复全部笔记。'
                )}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={restoring}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#C89B3C] px-4 text-sm font-bold text-white transition hover:bg-[#B38629] disabled:opacity-50"
              >
                {restoring ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                <span>{t('Choose Photo from Album', '从手机相册选择图片')}</span>
              </button>
            </div>

            <form onSubmit={(e) => void handleManualRestore(e)} className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-[#4B5563]">
                <KeyRound className="h-3.5 w-3.5 text-[#9A7020]" />
                <span>{t('Or paste backup code / link', '或粘贴备用恢复码 / 链接')}</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={t('Paste code here...', '在此粘贴代码...')}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#C89B3C] focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={restoring || !manualInput.trim()}
                  className="h-10 shrink-0 rounded-xl bg-[#0F1218] px-4 text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433] disabled:opacity-50 sm:text-sm"
                >
                  {t('Restore', '恢复')}
                </button>
              </div>
            </form>

            <div className="border-t border-[#E5DFD2] pt-3">
              <button
                type="button"
                onClick={() => void handleGoogleConnect()}
                disabled={googleBusy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white px-4 text-xs font-bold text-[#111827] transition hover:bg-[#FAF8F4] sm:text-sm"
              >
                <span>{t('Or sign in with Google to restore', '或用 Google 账号登录找回')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
