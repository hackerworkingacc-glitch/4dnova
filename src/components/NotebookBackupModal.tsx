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
  KeyRound
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';
import { formatRestoreToken } from '../utils/vaultCrypto';
import { decodeQrFromImageFile, generateQrDataUrl } from '../utils/qrRecovery';

interface NotebookBackupModalProps {
  open: boolean;
  initialTab?: 'backup' | 'restore';
  onClose: () => void;
}

export const NotebookBackupModal: React.FC<NotebookBackupModalProps> = ({
  open,
  initialTab = 'backup',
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

  const [tab, setTab] = useState<'backup' | 'restore'>(initialTab);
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
      setTab(initialTab);
      setStatusMsg(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || tab !== 'backup') return;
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
              'Unable to prepare cloud recovery card. Check your connection and try again.',
              '暂时无法生成云端恢复卡，请检查网络后重试。'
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
  }, [open, tab, ensureVaultCreated, toPath, t]);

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
          'Recovery card saved! Future note edits will auto-sync — no need to save again.',
          '恢复卡已保存！以后新增或修改笔记会自动同步，无需重复存图。'
        )
      });
    } catch {
      setStatusMsg({
        type: 'err',
        text: t(
          'Could not download automatically. You can take a screenshot and tap "I already took a screenshot" below.',
          '自动保存失败时，你也可以直接截屏保存此图，然后点击下方“我已截图保存”。'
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
            'No recovery QR found in this photo. Please select the 4DNova Recovery Card image or paste your code below.',
            '未能从这张图片中识别到恢复二维码，请确认选择了正确的星耀万字恢复卡，或在下方粘贴备用码。'
          )
        });
        return;
      }
      const count = await restoreFromToken(decoded);
      setStatusMsg({
        type: 'ok',
        text: t(
          `Restored ${count} notes! Auto-sync is active.`,
          `已成功恢复 ${count} 条笔记，并已重新开启自动同步。`
        )
      });
    } catch (err: unknown) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error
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
          `Restored ${count} notes! Auto-sync is active.`,
          `已成功恢复 ${count} 条笔记，并已开启自动同步。`
        )
      });
    } catch (err: unknown) {
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error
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
        text: t('Google account linked and synced.', '已成功绑定 Google 账号并完成同步。')
      });
    } catch {
      setStatusMsg({
        type: 'err',
        text: t('Google sign-in was cancelled or failed.', 'Google 登录已取消或暂不可用。')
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
            <ShieldCheck className="h-5 w-5 text-[#9A7020]" />
            <h2 className="text-base font-extrabold text-[#111827]">
              {t('Protect & Restore Notes', '笔记防丢备份与恢复')}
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

        {/* Mode Switch */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5DFD2] bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setTab('backup');
              setStatusMsg(null);
            }}
            className={`h-9 rounded-lg text-xs font-bold transition sm:text-sm ${
              tab === 'backup'
                ? 'bg-[#0F1218] text-[#F0CB75]'
                : 'text-[#4B5563] hover:bg-[#FAF8F4]'
            }`}
          >
            {t('Backup Card', '保存恢复卡')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('restore');
              setStatusMsg(null);
            }}
            className={`h-9 rounded-lg text-xs font-bold transition sm:text-sm ${
              tab === 'restore'
                ? 'bg-[#0F1218] text-[#F0CB75]'
                : 'text-[#4B5563] hover:bg-[#FAF8F4]'
            }`}
          >
            {t('Restore from Photo', '相册扫码恢复')}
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

        {tab === 'backup' ? (
          <div className="space-y-3">
            {/* Printable / Exportable Branded Recovery Card */}
            <div
              ref={cardRef}
              className="rounded-2xl border border-[#E5DFD2] bg-white p-4 text-center shadow-xs"
            >
              <div className="mb-1 text-xs font-bold tracking-wider text-[#9A7020] uppercase">
                4DNova · 星耀万字
              </div>
              <div className="text-sm font-extrabold text-[#111827]">
                {t('Personal 4D Notebook Recovery Card', '个人心水笔记 · 专属恢复卡')}
              </div>

              <div className="my-3 flex items-center justify-center">
                {loadingCard || !qrDataUrl ? (
                  <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-[#E5DFD2] bg-[#FAF8F4]">
                    <Loader2 className="h-6 w-6 animate-spin text-[#C89B3C]" />
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E5DFD2] bg-white p-2">
                    <img
                      src={qrDataUrl}
                      alt={t('Notebook Recovery QR', '笔记本恢复二维码')}
                      className="h-44 w-44 object-contain"
                    />
                  </div>
                )}
              </div>

              <p className="rounded-xl bg-[#FAF8F4] px-3 py-2 text-xs leading-relaxed font-medium text-[#374151]">
                {t(
                  'Save this image ONCE to your phone. All future notes auto-sync automatically — never share this card.',
                  '此卡只需保存一次到手机相册；日后新记或修改号码都会自动云端同步，无需重复存图。请勿转发他人。'
                )}
              </p>

              {vaultToken && (
                <div className="mt-2 font-mono-num text-xs break-all text-[#6B7280]">
                  {vaultToken.slice(0, 12)}···{vaultToken.slice(-8)}
                </div>
              )}
            </div>

            {/* Save & Acknowledgment Controls */}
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
              <span>{t('Save Image to Phone', '保存恢复卡到手机相册')}</span>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {!meta.backupAcked ? (
                <button
                  type="button"
                  onClick={handleAckScreenshot}
                  className="text-xs font-semibold text-[#4B5563] underline-offset-2 hover:text-[#111827] hover:underline"
                >
                  {t(
                    "I already took a screenshot (Don't remind again)",
                    '我已自己截图保存（不再提醒）'
                  )}
                </button>
              ) : (
                <span className="text-xs font-semibold text-[#9A7020]">
                  {t('☁️ One-time backup active', '☁️ 已开启自动同步 · 无需重复存图')}
                </span>
              )}

              <button
                type="button"
                onClick={handleCopyCode}
                disabled={!vaultToken}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD2] bg-white px-2.5 py-1 text-xs font-semibold text-[#374151] hover:bg-[#FAF8F4]"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{t('Copied', '已复制')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t('Copy Code', '复制恢复码')}</span>
                  </>
                )}
              </button>
            </div>

            {/* Optional Google Sign-In Section */}
            <div className="border-t border-[#E5DFD2] pt-3">
              <div className="mb-2 text-xs font-bold text-[#6B7280]">
                {t('Optional: Sync with Google Account', '可选：绑定 Google 账号跨设备同步')}
              </div>
              {meta.google ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5DFD2] bg-white px-3 py-2 text-xs">
                  <span className="truncate font-semibold text-[#111827]">
                    {meta.google.email || t('Google Connected', '已绑定 Google 账号')}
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
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white px-4 text-xs font-bold text-[#111827] transition hover:bg-[#FAF8F4] sm:text-sm"
                >
                  {googleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{t('Sign in with Google', '使用 Google 账号一键同步')}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Album Photo Upload */}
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
                  '从手机相册选择之前保存的「星耀万字恢复卡」照片，无需开相机即可直接恢复全部笔记。'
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

            {/* Manual Token Fallback */}
            <form onSubmit={(e) => void handleManualRestore(e)} className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-[#4B5563]">
                <KeyRound className="h-3.5 w-3.5 text-[#9A7020]" />
                <span>{t('Or paste backup link / code', '或直接粘贴恢复链接 / 备用码')}</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={t('Paste link or code here...', '在此粘贴链接或代码...')}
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

            {/* Google Account Restore */}
            <div className="border-t border-[#E5DFD2] pt-3">
              <button
                type="button"
                onClick={() => void handleGoogleConnect()}
                disabled={googleBusy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#E5DFD2] bg-white px-4 text-xs font-bold text-[#111827] transition hover:bg-[#FAF8F4] sm:text-sm"
              >
                <span>{t('Or restore via Google Account', '或登录已绑定的 Google 账号恢复')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
