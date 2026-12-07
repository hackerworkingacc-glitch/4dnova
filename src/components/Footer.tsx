import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../context/LanguageContext';

export const Footer: React.FC = () => {
  const { isZh, t, toPath } = useLanguage();

  const legalLinks = [
    { path: '/disclaimer', label: t('Disclaimer', '免责声明') },
    { path: '/about-us', label: t('About Us', '关于我们') },
    { path: '/contact-us', label: t('Contact Us', '联系我们') },
    { path: '/privacy-policy', label: t('Privacy Policy', '隐私政策') },
    { path: '/terms-of-use', label: t('Terms of Use', '使用条款') }
  ];

  return (
    <footer className="mt-14 border-t border-[#C89B3C]/20 bg-[#0F1218] text-gray-400">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
          <div className="flex flex-col items-center gap-2 md:items-start">
            <Link to={toPath('/')}>
              <BrandLogo compact showZhSub={isZh} />
            </Link>
            <p className="text-xs text-gray-400">
              {t(
                'Malaysia & Singapore Live 4D Results, Draw Archive & Dream Dictionary.',
                '马来西亚与新加坡实时万字开彩成绩、历史记录与万字图解析平台。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium">
            {legalLinks.map((item) => (
              <Link
                key={item.path}
                to={toPath(item.path)}
                className="text-gray-300 transition hover:text-[#E6B958]"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-5 text-[11px] text-gray-500 sm:flex-row">
          <span>© {new Date().getFullYear()} {t('4DNova', '4D星耀')}. {t('All rights reserved.', '保留所有权利。')}</span>
          <span>
            {t(
              'Information portal only. Please verify winning tickets with official operators.',
              '本站仅供资讯参考，中奖结果请以各官方博彩公司公布为准。'
            )}
          </span>
        </div>
      </div>
    </footer>
  );
};
