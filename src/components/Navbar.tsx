import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Flame,
  CalendarClock,
  BarChart3,
  BookOpen,
  Sparkles,
  NotebookPen,
  ChevronDown,
  Menu,
  X,
  Download
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';

interface NavbarProps {
  onOpenInstall: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenInstall }) => {
  const { lang, isZh, t, toPath, switchLang } = useLanguage();
  const { unackedMatches } = useNotes();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  const handleNavClick = () => {
    setMobileOpen(false);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cleanPath = location.pathname.replace(/^\/zh-cn/, '') || '/';
  const isResultsActive =
    cleanPath === '/' ||
    cleanPath.startsWith('/west-malaysia-4d-results') ||
    cleanPath.startsWith('/sabah-sarawak-4d-results') ||
    cleanPath.startsWith('/singapore-4d-results') ||
    cleanPath.startsWith('/cambodia-4d-results');

  const navItems = [
    { path: '/', label: t('4D Results', '万字成绩'), icon: Flame, active: isResultsActive },
    {
      path: '/past-results',
      label: t('Past Results', '过往开彩成绩'),
      icon: CalendarClock,
      active: cleanPath.startsWith('/past-results')
    },
    {
      path: '/4d-history',
      label: t('4D History', '万字数据与统计'),
      icon: BarChart3,
      active: cleanPath.startsWith('/4d-history')
    },
    {
      path: '/4d-dictionary',
      label: t('4D Dictionary', '万字图'),
      icon: BookOpen,
      active: cleanPath.startsWith('/4d-dictionary')
    },
    {
      path: '/ai-picks',
      label: t('AI Picks', 'AI 推荐'),
      icon: Sparkles,
      active: cleanPath.startsWith('/ai-picks')
    },
    {
      path: '/notes',
      label: t('Notes', '心水笔记'),
      icon: NotebookPen,
      active: cleanPath.startsWith('/notes'),
      hasBadge: unackedMatches.length > 0
    }
  ];

  const guideLinks = [
    { path: '/how-to-play-4d', label: t('How to Play 4D Games', '如何玩万字游戏') },
    { path: '/4d-jackpot-system-play-price-table', label: t('4D Jackpot System Price Table', '4D 积宝系统玩法价目表') },
    { path: '/where-to-claim-prize', label: t('Where to Claim Prize', '如何领取奖金') },
    { path: '/faq', label: t('Frequently Asked Questions', '常见问题解答') }
  ];

  const prizeLinks = [
    { path: '/magnum-prize-structure', label: t('Magnum Prize Structure', '万能奖金表') },
    { path: '/damacai-prize-structure', label: t('Damacai Prize Structure', '大马彩奖金表') },
    { path: '/sportstoto-prize-structure', label: t('SportsToto Prize Structure', '多多博彩奖金表') },
    { path: '/singapore-prize-structure', label: t('Singapore Prize Structure', '新加坡奖金表') },
    { path: '/sandakan-prize-structure', label: t('Sandakan Prize Structure', '山打根奖金表') },
    { path: '/sabah88-prize-structure', label: t('Sabah88 Prize Structure', '沙巴88奖金表') },
    { path: '/sarawak-cashsweep-prize-structure', label: t('Sarawak CashSweep Prize Structure', '砂劳越大万奖金表') }
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#C89B3C]/25 bg-[#0F1218]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Left: 4DNova Brand Logo */}
        <Link to={toPath('/')} onClick={handleNavClick} className="shrink-0">
          <BrandLogo showZhSub={isZh} />
        </Link>

        {/* Center: Desktop Primary Navigation */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={toPath(item.path)}
                onClick={handleNavClick}
                className={`relative flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3.5 py-2 text-[14px] xl:text-[15px] font-bold transition-colors whitespace-nowrap ${
                  item.active
                    ? 'text-[#E6B958]'
                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {'hasBadge' in item && item.hasBadge && (
                  <span
                    className="h-2 w-2 rounded-full bg-[#C89B3C] ring-2 ring-[#0F1218]"
                    aria-label={t('New draw match', '开彩比对提醒')}
                  />
                )}
                {item.active && (
                  <span className="absolute right-2.5 bottom-0 left-2.5 h-0.5 rounded-full bg-[#C89B3C]" />
                )}
              </Link>
            );
          })}

          {/* More Dropdown */}
          <div className="relative" ref={dropRef}>
            <button
              onClick={() => setMoreOpen((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[15px] font-bold transition-colors ${
                moreOpen ? 'bg-white/10 text-[#E6B958]' : 'text-gray-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span>{t('More', '更多')}</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreOpen && (
              <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-[#E5DFD2] bg-white p-2 shadow-2xl">
                <div className="px-3 py-1.5 text-xs font-bold tracking-wider text-[#9A7020] uppercase">
                  {t('Guides & Info', '玩法指南')}
                </div>
                {guideLinks.map((g) => (
                  <Link
                    key={g.path}
                    to={toPath(g.path)}
                    onClick={handleNavClick}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-[#FBF5E6] hover:text-[#4A3C22]"
                  >
                    {g.label}
                  </Link>
                ))}
                <div className="my-1.5 border-t border-[#E5DFD2]" />
                <div className="px-3 py-1.5 text-xs font-bold tracking-wider text-[#9A7020] uppercase">
                  {t('Prize Structures', '各家奖金结构')}
                </div>
                {prizeLinks.map((p) => (
                  <Link
                    key={p.path}
                    to={toPath(p.path)}
                    onClick={handleNavClick}
                    className="block rounded-lg px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-[#FBF5E6] hover:text-[#4A3C22]"
                  >
                    {p.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Language Pill + Install App + Mobile Trigger */}
        <div className="flex items-center gap-2.5">
          {/* Bilingual Switcher */}
          <div className="inline-flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 text-sm font-bold">
            <button
              onClick={() => switchLang('en')}
              className={`rounded-md px-3 py-1 transition ${
                lang === 'en' ? 'bg-[#C89B3C] text-[#0F1218]' : 'text-gray-300 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              onClick={() => switchLang('zh')}
              className={`rounded-md px-3 py-1 transition ${
                lang === 'zh' ? 'bg-[#C89B3C] text-[#0F1218]' : 'text-gray-300 hover:text-white'
              }`}
            >
              中文
            </button>
          </div>

          {/* Install App Button */}
          <button
            onClick={onOpenInstall}
            className="hidden items-center gap-1.5 rounded-lg border border-[#C89B3C]/60 bg-[#C89B3C]/12 px-3 py-1.5 text-xs font-semibold text-[#F0CB75] transition hover:bg-[#C89B3C] hover:text-[#0F1218] sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('Install App', '添加到桌面')}</span>
          </button>

          {/* Mobile Hamburger */}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex items-center justify-center rounded-lg border border-white/15 p-2 text-gray-200 transition hover:bg-white/10 lg:hidden"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0F1218] px-4 pt-3 pb-5 lg:hidden">
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={toPath(item.path)}
                  onClick={handleNavClick}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-base font-bold ${
                    item.active ? 'bg-[#C89B3C]/15 text-[#E6B958]' : 'text-gray-100 hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {'hasBadge' in item && item.hasBadge && (
                    <span className="ml-auto h-2.5 w-2.5 rounded-full bg-[#C89B3C]" />
                  )}
                </Link>
              );
            })}
            <button
              onClick={() => {
                setMobileOpen(false);
                onOpenInstall();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-base font-bold text-[#F0CB75] hover:bg-white/5"
            >
              <Download className="h-4 w-4" />
              <span>{t('Install App to Home Screen', '添加到手机主屏幕')}</span>
            </button>
          </div>

          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="mb-2 px-3 text-xs font-bold tracking-wider text-gray-300 uppercase">
              {t('Guides & Prize Structures', '玩法指南与奖金表')}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[...guideLinks, ...prizeLinks].map((link) => (
                <Link
                  key={link.path}
                  to={toPath(link.path)}
                  onClick={handleNavClick}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-gray-200 hover:bg-white/5 hover:text-white"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
