import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { NotesProvider } from './context/NotesContext';
import { Navbar } from './components/Navbar';
import { LiveNoteMatchBanner } from './components/LiveNoteMatchBanner';
import { Footer } from './components/Footer';

const AddToHomeModal = lazy(() =>
  import('./components/AddToHomeModal').then((m) => ({ default: m.AddToHomeModal }))
);
const LiveResultsPage = lazy(() =>
  import('./pages/LiveResultsPage').then((m) => ({ default: m.LiveResultsPage }))
);
const PastResultsPage = lazy(() =>
  import('./pages/PastResultsPage').then((m) => ({ default: m.PastResultsPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const DictionaryPage = lazy(() =>
  import('./pages/DictionaryPage').then((m) => ({ default: m.DictionaryPage }))
);
const AiPicksPage = lazy(() =>
  import('./pages/AiPicksPage').then((m) => ({ default: m.AiPicksPage }))
);
const NotesPage = lazy(() =>
  import('./pages/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const InfoPage = lazy(() =>
  import('./pages/InfoPage').then((m) => ({ default: m.InfoPage }))
);

const RouteFallback: React.FC = () => (
  <div className="mx-auto max-w-7xl px-3 pt-4 pb-8 sm:px-6 sm:pt-6">
    <div className="h-40 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white/80" />
  </div>
);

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
      <Route path={`${prefix}/`} element={<LiveResultsPage region="west" />} />
      {prefix !== '' && <Route path={prefix} element={<LiveResultsPage region="west" />} />}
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
      <Route path={`${prefix}/notes`} element={<NotesPage />} />
      <Route path={`${prefix}/notes/`} element={<NotesPage />} />

      {INFO_SLUGS.map((slug) => (
        <Route key={`${prefix}-${slug}`} path={`${prefix}/${slug}`} element={<InfoPage slug={slug} />} />
      ))}
    </>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0]">
      <Navbar onOpenInstall={() => setInstallOpen(true)} />
      <LiveNoteMatchBanner />
      <main className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {renderLocaleRoutes('')}
            {renderLocaleRoutes('/zh-cn')}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      {installOpen && (
        <Suspense fallback={null}>
          <AddToHomeModal open={installOpen} onClose={() => setInstallOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <NotesProvider>
          <AppShell />
        </NotesProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
};

export default App;
