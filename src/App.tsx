import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { AddToHomeModal } from './components/AddToHomeModal';
import { LiveResultsPage } from './pages/LiveResultsPage';
import { PastResultsPage } from './pages/PastResultsPage';
import { HistoryPage } from './pages/HistoryPage';
import { DictionaryPage } from './pages/DictionaryPage';
import { AiPicksPage } from './pages/AiPicksPage';
import { InfoPage } from './pages/InfoPage';

const INFO_SLUGS = [
  'how-to-play-4d',
  '4d-jackpot-system-play-price-table',
  'where-to-claim-prize',
  'faq',
  'magnum-prize-structure',
  'damacai-prize-structure',
  'sportstoto-prize-structure',
  'singapore-prize-structure',
  'sandakan-prize-structure',
  'sabah88-prize-structure',
  'sarawak-cashsweep-prize-structure',
  'disclaimer',
  'about-us',
  'contact-us',
  'privacy-policy',
  'terms-of-use'
];

const AppShell: React.FC = () => {
  const [installOpen, setInstallOpen] = useState(false);

  const renderLocaleRoutes = (prefix: string) => (
    <>
      <Route path={`${prefix}/`} element={<LiveResultsPage region="auto" />} />
      {prefix !== '' && <Route path={prefix} element={<LiveResultsPage region="auto" />} />}
      <Route path={`${prefix}/west-malaysia-4d-results`} element={<LiveResultsPage region="west" />} />
      <Route path={`${prefix}/west-malaysia-4d-results/`} element={<LiveResultsPage region="west" />} />
      <Route path={`${prefix}/sabah-sarawak-4d-results`} element={<LiveResultsPage region="east" />} />
      <Route path={`${prefix}/sabah-sarawak-4d-results/`} element={<LiveResultsPage region="east" />} />
      <Route path={`${prefix}/singapore-4d-results`} element={<LiveResultsPage region="sg" />} />
      <Route path={`${prefix}/singapore-4d-results/`} element={<LiveResultsPage region="sg" />} />
      <Route path={`${prefix}/cambodia-4d-results`} element={<LiveResultsPage region="cambodia" />} />
      <Route path={`${prefix}/cambodia-4d-results/`} element={<LiveResultsPage region="cambodia" />} />

      <Route path={`${prefix}/past-results`} element={<PastResultsPage />} />
      <Route path={`${prefix}/past-results/:date`} element={<PastResultsPage />} />

      <Route path={`${prefix}/4d-history`} element={<HistoryPage />} />
      <Route path={`${prefix}/4d-history/:num4d`} element={<HistoryPage />} />

      <Route path={`${prefix}/4d-dictionary`} element={<DictionaryPage />} />
      <Route path={`${prefix}/ai-picks`} element={<AiPicksPage />} />

      {INFO_SLUGS.map((slug) => (
        <Route key={`${prefix}-${slug}`} path={`${prefix}/${slug}`} element={<InfoPage slug={slug} />} />
      ))}
    </>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0]">
      <Navbar onOpenInstall={() => setInstallOpen(true)} />
      <main className="flex-1">
        <Routes>
          {renderLocaleRoutes('')}
          {renderLocaleRoutes('/zh-cn')}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      <AddToHomeModal open={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AppShell />
      </LanguageProvider>
    </BrowserRouter>
  );
};

export default App;
