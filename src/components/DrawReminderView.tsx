import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, ChevronLeft, Clock, Loader2, Smartphone, AlertCircle, Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatDrawDate } from '../utils/dateFormat';
import {
  DEFAULT_SPECIAL_DRAWS,
  getMytClock,
  getNextDrawInfo,
  type SpecialDrawEntry
} from '../utils/drawSchedule';
import { loadSpecialDraws } from '../utils/staticData';
import { getWebPushEnvStatus, scheduleNoteDrawPushReminder } from '../lib/fcm';
import type { NoteItem, NoteReminder } from '../types/notes';

interface DrawReminderViewProps {
  note: NoteItem;
  onSaveReminder: (reminder: NoteReminder | undefined) => void;
  onDone: (feedbackMsg?: string) => void;
  onCancel: () => void;
}

const TIME_PRESETS = [
  { value: '08:00', en: '8:00 AM', zh: '早上 8:00' },
  { value: '12:00', en: '12:00 PM', zh: '中午 12:00' },
  { value: '18:00', en: '6:00 PM', zh: '傍晚 6:00' },
  { value: '18:30', en: '6:30 PM', zh: '傍晚 6:30' }
];

function getUpcomingDrawDates(specialDraws: SpecialDrawEntry[], count = 4): string[] {
  const { isoDate, mins } = getMytClock();
  const specialSet = new Set(specialDraws.map((s) => s.date));
  const [y, m, d] = isoDate.split('-').map(Number);
  const results: string[] = [];

  for (let delta = 0; delta < 21 && results.length < count; delta++) {
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    const iso = dt.toISOString().slice(0, 10);
    const dow = dt.getUTCDay();
    const isDrawDay = dow === 0 || dow === 3 || dow === 6 || specialSet.has(iso);
    if (!isDrawDay) continue;
    if (delta === 0 && mins >= 19 * 60) continue;
    results.push(iso);
  }
  return results;
}

export const DrawReminderView: React.FC<DrawReminderViewProps> = ({
  note,
  onSaveReminder,
  onDone,
  onCancel
}) => {
  const { isZh, lang, t } = useLanguage();
  const [specialDraws, setSpecialDraws] = useState<SpecialDrawEntry[]>(DEFAULT_SPECIAL_DRAWS);

  useEffect(() => {
    loadSpecialDraws().then(setSpecialDraws).catch(() => {});
  }, []);

  const nextDraw = useMemo(
    () => getNextDrawInfo('west', [], false, isZh, specialDraws),
    [isZh, specialDraws]
  );

  const upcomingDates = useMemo(
    () => getUpcomingDrawDates(specialDraws, 4),
    [specialDraws]
  );

  const [selectedDates, setSelectedDates] = useState<string[]>(() =>
    note.reminder?.drawDates && note.reminder.drawDates.length > 0
      ? note.reminder.drawDates
      : [nextDraw.isoDate]
  );
  const [remindTime, setRemindTime] = useState<string>(
    () => note.reminder?.remindTime || '18:00'
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const envStatus = useMemo(() => getWebPushEnvStatus(), []);

  const toggleDate = (iso: string) => {
    setSelectedDates((prev) => {
      if (prev.includes(iso)) {
        if (prev.length === 1) return prev; // Keep at least 1 selected date
        return prev.filter((d) => d !== iso);
      }
      return [...prev, iso].sort();
    });
  };

  const handleConfirm = async () => {
    if (selectedDates.length === 0 || !remindTime) return;
    setSaving(true);
    setErrorMsg(null);

    const reminderObj: NoteReminder = {
      drawDates: selectedDates,
      remindTime,
      enabled: true
    };

    const res = await scheduleNoteDrawPushReminder({
      noteId: note.id,
      noteNum: note.num,
      noteMemo: note.note,
      drawDates: selectedDates,
      remindTime,
      lang
    });

    if (res.status === 'denied') {
      setSaving(false);
      setErrorMsg(
        t(
          'Notifications are blocked in your browser settings. Please allow notifications for this site to receive lock-screen reminders.',
          '你之前拒绝了浏览器通知权限。请在浏览器网址栏旁开启“允许通知”，才能收到开彩提醒。'
        )
      );
      return;
    }

    if (res.status === 'ios_install_required') {
      onSaveReminder(reminderObj);
      setSaving(false);
      onDone(
        t(
          'Reminder saved! On iPhone, tap Share → Add to Home Screen so notifications can arrive.',
          '已记录提醒时间！苹果手机请先点浏览器「分享 -> 添加到主屏幕」，以后就能在锁屏收到通知。'
        )
      );
      return;
    }

    onSaveReminder(reminderObj);
    setSaving(false);

    const dateLabel =
      selectedDates.length === 1
        ? formatDrawDate(selectedDates[0], isZh)
        : t(`${selectedDates.length} draw dates`, `${selectedDates.length} 个开彩日`);

    if (res.status === 'scheduled') {
      onDone(
        t(
          `Notification scheduled for ${dateLabel} at ${remindTime}.`,
          `已设置提醒：将在 ${dateLabel} ${remindTime} 发送手机通知。`
        )
      );
      return;
    }

    onDone(
      t(
        `Reminder saved for ${dateLabel} at ${remindTime}.`,
        `已保存提醒设定：${dateLabel} ${remindTime}。`
      )
    );
  };

  const handleTurnOff = () => {
    onSaveReminder(undefined);
    onDone(t('Reminder turned off.', '已关闭该笔记的开彩提醒。'));
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#F1EDE4] pb-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 text-xs font-bold text-[#374151] hover:border-[#C89B3C]"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>{t('Back', '返回')}</span>
        </button>

        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-[#C89B3C]" />
          <h2 className="text-base font-extrabold text-[#111827]">
            {t('Set Draw Notification', '设置开彩通知提醒')}
          </h2>
        </div>

        <span className="font-mono-num rounded-lg bg-[#FBF5E6] px-2.5 py-1 text-xs font-extrabold text-[#9A7020]">
          {note.num || '----'}
        </span>
      </div>

      {/* iPhone Home Screen Note */}
      {envStatus.isIosNeedsInstall && (
        <div className="flex items-start gap-2 rounded-xl border border-[#C89B3C]/45 bg-[#FBF5E6] p-3 text-xs leading-relaxed text-[#4A3C22]">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7020]" />
          <span>
            {t(
              'iPhone tip: Tap Safari Share → "Add to Home Screen" so notifications can wake up your screen.',
              '苹果手机提示：请先点 Safari 下方「分享 → 添加到主屏幕」，锁屏时才能收到网页推送通知。'
            )}
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Multi-Select Draw Dates */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-bold tracking-wider text-[#6B7280] uppercase">
            {t('Draw Dates (Select one or more)', '开彩日期（可多选）')}
          </label>
          <span className="text-xs font-semibold text-[#9A7020]">
            {selectedDates.length} {t('selected', '天已选')}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {upcomingDates.map((iso, idx) => {
            const active = selectedDates.includes(iso);
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={active}
                onClick={() => toggleDate(iso)}
                className={`flex h-10 items-center justify-between rounded-xl border px-3 text-xs font-bold transition sm:text-sm ${
                  active
                    ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                    : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#374151] hover:border-[#C89B3C]/60'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                      active
                        ? 'border-[#C89B3C] bg-[#C89B3C] text-white'
                        : 'border-[#D1C9B8] bg-white'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className="font-mono-num">{formatDrawDate(iso, isZh)}</span>
                </span>
                {idx === 0 && (
                  <span className="rounded-md bg-[#0F1218] px-2 py-0.5 text-xs font-bold text-[#F0CB75]">
                    {t('Next', '下期')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Selection */}
      <div className="space-y-2">
        <label
          htmlFor="reminder-time-input"
          className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#6B7280] uppercase"
        >
          <Clock className="h-3.5 w-3.5 text-[#9A7020]" />
          <span>{t('Reminder Time (MYT)', '提醒时间（开彩当天）')}</span>
        </label>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIME_PRESETS.map((preset) => {
            const active = remindTime === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => setRemindTime(preset.value)}
                className={`h-10 rounded-xl border px-3 text-xs font-bold transition sm:text-sm ${
                  active
                    ? 'border-[#C89B3C] bg-[#0F1218] text-[#F0CB75]'
                    : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#374151] hover:border-[#C89B3C]'
                }`}
              >
                {isZh ? preset.zh : preset.en}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-[#6B7280]">
            {t('Or custom time:', '或自选时间：')}
          </span>
          <input
            id="reminder-time-input"
            type="time"
            value={remindTime}
            onChange={(e) => setRemindTime(e.target.value)}
            className="font-mono-num h-9 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3 text-sm font-bold text-[#111827] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Confirm & Cancel Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EDE4] pt-3">
        {note.reminder?.enabled ? (
          <button
            type="button"
            onClick={handleTurnOff}
            className="h-10 rounded-xl border border-[#E5DFD2] bg-white px-3.5 text-xs font-bold text-red-700 hover:bg-red-50 sm:text-sm"
          >
            {t('Turn Off Reminder', '关闭提醒')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            className="h-10 rounded-xl border border-[#E5DFD2] bg-white px-4 text-xs font-bold text-[#4B5563] hover:bg-[#FAF8F4] sm:text-sm"
          >
            {t('Cancel', '取消')}
          </button>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleConfirm()}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F1218] px-5 text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433] disabled:opacity-50 sm:text-sm"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          <span>{t('Confirm & Back to Notes', '确认提醒并返回笔记')}</span>
        </button>
      </div>
    </div>
  );
};
