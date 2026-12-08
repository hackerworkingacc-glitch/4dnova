import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookMarked } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import type { InfoPageEntry } from '../types/lottery';

interface InfoPageProps {
  slug: string;
}

const cache: Partial<Record<'en' | 'zh', Record<string, InfoPageEntry>>> = {};

export const InfoPage: React.FC<InfoPageProps> = ({ slug }) => {
  const { lang, t, toPath } = useLanguage();
  const [entry, setEntry] = useState<InfoPageEntry | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const cached = cache[lang];
    if (cached) {
      setEntry(cached[slug] || null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/data/pages/${lang}.json?v=2`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Record<string, InfoPageEntry> | null) => {
        if (cancelled) return;
        if (data) {
          cache[lang] = data;
          setEntry(data[slug] || null);
        } else {
          setEntry(null);
        }
      })
      .catch(() => {
        if (!cancelled) setEntry(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lang, slug]);

  return (
    <div className="mx-auto max-w-5xl px-3 pt-4 pb-8 sm:px-6 sm:pt-6">
      <div className="mb-4">
        <Link
          to={toPath('/')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9A7020] hover:underline sm:text-sm"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t('Back to Live 4D Results', '返回实时万字成绩')}</span>
        </Link>
      </div>

      <article className="overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
        <div className="flex items-center gap-3 border-b border-[#E5DFD2] bg-[#FAF8F4] px-4 py-3.5 sm:px-6 sm:py-4">
          <BookMarked className="h-5 w-5 text-[#C89B3C]" />
          <h1 className="text-[18px] font-extrabold text-[#111827] sm:text-xl">
            {entry?.heading || slug.replace(/-/g, ' ')}
          </h1>
        </div>

        <div className="p-4 sm:p-6">
          {loading ? (
            <div className="py-12 text-center text-xs text-gray-500 sm:text-sm">
              {t('Loading guide...', '正在加载内容...')}
            </div>
          ) : entry ? (
            <div
              className="prose-4dnova overflow-x-auto text-xs sm:text-sm"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(entry.html) }}
            />
          ) : (
            <div className="py-12 text-center text-xs text-gray-500 sm:text-sm">
              {t('Page content not found.', '未找到页面内容。')}
            </div>
          )}
        </div>
      </article>
    </div>
  );
};
