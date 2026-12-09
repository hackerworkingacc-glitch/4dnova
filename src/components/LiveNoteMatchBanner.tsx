import React from 'react';
import { Link } from 'react-router-dom';
import { BellRing, X, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';
import { formatNeutralMatchMessage } from '../utils/liveNoteMatcher';

export const LiveNoteMatchBanner: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();
  const {
    unackedMatches,
    acknowledgeMatch,
    dismissAllMatches,
    restoreNotice,
    clearRestoreNotice
  } = useNotes();

  if (unackedMatches.length === 0 && !restoreNotice) return null;

  const visibleMatches = unackedMatches.slice(0, 2);
  const extraCount = unackedMatches.length - visibleMatches.length;

  return (
    <div className="border-b border-[#E5DFD2] bg-[#FFFDF7]">
      <div className="mx-auto max-w-7xl space-y-2 px-3 py-2.5 sm:px-6">
        {restoreNotice && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs sm:text-sm ${
              restoreNotice.type === 'ok'
                ? 'border-[#C89B3C]/40 bg-[#FBF5E6] text-[#4A3C22]'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {restoreNotice.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9A7020]" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{restoreNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={clearRestoreNotice}
              className="rounded-lg p-1 text-[#6B7280] hover:bg-black/5 hover:text-[#111827]"
              aria-label={t('Dismiss', '关闭')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {visibleMatches.map((match) => (
          <div
            key={match.matchKey}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C89B3C]/45 bg-white px-3 py-2 shadow-xs"
          >
            <div className="flex min-w-0 w-full items-start gap-2 text-xs leading-snug font-medium text-[#111827] sm:w-auto sm:flex-1 sm:items-center sm:text-sm">
              <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[#C89B3C] sm:mt-0" />
              <span className="min-w-0 break-words">{formatNeutralMatchMessage(match, isZh)}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                to={toPath(`/notes?id=${encodeURIComponent(match.noteId)}`)}
                onClick={() => acknowledgeMatch(match.matchKey)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0F1218] px-2.5 text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433]"
              >
                <span>{t('View Note', '查看笔记')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => acknowledgeMatch(match.matchKey)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5DFD2] bg-[#FAF8F4] text-[#6B7280] transition hover:bg-[#F1EDE4] hover:text-[#111827]"
                aria-label={t('Dismiss', '忽略')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}

        {extraCount > 0 && (
          <div className="flex items-center justify-between px-1 text-xs text-[#6B7280]">
            <span>
              {t(`+${extraCount} more note matches`, `另有 ${extraCount} 条笔记比对结果`)}
            </span>
            <button
              type="button"
              onClick={dismissAllMatches}
              className="font-semibold text-[#9A7020] hover:underline"
            >
              {t('Dismiss all', '全部已知晓')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
