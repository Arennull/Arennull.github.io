import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/400-italic.css';
import '@fontsource/alegreya/700.css';
import '@fontsource/grenze-gotisch/500.css';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from './i18n';
import './game.css';
import { App } from './ui/App';

// No StrictMode: it would raise the whole valley twice.
createRoot(document.getElementById('root')!).render(
  <I18nProvider>
    <App />
  </I18nProvider>,
);
