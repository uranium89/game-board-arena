import type { i18n as I18nInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { Route, Routes } from 'react-router-dom';
import { getAppI18n } from './i18n/index.js';
import { AiMatchPage } from './pages/AiMatchPage.js';
import { GamePage } from './pages/GamePage.js';
import { HomePage } from './pages/HomePage.js';
import { LocalMatchPage } from './pages/LocalMatchPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { OnlineLobbyPage } from './pages/OnlineLobbyPage.js';
import { OnlineMatchPage } from './pages/OnlineMatchPage.js';
import { Layout } from './shell/Layout.js';

export interface AppProps {
  i18n?: I18nInstance;
}

export function App({ i18n }: AppProps) {
  const activeI18n = i18n ?? getAppI18n().instance;

  return (
    <I18nextProvider i18n={activeI18n}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/games/:gameId/local" element={<LocalMatchPage />} />
          <Route path="/games/:gameId/ai" element={<AiMatchPage />} />
          <Route path="/games/:gameId/online" element={<OnlineLobbyPage />} />
          <Route path="/games/:gameId/online/:code" element={<OnlineMatchPage />} />
          <Route path="/games/:gameId" element={<GamePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </I18nextProvider>
  );
}
