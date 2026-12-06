import React, { createContext, useContext, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Lang } from '../types/lottery';

interface LanguageContextValue {
  lang: Lang;
  isZh: boolean;
  t: (en: string, zh: string) => string;
  toPath: (enPath: string) => string;
  switchLang: (target: Lang) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const isZh = location.pathname === '/zh-cn' || location.pathname.startsWith('/zh-cn/');
  const lang: Lang = isZh ? 'zh' : 'en';

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isZh,
      t: (en: string, zh: string) => (isZh ? zh : en),
      toPath: (enPath: string) => {
        const clean = enPath.startsWith('/') ? enPath : '/' + enPath;
        if (!isZh) return clean;
        return clean === '/' ? '/zh-cn/' : `/zh-cn${clean}`;
      },
      switchLang: (target: Lang) => {
        if (target === lang) return;
        const { pathname, search } = location;
        if (target === 'zh') {
          const next = pathname === '/' ? '/zh-cn/' : `/zh-cn${pathname}`;
          navigate(next + search);
        } else {
          const stripped = pathname.replace(/^\/zh-cn(\/|$)/, '/');
          navigate((stripped || '/') + search);
        }
      }
    }),
    [lang, isZh, location, navigate]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
